-- Screaming Chicken player secret wardrobe sync (Cloudflare D1: screamingchkn-scores).
-- Apply (Sentry, when Don approves): wrangler d1 execute screamingchkn-scores --remote --file=migrations/0002_wardrobe.sql
-- Idempotent: safe to run more than once.
CREATE TABLE IF NOT EXISTS player_wardrobe (
  player_id INTEGER PRIMARY KEY REFERENCES players(id),
  found_json TEXT NOT NULL DEFAULT '[]',
  equipped_json TEXT NOT NULL DEFAULT '{}',
  updated_at INTEGER NOT NULL
);
