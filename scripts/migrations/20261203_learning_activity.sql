CREATE TABLE IF NOT EXISTS user_learning_activity (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES external_learning_items(id) ON DELETE CASCADE,
  wishlisted_at TEXT,
  last_viewed_at TEXT,
  PRIMARY KEY (user_id, item_id),
  CHECK (wishlisted_at IS NOT NULL OR last_viewed_at IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_learning_activity_recent ON user_learning_activity(user_id, last_viewed_at DESC);
