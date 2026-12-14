<?php
// Faz o papel do Resend nos testes: anota cada e-mail recebido, um por linha.
file_put_contents(getenv('FATEC_EMAIL_CAIXA'), str_replace(["\r", "\n"], '', file_get_contents('php://input')) . "\n", FILE_APPEND);
header('Content-Type: application/json');
echo '{"id":"teste"}';
