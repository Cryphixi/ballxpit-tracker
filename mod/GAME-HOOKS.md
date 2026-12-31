# Game hooks used by BallxPitTracker

Every game class, field and call the mod uses, and where it was found. Nothing here was guessed:
each name was read from the BepInEx interop assembly `BepInEx/interop/Assembly-CSharp.dll`
(decompiled with `ilspycmd`), and the project compiles against it.

**Version caveat.** The interop files on the development PC are dated **Aug 15 2026**. The game was
updated on **Nov 21 2026** (Risen Ballbylon). BepInEx rebuilds interop on the next working launch.
The older enums (`HeroType`, `PassiveType`, `CharType`, `LevelType`) have no DLC entries, so the mod
never uses enum *names*. It turns a type number into a name through `InfoDB` (below), which also covers
DLC content. Rebuild the mod after the interop refresh and recheck this list (see "Rechecking").

**No patches.** The mod uses no Harmony patches. It reads fields twice a second from its own
`MonoBehaviour.Update` on the main thread. Interop fields are direct memory reads, so no game code
runs. The only calls into game libraries are `List<T>.Count` and the list indexer (Il2CppSystem),
and Unity's `== null` check. Every read is wrapped: a failure logs one warning and that piece of data
is left out.

## Is a run on?

| Class | Member | Kind | Used for |
|---|---|---|---|
| `GameMgr` | `static I` | field | present only in a battle; `null` means "not in a run" |
| `GameMgr` | `CurState` (`GameState`) | field | `kLevelUp` gates offers; `kGameOver` ends a run |
| `GameMgr` | `_enteredGameOver` (bool) | field | second end-of-run signal |
| `GameOverUI` | `static I`, `_isRunning` (bool) | field | third end-of-run signal (game-over screen up) |
| `GameState` | `kPlaying kGameOver kLevelUp kPaused kPickTreasure kFoundBlueprint kBonusBall kBonusPassive kFoundEgg kRevive kEndingGame kEnteringLvl` | enum | sent as `state` |

## The run (`BattleSaveData.I`)

