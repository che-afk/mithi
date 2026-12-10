FROM node:22-bookworm-slim AS marketplace-build
WORKDIR /build
COPY marketplace/package.json marketplace/package-lock.json ./
RUN npm ci
COPY marketplace/ ./
RUN VITE_MITHI_HOSTED=1 npm run build

FROM php:8.3-apache-bookworm
RUN apt-get update \
    && apt-get install -y --no-install-recommends libonig-dev \
    && docker-php-ext-install pdo_mysql mbstring \
    && a2enmod rewrite \
    && sed -i 's/^Listen 80$/Listen 10000/' /etc/apache2/ports.conf \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /var/www/mithi
COPY back-end/ back-end/
COPY database/ database/
COPY front-end/ front-end/
COPY marketplace/backend-php/ marketplace/backend-php/
COPY --from=marketplace-build /build/dist/ marketplace/dist/
COPY deploy/router.php marketplace/dist/.mithi-router.php
COPY deploy/apache.conf /etc/apache2/sites-available/000-default.conf
COPY deploy/php.ini /usr/local/etc/php/conf.d/mithi.ini
RUN chown -R www-data:www-data marketplace/backend-php/images

EXPOSE 10000
