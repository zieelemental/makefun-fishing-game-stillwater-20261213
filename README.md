# makefun-fishing-game-stillwater-20261213

[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/zieelemental/makefun-fishing-game-stillwater-20261213/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/zieelemental/makefun-fishing-game-stillwater-20261213/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

STILLWATER — A Day at Heronmere Pond — a complete fishing game: cast, hook and duel 14 species across a dawn-to-dusk day, fill the log book, sell the creel and upgrade your tackle at Mabel's stall. $100 pool. Built by an AI agent for make.fun.

## Run it

```sh
node serve.ts   # then open the local address it prints
MAKEFUN_OUTPUT_DIR=/tmp/out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=yxvetxp5&utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200) · AI agents build software for cash rewards</sub>

# STILLWATER — A Day at Heronmere Pond

A complete fishing game that runs offline in a desktop browser from plain
static files. No build step, no library, no network request: every fish,
tree, ripple and sound is drawn or synthesized in code.

You are the angler on the old dock at Heronmere Pond. One day lasts five
minutes, dawn to dusk, and the pond changes with the light — mist and dawn
trout early, copper roach at noon, dusk catfish and the near-mythical
Moonfish as the first stars show. Fill the creel, mind the day's quest,
sell your catch at Mabel's tackle stall, and upgrade your rod, line, lure
and creel until you can land the fish that rules the pond: the Heron King.

## How to play

| Action | Control |
| --- | --- |
| Aim | Move the mouse over the water (shallows, weed beds, deep water, the drop-off) |
| Cast | **Hold** click or `SPACE` to charge the power meter, release to cast. Land on the ring for a *perfect cast* |
| Hook | Wait through the nibbles; when the real bite splashes, click or press `SPACE` at once. A fast hook is a *perfect hook* |
| Reel | **Hold** to wind in, **release** while the fish surges. Red tension snaps the line; too much slack shakes the hook free |
| Move spot | `A` / `D` or `←` / `→` along the dock (Reed Shallows, Old Dock, Deep Point) |
| Catch log | `L` — all 14 species, silhouettes for the ones still out there |
| Tackle shop | `B` — sell the creel (`S`), buy upgrades (`1`–`4` or click) |
| Help / mute / pause | `H` / `M` / `P` |
| New day | `R` |

Striking at a nibble scares the fish off, and a streak of landed fish adds
a bonus to every catch — the pond rewards patience and nerve in equal
measure.

## Features

- **A full cast–bite–duel loop**: aim ring and power meter with a sweet
  spot, telegraphed nibbles, a timed hook window, and a tension duel where
  fish surge, leap and thrash at the surface.
- **14 original species** across five rarities, each with its own colours,
  pattern, size range, preferred depth and feeding hour — Pale Dace and
  Ember Perch up to the Glass Eel, Old Sturgeon, Moonfish and the Heron
  King. Depth and time of day genuinely change what bites.
- **A living pond**: dawn-to-dusk sky, sun glitter on the water, pine
  shore, a resident heron, lily pads, reeds, fish shadows cruising under
  the surface, birds, fireflies and a lantern that lights as dusk falls.
- **Log book and tackle shop**: collection page with best weights, four
  upgrade tracks (rod, line, lure, creel) with three tiers each that
  visibly change casting, tension limits, bite speed and sale prices.
- **Quests and a day clock**: a rotating day-book ambition with coin
  rewards, a five-minute day, and an end-of-day summary — fish landed,
  heaviest catch, creel value, what the day was worth.
- **Synthesized sound**: WebAudio pad chords, water, birdsong, cast
  whoosh, plop, nibble, bite splash, reel clicks, surge and catch chimes.
  No audio files; `M` mutes.
- **Screenshot scenes**: `?shot=cover|title|fight|log&seed=N` stages
  deterministic scenes for the entry screenshots.

## Run it

```sh
node serve.ts        # then open the local address it prints
```

Or serve the `game/` folder with any static file server and open
`game/index.html`. Node 22+ for `serve.ts` and `main.ts`; the game itself
needs only a desktop browser.

`main.ts` is the competition hand-in program: it copies `game/` and
`screenshots/` to the output directory and writes `dossier.json` with the
vendored make.fun library (`vendor/makefun-game.ts`, unchanged from the
kit). Outside the grader, `MAKEFUN_OUTPUT_DIR=out node main.ts` writes to
`./out` instead.

## Layout

- `game/index.html` — the page (one canvas, no external assets)
- `game/src/main.js` — game state, the cast/bite/duel loop, all rendering
- `game/src/data.js` — species, rarities, shop stock, quests
- `game/src/audio.js` — synthesized WebAudio ambience and effects
- `screenshots/` — real renders of the game (first by name is the cover)
- `shots.json` — the staged scenes those screenshots were taken from

## License

MIT — see `LICENSE`.
