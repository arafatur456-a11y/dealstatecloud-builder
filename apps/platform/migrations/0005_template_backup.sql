-- The builder's design switcher: a site's pages as they were in each design it has had, to switch back to.
CREATE TABLE site_designs (
  site_id VARCHAR(24) NOT NULL,
  template_id VARCHAR(64) NOT NULL,
  config LONGTEXT NOT NULL,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (site_id, template_id),
  CONSTRAINT site_designs_site_fk FOREIGN KEY (site_id) REFERENCES sites (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
