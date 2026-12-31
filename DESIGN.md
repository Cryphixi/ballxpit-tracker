# BALL x PIT Tracker: Run Companion Update

Design notes for the run companion that replaced the original single-page tracker in December 2026: what changed and why.

- **Author:** Allena Oglivie (Cryphixi)
- **Live site:** cryphixi.github.io/ballxpit-tracker
- **Where it lives:** the repo root. It was built in `draft/`, so older notes below may use that name

---

## 1. Origin: why this app exists

![The tracker at a glance: live wiki tracker, first draft, game menu look, run companion now](docs/design/evolution-at-a-glance.png)

**The problem.** To min-max a run, I had to juggle two sites at once: Reddit and the BALL x PIT wiki. The wiki has a lot of information to manage. While scrolling Reddit, I noticed other dedicated players kept running into the same problem. They asked over and over what the best run was, or how to experiment with different balls.

**The first design (the current live site).** My first answer was to make the wiki interactive. The site organizes the level-ups, synergies, every part of the game, and the team-ups so they can be tracked and checked off like an organized list.

**What players asked for next.** As the game got updates, more people used the site. A usability test showed a shared want: the site should be more customizable to each player.

**First response.** At first I answered with UI updates that showed each ball's evolution more clearly (for example, easier-to-read tier 2 evolutions).

**The turning point.** Then another fan built a run tracker on top of my work (Pit Crew by yjay18). Only then did I see where this could go, and that it needed a full overhaul. The site had to be customizable to each run, while helping players find order in a random roguelite where every level-up is a roll.

**Goal of this update:** a page I keep open on my phone while playing. It answers "what should I pick right now?", plans toward a build, tells me what to do when a Fusion Reactor drops, and logs every run. It does this without taking away the skill and judgment that make the game fun.

---

## 2. Design process in pictures

### Stage 1: The live wiki tracker
The wiki made interactive: every ball, evolution and passive in organized, checkable lists, plus a team builder. Good for looking things up. It doesn't know anything about the run you're in.

![Live wiki tracker on a laptop](docs/design/stage1-live-laptop.png)

### Stage 2: First draft of the run companion
- Added run mode with a loadout, ranked level-up picks, a pinned target, and bottom panels in place of popups.
- **Feedback:** it worked, but it looked like a generic "tech" dashboard rather than part of the game.

![First draft: run screen and item panel](docs/design/stage2-first-draft.png)

### Stage 3: Matching the game's menus
- Restyled everything after the game's level-up screen: plum panels, copper frames, rose and cream text, and gothic pixel titles.
- Same features, but now it feels like it belongs to BALL x PIT.

![Game menu look: run screen and item panel](docs/design/stage3-pit-theme.png)

### Stage 4: Every screen size, and credits
- Added layouts for phone, iPad and laptop.
- Credits became a popup over a soft blur, linking back to my site.
- The footer credits the game, Pit Crew and the wiki.

![Laptop layout](docs/design/stage4-laptop.png)
![Credits popup](docs/design/stage4-credits.png)

### Stage 5: The build coach, first pass
- Start a run solo or as a team, pick a path (my build, most damage, effect, element), and get a route that fits the team.
- **Feedback:** too much text. Recipes read as arrow chains, and the effect choices were long rectangles that were hard to scan.

![Coach first pass: route as text and effects as long rows](docs/design/stage5-coach-text.png)

### Stage 6: Pictures over paragraphs
- Recipes became trees: ingredients sit above and drop down into what they make.
- Path and effect choices became square tiles.
- **Feedback:** the drawn pixel icons looked generated and out of place next to the real game art.

![Recipe trees and the drawn icons that were later replaced](docs/design/stage6-trees-drawn-icons.png)

### Stage 7: The run companion now
- Every icon is a real game sprite from `img/`.
- A manual "Fusion Reactor dropped" button opens a screen that ranks evolve, fuse and fission by the game's real rules.
- Reroll tracking was removed, since that call belongs to the player.

![Current: run screen, sprite icons, Fusion Reactor screen, Codex tree](docs/design/stage7-current.png)

---

## 3. Design principles

