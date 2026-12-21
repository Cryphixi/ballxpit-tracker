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
| `ElapsedTime` | float (seconds) | `time` |
| `NumKills` | int | `kills` |
| `CompletedLevel` | bool | `cleared`, end `result` |
| `IsEndless` | bool | `endless` |
| `Seed` | int | part of `runId` (a new seed means a new run) |

## Hunters

| Class | Member | Kind | Used for |
|---|---|---|---|
| `CharBattleInst` | `Type` (`CharType`) | field | first hunter |
| `CharBattleInst` | `CombinedTypes` (`List<CharType>`) | field | second hunter in a Duo |

Which hunter is "first" in a Duo, and whether `CombinedTypes` also repeats `Type`, is **unconfirmed**.
The mod removes repeats either way.

## Balls and passives

| Class | Member | Kind | Used for |
|---|---|---|---|
| `UpgradeInst<T>` (base of both) | `Lvl` (int) | field | `level` |
| `UpgradeInst<T>` | `CombinedHeroes` (`List<HeroType>`) | field | `parts` of a fused ball |
| `HeroInst` | `Type` (`HeroType`) | field | ball name |
| `HeroInst` | `StatData` (`List<HeroStatData>`) | field | damage, launches, kills |
| `HeroStatData` | `BounceDmgDealt`, `StatusEffectDmgDealt`, `AltDmgDealt`, `AOEDmgDealt`, `NumLaunches`, `NumKills` (int) | field | `damage` is the sum of the four damage counters |
| `PassiveInst` | `Type` (`PassiveType`) | field | passive name |
| `PassiveInst` | `StatData` (`List<PassiveStatData>`) | field | |
| `PassiveStatData` | `BonusDamage` (int) | field | passive `damage` |

**Unconfirmed until tested in game:**
- That the damage sum matches the number on the game-over screen (`GameOverBallStatItem.TxtDamage`).
- Whether `CombinedHeroes` lists every fused part or only the added ones. The mod sends what it finds; the site joins it with the ball's own name.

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
| `LevelUpUI` | `Type` (`LevelUpType`: `kNormal kFuser kBonusBall kBonusPassive`) | field | offers are read only on `kNormal` screens; sent as `screen` |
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
