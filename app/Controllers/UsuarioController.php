<?php
namespace App\Controllers;

use App\Database\Database;
use App\Http\Erro;
use App\Http\Pedido;
use App\Services\Agenda;
use App\Services\Email;
use App\Services\Registro;
use App\utils\Auth;

class UsuarioController
{
    private const PERFIS = ['Professor', 'Admin', 'AdminMaster'];

    public function listar(): array
    {
        return array_map(
            [AuthController::class, 'publico'],
            Database::linhas('SELECT * FROM usuario ORDER BY ativo DESC, nome')
        );
    }

    public function criar(Pedido $p): array
    {
        $nome = $p->texto('nome', 80);
        $email = $p->email();
        $perfil = $this->perfil($p);
        $novo = $this->novo($nome, $email, $perfil, $p->usuario);
        $this->disciplinas($p, $novo['id']);
        return $this->convidar($novo) + ['_criado' => true];
    }

    /**
     * Cadastra professores a partir de uma planilha: nome, e-mail e, se quiser,
     * disciplinas separadas por "|". Com "confirmar" falso, só confere.
     */
    public function importar(Pedido $p): array
    {
        $texto = preg_replace('/^\xEF\xBB\xBF/', '', (string) $p->campo('csv', ''));
        $linhas = array_values(array_filter(preg_split('/\r\n|\r|\n/', $texto), fn ($l) => trim($l, " ;,\t") !== ''));
        if (!$linhas || strlen($texto) > 100_000) {
            throw new Erro(422, 'Envie uma planilha CSV com pelo menos um professor.');
        }
        $sep = substr_count($linhas[0], ';') >= substr_count($linhas[0], ',') ? ';' : ',';
        if (!str_contains($linhas[0], '@')) {
            array_shift($linhas); // cabeçalho
        }
        if (!$linhas || count($linhas) > 300) {
            throw new Erro(422, 'Importe de 1 a 300 professores por vez.');
        }

        $confirmar = (bool) $p->campo('confirmar', false);
        $materias = [];
        foreach (Database::linhas('SELECT id, nome FROM disciplina WHERE ativo = 1') as $d) {
            $materias[mb_strtolower($d['nome'])][] = $d['id'];
        }
        set_time_limit(600); // até 300 convites, respeitando o limite de envio
        $resultado = [];
        $vistos = [];
        foreach ($linhas as $linha) {
            $c = array_map('trim', str_getcsv($linha, $sep, '"', ''));
            $nome = $c[0] ?? '';
            $email = strtolower($c[1] ?? '');
            $ids = [];
            $desconhecidas = [];
            foreach (array_filter(array_map('trim', explode('|', $c[2] ?? ''))) as $m) {
                $achadas = $materias[mb_strtolower($m)] ?? [];
                $achadas ? array_push($ids, ...$achadas) : $desconhecidas[] = $m;
            }
            $erro = match (true) {
                $nome === '' || mb_strlen($nome) > 80 => 'Nome vazio ou longo demais',
                !filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 120 => 'E-mail inválido',
                isset($vistos[$email]) => 'E-mail repetido na planilha',
                (bool) Database::valor('SELECT id FROM usuario WHERE email = ?', [$email]) => 'Já está cadastrado',
                (bool) $desconhecidas => 'Disciplina não cadastrada: ' . implode(', ', $desconhecidas),
                default => '',
            };
            $vistos[$email] = true;
            $item = ['nome' => $nome, 'email' => $email, 'erro' => $erro];
            if ($confirmar && $erro === '') {
                $novo = $this->novo($nome, $email, 'Professor', $p->usuario);
                $this->vincular($novo['id'], $ids);
                $novo = $this->convidar($novo);
                if (isset($novo['senha_temporaria'])) {
                    $item['senha_temporaria'] = $novo['senha_temporaria'];
                } else {
                    $item['email_enviado'] = true;
                }
            }
            $resultado[] = $item;
        }
        return ['linhas' => $resultado, 'validas' => count(array_filter($resultado, fn ($r) => $r['erro'] === ''))];
    }

    public function editar(Pedido $p, int $id): array
    {
        $alvo = $this->alvo($p, $id);
        $perfil = $this->perfil($p);
        $email = $p->email();
        if (Database::valor('SELECT id FROM usuario WHERE email = ? AND id <> ?', [$email, $id])) {
            throw new Erro(409, 'Já existe um usuário com esse e-mail.');
        }
        if ($id === $p->usuario['id'] && $perfil !== $alvo['perfil']) {
            throw new Erro(409, 'Você não pode mudar o próprio perfil.');
        }
        // A senha nunca é alterada aqui.
        Database::atualizar('usuario', $id, ['nome' => $p->texto('nome', 80), 'email' => $email, 'perfil' => $perfil]);
        $this->disciplinas($p, $id);
        Registro::log($p->usuario['id'], 'editou', 'usuário', $email);
        return AuthController::publico(Database::linha('SELECT * FROM usuario WHERE id = ?', [$id]));
    }

    public function ativar(Pedido $p, int $id): array
    {
        $alvo = $this->alvo($p, $id);
        $ativo = (bool) $p->campo('ativo');
        if (!$ativo) {
            if ($id === $p->usuario['id']) {
                throw new Erro(409, 'Você não pode desativar a própria conta.');
            }
            Agenda::cancelarOndeFuturas('r.id_usuario = ?', [$id], 'Usuário desativado', $p->usuario);
        }
        Database::atualizar('usuario', $id, ['ativo' => (int) $ativo]);
        Registro::log($p->usuario['id'], $ativo ? 'ativou' : 'desativou', 'usuário', $alvo['email']);
        return ['ok' => true];
    }

