#!/bin/sh
# Espera o banco, cria o que faltar e só então liga o servidor.
set -e
cd /var/www/sala

tentativas=0
until php -r 'new PDO("mysql:host=".getenv("FATEC_DB_HOST").";port=3306", getenv("FATEC_DB_USER"), getenv("FATEC_DB_PASSWORD"));' 2>/dev/null; do
    tentativas=$((tentativas + 1))
    [ "$tentativas" -ge 60 ] && { echo "Banco não respondeu." >&2; exit 1; }
    sleep 2
done

php app/instalar.php --atualizar
# Na primeira subida, cria o administrador e mostra a senha temporária no log.
php app/instalar.php "${ADMIN_EMAIL:?Defina ADMIN_EMAIL no arquivo .env}"
chown -R www-data:www-data app/storage

exec "$@"
