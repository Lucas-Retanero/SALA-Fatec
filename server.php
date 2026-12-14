<?php
/**
 * Servidor de desenvolvimento: um só endereço para o site e para a API.
 *
 *   php -S localhost:8000 -t front server.php
 */
$caminho = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);

if (str_starts_with($caminho, '/api/')) {
    require __DIR__ . '/app/index.php';
    return true;
}

return false; // o PHP entrega o arquivo de front/