| Principle | What it means in practice |
|---|---|
| Homage to the game, not a copy | Dark plum panels, thin copper double frames, rose and cream text, gothic pixel titles. All original CSS; no game UI frames, logo or fonts are copied. |
| Real sprites only | Every icon is a real game sprite from `img/`, sourced the same way as the rest of the site. No generated or hand-drawn stand-ins. |
| Pictures over paragraphs | Recipes are shown as trees of sprites joined by lines, not arrow text. Path and effect choices are square sprite tiles. |
| The player stays in charge | The app advises and never takes over. Reroll risk and judging what's worth a reroll are part of the player's skill, so the app does not model them. |
| Tell the truth about the game | Recommendations follow the game's actual rules (Section 6). Unconfirmed community claims are labeled as unconfirmed. |
| Works on every screen | Phone first, plus iPad and laptop layouts. |
| Credit everyone | Credits popup and footer credit the game's developer, Pit Crew, the wiki and the fonts. |

---

## 4. What changed

### 4.1 Visual identity
- [x] "Pit menu" theme modeled on the game's level-up screen: plum panels, copper frames with corner rivets, and a faint swirl texture.
- [x] Fonts: Jacquard 12 (gothic pixel) for titles and Pixelify Sans for body text. Both are bundled locally under the SIL Open Font License, so the site works offline.
- [x] Gothic font for big titles only. It was hard to read at small sizes, so item names, tabs and labels use the pixel font.
- [x] Buttons look like framed plaques that press in when tapped.
- [x] Level marks are small diamonds. Loadout slots look like item sockets.
- [x] All icons are real sprites (Section 5.3).

**Why:** the first draft looked like a generic "tech" dashboard. Matching the game's menus makes the app feel like part of the game.

### 4.2 Layout and responsiveness
- [x] **Phone:** one column, bottom tab bar, panels slide up from the bottom.
- [x] **iPad (768px and up):** panels open as centered framed menus, a floating tab dock, and 2-column Codex and Log.
- [x] **Laptop (1024px and up):** two-column Run screen (loadout and route on the left, level-up picks on the right) and a 3-column Codex.
- [x] Four tabs: Run, Codex, Team, Log.

### 4.3 Interaction fixes (the old popup and tap problems)
- [x] Every center popup is replaced by one reusable panel. It closes on swipe down, a tap outside, or Escape, and it blurs the page behind it.
- [x] One click handler for the whole app, so taps can't fire twice.
- [x] `touch-action: manipulation` removes the double-tap zoom delay.
- [x] Tap targets are at least 44px.
- [x] Safe-area padding keeps the tab bar clear of the iPhone home bar.

### 4.4 Data: Risen Ballbylon
- [x] New file `data/ballbylon.js`: 4 base balls (Beast, Force, Water, Wood), 20 evolutions, 23 passives, 22 evolved passives, 8 characters, and 4 stages.
- [x] Every entry is tagged with the DLC it came from, plus a "Ballbylon on/off" switch.
- [x] Entries not yet checked against the wiki carry a `verify` flag and show a "verify" badge.
- [x] Base game data moved to `data/game-data.js`, unchanged.
- [x] Totals: 25 base balls, 89 evolutions, 77 base passives, 39 evolved passives, 31 characters.

### 4.5 Run mode
- [x] **Start a run:** solo or team (Matchmaker). Pairs that can't go together in the Matchmaker are blocked.
- [x] **Choose a path** from five square tiles:
  - **My build:** up to 3 targets.
  - **Most damage**
  - **Effect:** 12 groups covering all 39 status effects in the data.
  - **Element:** build around one base ball.
  - **Just coach me:** no plan.
- [x] **Route planner** (`coach.js`):
  - Expands every target down to its base balls.
  - Shares ingredients across goals and keeps the route within the ball slot budget.
  - Adds the passive evolutions tied to your hunters.
  - Adapts to team quirks: Sisyphus 4x AOE and status damage, no baby balls, more balls in the air, backline shooters, the 2-slot Hoary Hoarder, and a head start for starting balls.
- [x] **Route panel:** the next goal is drawn as a recipe tree. Other goals show which ingredients you have and a progress bar. You can drop a goal, reorder goals, change your path, or aim for a specific ball mid-run.
- [x] **Level-up picks:** tap what the game offered and the coach ranks it, with one short reason per pick. Route pieces get a "route" badge and their reason shows first.
- [x] **Undo** goes back 20 steps. Every change autosaves. The screen stays awake during a run.
- [x] **End run:** stage, win or loss, and notes. The final build is saved to the Log.

### 4.6 Fusion Reactor (new in this update)
- [x] A **"Fusion Reactor dropped"** button on the Run screen. The player taps it when a reactor drops, and a screen lists every choice the reactor offers, best first:
  - **Recommended:** one card on top.
  - **Other evolutions:** each with its recipe tree.
  - **Fusions:** each pair with its two sprites and the fused result.
  - **Fission:** always listed.