    public function redefinirSenha(Pedido $p, int $id): array
    {
        $alvo = $this->alvo($p, $id);
        $senha = Auth::senhaTemporaria();
        Database::atualizar('usuario', $id, ['senha' => password_hash($senha, PASSWORD_DEFAULT), 'trocar_senha' => 1]);
        Database::executar('DELETE FROM tentativa_login WHERE chave LIKE ?', [$alvo['email'] . '|%']);
        Database::executar('DELETE FROM link_senha WHERE id_usuario = ?', [$id]);
        Registro::log($p->usuario['id'], 'redefiniu', 'senha', $alvo['email']);
        return Email::redefinir($id, $alvo['nome'], $alvo['email']) ? ['email_enviado' => true] : ['senha_temporaria' => $senha];
    }

    public function apagar(Pedido $p, int $id): array
    {
        $alvo = $this->alvo($p, $id);
        if ($id === $p->usuario['id']) {
            throw new Erro(409, 'Você não pode apagar a própria conta.');
        }
        if (Database::valor('SELECT COUNT(*) FROM reserva WHERE id_usuario = ?', [$id])) {
            throw new Erro(409, 'Este usuário tem histórico de reservas. Desative em vez de apagar.');
        }
        Database::executar('DELETE FROM usuario WHERE id = ?', [$id]);
        Registro::log($p->usuario['id'], 'apagou', 'usuário', $alvo['email']);
        return ['ok' => true];
    }

    public function solicitacoes(): array
    {
        return Database::linhas("SELECT * FROM solicitacao WHERE status = 'pendente' ORDER BY criado_em");
    }

    public function aprovarSolicitacao(Pedido $p, int $id): array
    {
        $s = $this->solicitacao($id);
        $usuario = $this->novo($s['nome'], $s['email'], 'Professor', $p->usuario);
        Database::atualizar('solicitacao', $id, ['status' => 'aprovada']);
        return $this->convidar($usuario);
    }

    public function recusarSolicitacao(Pedido $p, int $id): array
    {
        $s = $this->solicitacao($id);
        Database::atualizar('solicitacao', $id, ['status' => 'recusada']);
        Registro::log($p->usuario['id'], 'recusou', 'acesso', $s['email']);
        return ['ok' => true];
    }

    /** Com o envio ligado, a pessoa cria a senha pelo link e ninguém vê a temporária. */
    private function convidar(array $novo): array
    {
        if (!Email::convidar($novo['id'], $novo['nome'], $novo['email'])) {
            return $novo;
        }
        unset($novo['senha_temporaria']);
        return $novo + ['email_enviado' => true];
    }

    /** Matérias que o professor leciona; o curso vem junto de cada uma. */
    private function disciplinas(Pedido $p, int $id): void
    {
        if (!$p->tem('disciplinas')) {
            return;
        }
        Database::executar('DELETE FROM usuario_disciplina WHERE id_usuario = ?', [$id]);
        $this->vincular($id, $p->ids('disciplinas'));
    }

    private function vincular(int $id, array $disciplinas): void
    {
        foreach (array_unique($disciplinas) as $d) {
            if (Database::valor('SELECT id FROM disciplina WHERE id = ?', [$d])) {
                Database::executar('INSERT INTO usuario_disciplina (id_usuario, id_disciplina) VALUES (?, ?)', [$id, $d]);
            }
        }
    }

    private function solicitacao(int $id): array
    {
        return Database::linha("SELECT * FROM solicitacao WHERE id = ? AND status = 'pendente'", [$id])
            ?? throw new Erro(404, 'Pedido não encontrado ou já respondido.');
    }

    private function novo(string $nome, string $email, string $perfil, array $autor): array
    {
        if (Database::valor('SELECT id FROM usuario WHERE email = ?', [$email])) {
            throw new Erro(409, 'Já existe um usuário com esse e-mail.');
        }
        $senha = Auth::senhaTemporaria();
        $id = Database::inserir('usuario', [
            'nome' => $nome,
            'email' => $email,
            'senha' => password_hash($senha, PASSWORD_DEFAULT),
            'perfil' => $perfil,
            'trocar_senha' => 1,
            'criado_em' => date('Y-m-d H:i:s'),
        ]);
        Registro::log($autor['id'], 'criou', 'usuário', $email);
        return ['id' => $id, 'nome' => $nome, 'email' => $email, 'senha_temporaria' => $senha];
    }

    /** Admin mexe em professores; só o AdminMaster mexe em administradores. */
    private function alvo(Pedido $p, int $id): array
    {
        $alvo = Database::linha('SELECT * FROM usuario WHERE id = ?', [$id])
            ?? throw new Erro(404, 'Usuário não encontrado.');
        if ($alvo['perfil'] !== 'Professor' && $p->usuario['perfil'] !== 'AdminMaster' && $id !== $p->usuario['id']) {
            throw new Erro(403, 'Só o administrador principal altera outros administradores.');
        }
        return $alvo;
    }

    private function perfil(Pedido $p): string
    {
        $perfil = $p->campo('perfil');
        if (!in_array($perfil, self::PERFIS, true)) {
            throw new Erro(422, 'Perfil inválido.');
        }
        $proprio = $p->usuario['perfil'] === $perfil;
        if ($perfil !== 'Professor' && $p->usuario['perfil'] !== 'AdminMaster' && !$proprio) {
            throw new Erro(403, 'Só o administrador principal cria administradores.');
        }
        return $perfil;
    }
}
