<?php
/**
 * Prepara o banco. Uso:
 *   php app/instalar.php seu@email.com        cria o banco e o administrador principal
 *   php app/instalar.php --demo               banco com dados fictícios para experimentar
 *   php app/instalar.php --atualizar          ajusta um banco que já existe
 */
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
require __DIR__ . '/bootstrap.php';

use App\Database\Database;
use App\Database\Demo;
use App\Database\Instalador;
use App\utils\Auth;

if (in_array('--demo', $argv, true)) {
    Demo::instalar();
    exit;
}

if (in_array('--atualizar', $argv, true)) {
    echo Instalador::atualizar()
        ? 'Banco atualizado (' . Database::driver() . ").\n"
        : 'Nenhum banco encontrado (' . Database::driver() . "): nada foi alterado.\n";
    exit;
}

$email = $argv[1] ?? '';
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    fwrite(STDERR, "Informe o e-mail do administrador:  php app/instalar.php seu@email.com\n");
    exit(1);
}
$senha = Auth::senhaTemporaria();
$criou = Instalador::instalar($email, $senha);
echo 'Banco pronto (' . Database::driver() . ").\n";
echo $criou
    ? "Administrador: $email\nSenha temporária (anote, não aparece de novo): $senha\n"
    : "Já havia usuários, nenhum foi criado.\n";
