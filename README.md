# makefun-tideglass-cartographer

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/Noct00-bit/makefun-tideglass-cartographer/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/Noct00-bit/makefun-tideglass-cartographer/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

**Tideglass Cartographer** — a maze game about charting twelve drowned depths
before the tide-clock runs out.

- **12 charted depths**, from The Shallows to The Tideglass Heart, each a
  seeded maze (recursive backtracker, braided with loops) that grows from
  21×15 to 43×27.
- **A chart that fills as you walk**: the right-hand map only inks in tiles
  your lantern has reached, with your position, seals, key, portals and the
  EXIT marked once charted.
- **A way out worth finding**: the golden EXIT arch stays dark until every
  chart seal in the depth is recovered.
- **3 hunter kinds**: Stalkers A*-pathfind straight to you, Patrollers walk
  a clockwork beat between seals, Wraiths hunt fast but freeze to wail.
- **Locked brass gates** with their key on the near side, a **portal pair**,
  **spike traps** that cost 8 seconds, and **5 power-ups** (Compass path,
  Hourglass freeze + time, Tide Boots, Lantern Oil, Heart).
- **Timed and counted**: tide-clock, step counter, score, hearts and a
  sprint stamina bar on the HUD at all times.
- **Combo chains**: pickups chained inside 6 seconds multiply score up to
  x5, with particle bursts, floating score popups and screen shake on hits.
- **3 modes**: Campaign, Time Trial (65% clock, double score), Endless.
- Keyboard (WASD/arrows, SHIFT sprint, P pause, M mute, R restart) and
  mouse (click a tile or the chart to auto-walk there by A*).
- Procedural WebAudio sound, no assets, no network: static files only.

## Play

Serve `game/` with any static server and open `index.html`, e.g.
`python3 -m http.server -d game 8080`, then visit http://localhost:8080.

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Copies `game/` and `screenshots/` to `out/` and writes `out/dossier.json`.

## Bounty

[Make the best maze game on make.fun](https://make.fun/bounty/best-maze-game-20261212-1200)
