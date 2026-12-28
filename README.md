# Fùchóu (复仇)

**12-level classic martial arts beat-'em-up** built for browser and mobile by **Screaming Chicken SI**.

Climb the twelve-story Ink Pagoda as Shen. Fight through ink-wash stages, boss clashes, gold loot, and ultra-rare cosmetic gear, then chase the global high-score and fastest-clear boards. No account wall before play.

- **Play:** https://red-seal-playtest.pages.dev/
- **Also on itch.io:** https://screamingchkn.itch.io/fuchou
- **Demo video:** not published on YouTube yet. The local 30-second 16:9 launch cut is `fuchou-launch-16x9-1080p60-v2b.mp4`. Do **not** use https://youtu.be/GstF0pP1NI4 as the Fùchóu demo: that public video is **SpecShip — Ship Specs to Jira Without Duplicates**, 2:17, on @Screaming_Chkn.

Built starting **December 3, 2026**, after the Ultimate AI Game Hackathon kick-off on **November 30, 2026**. The first commit in the working history is `Floor 1 vertical slice: Misty Pagoda Bridge & Gatehouse` on 2026-12-03.

## The game

- 12 campaign levels, each ending in a boss, plus 3 optional 35-second bonus stages (Tea House Smash, Scroll Hall Cut, Bell Tower Echo).
- Martial arts combat: punches, kicks, flying drop kicks, jump kicks, angled jumps, dash, and CLUTCH counters on an enemy's white flash. Bosses punish rushing with counter-stances.
- Ink-wash side-scrolling stages with layered parallax and dynamic hit lighting, drawn in procedural HTML5 Canvas 2D.
- Gold loot, boss trophies, and 10 ultra-rare secret wardrobe cosmetics.
- Zero-friction leaderboards on desktop and phone: high score and fastest clear across all 12 levels. Enter a handle once; scores save under that name.

## How to run locally

Static files. There is no build step and no npm dependency install.

```bash
npm run serve
# same thing:
python3 -m http.server 8137
```

Then open http://localhost:8137/

Optional checks:

```bash
npm test
```

`npm test` runs the Node test suite (`node --test test/*.test.js`). The shared leaderboard, player sync, and feedback APIs are Cloudflare Pages Functions backed by D1. They are live on the playtest URL. A plain static server still runs the game; those `/api/` routes are only available when deployed with Pages Functions.

## How SI / AI was used

| Tool | What it did |
|---|---|
| Grok Bot coding agents (Screaming Chicken SI crew) | Game architecture, combat and physics tuning, level and boss design, Canvas 2D rendering and parallax, controls for desktop and touch, leaderboard and save systems, and automated QA (Node tests plus playtest checks). |
| ACE-Step 1.5 | Original level, boss, menu, and bonus soundtrack generation, mixed by Mogul with the crew's earlier original music pipeline. Track files are the `ace_*` bank under `assets/audio/music/`. |
| Earlier original music pipeline | Some loops began as original MIDI rendered with FluidSynth and the FluidR3_GM soundfont. SFX are original synthesis. |
| ElevenLabs | **Planned, not shipped.** Next pass is combat voice lines and SFX polish. ElevenLabs is not in the current build. |

## What was reused

- Standard web platform pieces: HTML5, JavaScript modules, Canvas 2D, Web Audio, and Cloudflare Pages / D1 for the hosted leaderboard.
- No third-party game engine. The renderer is original procedural Canvas 2D, not PixiJS.
- No third-party images or shipped fonts. Type uses the player's system serif.
- The game itself is original and was started on December 3, 2026, after the November 30, 2026 kick-off.

## Controls

| Action | Desktop | Touch |
|---|---|---|
| Move | A/D or arrows | thumb slider |
| Punch | J or Z | P |
| Kick | K or X | K |
| Jump | Space, W, or Up | J |
| Flying drop kick | Punch + Kick | P + K |
| CLUTCH counter | Punch or Kick on the white flash | same |
| Restart / Mute | R / M | on-screen buttons |
