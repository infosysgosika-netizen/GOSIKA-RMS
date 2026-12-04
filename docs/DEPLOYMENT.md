# GOSIKA RMS — Production Deployment Guide

## Recommended Production Stack

- **OS:** Ubuntu 24.04 LTS
- **Web Server:** Nginx with TLS (Let's Encrypt / Certbot)
- **Runtime:** PHP 8.2+ FPM (`bcmath`, `ctype`, `curl`, `dom`, `fileinfo`, `mbstring`, `openssl`, `pdo_mysql`, `xml`, `zip`)
- **Database:** MySQL 8.0+ (InnoDB, `utf8mb4_unicode_ci`)
- **Cache / Queue / Sessions:** Redis
- **Real-Time WebSockets:** Laravel Reverb (`php artisan reverb:start`)
- **Process Manager:** Supervisor (Queue workers, Reverb, Scheduler)

---

## Environment Configuration (`.env`)

```dotenv
APP_NAME="GOSIKA RMS"
APP_ENV=production
APP_DEBUG=false
APP_URL=https://rms.gosika.com

DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=gosika_rms
DB_USERNAME=gosika_app
DB_PASSWORD=STRONG_SECRET_HERE

CACHE_STORE=redis
QUEUE_CONNECTION=redis
SESSION_DRIVER=redis
BROADCAST_CONNECTION=reverb

PAYMENT_WEBHOOK_SECRET=STRONG_HMAC_SECRET
```

SMTP can be configured in **Platform → Settings → Email**. Existing Laravel `MAIL_*` configuration (including values loaded from `.env`) pre-fills fields when no platform override is saved. Platform overrides are stored in the database; new SMTP passwords are encrypted with `APP_KEY` and never returned by the API. Use **Send test email** to verify delivery. Keep `APP_KEY` stable, use a verified sender address, and select SSL for providers using port `465` or TLS/STARTTLS for port `587`. After changing `.env` values on a server with cached configuration, rebuild the config cache and restart queue workers.

---

## Build & Release Steps

```bash
# 1. Install PHP & Node dependencies from the repository root
composer install --no-dev --optimize-autoloader
npm ci

# 2. Build frontend assets into public/build/
npm run build

# 3. Migrate & optimize Laravel
php artisan migrate --force
php artisan storage:link
php artisan config:cache
php artisan route:cache
php artisan view:cache
```

`public/build/manifest.json` and every asset it references must be deployed together. This repository commits the generated production build for Git-based/cPanel deployments; after frontend changes, run `npm run build` and commit the updated `public/build/` directory with the source changes. Do not deploy a new manifest without its referenced JavaScript and CSS files.

---

## Nginx Virtual Host Example

```nginx
server {
    listen 443 ssl http2;
    server_name rms.gosika.com;
    root /var/www/gosika-rms/backend/public;
    index index.php;

    ssl_certificate /etc/letsencrypt/live/rms.gosika.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/rms.gosika.com/privkey.pem;

    location / {
        try_files $uri $uri/ /index.php?$query_string;
    }

    location /app {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "Upgrade";
        proxy_set_header Host $host;
    }

    location ~ \.php$ {
        fastcgi_pass unix:/run/php/php8.3-fpm.sock;
        fastcgi_param SCRIPT_FILENAME $realpath_root$fastcgi_script_name;
        include fastcgi_params;
    }
}
```

---

## Background Workers & Backups

- **Queue Worker (Supervisor):** `php /var/www/gosika-rms/backend/artisan queue:work redis --sleep=3 --tries=3`
- **WebSocket Server (Supervisor):** `php /var/www/gosika-rms/backend/artisan reverb:start`
- **Scheduler (Cron):** `* * * * * cd /var/www/gosika-rms/backend && php artisan schedule:run >> /dev/null 2>&1`
- **Automated MySQL Backups (Daily 02:00):**
  ```bash
  0 2 * * * mysqldump --single-transaction --routines --triggers gosika_rms | gzip > /var/backups/gosika/gosika_$(date +\%F).sql.gz
  ```

Owner setup, order receipts, and subscription emails are queued, so keep the queue worker running and restart it after deployments with `php artisan queue:restart`. Password-reset emails are sent synchronously so they do not depend on a queue worker. Configure SMTP in the admin settings before relying on delivery. The scheduler sends subscription expiry emails daily at 09:00 in the application timezone. Platform administrators can set reminder days before expiry and edit branded email copy under **Platform → Settings**. New restaurant owners receive a one-time link to set their password and verify their email (valid for 60 minutes); completed-order receipts are sent only when the customer has provided a valid email address.
