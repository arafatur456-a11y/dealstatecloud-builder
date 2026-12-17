-- The builder saves with optimistic locking: each save names the revision it started from.
ALTER TABLE sites ADD COLUMN revision INT UNSIGNED NOT NULL DEFAULT 0 AFTER status;