| Member | Type | Sent as |
|---|---|---|
| `static I` | `BattleSaveData` | |
| `CurChar` | `CharBattleInst` | hunters (below) |
| `CurLevel` | `LevelType` | stage fallback |
| `CurDifficulty` | int | `difficulty` |
| `CurNGPlusLvl` | int | `ngPlus` |
| `Heroes` | `List<HeroInst>` | `balls` |
| `Passives` | `List<PassiveInst>` | `passives` |
| `UpgradeLvl` | int | `level` (player level) |
| `ElapsedRealTime` | float (seconds) | `time`: the results screen's "Final Time", with the seconds cut, not rounded. It keeps counting on that screen, so the mod keeps the value from the moment the run ended |
| `ElapsedTime` | float (seconds) | `gameTime` (stops on menus; the screen's DPS column divides by it) |
| `BabyNumLaunched`, `BabyDamageDealt` | int | `baby` (the baby-ball row on the results screen). `BabyKills` stays 0 in a real run, so it isn't sent |
| `OldHeroes` | `List<HeroInst>` | `merged`: balls used up by an evolution or fusion |
| `StatUtl.GetMaxHeroes()`, `StatUtl.GetMaxPassives()` | static int getters | `slotsBalls`, `slotsPassives` |
| `NumKills` | int | `kills` |
| `CompletedLevel` | bool | `cleared`, end `result` |
| `IsEndless` | bool | `endless` |
| `Seed` | int | part of `runId` (a new seed means a new run) |

## Hunters

| Class | Member | Kind | Used for |
|---|---|---|---|
| `CharBattleInst` | `Type` (`CharType`) | field | first hunter |
| `CharBattleInst` | `CombinedTypes` (`List<CharType>`) | field | second hunter in a Duo |

In a Duo of The Warrior and The Itchy Finger (picked in that order) both were read, in that order.
The mod removes repeats either way.

## Balls and passives

| Class | Member | Kind | Used for |
|---|---|---|---|
| `UpgradeInst<T>` (base of both) | `Lvl` (int) | field | `level` = `Lvl + 1` (the game stores levels from 0 and shows them from 1) |
| `UpgradeInst<T>` | `CombinedHeroes` (`List<HeroType>`) | field | `parts` of a fused ball |
| `HeroInst` | `Type` (`HeroType`) | field | ball name |
| `HeroInst` | `Id`, `ParentId` (int) | field | `id`, and `into` for a merged ball |
| `HeroInst` | `StatData` (`List<HeroStatData>`) | field | damage, launches, kills |
| `HeroStatData` | `BounceDmgDealt`, `StatusEffectDmgDealt`, `AltDmgDealt`, `AOEDmgDealt`, `NumLaunches`, `NumKills` (int) | field | `damage` is the sum of the four damage counters |
| `PassiveInst` | `Type` (`PassiveType`) | field | passive name |
| `PassiveInst` | `StatData` (`List<PassiveStatData>`) | field | |
| `PassiveStatData` | `BonusDamage` (int) | field | passive `damage` |

**Confirmed in game** (solo Warrior, The BONExYARD+, 21 Dec 2026, a loss):
- Damage and launches of all five balls matched the Game Over screen exactly; so did kills and the result.
- Levels: `Lvl` 2 is shown as "Level 3", for balls and passives.
- Offers, hunter and stage names matched the screen. Names can contain tags (`THE BONE{[x]}YARD`); the mod keeps the text inside.
- The save had 5 ball and 5 passive slots, not 4.

**Confirmed in game** (Duo, The BONExYARD on Fast+, 25 Dec 2026, cleared, with eight other mods loaded):
- Opening picks, level-up offers, levels and the 5 + 5 slots matched the screen.
- Two evolutions (Sun, Hemorrhage) start at level 1 and their ingredients leave `Heroes`. A fusion (Earthquake x Brood Mother)
  stays at level 3; `Type` is the first ball and `CombinedHeroes` lists only the added one.
- Launches and damage of all five balls, the baby balls, Slingshot and Upturned Hatchet matched the results screen exactly; so did kills.
- The Fusion Reactor's "N available" counts every pair of unfused balls, even pairs with a recipe. Fusing such a pair is refused:
  "These two balls already form an evolution, you can't fuse them normally."

**Confirmed in game** (Duo, The BONExYARD on Fast+, 26 Dec 2026, a loss, with no other mods loaded):
- `OldHeroes`, `Id` and `ParentId`: all eight merged balls were listed with the right parent, launches and damage, the same tree as the
  results screen. That includes a ball evolved twice (Burn and Light, Sun, Black Hole) and an evolved ball that was fused (Vampire Lord).
- `time` at the end: 972.3 s, shown as 16:12. It stayed there while the results screen was open.
- Kills, the baby balls and all three passives (Hourglass, Turret, Magic Staff) matched exactly.
- `kRevive` (the "You Died" question) isn't an end: nothing is recorded until the revive is declined. Accepting it hasn't been tried.
- Without other mods, picking up a Fusion Reactor opens its screen by itself (`kPickTreasure`). Fission's levels arrive as normal levels.
- F9 shows and hides the box.

**Unconfirmed:**
- Whether "Continue Expedition" keeps the same `Seed`, and so the same `runId`. The mod expects it to, and reports the later end again.
- In the first run Turret (118,986 against 118,942) and Slingshot (23,140 against 23,048) were slightly high. The later runs matched.
  Reading late is a likely cause, not a proven one.

## Names (`InfoDB.I`)

| Class | Member | Kind | Used for |
|---|---|---|---|
| `InfoDB` | `static I` | field | |
| `InfoDB` | `Heroes` (`HeroInfo[]`) | field | `HeroInfo.Type` to `UpgradeInfo.Name` |
| `InfoDB` | `Passives` (`PassiveInfo[]`) | field | `PassiveInfo.Type` to `Name` |
| `InfoDB` | `Chars` (`CharInfo[]`) | field | `CharInfo.Type` to `CharInfo.Name` |
| `InfoDB` | `Levels` (`LevelInfo[]`) | field | `LevelInfo.Type` to `LevelInfo.Name` |
| `UpgradeInfo` | `Name` (string) | field | ball, passive and offer names |
| `LevelMgr` | `static I`, `CurLevelInfo` (`LevelInfo`) | field | stage name |

A type with no name in `InfoDB` is sent as `ball#57` and logged once. The site shows such a name
as it is and labels it "not in the tracker's data".

## Level-up offers

| Class | Member | Kind | Used for |
|---|---|---|---|
| `LevelUpUI` | `static I` | field | |
| `LevelUpUI` | `Type` (`LevelUpType`: `kNormal kFuser kBonusBall kBonusPassive`) | field | offers are read on every type but `kFuser`; sent as `screen` |
| `LevelUpUI` | `_choices` (`List<UpgradeChoice>`) | field | the offered items |
| `UpgradeChoice` | `Type` (`UpgradeType`: `kHero kPassive kPet`) | field | `kind` |
| `UpgradeChoice` | `Info` (`UpgradeInfo`) | field | `name` |
| `UpgradeChoice` | `IsNew` (bool) | field | `isNew` |

## DLC ownership (Steam, not the game)

The game's `com.rlabrecque.steamworks.net.dll` has no `SteamApps` class (stripped in the build), and
the game code has no DLC check. The mod calls Steam's flat C API in the `steam_api64.dll` the game
already loaded (`Balls_Data/Plugins/x86_64`), using exports confirmed in that file:

- `SteamAPI_SteamApps_v008`
- `SteamAPI_ISteamApps_GetDLCCount`
- `SteamAPI_ISteamApps_BGetDLCDataByIndex` (finds the DLC whose name contains "Ballbylon")
- `SteamAPI_ISteamApps_BIsSubscribedApp`

These run once 15 seconds after start, then every 10 minutes, on a background thread. Without Steam,
`owned` is `null` and the site keeps your own switch.

## Fields seen but not used

- `GameOverBallStatItem.TxtDamage`, `GameOverUI.BallStatItemPool`: the game-over screen's own numbers.
  These could be read to confirm the damage sum; reading UI text was left out of v0.1.
- `LevelUpUI._rerollCost`, `BattleSaveData.NumLvlUpRerolls`: rerolls. The tracker does not track rerolls.

## DLC text in the site

`data/ballbylon.js` descriptions come from the English localization in `Balls_Data/resources.assets`
(I2 Localization terms `Generated/hupg_<name>_desc` for balls and `Generated/pass_<name>_desc` for
passives, matched by their `_name` term). Numbers in that text are placeholders like
`{[min_damage]}`, filled in by the game at runtime, so the site shows them as `?`.

## Rechecking after a game update

1. Launch the game once with BepInEx working so `BepInEx/interop` is rebuilt.
2. `dotnet build -c Release` in `mod/`. A renamed or removed field fails the build and names the field.
3. `ilspycmd -p -o decomp BepInEx/interop/Assembly-CSharp.dll`, then check the tables above.
