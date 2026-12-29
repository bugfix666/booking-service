FROM appscenter/larasuperdock:php8.4-dev

WORKDIR /www
COPY . .
COPY docker/Caddyfile.production /etc/caddy/Caddyfile.template
RUN mkdir -p storage/app/private storage/app/public storage/framework/cache/data storage/framework/sessions storage/framework/views storage/logs bootstrap/cache \
    && composer install --no-dev --no-interaction --prefer-dist --no-progress --optimize-autoloader \
    && chown -R www-data:www-data storage bootstrap/cache

EXPOSE 80
