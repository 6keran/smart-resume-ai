-- Apply in one transaction. Keep existing timestamps and restore history fields
-- that older PostgreSQL installs did not create.
ALTER TABLE job_searches
  ADD COLUMN IF NOT EXISTS visitor_id TEXT,
  ADD COLUMN IF NOT EXISTS searched_at TEXT;

UPDATE job_searches
SET searched_at = created_at
WHERE searched_at IS NULL;

ALTER TABLE job_searches ALTER COLUMN searched_at SET NOT NULL;
