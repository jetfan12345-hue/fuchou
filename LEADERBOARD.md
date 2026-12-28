# Fùchóu Leaderboard Setup (Cloudflare Pages + KV, $0)

## Cloudflare Pages Binding
The endpoint lives at `functions/api/leaderboard.js` and maps automatically to `/api/leaderboard` on Cloudflare Pages.

1. Create a Cloudflare KV namespace (e.g. `fuchou-leaderboard`).
2. Bind it in the Cloudflare Pages project settings (Production and Preview) as:
   - **Variable name:** `FUCHOU_LB`
   - **Type:** KV Namespace
3. No D1 database, migrations, or paid plan needed. Free tier covers 100,000 reads/day and 1,000 writes/day ($0).
4. Optional `wrangler.toml` snippet for local `wrangler pages dev`:
   ```toml
   [[kv_namespaces]]
   binding = "FUCHOU_LB"
   id = "<your-kv-namespace-id>"
   ```

## API Contract
- `GET /api/leaderboard?board=L1&limit=10` — returns `{ ok: true, board, entries }` (boards: `L1`..`L12` and `all`).
- `POST /api/leaderboard` — JSON body `{ board, name, score, timeSec, clutch, maxCombo, grade? }`. Server validates bounds (`src/score.js`), stores top 25 per board in KV under `lb:v1:<board>`, returns `{ ok: true, board, rank, entries }`.
- If `FUCHOU_LB` is not bound, returns `503 { ok: false, offline: true }`. The browser client falls back to `localStorage` (`fuchou.leaderboard.v1`) with zero errors.

## Score Formula (`src/score.js`)
`total = combat + clearBonus + goldBonus + speedBonus + noHitBonus + comboBonus`
- `combat`: raw in-level score (hits, combos, CLUTCH, RUDE, props).
- `clearBonus`: `levelNum * 500` (L1 = 500 .. L12 = 6,000).
- `goldBonus`: `round(goldShare * 1000)` (up to +1,000).
- `speedBonus`: `clamp(round((parSecs - timeSec) * 20), 0, 1500)`, where `parSecs = 45 + levelNum * 10`.
- `noHitBonus`: `1500` for 0 damage & 0 continues; `600` for <= 2 damage & 0 continues; else `0`.
- `comboBonus`: `min(1000, maxCombo * 40)`.

## Before public launch
- Restrict CORS: replace `access-control-allow-origin: *` in `functions/api/leaderboard.js` with the game's own origin(s).
- Add a Cloudflare WAF rate-limiting rule on `POST /api/leaderboard` (per IP) to stop score spam.

## Shared players + D1 Hall of Fame (D1 binding SC_SCORES_DB)
- Migration: `migrations/0001_init_scores.sql` (idempotent). Apply once: `wrangler d1 execute screamingchkn-scores --remote --file=migrations/0001_init_scores.sql`
- Binding (also in `wrangler.toml`): `SC_SCORES_DB` -> D1 `screamingchkn-scores` (id `861b9daa-948a-4ad3-b283-ebaf22e9af24`).
- Endpoints: `POST /api/player/register`, `POST /api/player/restore`, `GET /api/player/me`, `POST /api/player/rotate`, `POST /api/stats/submit`, `GET /api/hof`. Unbound D1 or a D1 daily-limit error answers 503; the client keeps local stats in `sc.player.v1`.
- `/api/leaderboard`: GET reads D1 when `SC_SCORES_DB` is bound, else KV `FUCHOU_LB`; POST still writes KV when bound, else 503.
- Before public launch: restrict CORS origins and add a WAF rate-limit rule on the POST endpoints above too.
- Creating/binding the database and deploying are Sentry's lane and need Don's yes.
