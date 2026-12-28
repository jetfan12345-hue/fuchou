-- Screaming Chicken shared arcade scores + lifetime player stats (Cloudflare D1: screamingchkn-scores).
-- Apply (Sentry, when Don approves): wrangler d1 execute screamingchkn-scores --remote --file=migrations/0001_init_scores.sql
-- Idempotent: safe to run more than once.
CREATE TABLE IF NOT EXISTS players (
  id INTEGER PRIMARY KEY,
  handle TEXT NOT NULL UNIQUE COLLATE NOCASE,   -- 3-16 chars, [A-Za-z0-9_-]
  token_hash TEXT NOT NULL UNIQUE,             -- hex SHA-256 of the sync code (code itself is never stored)
  source TEXT NOT NULL DEFAULT 'web',          -- 'web' | 'reddit'
  external_id TEXT,                            -- e.g. reddit username
  created_at INTEGER NOT NULL,
  last_seen INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_players_source_ext ON players(source, external_id) WHERE external_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS player_game_stats (
  player_id INTEGER NOT NULL REFERENCES players(id),
  game TEXT NOT NULL,                          -- 'fuchou' | 'voidring'
  best_score INTEGER NOT NULL DEFAULT 0,
  runs INTEGER NOT NULL DEFAULT 0,
  clears INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0,
  total_score INTEGER NOT NULL DEFAULT 0,
  best_grade TEXT,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (player_id, game)
);

CREATE TABLE IF NOT EXISTS scores (            -- Hall of Fame rows, one best per player per board
  player_id INTEGER NOT NULL REFERENCES players(id),
  game TEXT NOT NULL,
  board TEXT NOT NULL,                         -- Fuchou 'L1'..'L12','all'
  score INTEGER NOT NULL,
  meta TEXT,                                   -- small JSON: timeSec, maxCombo, grade
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (player_id, game, board)
);
CREATE INDEX IF NOT EXISTS idx_scores_board ON scores(game, board, score DESC);
