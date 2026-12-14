# BAGAN MALAM: 48 Ikan · 3 Tempat · 3 Mode · 4 Umpan · 6 Alat

[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/AfrizalSek/best-fishing-game-20261213-1200/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/AfrizalSek/best-fishing-game-20261213-1200/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

Entry for the make.fun bounty [Make the best fishing game](https://make.fun/bounty/best-fishing-game-20261213-1200).

A full fishing game with a main menu: pick a place (bamboo bagan at
night under petromaks lamps, a volcanic lake at dusk, a foggy river
mouth at dawn), pick Easy/Medium/Hard, shop for bait and gear before
you cast, and fill your logbook. First-person view: your own hands
swing the rod, the bait flies out, and your right hand cranks the
reel — fights are short and snappy, a few seconds each. Cast into
three depths, read the bite, and keep the tension needle in the
green zone or the line snaps. 48 named local species (kakap merah,
kerapu macan, tenggiri, marlin biru, gurame, belida, bandeng,
barramundi, …) each with their own weight, price and fighting
pattern. The logbook records every session, your biggest catch per
species, and the full 48-species collection.

## How to play

- **Menu**: MULAI MAIN, PILIH TEMPAT (place + mode), TOKO, BUKU HASIL, OPTION (sound, vibration, graphics quality)
- **Space / tap**: cast (tap again to release), strike on the bite, hold to reel
- **1 / 2 / 3**: depth — Permukaan, Tengah, Dalam
- **B**: change bait · **L**: logbook · **T**: shop · **Esc**: menu
- Touch works too: tap the chips, buttons and panels

## Run it

```
node serve.ts   # http://localhost:8080
node test.mjs   # logic tests: a bot fishes whole nights
```

Static files only, no network, no build step. `main.ts` hands the game in
by copying `game/` and `screenshots/` to `/output` and writing
`dossier.json` with the kit's `buildDossier`.

## Structure

- `game/src/species.js` — 24 species, 4 baits, 6 gear items, 3 depths
- `game/src/state.js` — night state machine: cast, bite, tension reel, shop, log
- `game/src/render.js` — layered night seascape: moon, light pool, bagan, fisherman
- `game/src/main.js` — input (keyboard, mouse, touch) and the guarded frame loop
- `game/src/rng.js` — seeded deterministic random
