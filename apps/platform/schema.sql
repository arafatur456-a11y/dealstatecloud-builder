-- DealState platform: the whole database schema in one script, safe to run again (CREATE TABLE IF NOT EXISTS).
-- For a fresh database where `npm run db:migrate` cannot be run: paste it into TiDB Cloud's SQL Editor, phpMyAdmin
-- (Hostinger) or the mysql client, with the target database selected (e.g. USE test;).
-- MySQL 8, MariaDB 10.4+ and TiDB. It equals migrations/0001-0004 applied in order (test/schema-sql.test.ts) and
-- records them in schema_migrations, so later migrations apply on top of it as usual.

CREATE TABLE IF NOT EXISTS schema_migrations (
  name VARCHAR(191) NOT NULL PRIMARY KEY,
  applied_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(254) NOT NULL,
  name VARCHAR(120) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  lang CHAR(2) NOT NULL DEFAULT 'ar',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sessions (
  id CHAR(64) NOT NULL PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  expires_at DATETIME(3) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  ip VARCHAR(64) NOT NULL DEFAULT '',
  user_agent VARCHAR(255) NOT NULL DEFAULT '',
  KEY sessions_user (user_id),
  KEY sessions_expires (expires_at),
  CONSTRAINT sessions_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sites (
  id VARCHAR(24) NOT NULL PRIMARY KEY,
  owner_id BIGINT UNSIGNED NOT NULL,
  erp_site_id VARCHAR(32) NOT NULL,
  name VARCHAR(120) NOT NULL,
  category VARCHAR(16) NOT NULL,
  template_id VARCHAR(64) NOT NULL,
  config LONGTEXT NOT NULL,
  content LONGTEXT NOT NULL,
  site_uid CHAR(36) NOT NULL,
  secret_enc VARCHAR(255) NOT NULL,
  domain VARCHAR(200) NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'draft',
  revision INT UNSIGNED NOT NULL DEFAULT 0,
  erp_state VARCHAR(16) NULL,
  erp_synced_at DATETIME(3) NULL,
  erp_error VARCHAR(255) NULL,
  published_at DATETIME(3) NULL,
  published_revision INT UNSIGNED NULL,
  `connection` VARCHAR(16) NULL,
  connected_at DATETIME(3) NULL,
  health_checked_at DATETIME(3) NULL,
  health TEXT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY sites_erp_site_id (erp_site_id),
  UNIQUE KEY sites_site_uid (site_uid),
  KEY sites_owner (owner_id),
  KEY sites_owner_updated (owner_id, updated_at),
  CONSTRAINT sites_owner_fk FOREIGN KEY (owner_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS site_media (
  site_id VARCHAR(24) NOT NULL,
  path VARCHAR(255) NOT NULL,
  mime VARCHAR(100) NOT NULL,
  bytes MEDIUMBLOB NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (site_id, path),
  CONSTRAINT site_media_site_fk FOREIGN KEY (site_id) REFERENCES sites (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Fixed-window request counters (lib/rate-limit.ts): one row per key, updated with INSERT … ON DUPLICATE KEY UPDATE.
CREATE TABLE IF NOT EXISTS rate_limits (
  k VARCHAR(191) NOT NULL PRIMARY KEY,
  window_start DATETIME(3) NOT NULL,
  hits INT UNSIGNED NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS erp_outbox (
  site_id VARCHAR(24) NOT NULL,
  kind VARCHAR(16) NOT NULL,
  erp_id INT UNSIGNED NOT NULL,
  action VARCHAR(8) NOT NULL,
  record LONGTEXT NULL,
  seq INT UNSIGNED NOT NULL DEFAULT 1,
  attempts INT UNSIGNED NOT NULL DEFAULT 0,
  next_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  last_status SMALLINT NULL,
  last_error VARCHAR(255) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (site_id, kind, erp_id),
  KEY erp_outbox_due (next_at),
  CONSTRAINT erp_outbox_site_fk FOREIGN KEY (site_id) REFERENCES sites (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS site_deploy (
  site_id VARCHAR(24) NOT NULL PRIMARY KEY,
  method VARCHAR(8) NOT NULL,
  settings TEXT NOT NULL,
  secret_enc TEXT NULL,
  target VARCHAR(64) NOT NULL,
  manifest LONGTEXT NULL,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CONSTRAINT site_deploy_site_fk FOREIGN KEY (site_id) REFERENCES sites (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS publish_jobs (
  id VARCHAR(24) NOT NULL PRIMARY KEY,
  site_id VARCHAR(24) NOT NULL,
  method VARCHAR(8) NOT NULL,
  status VARCHAR(12) NOT NULL,
  step VARCHAR(12) NOT NULL,
  full_upload TINYINT(1) NOT NULL DEFAULT 0,
  new_secret_enc VARCHAR(255) NULL,
  done INT UNSIGNED NOT NULL DEFAULT 0,
  total INT UNSIGNED NOT NULL DEFAULT 0,
  uploaded INT UNSIGNED NOT NULL DEFAULT 0,
  removed INT UNSIGNED NOT NULL DEFAULT 0,
  error_code VARCHAR(32) NULL,
  error VARCHAR(500) NULL,
  revision INT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  heartbeat_at DATETIME(3) NULL,
  finished_at DATETIME(3) NULL,
  KEY publish_jobs_site (site_id, created_at),
  CONSTRAINT publish_jobs_site_fk FOREIGN KEY (site_id) REFERENCES sites (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS site_designs (
  site_id VARCHAR(24) NOT NULL,
  template_id VARCHAR(64) NOT NULL,
  config LONGTEXT NOT NULL,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (site_id, template_id),
  CONSTRAINT site_designs_site_fk FOREIGN KEY (site_id) REFERENCES sites (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS site_leads (
  id VARCHAR(24) NOT NULL PRIMARY KEY,
  site_id VARCHAR(24) NOT NULL,
  -- The published site's own number for it (a repeated delivery changes nothing); its own id when added by hand.
  source_key VARCHAR(48) NOT NULL,
  source VARCHAR(12) NOT NULL,
  form VARCHAR(80) NOT NULL DEFAULT '',
  purpose VARCHAR(32) NOT NULL DEFAULT 'contact',
  name VARCHAR(160) NOT NULL,
  phone VARCHAR(32) NOT NULL DEFAULT '',
  email VARCHAR(254) NOT NULL DEFAULT '',
  message TEXT NULL,
  details LONGTEXT NOT NULL,
  property_id INT UNSIGNED NULL,
  agent VARCHAR(80) NOT NULL DEFAULT '',
  lang CHAR(2) NOT NULL DEFAULT 'ar',
  page VARCHAR(400) NOT NULL DEFAULT '',
  status VARCHAR(12) NOT NULL DEFAULT 'new',
  note TEXT NULL,
  received_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY site_leads_source (site_id, source_key),
  KEY site_leads_received (site_id, received_at),
  CONSTRAINT site_leads_site_fk FOREIGN KEY (site_id) REFERENCES sites (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Counts only: nothing about the visitor is kept.
CREATE TABLE IF NOT EXISTS site_views (
  site_id VARCHAR(24) NOT NULL,
  day DATE NOT NULL,
  path VARCHAR(190) NOT NULL,
  views INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (site_id, day, path),
  CONSTRAINT site_views_site_fk FOREIGN KEY (site_id) REFERENCES sites (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS site_packages (
  id VARCHAR(24) NOT NULL PRIMARY KEY,
  site_id VARCHAR(24) NOT NULL,
  name_en VARCHAR(120) NOT NULL DEFAULT '',
  name_ar VARCHAR(120) NOT NULL DEFAULT '',
  about_en VARCHAR(500) NOT NULL DEFAULT '',
  about_ar VARCHAR(500) NOT NULL DEFAULT '',
  price_sar DECIMAL(12,2) NOT NULL DEFAULT 0,
  period VARCHAR(12) NOT NULL DEFAULT 'monthly',
  listings INT UNSIGNED NULL,
  featured INT UNSIGNED NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY site_packages_site (site_id, created_at),
  CONSTRAINT site_packages_site_fk FOREIGN KEY (site_id) REFERENCES sites (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS site_invoices (
  id VARCHAR(24) NOT NULL PRIMARY KEY,
  site_id VARCHAR(24) NOT NULL,
  number VARCHAR(32) NOT NULL,
  customer VARCHAR(160) NOT NULL,
  email VARCHAR(254) NOT NULL DEFAULT '',
  phone VARCHAR(32) NOT NULL DEFAULT '',
  package_id VARCHAR(24) NULL,
  description VARCHAR(500) NOT NULL DEFAULT '',
  amount_sar DECIMAL(12,2) NOT NULL,
  vat_percent DECIMAL(5,2) NOT NULL DEFAULT 15,
  status VARCHAR(12) NOT NULL DEFAULT 'draft',
  issued_on DATE NOT NULL,
  due_on DATE NULL,
  paid_on DATE NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY site_invoices_number (site_id, number),
  KEY site_invoices_issued (site_id, issued_on),
  CONSTRAINT site_invoices_site_fk FOREIGN KEY (site_id) REFERENCES sites (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS site_webhooks (
  id VARCHAR(24) NOT NULL PRIMARY KEY,
  site_id VARCHAR(24) NOT NULL,
  url VARCHAR(500) NOT NULL,
  events VARCHAR(255) NOT NULL,
  secret_enc VARCHAR(255) NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  last_status INT NULL,
  last_error VARCHAR(255) NULL,
  last_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY site_webhooks_site (site_id),
  CONSTRAINT site_webhooks_site_fk FOREIGN KEY (site_id) REFERENCES sites (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO schema_migrations (name) VALUES
  ('0001_init.sql'),
  ('0002_builder.sql'),
  ('0003_erp_sync.sql'),
  ('0004_publish.sql'),
  ('0005_template_backup.sql'),
  ('0006_dashboard.sql');
