FROM php:8.3-apache

RUN docker-php-ext-install pdo_mysql \
    && mv "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini"

COPY docker/apache.conf /etc/apache2/sites-available/000-default.conf
COPY app /var/www/sala/app
COPY front /var/www/sala/front
COPY docker/entrada.sh /usr/local/bin/entrada

RUN sed -i 's/\r$//' /usr/local/bin/entrada && chmod +x /usr/local/bin/entrada \
    && mkdir -p /var/www/sala/app/storage && chown www-data:www-data /var/www/sala/app/storage

ENTRYPOINT ["entrada"]
CMD ["apache2-foreground"]
