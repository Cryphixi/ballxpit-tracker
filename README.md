# Ball x Pit Tracker

An unofficial run companion for **BALL x PIT**. It suggests picks while you play, helps at the Fusion
Reactor, logs your runs and lists every ball, passive and evolution. It works on phones and on desktop,
and an optional mod can fill in your run for you.

**Live site:** https://cryphixi.github.io/ballxpit-tracker/

Covers the base game through the **Naturalist Update (August 6, 2026)** and the **Risen Ballbylon** DLC.
Facts nobody has confirmed yet are labeled "unconfirmed" on the site.

## What it does

- **Run:** track your balls, passives and levels. When you level up, tap what the game offers and the coach ranks it, looking a few level-ups ahead.
- **Plan a run:** aim for most damage, an effect, an element or a build, or pick your own balls. It shows the route and warns when two goals need the same ball.
- **Fusion Reactor:** shows which evolutions and fusions are allowed, which one the coach would take, and why.
- **Team:** solo or Duo, with partner suggestions scored on ball fusion and ability synergy.
- **Codex:** 25 base balls, 89 evolved balls, 77 passives, 39 evolved passives and 31 hunters, with check-off boxes for your collection. Risen Ballbylon can be turned on or off.
- **Log:** save finished runs by typing them in next to a photo or screenshot. The site doesn't read numbers from pictures yet, and pictures never leave your device. The coach learns from the damage in your logged runs.

Damage rankings are estimates from item descriptions and your logged runs, not exact in-game numbers.

Install it from your browser's menu ("Add to Home Screen" or "Install app"). After the first visit it also works offline.

## The mod (optional)

With the BepInEx mod in [`mod/`](mod/README.md), you don't type anything: your balls, passives, levels,
level-up offers and end-of-run stats come straight from the game. It only reads. It never changes the
game or your saves. There is no ready-made download yet, so for now you build it yourself; the
[mod README](mod/README.md) explains how to do that and how to connect a phone.

## Your data

Everything is saved in your browser (`localStorage`). There is no account, no tracking and no server.
Progress and teams saved on the older version of this site carry over. To move to another browser, use
**Log > Export data** and **Import data**. If you connect the mod, it also keeps a copy of your run
history on your PC so your paired devices share it.

## Run it locally

No framework and no build step. Any static server works. With Node installed:

```
node tools/serve.mjs
```

Then open http://127.0.0.1:8765/.

## Files

| Path | What it is |
|---|---|
| `index.html`, `app.css`, `js/` | The site |
| `coach.js`, `js/rules.js`, `js/planner.js` | Scoring, game rules and the look-ahead planner |
| `data/game-data.js`, `data/ballbylon.js` | Game data: base game and Risen Ballbylon |
| `design-system/tokens.css` | Every color, font and spacing value |
| `img/` | Game sprites, named after the item (`Frozen Flame` is `frozen-flame.png`); see `sprite-manifest.txt` |
| `sw.js`, `manifest.json`, `icons/` | Offline support and installing |
| `mod/` | The BepInEx mod, with [the game fields it reads](mod/GAME-HOOKS.md) |
| `tools/` | Tests, screenshots and a stand-in for the mod. Not part of the site |

When you change a site file, raise `VERSION` in `sw.js` so installed copies pick it up.

## Tests

The tests need Node and Chrome or Edge. The mod's server test also needs the .NET SDK and is skipped without it.

```
cd tools
npm install
npm test          # game rules, planner, screens, offline, QR code, mod connection
npm run shots     # every screen at five sizes, checked for layout problems
```

[TESTING.md](TESTING.md) has the checks to do by hand, in the real game and on a real phone.

## Contributing

Corrections are welcome: open an issue or a pull request. Tables, filters, recipes and scoring are all
built from the files in `data/`. To add an item, add it there and put its sprite in `img/`. If a number
isn't confirmed, mark the entry `verify: true` so the site says so.

## Credits and disclaimer

- Game data: [ballxpit.wiki.gg](https://ballxpit.wiki.gg)
- Curated team combos: [Dexerto](https://www.dexerto.com)
- Risen Ballbylon sprites and hunter data: [Tomas Kirnak](https://github.com/tomaskir/ball-x-pit-companion)
- Inspiration: [Pit Crew by yjay18](https://github.com/yjay18/ballxpit-run-tracker)
- Fonts: Jacquard 12 and Pixelify Sans, under the SIL Open Font License (`fonts/`)
- Made by [Allena Oglivie](https://cryphixi.github.io)

**BALL x PIT** and all its artwork are the property of Kenny Sun and Devolver Digital. This is an
unofficial fan project, **not affiliated with or endorsed by** the developer or publisher. Game sprites are
included for the convenience of players and **will be removed on request**: open an issue or contact
the repository owner.

The original code in this repository is released under the MIT License. That license covers the code
only, not the game assets or game data.
