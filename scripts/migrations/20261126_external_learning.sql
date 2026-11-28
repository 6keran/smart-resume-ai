-- Additive DDL, shared by SQLite and PostgreSQL. Requires the existing users table.
-- Apply the complete file in one transaction. No catalog, source or user rows are seeded.
CREATE TABLE IF NOT EXISTS learning_providers (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  canonical_domain TEXT NOT NULL,
  organization_role TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS learning_sources (
  id TEXT PRIMARY KEY NOT NULL,
  provider_id TEXT REFERENCES learning_providers(id),
  method TEXT NOT NULL,
  entry_url TEXT NOT NULL,
  policy_json TEXT NOT NULL,
  policy_version INTEGER NOT NULL CHECK (policy_version > 0),
  approval TEXT NOT NULL DEFAULT 'pending' CHECK (approval IN ('pending','approved','paused')),
  enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0,1)),
  expires_at TEXT,
  cursor_value TEXT,
  last_success_at TEXT,
  next_run_at TEXT,
  CHECK (enabled = 0 OR (approval = 'approved' AND provider_id IS NOT NULL AND expires_at IS NOT NULL)),
  UNIQUE (method, entry_url)
);

CREATE TABLE IF NOT EXISTS external_learning_items (
  id TEXT PRIMARY KEY NOT NULL,
  provider_id TEXT NOT NULL REFERENCES learning_providers(id),
  source_id TEXT NOT NULL REFERENCES learning_sources(id),
  verified_policy_version INTEGER NOT NULL CHECK (verified_policy_version > 0),
  issuer_id TEXT REFERENCES learning_providers(id),
  host_id TEXT REFERENCES learning_providers(id),
  provider_key TEXT,
  canonical_url TEXT NOT NULL,
  title TEXT NOT NULL,
  kind TEXT NOT NULL,
  details_json TEXT NOT NULL DEFAULT '{}',
  state TEXT NOT NULL CHECK (state IN ('verified','pending','unavailable','discontinued','outdated')),
  discovered_at TEXT NOT NULL,
  last_success_at TEXT NOT NULL,
  UNIQUE (provider_id, provider_key),
  UNIQUE (provider_id, canonical_url)
);
CREATE INDEX IF NOT EXISTS idx_learning_items_state ON external_learning_items(state, discovered_at, id);

