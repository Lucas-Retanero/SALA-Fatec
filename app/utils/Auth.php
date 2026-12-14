<?php
namespace App\utils;

use App\Database\Database;
use App\Http\Erro;
use App\Services\Regras;
use Firebase\JWT\JWT;
use Firebase\JWT\Key;

class Auth
{
    private const VALIDADE = 8 * 3600;

    public static function token(array $usuario): string
    {
        return JWT::encode([
            'sub' => (string) $usuario['id'],
            'v' => self::versao($usuario['senha']),
            'iat' => time(),
            'exp' => time() + self::VALIDADE,
        ], self::segredo(), 'HS256');
    }

    /** Usuário do token, sempre relido do banco (perfil e situação atuais). */
    public static function exigir(string $acesso, string $caminho): array
    {
        $cabecalho = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
        if (!preg_match('/^Bearer\s+(\S+)$/', $cabecalho, $m)) {
            throw new Erro(401, 'Entre para continuar.');
        }
        try {
            $token = JWT::decode($m[1], new Key(self::segredo(), 'HS256'));
        } catch (\Exception) {
            throw new Erro(401, 'Sua sessão expirou. Entre novamente.');
        }
        $u = Database::linha('SELECT * FROM usuario WHERE id = ? AND ativo = 1', [(int) $token->sub]);
        if (!$u || !hash_equals(self::versao($u['senha']), (string) ($token->v ?? ''))) {
            throw new Erro(401, 'Sua sessão expirou. Entre novamente.');
        }
        if ($u['trocar_senha'] && !in_array($caminho, ['/me', '/me/senha'], true)) {
            throw new Erro(403, 'Troque a senha temporária para continuar.', ['trocar_senha' => true]);
        }
        // Em manutenção, quem não é da coordenação consulta, mas não mexe em reservas.
        if (str_starts_with($caminho, '/reservas') && ($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET' && !self::ehAdmin($u)) {
            $aviso = Regras::todas()['manutencao_sistema'];
            if ($aviso !== '') {
                throw new Erro(503, "Sistema em manutenção: $aviso");
            }
        }
        $permitido = match ($acesso) {
            'logado' => true,
            'admin' => self::ehAdmin($u),
            'master' => $u['perfil'] === 'AdminMaster',
        };
        if (!$permitido) {
            throw new Erro(403, 'Seu perfil não permite essa ação.');
        }
        return $u;
    }

    public static function ehAdmin(array $usuario): bool
    {
        return in_array($usuario['perfil'], ['Admin', 'AdminMaster'], true);
    }

    public static function senhaTemporaria(): string
    {
        $letras = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
        $senha = '';
        for ($i = 0; $i < 8; $i++) {
            $senha .= $letras[random_int(0, strlen($letras) - 1)];
        }
        return $senha . '-' . random_int(100, 999);
    }

    public static function validarSenha(string $senha): void
    {
        // Os mesmos critérios aparecem na tela (front/js/ui/senha.js). 72 bytes é o limite do bcrypt.
        foreach (['/^.{8,}$/su', '/\p{Lu}/u', '/\p{Ll}/u', '/\d/', '/[^\p{L}\p{N}\s]/u'] as $criterio) {
            if (strlen($senha) > 72 || !preg_match($criterio, $senha)) {
                throw new Erro(422, 'A senha precisa ter pelo menos 8 caracteres, com letra maiúscula, minúscula, número e caractere especial.');
            }
        }
    }

    private static function versao(string $hash): string
    {
        return substr(hash('sha256', $hash), 0, 16);
    }

    private static function segredo(): string
    {
        $definido = Database::config()['jwt_secret'];
        if ($definido) {
            return $definido;
        }
        $arquivo = __DIR__ . '/../storage/jwt.key';
        if (!is_file($arquivo)) {
            file_put_contents($arquivo, bin2hex(random_bytes(32)), LOCK_EX);
        }
        return trim(file_get_contents($arquivo));
    }
}
