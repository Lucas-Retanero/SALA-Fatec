<?php
// Uso: php app/importar_salas.php caminho/salas.json
require __DIR__ . '/bootstrap.php';

if (PHP_SAPI !== 'cli' || !is_file($argv[1] ?? '')) {
    fwrite(STDERR, "Uso: php app/importar_salas.php caminho/salas.json\n");
    exit(1);
}
$salas = json_decode(file_get_contents($argv[1]), true);
if (!is_array($salas)) {
    fwrite(STDERR, "O arquivo não é um JSON de salas.\n");
    exit(1);
}
$r = App\Database\ImportadorSalas::importar($salas, dirname($argv[1]));
echo "{$r['criadas']} salas criadas, {$r['ignoradas']} já existiam ou estavam sem nome, {$r['fotos']} fotos guardadas.\n";
