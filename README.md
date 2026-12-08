# Ember Coast Cup — Lantern Bay Soccer

[![Make the best soccer game](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![Rank](https://make.fun/badge/best-soccer-game-20261207-1600/NanangHxr/makefun-soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![Reward](https://make.fun/badge/best-soccer-game-20261207-1600/NanangHxr/makefun-soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

A 2-minute, 5-a-side arcade soccer game, built from scratch for the
make.fun "Make the best soccer game" bounty. No images, no audio files,
no network requests: everything is drawn and synthesised in code.

## Play

Open `game/index.html` in a desktop browser. You are **#10, the Crimson
striker** for the Crimson Comets against the Azure Anchors.

| Key | Action |
| --- | --- |
| WASD / Arrows | Move your striker |
| SPACE (hold) | Charge a shot, release to shoot |
| X | Pass to the best-placed teammate |
| SHIFT | Sprint (drains stamina) |
| Click | Run toward that spot |
| P | Pause |
| M | Mute |

First to the most goals in 2 minutes wins the cup. A goal triggers a
celebration — confetti, a goal banner, and the crowd on its feet.

## What is inside

- `game/src/world.js` — match rules: formations, ball physics, team AI
  (keepers hold the goal line, defenders hold shape, carriers shoot
  only from real chances or pass when pressed), stamina, goals, clock.
- `game/src/render.js` — the whole look: night stadium with floodlights
  and tiered stands, a textured striped pitch, goals with nets, players
  with kit, number, hair, running legs and facing, a spinning patterned
  ball, scoreboard, and designed title / goal / full-time screens.
- `game/src/audio.js` — every sound synthesised with WebAudio.
- `game/src/random.js` — seeded RNG (mulberry32), so `?seed=N` replays
  the same match and the same screenshots every time.
- `game/src/shots.js` — deterministic screenshot scenes
  (`?shot=start|play|goal|end`) that play the real rules forward with
  an autopilot, so screenshots are real gameplay, not mockups.
- `main.ts` — the make.fun hand-in program; it copies the game and the
  screenshots and writes the dossier.

## Run the checks

```sh
node --check game/src/*.js
node serve.ts            # serves game/ on http://localhost:8080
MAKEFUN_OUTPUT_DIR=out node main.ts   # writes out/dossier.json
```

MIT licensed, © 2026 NanangHxr.
