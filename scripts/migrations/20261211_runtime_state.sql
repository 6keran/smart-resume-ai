CREATE TABLE IF NOT EXISTS runtime_state (
  scope TEXT NOT NULL,
  entry_key TEXT NOT NULL,
  value TEXT NOT NULL,
  expires_at BIGINT NOT NULL,
  PRIMARY KEY (scope, entry_key)
);
CREATE INDEX IF NOT EXISTS idx_runtime_state_expiry ON runtime_state (scope, expires_at);
