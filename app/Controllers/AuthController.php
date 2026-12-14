<?php
namespace App\Controllers;

use App\Database\Database;
use App\Http\Erro;
use App\Http\Pedido;
use App\Services\Registro;
use App\utils\Auth;

class AuthController
{
    private const MAX_TENTATIVAS = 5;
    private const JANELA = 900; // 15 minutos

    public function login(Pedido $p): array
    {
        $email = strtolower($p->texto('email', 120, rotulo: 'e-mail'));
        $senha = (string) $p->campo('senha', '');
        $chave = mb_substr($email, 0, 140) . '|' . ($_SERVER['REMOTE_ADDR'] ?? '');

        Database::executar('DELETE FROM tentativa_login WHERE quando < ?', [time() - self::JANELA]);
        if (Database::valor('SELECT COUNT(*) FROM tentativa_login WHERE chave = ?', [$chave]) >= self::MAX_TENTATIVAS) {
            throw new Erro(429, 'Muitas tentativas. Aguarde alguns minutos.');
        }

        $u = Database::linha('SELECT * FROM usuario WHERE email = ? AND ativo = 1', [$email]);
        if (!$u || !password_verify($senha, $u['senha'])) {
            Database::executar('INSERT INTO tentativa_login (chave, quando) VALUES (?, ?)', [$chave, time()]);
            throw new Erro(401, 'E-mail ou senha incorretos.');
        }
        Database::executar('DELETE FROM tentativa_login WHERE chave = ?', [$chave]);
        Database::atualizar('usuario', $u['id'], ['ultimo_acesso' => date('Y-m-d H:i:s')]);
        return ['token' => Auth::token($u), 'usuario' => self::publico($u)];
    }

    public function eu(Pedido $p): array
    {
        return self::publico($p->usuario);
    }

    /** A própria pessoa mantém o nome que aparece nas reservas e o ramal. */
    public function atualizarDados(Pedido $p): array
    {
        Database::atualizar('usuario', $p->usuario['id'], [
            'nome' => $p->texto('nome', 80),
            'ramal' => $p->texto('ramal', 20, false),
        ]);
        Registro::log($p->usuario['id'], 'editou', 'próprios dados');
        return self::publico(Database::linha('SELECT * FROM usuario WHERE id = ?', [$p->usuario['id']]));
    }

    public function trocarSenha(Pedido $p): array
    {
        $u = $p->usuario;
        if (!password_verify((string) $p->campo('atual', ''), $u['senha'])) {
            throw new Erro(422, 'A senha atual não confere.');
        }
        $nova = (string) $p->campo('nova', '');
        Auth::validarSenha($nova);
        if (password_verify($nova, $u['senha'])) {
            throw new Erro(422, 'A nova senha precisa ser diferente da atual.');
        }
        $u['senha'] = password_hash($nova, PASSWORD_DEFAULT);
        $u['trocar_senha'] = 0;
        Database::atualizar('usuario', $u['id'], ['senha' => $u['senha'], 'trocar_senha' => 0]);
        Database::executar('DELETE FROM link_senha WHERE id_usuario = ?', [$u['id']]);
        Registro::log($u['id'], 'trocou', 'senha');
        return ['token' => Auth::token($u), 'usuario' => self::publico($u)];
    }

    /** O usuário como pode sair da API (sem o hash). */
    public static function publico(array $u): array
    {
        return [
            'id' => $u['id'],
            'nome' => $u['nome'],
            'email' => $u['email'],
            'ramal' => $u['ramal'],
            'ultimo_acesso' => $u['ultimo_acesso'],
            'perfil' => $u['perfil'],
            'ativo' => (bool) $u['ativo'],
            'trocar_senha' => (bool) $u['trocar_senha'],
            'disciplinas' => Database::linhas(
                'SELECT d.id, d.nome, d.id_curso, d.semestre, c.nome AS curso FROM usuario_disciplina ud
                 JOIN disciplina d ON d.id = ud.id_disciplina JOIN curso c ON c.id = d.id_curso
                 WHERE ud.id_usuario = ? AND d.ativo = 1 ORDER BY c.nome, d.nome',
                [$u['id']]
            ),
        ];
    }
}
