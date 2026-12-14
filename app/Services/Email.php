<?php
namespace App\Services;

use App\Database\Database;

/** Convites e redefinição de senha por e-mail, com um link de uso único. */
class Email
{
    private const CONVITE = 7 * 86400;
    private const REDEFINIR = 3600;

    public static function ativo(): bool
    {
        $c = Database::config()['email'];
        return getenv('FATEC_EMAIL') !== 'off' && $c['chave'] !== '' && $c['remetente'] !== '';
    }

    public static function convidar(int $id, string $nome, string $email): bool
    {
        return self::enviar($id, $nome, $email, self::CONVITE, 'Seu acesso ao Fatec SALA', self::mensagem('convite'));
    }

    public static function redefinir(int $id, string $nome, string $email): bool
    {
        return self::enviar($id, $nome, $email, self::REDEFINIR, 'Nova senha no Fatec SALA', self::mensagem('senha'));
    }

    /** Os textos de cada e-mail: título, explicação, botão, validade e rodapé. */
    public static function mensagem(string $tipo): array
    {
        $segredo = 'Não encaminhe este e-mail: quem tiver o link pode definir a senha da sua conta.';
        return $tipo === 'convite' ? [
            'Sua conta está pronta',
            'A coordenação criou o seu acesso ao Fatec SALA, o sistema de reserva de laboratórios. Crie a sua senha para começar.',
            'Criar minha senha',
            'O link é pessoal, vale por 7 dias e só funciona uma vez.',
            "$segredo Se o prazo passar, use \"Esqueceu a senha?\" na tela de login.",
        ] : [
            'Escolha uma nova senha',
            'Recebemos um pedido para trocar a senha da sua conta no Fatec SALA.',
            'Escolher nova senha',
            'O link é pessoal, vale por 1 hora e só funciona uma vez.',
            "$segredo Se você não pediu a troca, ignore esta mensagem e avise a coordenação.",
        ];
    }

    private static function enviar(int $id, string $nome, string $email, int $validade, string $assunto, array $mensagem): bool
    {
        if (!self::ativo()) {
            return false;
        }
        $codigo = bin2hex(random_bytes(32));
        Database::executar('DELETE FROM link_senha WHERE id_usuario = ?', [$id]);
        Database::executar('INSERT INTO link_senha (id_usuario, hash, criado, expira) VALUES (?, ?, ?, ?)',
            [$id, hash('sha256', $codigo), time(), time() + $validade]);

        $c = Database::config()['email'];
        $link = rtrim($c['site'], '/') . "/#/definir-senha?codigo=$codigo";
        [$titulo, $texto, $botao, $aviso, $rodape] = $mensagem;

        return self::postar($c, ['from' => $c['remetente'], 'to' => [$email], 'subject' => $assunto]
            + EmailModelo::montar($nome, $titulo, $texto, $botao, $link, $aviso, $rodape));
    }

    private static function postar(array $c, array $corpo): bool
    {
        for ($tentativa = 1; $tentativa <= 3; $tentativa++) {
            $pedido = curl_init($c['api']);
            curl_setopt_array($pedido, [
                CURLOPT_POST => true,
                CURLOPT_POSTFIELDS => json_encode($corpo, JSON_UNESCAPED_UNICODE),
                CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . $c['chave'], 'Content-Type: application/json'],
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_TIMEOUT => 10,
            ]);
            // No Windows o PHP nem sempre traz os certificados: usa os do sistema.
            if (PHP_OS_FAMILY === 'Windows' && defined('CURLSSLOPT_NATIVE_CA')) {
                curl_setopt($pedido, CURLOPT_SSL_OPTIONS, CURLSSLOPT_NATIVE_CA);
            }
            curl_exec($pedido);
            $status = curl_getinfo($pedido, CURLINFO_RESPONSE_CODE);
            if ($status >= 200 && $status < 300) {
                return true;
            }
            if ($status !== 429) {
                break;
            }
            sleep($tentativa);
        }
        error_log("Fatec SALA: e-mail não enviado (resposta $status " . curl_error($pedido) . ')');
        return false;
    }
}
