-- The site dashboard: enquiries, page views, packages, invoices and webhooks. Listings, their names and labels,
-- agencies, currencies and page addresses stay in the site's own config and content.
CREATE TABLE site_leads (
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
CREATE TABLE site_views (
  site_id VARCHAR(24) NOT NULL,
  day DATE NOT NULL,
  path VARCHAR(190) NOT NULL,
  views INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (site_id, day, path),
  CONSTRAINT site_views_site_fk FOREIGN KEY (site_id) REFERENCES sites (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE site_packages (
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

CREATE TABLE site_invoices (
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

CREATE TABLE site_webhooks (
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

-- "My sites" lists an owner's sites, newest first.
ALTER TABLE sites ADD INDEX sites_owner_updated (owner_id, updated_at);
