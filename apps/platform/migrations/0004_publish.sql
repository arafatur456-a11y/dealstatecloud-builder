-- Publishing: where each site goes (FTP, SFTP, Vercel or a ZIP), the deploy jobs, and the published site's
-- connection to the ERP as its bridge reports it.
CREATE TABLE site_deploy (
  site_id VARCHAR(24) NOT NULL PRIMARY KEY,
  method VARCHAR(8) NOT NULL,
  -- JSON without secrets: host, port, user, folder, TLS mode, Vercel project, pinned SSH host key.
  settings TEXT NOT NULL,
  -- AES-256-GCM (lib/crypto.ts) of a JSON object: password, private key and passphrase, or Vercel token.
  secret_enc TEXT NULL,
  -- Where the files went; when it changes, the next deploy uploads every file again.
  target VARCHAR(64) NOT NULL,
  -- Path → sha256 of every file on the server after the last upload (incremental deploys).
  manifest LONGTEXT NULL,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CONSTRAINT site_deploy_site_fk FOREIGN KEY (site_id) REFERENCES sites (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE publish_jobs (
  id VARCHAR(24) NOT NULL PRIMARY KEY,
  site_id VARCHAR(24) NOT NULL,
  method VARCHAR(8) NOT NULL,
  -- queued, running, paused (time ran out; the next run goes on), done, failed
  status VARCHAR(12) NOT NULL,
  step VARCHAR(12) NOT NULL,
  full_upload TINYINT(1) NOT NULL DEFAULT 0,
  -- A new ERP key for this publish (rotation), moved to sites.secret_enc once the ERP has it.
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

-- One column per statement: TiDB refuses AFTER a column added in the same ALTER, and a column that is
-- already there (an earlier, interrupted run) is skipped on its own.
ALTER TABLE sites ADD COLUMN published_at DATETIME(3) NULL AFTER erp_error;
ALTER TABLE sites ADD COLUMN published_revision INT UNSIGNED NULL AFTER published_at;
ALTER TABLE sites ADD COLUMN connection VARCHAR(16) NULL AFTER published_revision;
ALTER TABLE sites ADD COLUMN connected_at DATETIME(3) NULL AFTER connection;
ALTER TABLE sites ADD COLUMN health_checked_at DATETIME(3) NULL AFTER connected_at;
ALTER TABLE sites ADD COLUMN health TEXT NULL AFTER health_checked_at;
