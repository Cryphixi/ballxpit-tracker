# Claude Code handoff: Ball x Pit Tracker run companion

Paste this file into Claude Code at the repo root (Cryphixi/ballxpit-tracker). It describes what to build, in what order, and how to know it is done.

## 0. Read first

| File | What it is |
|---|---|
| `DESIGN.md` | Why the overhaul exists, the decisions, the game rules, the open questions |
| `design-system/DESIGN-SYSTEM.md` | Visual rules: color jobs, type, components, accessibility |
| `design-system/tokens.css` | Every color, size and effect as CSS variables. Import it; never hard-code hex |
| `design-system/design-system.png` | One-page visual reference (open `design-system/index.html` for the live sheet) |
| `data/game-data.js`, `data/ballbylon.js` | Game data. `GAME_DATA` global with baseBalls, evolvedBalls, basePassives, evolvedPassives, characters, stages |
| `draft/` | The current working draft app (`index.html`, `app.css`, `app.js`, `coach.js`, fonts) |
| Claude Design prototype | https://claude.ai/artifact/PVkQnPTGg5JA3yooQmeXJa (the owner can open it; 12 clickable phone screens) |

The prototype is the source of truth for layout and behavior. The `draft/` app is the source of truth for data handling and the coach. Where they disagree, make `draft/` match the prototype.

## 1. Product in one paragraph

A phone-first companion for BALL x PIT runs. Before a run you pick your hunters and a goal. During the run you log level-up picks (or the PC mod syncs them), and the coach recommends picks, routes and Fusion Reactor choices using the real game rules. After the run you log the end screen (photo, screenshot, typing, or the mod), it goes into your history, and your real damage numbers slowly replace the coach's guesses. Plain static site on GitHub Pages: HTML, CSS, JS, localStorage. No backend, no accounts, no build step.

## 2. Screens (prototype artboard to app view)

Bottom nav on every screen: Run, Codex, Team, Log. The current tab has `aria-current="page"`.

| Prototype artboard | App view | Must do |
|---|---|---|
| Team | `#team` | Keep everything the live site's Team Builder does (`main:index.html`, "team builder" section): Solo or Duo (Matchmaker), two slots with Swap and Clear, tap to fill, blocked pairs greyed with the reason, "Best partners" top 5 with Overall / Ball fusion / Ability tabs, partner score on each hunter tile, and the pair report (rating, starter evolution tree, ability interactions, evolutions one ball away, community pick). Each hunter tile also shows its starting ball sprite. Selected hunters show the in-game subtitle in italic quotes. No search box. "Start run with A + B" opens the Run start screen with both hunters, both starting balls and the starter evolution goal already set. |
| Choose a path | `#path` | Team row at top links to Team. Tiles: My build, Most damage, Effect, Element, Custom. Every tile goes somewhere; no dead tiles. |
| Focus an effect / Effect opened | `#effects` | 12 effect tiles with a dropdown arrow. Tapping opens the list of evolutions that use it directly under that tile's row, pushing later rows down. Panel has "Pick my own balls" and "Plan a X route". Back and Next; Next glows only when an effect is selected. |
| Custom | `#custom` | Two dropdowns: Status Effects (multi-select effects, then pick balls) and Balls by Tiers (Base, Tier 1, Tier 2). Picked tile: gold border plus sprite glow plus an info button that opens the recipe tree under that row (on wide screens the tree shows beside the grid and the info button is hidden). Your path: step cards in build order with move-earlier, move-later, remove. Rules in section 5. |
| Suggested route | `#route` | Ordered route steps with recipe trees, est. power in bold white, rainbow on the top power, low/high sort. Notes when a step reuses a ball an earlier step consumed. Team-specific note (for example the Sisyphus 4x note) only when that hunter is on the team. |
| Run start | `#run` (new run) | Team row, both starting balls at level 1, empty passives, Current Run set to the starter evolution (for example Bleed + Iron to Hemorrhage) with a tree, and the first level-up ranked for this team. |
| Run screen | `#run` | Team row (links to Team), mod status chip, balls and passives with level pips, Fusion Reactor button, Current Run, level-up picks, collapsible Run history, Run memory. |
| Fusion Reactor | `#reactor` | Opened manually by the "Fusion Reactor dropped" button. Static starfield and grid background (no orb, no animation). Recommended evolution, valid fusions only, Fission always. |
| Codex | `#codex` | Recipe tree for any ball, Mark collected, Aim for this. |
| Log tab | `#log` | Log a finished run (4 options), Connect the mod (status plus walkthrough), Game content (DLC owned switch), Accessibility (Pixel or Standard font), Credits. |
| Log a finished run | `#log/run` | Stepper Source, Check, Saved. Check: editable damage per ball, warn rows for low-confidence reads, duplicate warning, Save disabled until every ball has a number. Saved: what the run taught the coach. |

