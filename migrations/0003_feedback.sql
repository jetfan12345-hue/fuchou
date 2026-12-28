-- Screaming Chicken zero-friction player feedback (Cloudflare D1: screamingchkn-scores).
-- Apply (Sentry, when Don approves): wrangler d1 execute screamingchkn-scores --remote --file=migrations/0003_feedback.sql
-- Idempotent: safe to run more than once.
CREATE TABLE IF NOT EXISTS feedback (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  game TEXT NOT NULL DEFAULT 'fuchou',
  source TEXT NOT NULL DEFAULT 'game',
  handle TEXT,
  liked TEXT NOT NULL DEFAULT '',
  improve TEXT NOT NULL DEFAULT '',
  glitches TEXT NOT NULL DEFAULT '',
  level INTEGER,
  user_agent TEXT,
  ip_hash TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_feedback_created ON feedback(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_feedback_ip_time ON feedback(ip_hash, created_at);
