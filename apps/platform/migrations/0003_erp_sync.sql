-- Listings and project units go to the ERP property store as signed property events. Every change waits in
-- erp_outbox (one row per record, the latest change wins) until the ERP has accepted it.
CREATE TABLE erp_outbox (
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

-- One column per statement: TiDB refuses AFTER a column added in the same ALTER, and a column that is
-- already there (an earlier, interrupted run) is skipped on its own.
ALTER TABLE sites ADD COLUMN erp_state VARCHAR(16) NULL AFTER revision;
ALTER TABLE sites ADD COLUMN erp_synced_at DATETIME(3) NULL AFTER erp_state;
ALTER TABLE sites ADD COLUMN erp_error VARCHAR(255) NULL AFTER erp_synced_at;