- [x] Taking an option updates the run: an evolution uses up its ingredients and starts at level 1, and a fusion creates a fused ball that keeps both effects.
- [x] Fused balls are drawn from their two real sprites, split down the middle.

**Why manual:** the app can't see the game. A single button is faster than any detection guess, and it puts the decision exactly where the player is already looking.

### 4.7 Codex
- [x] **"This run" view**, ported from my EncyclopediaHighlighter mod: items in the current run, evolutions you can make now, and evolutions that use your balls float to the top with a gold highlight.
- [x] Every recipe is shown as a tree, with rings marking starting balls (gold), owned balls (green) and still-needed balls (faded).
- [x] Existing collection checkmarks carry over, since the app uses the same storage key as the live site.

### 4.8 Log, credits, footer
- [x] **Log:** run cards plus stats (runs, win rate, top hunter). You can edit, delete, or "run again", and export or import all data as JSON.
- [x] **Credits popup:** soft blur behind it, a link to my site, and credit for the game, Pit Crew, the wiki and the fonts.
- [x] **Footer:** a Credits button, "Made by Allena Oglivie out of a mid-run necessity", a portfolio link, and a fan-project disclaimer.
- [x] **DLC sprites:** all 77 Risen Ballbylon sprites (24 balls, 45 passives, 8 characters) are real game art, pulled from the v1.308 game files by Tomas Kirnak for his ball-x-pit-companion. Credit is in sprite-manifest.txt.

---

## 5. Key decisions

### 5.1 Rerolls are the player's call
- **Removed:** reroll settings, odds badges (Likely / Possible / Long shot), the "Reroll now" advice banner, and the "keeps options open" scoring.
- **Why:** deciding whether a reroll is worth it is part of the game's skill. Tracking it made the app feel like it was micromanaging. It also couldn't be accurate, because the starting reroll cost isn't documented anywhere and mods change it.
- **Kept:** the "pivot option" note. It only says when an offered ball unlocks something as strong as the route, and the player decides what to do with that.

### 5.2 Fusion Reactors are reported by the player
- **Removed:** the always-visible Fusion Reactor card and the limited/unlimited fuser setting.
- **Added:** the manual "Fusion Reactor dropped" screen (Section 4.6).
- **Why:** reactor drop rates aren't documented, and the fuser mod makes them unlimited anyway. Asking the player when one drops is accurate for every setup.

### 5.3 Real sprites instead of drawn icons
- **Removed:** the hand-drawn pixel icon set (`draft/icons.js`).
- **Why:** drawn icons looked out of place next to real game art. Every icon now comes from `img/`, gathered the same way as the rest of the site's art.

| Use | Sprite |
|---|---|
| My build | Satan |
| Most damage | Nuclear Bomb |
| Effect | Flash |
| Element, Fusion Reactor | Elemental |
| Just coach me | Magic Staff (passive) |
| AOE | Bomb |
| Burn | Burn |
| Poison | Poison |
| Freeze | Freeze |
| Bleed | Bleed |
| Curse | Dark |
| Lightning | Lightning |
| Charm | Charm |
| Radiation | Radiation Beam |
| Lifesteal | Vampire |
| Summons | Brood Mother |
| Boss killer | Reaper |

### 5.4 Advice, not automation
- An AI that solves the "optimal run for any player" turned out to be too hard: picks are random and there are thousands of fusion outcomes, most with undocumented stats.
- So the coach is a rule engine plus build knowledge. It's predictable, explainable, and easy to tune. All weights live in one object in `app.js` (`W`), and the planner lives in `coach.js`.

### 5.5 Damage numbers are estimates
- "Most damage" ranks evolutions by an estimate read from each ball's description: damage ranges, per-second effects, AOE, and tier.
- The app labels it as an estimate. It's for ranking options, not exact in-game damage.

---

## 6. Game rules the coach follows

Sources: ballxpit.wiki.gg (Fusion Reactor, Fusion Mechanics, Balls, Passives, Exorcist), PlayerEcho, Treyex Gaming, Dexerto, Steam community discussions.

- [x] A ball can never be dropped, sold or removed. Only evolution or fusion at a Fusion Reactor frees a slot.
  - The coach warns when a pick would hold a slot your route needs.
  - "Remove" in the app only fixes a wrong tap.
- [x] Base balls and passives level from 1 to 3. Level 3 is required for both evolution and fusion.
- [x] **Evolution:** every named ingredient must be at level 3. The new ball starts at level 1 and can be leveled, then evolved again or fused.
- [x] **Fusion:**
  - Needs two different, unfused, level 3 balls (base or evolved).
  - Pairs that share a two-ball recipe can only evolve.
  - A fused ball is final: it can't be fused again or evolved.
  - It keeps both effects. Passives can't be fused.
