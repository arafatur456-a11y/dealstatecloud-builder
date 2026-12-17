# The platform on a Hostinger VPS

The production home of the platform (decision 1 in `docs/ARCHITECTURE.md`): an Ubuntu 24.04 VPS with Node.js,
MariaDB, nginx in front, systemd keeping the app up and cron running the scheduled job. Testing happens on Vercel
first (`apps/platform/README.md`); this is the move once the project is verified.

The files here, checked in CI or by hand on Ubuntu 24.04 (nginx 1.24, systemd 255):

| File | Goes to | What it does |
| --- | --- | --- |
| `dsb-platform.service` | `/etc/systemd/system/` | Runs `next start` as user `dsb` on 127.0.0.1:3000 with a hardened sandbox |
| `nginx-platform.conf` | `/etc/nginx/sites-available/dsb-platform` | HTTPS, HSTS, uploads up to 5 MB, sign-in throttling, the job closed to the internet |
| `dsb-proxy.conf` | `/etc/nginx/snippets/` | Proxy settings; sets `X-Real-IP`, which the app's rate limits rely on |
| `dsb-platform.cron` | `/etc/cron.d/dsb-platform` | The scheduled job every 10 minutes, a database backup every night |
| `backup.sh` | stays here | `mariadb-dump` to `/var/backups/dsb`, 14 kept |
| `platform.env.example` | `/etc/dsb/platform.env` | The app's settings |

## 1. The machine

```bash
sudo apt update && sudo apt install -y nginx mariadb-server certbot python3-certbot-nginx git curl
```

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo bash - && sudo apt install -y nodejs
```

```bash
sudo useradd --system --create-home --home-dir /srv/dsb --shell /usr/sbin/nologin dsb
```

Allow only SSH, HTTP and HTTPS in Hostinger's VPS firewall (or `ufw allow OpenSSH && ufw allow 'Nginx Full' && ufw enable`).
The platform makes outgoing FTP (21, 990 and passive ports), SFTP (22) and HTTPS connections when it publishes:
leave outgoing traffic open.

## 2. Database

```bash
sudo mariadb -e "CREATE DATABASE dsb CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; CREATE USER 'dsb'@'127.0.0.1' IDENTIFIED BY 'a-long-random-password'; GRANT ALL ON dsb.* TO 'dsb'@'127.0.0.1';"
```

## 3. The code

```bash
sudo -u dsb git clone https://github.com/<owner>/dealstatecloud-builder.git /srv/dsb/app
cd /srv/dsb/app && sudo -u dsb npm ci
```

## 4. Settings

```bash
sudo install -d -m 750 -o root -g dsb /etc/dsb
sudo install -m 640 -o root -g dsb /srv/dsb/app/deploy/hostinger-vps/platform.env.example /etc/dsb/platform.env
```

Fill in `/etc/dsb/platform.env`. Make the encryption key
and the cron secret with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

```bash
node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"
```

**Keep a copy of `DSB_ENCRYPTION_KEY` outside the server** (a password manager). Without it the backups cannot
give back any site's ERP key or publishing password; with it next to the backups, anyone holding them can.

## 5. Database tables and build

```bash
cd /srv/dsb/app
sudo -u dsb sh -c 'set -a; . /etc/dsb/platform.env; npm run db:migrate -w @dsb/platform && npm run build -w @dsb/platform'
sudo -u dsb mkdir -p /srv/dsb/app/apps/platform/.next/cache
```

## 6. Service, web server, certificate, schedule

```bash
sudo cp /srv/dsb/app/deploy/hostinger-vps/dsb-platform.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now dsb-platform
```

```bash
sudo cp /srv/dsb/app/deploy/hostinger-vps/dsb-proxy.conf /etc/nginx/snippets/
sudo cp /srv/dsb/app/deploy/hostinger-vps/nginx-platform.conf /etc/nginx/sites-available/dsb-platform
```

Replace `builder.example.com` in `/etc/nginx/sites-available/dsb-platform` with the platform's address, then get
the certificate (point the address's DNS A record at the VPS first):

```bash
sudo mkdir -p /var/www/letsencrypt && sudo certbot certonly --webroot -w /var/www/letsencrypt -d builder.example.com
```

Until the certificate exists, nginx refuses the HTTPS block: run certbot with nginx serving the default site, then:

```bash
sudo ln -s /etc/nginx/sites-available/dsb-platform /etc/nginx/sites-enabled/ && sudo nginx -t && sudo systemctl reload nginx
```

```bash
sudo cp /srv/dsb/app/deploy/hostinger-vps/dsb-platform.cron /etc/cron.d/dsb-platform
```

## 7. Check

```bash
systemctl status dsb-platform --no-pager
curl -sI https://builder.example.com/sign-in | grep -iE '^HTTP|strict-transport|content-security'
curl -s -o /dev/null -w '%{http_code}\n' https://builder.example.com/api/cron/erp-sync
```

The last one must answer 404: the job runs only from this machine's cron. Then go through the "Platform on the
VPS" part of `docs/RELEASE-CHECKLIST.md`.

## Updating

```bash
cd /srv/dsb/app && sudo -u dsb git pull && sudo -u dsb npm ci
sudo -u dsb sh -c 'set -a; . /etc/dsb/platform.env; npm run db:migrate -w @dsb/platform && npm run build -w @dsb/platform'
sudo systemctl restart dsb-platform
```

Migrations only add; take a backup first anyway (`sudo /srv/dsb/app/deploy/hostinger-vps/backup.sh`).

## Restoring

```bash
gunzip -c /var/backups/dsb/dsb-YYYYMMDD-HHMM.sql.gz | sudo mariadb dsb
```

The restored database needs the same `DSB_ENCRYPTION_KEY` it was written with.