## 3. State and storage

Keep existing keys (the live site already uses `bxp-tracker-v1`; never break it).

| Key | Holds |
|---|---|
| `bxp-tracker-v1` | Collection checks (shared with the live site) |
| `bxp-tracker-team-v1` | Keep the live format: `[slugA, slugB]` (null for an empty slot). Solo is `[slug, null]` plus `settings.teamMode = "solo"` |
| `bxp-settings-v1` | `{ font: "pixel" or "std", dlc: true or false, mod: { paired, token } }` |
| `bxp-run-v1` | Current run: balls `[{n, l, fused, parts}]`, passives, path, picks log |
| `bxp-undo-v1` | Undo stack for the current run |
| `bxp-runs-v1` | Run history: `[{id, endedAt, hunters, stage, result, time, balls:[{n, dmg}], source: "mod" or "photo" or "manual"}]` |
| `bxp-learned-v1` (new) | Per ball: `{ runs, avgShare }` used to adjust coach power |

Wrap every storage read and write in try/catch; storage can be missing or full.

## 4. Game rules the app must enforce (already in coach.js, keep them)

1. A ball can never be dropped. Only evolution or fusion frees a slot.
2. Evolution and fusion both need level-3 balls.
3. Two balls that share a two-ball recipe can only evolve, never fuse.
4. Fusion needs two different unfused level-3 balls with no recipe together. A fused ball is final and keeps both effects. Passives can't fuse.
5. An evolution result starts at level 1. The Furnace lets fused balls reach level 5.
6. Fission is always available.
7. Ball slots are 4 by default. The Ballbearer doubles ball slots and has no passive slots; The Hoary Hoarder has 2 ball slots. Read slots from the team, never hard-code 4.
8. The Potager can't fuse normally. Hide fusion options for teams with The Potager.

## 5. Edge cases found in the faux-user audit (solo Warrior run with the mod)

All of these are fixed in the prototype. Each needs the same behavior in the app plus a test.

| # | Situation | Wrong before | Required behavior |
|---|---|---|---|
| 1 | Player looks for "the knight" | No hunter by that name | The default hunter is The Warrior. There is no search box; the grid shows every hunter with its sprite and starting ball. |
| 2 | Team tab | Opened the path screen; no way to pick hunters or go solo | Team tab opens the Team screen. Team row on Run and Path links there. |
| 3 | Two hunters that the game won't pair | Allowed | Disable them with the reason (from `cannotPair`). |
| 4 | DLC hunters had unknown starting balls and placeholder abilities | Showed "Unknown" and "Pending wiki check" | Use the game-file values now in `data/ballbylon.js`. |
| 5 | Player doesn't own Risen Ballbylon | DLC balls and hunters still recommended | DLC switch on the Log tab. Off hides DLC everywhere. With the mod connected, read it from the game. The header pill links to the switch. |
| 6 | Fusion Reactor with Burn and Earthquake at level 3 | Offered "Fuse Earthquake x Burn" | That pair makes Magma, so it can only evolve. Show "No fusions right now" with the reason and which ball reaches level 3 next. |
| 7 | Route step reuses a consumed ball (Magma uses Burn, Nuclear Bomb needs Burn via Bomb) | Silent | Gold note on the later step: pick that ball up again. |
| 8 | Custom path includes a ball and its own ingredient (Satan and Incubus) | Double counted power and slots | Ingredient card dims and says "Used up making X", or "Move before X" if out of order. Not counted in total or slots. |
| 9 | Custom path ends with more finished balls than slots | Silent | Warn: "You end with N balls but only have S slots. Drop one, or plan for a fusion." |
| 10 | Path tiles My build and Element | Not tappable | Every tile links to a working screen. |
| 11 | Logging a run by hand with blank or non-numeric damage | Saved zeros | Save disabled, warn line says every ball needs a number (0 allowed). Accept digits and commas only. |
| 12 | Same run logged by the mod and again by photo | Counted twice | Match on hunters plus end time plus stage. Show the duplicate notice and offer "Update that run". |
| 13 | Photo reader unsure of a number | Looked certain | Warn row "Blurry here, check the number" for confidence under 0.8. |
| 14 | Sample data disagreed (history said Itchy Finger, run said Tunneller) | Inconsistent | All screens read the same team from state. |
| 15 | Mod connected during a run | Player still typed picks | Run screen shows the green mod chip; balls, passives and levels come from the mod. Manual entry stays as a fallback. If mod and manual disagree, the game wins. |
| 16 | Pairing the mod from a phone | Would fail silently | Log tab says pairing works in a browser on the same PC as the game. |
| 17 | One logged run moves the coach a lot | Overreacts | Blend learned damage share with the guess by run count (for example weight = runs / (runs + 3)). Show "from N runs". |