CREATE TABLE IF NOT EXISTS learning_discovery_jobs (
  id TEXT PRIMARY KEY NOT NULL,
  source_id TEXT NOT NULL REFERENCES learning_sources(id),
  schedule_key TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending','leased','done','failed')),
  due_at TEXT NOT NULL,
  lease_token TEXT,
  lease_until TEXT,
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 3),
  page_count INTEGER NOT NULL DEFAULT 0 CHECK (page_count >= 0),
  last_outcome TEXT,
  CHECK ((status = 'leased' AND lease_token IS NOT NULL AND lease_until IS NOT NULL)
      OR (status <> 'leased' AND lease_token IS NULL AND lease_until IS NULL)),
  UNIQUE (source_id, schedule_key)
);
CREATE INDEX IF NOT EXISTS idx_learning_jobs_due ON learning_discovery_jobs(status, due_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_learning_jobs_active ON learning_discovery_jobs(source_id) WHERE status IN ('pending','leased');

CREATE TABLE IF NOT EXISTS learning_item_aliases (
  provider_id TEXT NOT NULL REFERENCES learning_providers(id),
  alias TEXT NOT NULL,
  item_id TEXT NOT NULL REFERENCES external_learning_items(id),
  PRIMARY KEY (provider_id, alias)
);

CREATE TABLE IF NOT EXISTS learning_verification_events (
  id TEXT PRIMARY KEY NOT NULL,
  source_id TEXT NOT NULL REFERENCES learning_sources(id),
  item_id TEXT REFERENCES external_learning_items(id),
  candidate_url TEXT NOT NULL,
  claim_group TEXT NOT NULL,
  locator TEXT NOT NULL,
  method TEXT NOT NULL,
  policy_version INTEGER NOT NULL,
  checked_at TEXT NOT NULL,
  outcome TEXT NOT NULL CHECK (outcome IN ('verified','unknown','conflict','unavailable','discontinued')),
  facts_json TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_learning_evidence_item ON learning_verification_events(item_id, claim_group, checked_at);

CREATE TABLE IF NOT EXISTS learning_item_facets (
  item_id TEXT NOT NULL REFERENCES external_learning_items(id),
  facet_type TEXT NOT NULL CHECK (facet_type IN ('skill','technology','category','role','activity')),
  facet_key TEXT NOT NULL,
  evidence_id TEXT NOT NULL REFERENCES learning_verification_events(id),
  PRIMARY KEY (item_id, facet_type, facet_key)
);
CREATE INDEX IF NOT EXISTS idx_learning_facets_lookup ON learning_item_facets(facet_type, facet_key, item_id);

CREATE TABLE IF NOT EXISTS learning_item_terms (
  item_id TEXT NOT NULL REFERENCES external_learning_items(id),
  term TEXT NOT NULL,
  field TEXT NOT NULL,
  PRIMARY KEY (term, item_id, field)
);
CREATE INDEX IF NOT EXISTS idx_learning_terms_item ON learning_item_terms(item_id);

CREATE TABLE IF NOT EXISTS learning_offers (
  item_id TEXT NOT NULL REFERENCES external_learning_items(id),
  market TEXT NOT NULL,
  tier TEXT NOT NULL,
  access_model TEXT NOT NULL CHECK (access_model IN ('free','audit','paid','conditional','unknown')),
  credential TEXT NOT NULL CHECK (credential IN ('certificate','exam','none','unknown')),
  fee_model TEXT NOT NULL CHECK (fee_model IN ('free','paid','included','none','unknown')),
  currency TEXT,
  amount_minor BIGINT,
  amount_scale INTEGER,
  amount_basis TEXT CHECK (amount_basis IN ('course','certificate','exam','subscription')),
  price_text TEXT,
  evidence_id TEXT NOT NULL REFERENCES learning_verification_events(id),
  checked_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  CHECK ((amount_minor IS NULL AND amount_scale IS NULL AND currency IS NULL AND amount_basis IS NULL) OR
         (amount_minor IS NOT NULL AND amount_minor BETWEEN 0 AND 9007199254740991 AND amount_minor=CAST(amount_minor AS BIGINT)
          AND amount_basis IS NOT NULL AND amount_scale IS NOT NULL AND amount_scale BETWEEN 0 AND 6 AND amount_scale=CAST(amount_scale AS INTEGER)
          AND currency IS NOT NULL AND length(currency) = 3)),
  PRIMARY KEY (item_id, market, tier)
);
CREATE INDEX IF NOT EXISTS idx_learning_offers_market ON learning_offers(market, access_model, fee_model, item_id);

CREATE TABLE IF NOT EXISTS user_learning_tracking (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES external_learning_items(id),
  saved INTEGER NOT NULL DEFAULT 1 CHECK (saved IN (0,1)),
  status TEXT CHECK (status IN ('in_progress','completed')),
  notes TEXT,
  started_at TEXT,
  completed_on TEXT,
  attested_at TEXT,
  updated_at TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  CHECK (CASE WHEN status IS NULL THEN saved = 1 AND started_at IS NULL AND completed_on IS NULL AND attested_at IS NULL
              WHEN status = 'in_progress' THEN started_at IS NOT NULL AND completed_on IS NULL AND attested_at IS NULL
              ELSE completed_on IS NOT NULL AND length(completed_on) = 10 AND attested_at IS NOT NULL END),
  UNIQUE (user_id, item_id)
);
CREATE INDEX IF NOT EXISTS idx_learning_tracking_owner ON user_learning_tracking(user_id, status);
CREATE INDEX IF NOT EXISTS idx_learning_tracking_item ON user_learning_tracking(item_id);

CREATE TABLE IF NOT EXISTS user_external_credentials (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id TEXT REFERENCES external_learning_items(id),
  submission_key TEXT NOT NULL,
  name TEXT NOT NULL,
  issuer TEXT NOT NULL,
  completed_on TEXT NOT NULL CHECK (length(completed_on) = 10),
  attested_at TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'self_reported' CHECK (source = 'self_reported'),
  credential_id TEXT,
  credential_url TEXT,
  withdrawn_at TEXT,
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  UNIQUE (user_id, submission_key),
  FOREIGN KEY (user_id, item_id) REFERENCES user_learning_tracking(user_id, item_id) DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX IF NOT EXISTS idx_learning_credentials_owner ON user_external_credentials(user_id, completed_on);

CREATE TABLE IF NOT EXISTS learning_item_reports (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES external_learning_items(id),
  reason TEXT NOT NULL CHECK (reason IN ('link','price','eligibility','other')),
  note TEXT CHECK (length(note) <= 500),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','reviewed','resolved')),
  created_at TEXT NOT NULL,
  reviewed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_learning_reports_item ON learning_item_reports(item_id, status);
CREATE INDEX IF NOT EXISTS idx_learning_reports_owner ON learning_item_reports(user_id);