- [x] **Fission:** always offered. It gives random level-ups.
- [x] **Furnace** (Risen Ballbylon): fused balls, not evolutions, can reach level 5.
- [x] **Banish** only removes an offered choice for the current level run. It never removes a ball you own.
- [x] **Super ball:** the strongest single ball you can make is two evolutions fused together (example: Sun x Virus on the Empty Nester).

### How the reactor screen ranks options
1. An evolution that is your next route goal, or a step toward one (example: Bomb on the way to Nuclear Bomb).
2. The stronger of the best clean evolution or the best clean fusion.
   - A **clean fusion** is two balls that no longer feed any open evolution and that the route doesn't need.
   - Super balls (two evolutions) rank highest.
3. Otherwise Fission, with a note on why.
4. Any fusion that would spend a ball the route still needs is shown with a warning, never recommended.

---

## 7. Open questions (unconfirmed, labeled in the app)

| Question | Why it matters | How to settle it |
|---|---|---|
| How often Fusion Reactors drop | It limits how large a route is safe without mods | Not needed while reactors are reported by hand |
| Starting reroll cost | It would decide when a reroll is worth gold | Not needed: rerolls are the player's call |
| How fused balls reach levels 4 and 5 with the Furnace | It decides whether level-ups for a fused ball are worth taking past 3 | Test run with the Furnace |
| Whether the Empty Nester skips ball cooldowns | It would make self-destructing balls (Bomb, Dark) top picks for her | Test run with Empty Nester |
| Whether fusion order matters (Stone and Erosion) | One wiki page reports 400% vs 5% damage depending on order | Test both orders; the app shows a warning on that pair for now |

---

## 8. Mods and future integration

- **Mods in use:**
  - EncyclopediaHighlighter 1.2.3: mine. It reads the current run from `BattleSaveData`, then highlights those items and moves them to the top of the in-game Encyclopedia.
  - Free Reroll, Fuser Consumable, Fast Ballz, Ballz Back 2 Me, Crassus Ballz, Experience Multiplier, Auto Pickup Drops: all by simonfilth.
- **Ported to the app:** EncyclopediaHighlighter's "this run first" behavior, as the Codex "This run" view.
- **Possible next step: live sync.**
  - A small addition to my BepInEx plugin would run a local server on `127.0.0.1` with a token, a list of allowed origins, and CORS headers.
  - That server would send the current run (balls, levels, fused flags, passives, hunters) and accept on/off toggles for mod features.
  - The site would reach it after Chrome's one-time "local network access" prompt.
  - A phone would open the page served by the plugin itself on the local network.
  - A static website can't start the game or run terminal commands by itself. A small launcher script would handle swapping mod DLLs and starting the game through a `steam://` link.

---

## 9. File map

| File | Purpose |
|---|---|
| `data/game-data.js` | Base game data, extracted unchanged from the original `index.html` |
| `data/ballbylon.js` | Risen Ballbylon data, DLC tags, stage list |
| `index.html` | App shell, footer |
| `design-system/tokens.css` | Every color, font and spacing value |
| `app.css` | Pit menu theme, responsive layouts, trees, tiles, reactor screen |
| `js/core.js`, `js/boot.js`, `js/view-*.js` | Saved data, router and one file per screen |
| `js/rules.js`, `js/planner.js` | Game rules, and the look-ahead that ranks level-ups. Tested without a browser |
| `js/mod.js`, `js/qr.js` | Connection to the mod, shared history, QR code for phones |
| `coach.js` | Effects catalog, chains, power estimate, team fit, route planner, reactor rules |
| `fonts/` | Jacquard 12 and Pixelify Sans (OFL) |
| `sw.js`, `manifest.json`, `icons/` | Offline support and installing |
| `mod/` | The BepInEx mod that reads the run from the game |
| `tools/` | Tests, screenshots and a stand-in for the mod |
| `img/` | Real game sprites used for every picture and icon |
| `docs/design/` | Design process screenshots used in this document |

---

## 10. Before shipping

- [x] Push the branch and open a pull request
- [ ] Go through `TESTING.md` on a phone and a laptop
- [ ] Verify Risen Ballbylon entries against ballxpit.wiki.gg and clear the `verify` flags
- [ ] Add sprites for the new DLC items to `img/` (same naming as `sprite-manifest.txt`)
- [ ] Settle the open questions in Section 7 with test runs
- [x] Move the draft into `index.html` once approved