Still open (decide or leave labeled in the UI, as `DESIGN.md` lists): Fusion Reactor drop rate, exact reroll cost, Furnace levels, whether a consumed base ball can be offered again, Stone and Erosion fusion order, and the exact fields on the end-of-run screen (get a real screenshot before building the photo reader).

## 6. How the coach gets smart

Use the layers in order. Each one only ships when the one before it is solid.

1. **Rules engine (have it).** Game rules from section 4, recipe graph, slot math. Never suggests something the game won't allow.
2. **Scoring (have it).** Team Builder `scorePartner` (starter evolution +50, each evolution one ball away +2, duplicate starter -15, ability tag pairs +15, ability x starting ball +8, community pick +10) and coach `power` estimates from wiki text.
3. **Planner (build next).** Treat the run as a search problem: state = balls, levels, passives, free slots; actions = take an offered ball or passive, evolve, fuse, fission. Use a short lookahead (beam search, depth 3 to 4) that scores each plan by expected power at the end, using the chance each ball shows up in a level-up offer. This is what catches problems like "Hemorrhage uses your Iron, so Bomb needs Iron again".
4. **Learning from your runs (build after logging works).** Keep a per-ball, per-team average damage share from logged runs and blend it with the guess: `power = guess * (1 - w) + learned * w`, `w = runs / (runs + 3)`. A simple Bayesian update; no ML library needed.
5. **ML model (only later, and only with lots of data).** Worth it once there are thousands of logged runs across many players: for example a gradient-boosted model that predicts run damage or win chance from team, balls, passives and stage, used to re-rank the planner's top plans. That needs opt-in sharing and a small backend, so it is out of scope for the static site.

What makes the mod smart is not a model inside it. It is accurate data: exact per-ball damage, the real level-up offers, levels, the stage and the DLC flag, sent to the site. With that, layers 3 and 4 work from real numbers instead of wiki guesses.

## 7. The mod (do not fake it)

The Tracker mod does not exist yet. Ship the Log tab walkthrough with the "isn't released yet" line. Planned design, from earlier research:

- BepInEx 6 IL2CPP plugin (the owner's `EncyclopediaHighlighter.dll` already reads `BattleSaveData.Heroes` and `Passives`; reuse that).
- Local HttpListener on 127.0.0.1 with a pairing token shown in game. CORS limited to the site origin. Chrome Local Network Access: request with `targetAddressSpace: "loopback"` and handle the permission prompt.
- Endpoints: run state while playing, final stats when a run ends, DLC owned.
- Same PC only.

## 8. Photo and screenshot reading

Read on device only (for example Tesseract.js loaded from cdnjs), never upload. Map text to ball names with fuzzy matching against `GAME_DATA` names. Every value stays editable on the Check step. Build this after you have a real end-of-run screenshot.

## 9. Build order

- [ ] Import `design-system/tokens.css`; replace raw hex in `draft/app.css` with variables
- [ ] Bottom nav with four tabs and `aria-current`
- [ ] Team screen: port the live Team Builder (scorePartner, recommendations, pair report) into the new look, use `cannotPair` from game data for blocking, DLC filter, Start run to Run start
- [ ] Make Run, Path and Route read the team from state (no hard-coded hunters)
- [ ] Slots from team (rule 7) and Potager rule (rule 8) in coach.js
- [ ] Fusion Reactor: valid fusions only, empty state with reason, static starfield background
- [ ] Route: reused-ball notes, team notes only for hunters on the team, sort toggle, rainbow top power
- [ ] Effects: dropdown lists open under their row
- [ ] Custom: both dropdowns, recipe tree under row (beside on wide), path visualizer with reorder, used-up and slot rules
- [ ] Log tab: options, mod walkthrough, DLC switch, font setting, credits
- [ ] Run logging flow: Check step validation, duplicate detection, learned-damage blend, history entry
- [ ] Two-column layout from 820px wide
- [ ] Reduced motion, focus styles, labels, 44px targets

## 10. Done means

- [ ] A solo Warrior run can go Team, Path, Route, Run, Reactor, Log without a dead end or a wrong rule
- [ ] Every row in section 5 behaves as described (write a small test page or console checks for 6, 8, 9, 11, 12)
- [ ] No raw hex outside `tokens.css`; Pixel and Standard both readable
- [ ] Works at 390, 768 and 1280 wide with no sideways scroll
- [ ] Existing collection checks from the live site still load
- [ ] Credits name the game, Pit Crew (yjay18), ballxpit.wiki.gg, Tomas Kirnak for DLC sprites and hunter data, the fonts, and Allena Oglivie with a link to cryphixi.github.io

## 11. Don'ts

- Don't add a reroll tracker; rerolls are the player's call.
- Don't let the player drop a ball.
- Don't draw icons or use emoji; use the game sprites.
- Don't push or merge to `main` without the owner saying so. Work on `ui-overhaul-draft`.
