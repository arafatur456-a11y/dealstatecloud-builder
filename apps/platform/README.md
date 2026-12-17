# @dsb/platform

The DealState Cloud platform (Next.js): sign-up and sign-in, the onboarding wizard (category → design → brand →
contact), the dashboard and a private preview of each site in English and Arabic. The visual builder (M6) and
publishing (M7) come next.

## Environment

| Variable             | What it is                                                                                     |
| -------------------- | ---------------------------------------------------------------------------------------------- |
| `DATABASE_URL`       | `mysql://user:password@host:3306/database`. MySQL 8 or MariaDB 10.6+ (Hostinger uses MariaDB). |
| `DSB_ENCRYPTION_KEY` | 32 random bytes in base64. Encrypts each site's ERP key in the database. Never change it once sites exist. |

Locally, copy `.env.example` to `.env.local` and fill it in. Make a key with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Each site's ERP key is made on the server, stored only encrypted, and never sent to the browser.

## Local database

With MariaDB or MySQL installed:

```bash
sudo mariadb -e "CREATE DATABASE dsb_dev; CREATE DATABASE dsb_test; CREATE USER 'dsb'@'localhost' IDENTIFIED BY 'dsb'; GRANT ALL ON dsb_dev.* TO 'dsb'@'localhost'; GRANT ALL ON dsb_test.* TO 'dsb'@'localhost';"
```

```bash
npm run db:migrate -w @dsb/platform
```

Migrations are plain SQL files in `migrations/`, applied in order and recorded in `schema_migrations`. Then, from
the repository root:

```bash
npm run platform
```

## Deploying to Vercel (testing)

1. Import the repository in Vercel and set **Root Directory** to `apps/platform` (framework: Next.js).
2. Add `DATABASE_URL` and `DSB_ENCRYPTION_KEY` as environment variables. The database must be reachable from the
   internet, for example Hostinger's remote MySQL with remote access allowed.
3. Run the migrations against that database once, from any machine: `DATABASE_URL=… npm run db:migrate -w @dsb/platform`.

On Hostinger later, the same app runs as a Node.js app with the same two variables.

## Preview

`/preview/<site-id>/` renders the site from the database on each change and serves it under that path, for its
owner only. Forms on a preview answer with success but send nothing to the ERP.
