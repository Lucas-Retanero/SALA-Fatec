<?php
/**
 * Configuração padrão. Não coloque senhas aqui: use config.local.php (fora do git)
 * ou as variáveis de ambiente FATEC_*.
 */
$config = [
    'database' => [
        'driver' => 'mysql',
        'mysql' => ['host' => 'localhost', 'port' => '3306', 'db_name' => 'fatec_sala', 'username' => 'root', 'password' => ''],
        'sqlite' => ['path' => __DIR__ . '/../storage/fatec_sala.sqlite'],
    ],
    'jwt_secret' => null, // gerado em app/storage/jwt.key quando ficar vazio
    // Envio de e-mail pelo Resend. Sem chave e remetente, o sistema mostra senhas temporárias na tela.
    'email' => [
        'chave' => '',
        'remetente' => '',
        'site' => 'http://localhost:8000', // endereço usado nos links; nunca vem do pedido
        'api' => 'https://api.resend.com/emails',
    ],
];

foreach (['config.local.php', 'email.local.php'] as $local) {
    if (is_file(__DIR__ . "/$local")) {
        $config = array_replace_recursive($config, require __DIR__ . "/$local");
    }
}

$ambiente = [
    'FATEC_DB_DRIVER' => ['database', 'driver'],
    'FATEC_DB_HOST' => ['database', 'mysql', 'host'],
    'FATEC_DB_NAME' => ['database', 'mysql', 'db_name'],
    'FATEC_DB_USER' => ['database', 'mysql', 'username'],
    'FATEC_DB_PASSWORD' => ['database', 'mysql', 'password'],
    'FATEC_DB_SQLITE' => ['database', 'sqlite', 'path'],
    'FATEC_JWT_SECRET' => ['jwt_secret'],
    'RESEND_API_KEY' => ['email', 'chave'],
    'EMAIL_FROM' => ['email', 'remetente'],
    'APP_URL' => ['email', 'site'],
    'FATEC_EMAIL_API' => ['email', 'api'],
];
foreach ($ambiente as $variavel => $chaves) {
    $valor = getenv($variavel);
    if ($valor === false || $valor === '') {
        continue;
    }
    $alvo = &$config;
    foreach ($chaves as $chave) {
        $alvo = &$alvo[$chave];
    }
    $alvo = $valor;
    unset($alvo);
}

return $config;
