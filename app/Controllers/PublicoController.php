<?php
namespace App\Controllers;

use App\Database\Database;
use App\Http\Erro;
use App\Http\Pedido;
use App\Services\Email;
use App\Services\Registro;
use App\Services\Regras;
use App\utils\Auth;

class PublicoController
{
    /** Pedido de acesso. A resposta é igual mesmo se o e-mail já existir. */
    public function pedirAcesso(Pedido $p): array
    {
        $dados = [
            'nome' => $p->texto('nome', 80),
            'email' => $p->email(),
            'mensagem' => $p->texto('mensagem', 400, false),
        ];
        if (Database::valor("SELECT COUNT(*) FROM solicitacao WHERE status = 'pendente'") >= 200) {
            throw new Erro(429, 'Há muitos pedidos na fila. Procure a coordenação.');
        }
        $repetido = Database::valor("SELECT id FROM solicitacao WHERE email = ? AND status = 'pendente'", [$dados['email']]);
        if (!$repetido && !Database::valor('SELECT id FROM usuario WHERE email = ?', [$dados['email']])) {
            Database::inserir('solicitacao', $dados + ['criado_em' => date('Y-m-d H:i:s')]);
            Registro::avisarAdmins("{$dados['nome']} pediu acesso ao sistema.", '/aprovacoes');
        }
        return ['ok' => true, '_criado' => true];
    }

    /** O que a tela de login pode oferecer para recuperar o acesso. */
    public function opcoesAcesso(): array
    {
        $regras = Regras::todas();
        return ['email' => Email::ativo(), 'aviso' => $regras['aviso_login'], 'manutencao' => $regras['manutencao_sistema']];
    }

    /** A resposta é a mesma exista ou não a conta. */
    public function esqueciSenha(Pedido $p): array
    {
        $email = $p->email();
        if (!Email::ativo()) {
            throw new Erro(422, 'O envio de e-mail não está ligado. Peça uma senha nova à coordenação.');
        }
        $u = Database::linha('SELECT id, nome, email FROM usuario WHERE email = ? AND ativo = 1', [$email]);
        // Um envio a cada dois minutos por conta.
        if ($u && !Database::valor('SELECT 1 FROM link_senha WHERE id_usuario = ? AND criado > ?', [$u['id'], time() - 120])) {
            Email::redefinir($u['id'], $u['nome'], $u['email']);
        }
        return ['ok' => true];
    }

    public function definirSenha(Pedido $p): array
    {
        $hash = hash('sha256', (string) $p->campo('codigo', ''));
        $u = Database::linha(
            'SELECT u.id, u.email FROM link_senha l JOIN usuario u ON u.id = l.id_usuario
             WHERE l.hash = ? AND l.expira >= ? AND u.ativo = 1',
            [$hash, time()]
        ) ?? throw new Erro(422, 'Este link já foi usado ou venceu. Peça outro em "Esqueceu a senha?".');
        $nova = (string) $p->campo('nova', '');
        Auth::validarSenha($nova);
        Database::transacao(function () use ($u, $nova) {
            Database::atualizar('usuario', $u['id'], ['senha' => password_hash($nova, PASSWORD_DEFAULT), 'trocar_senha' => 0]);
            Database::executar('DELETE FROM link_senha WHERE id_usuario = ?', [$u['id']]);
            Database::executar('DELETE FROM tentativa_login WHERE chave LIKE ?', [$u['email'] . '|%']);
        });
        Registro::log($u['id'], 'definiu', 'senha');
        return ['email' => $u['email']];
    }

    public function foto(Pedido $p, int $id): array
    {
        $f = Database::linha('SELECT tipo, dados FROM laboratorio_foto WHERE id_laboratorio = ?', [$id])
            ?? throw new Erro(404, 'Sala sem foto.');
        return ['_imagem' => base64_decode($f['dados']), '_tipo' => $f['tipo']];
    }

    /** "Onde é minha aula": só o que precisa estar na porta da sala. */
    public function aulas(Pedido $p): array
    {
        $data = Pedido::data($p->query('data', date('Y-m-d')));
        return [
            'data' => $data,
            'hoje' => date('Y-m-d'),
            'agora' => date('H:i'),
            'periodos' => Database::linhas('SELECT id, codigo, inicio, fim FROM periodo WHERE ativo = 1 ORDER BY inicio'),
            'andares' => Database::linhas('SELECT * FROM andar ORDER BY ordem, nome'),
            'salas' => Database::linhas('SELECT nome, id_andar FROM laboratorio WHERE ativo = 1 ORDER BY nome'),
            'cursos' => array_column(Database::linhas('SELECT nome FROM curso WHERE ativo = 1 ORDER BY nome'), 'nome'),
            'aulas' => Database::linhas(
                "SELECT r.id_periodo, l.nome AS laboratorio, a.id AS id_andar, a.nome AS andar, u.nome AS professor,
                        d.nome AS disciplina, c.nome AS curso, r.observacao
                 FROM reserva r
                 JOIN laboratorio l ON l.id = r.id_laboratorio
                 JOIN andar a ON a.id = l.id_andar
                 JOIN usuario u ON u.id = r.id_usuario
                 LEFT JOIN disciplina d ON d.id = r.id_disciplina
                 LEFT JOIN curso c ON c.id = d.id_curso
                 WHERE r.data = ? AND r.status = 'aprovada'
                 ORDER BY r.id_periodo, a.ordem, l.nome",
                [$data]
            ),
        ];
    }
}
