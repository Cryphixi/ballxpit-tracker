# BallxPit Tracker mod

A BepInEx 6 (IL2CPP) plugin for BALL x PIT that sends your run to the BALL x PIT Tracker site while
you play: hunters, balls with levels and fused parts, passives with levels, stage, level-up offers,
end-of-run stats (damage per ball, result, time) and whether you own Risen Ballbylon.

**Read only.** It changes nothing in the game and never touches your save files. It patches no game
methods; it only reads. Its own files (paired devices, shared run history, last run) live in
`BepInEx/config/BallxPitTracker/`. If a game field is missing after an update, it logs a warning and
leaves that piece out. It does not crash the game.

## Install

1. Install [BepInEx 6 bleeding-edge for IL2CPP](https://builds.bepinex.dev/projects/bepinex_be) in the game folder,
   and start the game once so BepInEx builds its files. Tested with **6.0.0-be.794** (Windows x64); other builds may not work.
2. Copy the `BallxPitTracker` folder (the DLL and its `site` folder) into `BALLxPIT/BepInEx/plugins/`.
   There is no ready-made download yet: see [Build](#build), which makes this folder and can install it for you.
3. Start the game. The first time, Windows may ask whether the game can use your network. Allow
   **Private networks** if you want to use a phone; skip it if you only use the PC.

**If no mod loads** (no new `BepInEx/LogOutput.log`): start the game from Steam, not by opening `Balls.exe`.
When `Balls.exe` is opened while Steam is closed, the game starts Steam, and Steam then carries a
setting that tells BepInEx to stay off for every later launch. Quit Steam fully, open it again, and start the game from it.

## Your network

With the default settings the mod listens on your home network, so a phone can connect. Anyone on that network can
open its page, but reading runs needs a code shown in the game. The connection is plain `http`, so don't use it on
public Wi-Fi. For this PC only, set `Server.AllowLan` to `false`. The mod sends nothing to the internet.

## Connect

**On the PC.** Open the tracker, go to **Log > Connect the mod** and press **Find the mod**.
A 6-digit code appears at the top right of the game for 2 minutes. Type it on the site.
Chrome and Edge may ask to let the site reach devices on your local network. Allow it: that's how
the site talks to the mod at `http://127.0.0.1:47821`.

**On a phone (same Wi-Fi).** Phone browsers won't let a secure site (GitHub Pages) talk to a plain
`http://` address on your network, so the mod serves its own copy of the site. On the PC's tracker
page, the Connect panel shows that address and a QR code; in the game, **F9** shows it too.
Open it on the phone, press **Find the mod**, and type the new code from the game. This works in
Android Chrome and iPhone Safari. The phone copy has no offline mode (that needs https).

**History is shared.** Runs logged on any paired device are kept by the mod and synced to the others
when they connect. Deleting a run on one device deletes it on the others.

## Settings

`BepInEx/config/allena.ballxpittracker.cfg`

| Setting | Default | What it does |
|---|---|---|
| `Server.Port` | `47821` | Port for the mod's server. Change the site's Port field to match. |
| `Server.AllowLan` | `true` | Listen on your home network for phones. `false` = this PC only. |
| `Server.SiteOrigins` | `https://cryphixi.github.io` | Web pages allowed to read run data, separated by commas. The mod's own copy and `http://localhost` pages are always allowed. |
| `General.ShowKey` | `F9` | Shows or hides the in-game box with the phone address and paired devices. |

Forget a device: press **Disconnect this browser** on it, or delete `devices.json` to forget all of them.

## Build

Needs the .NET SDK (6 or later) and the game with BepInEx installed (for `BepInEx/interop`).

```powershell
.\build.ps1             # mod\dist\BallxPitTracker  (DLL + site copy)
.\build.ps1 -Install    # also copies it into the game's BepInEx\plugins
.\build.ps1 -GameDir "D:\Games\BALLxPIT"
```

`dotnet build -c Release` builds only the DLL. The game classes and fields it reads are listed in
`mod/GAME-HOOKS.md` in the repository. After a game update, launch the game once, rebuild, and recheck that list.

## Protocol (version 1)

Plain HTTP on `Port`. Data endpoints need `Authorization: Bearer TOKEN`, or `?token=` for the event stream.

| Request | Answer |
|---|---|
| `GET /status` | `{app, version, protocol, authorized, pairing, inRun, lan[]}`; with a token also `dlc {owned, name, source}` and `devices` |
| `POST /pair/start` | shows a code in game for 2 minutes |
| `POST /pair {code, device}` | `{token}`, or 403 `wrong-code`, `too-many` (after 5 wrong tries), `no-code` |
| `POST /unpair` | forgets this token |
| `GET /run` | the run being played (see `RunSnap` in `src/GameReader.cs`) |
| `GET /runs/last` | the latest end-of-run record (see `EndOfRun` in `src/TrackerBehaviour.cs`), or 404 |
| `GET /events` | Server-Sent Events: `run` on every change (and every 5 s), `end` when a run ends |
| `GET /history`, `POST /history {runs, deleted}` | the shared history, merged by run id; the newer `updatedAt` wins |
| anything else | a file from the site copy |

Some fields need a word. A field the game can't give is left out.

| Field | Meaning |
|---|---|
| `level` of a ball or passive | as shown in the game, from 1 |
| `slotsBalls`, `slotsPassives` | how many balls and passives this save can hold in a run |
| `offers`, `screen` | the cards on a level-up (`kNormal`) or on the picks that open a run (`kBonusBall`, `kBonusPassive`) |
| `time`, `gameTime` | seconds. `time` is the game's Final Time and stops when the run ends; `gameTime` stops on menus |
| `baby` | `{launches, damage}` of all baby balls together |
| `merged` | balls used up by an evolution or fusion, with the damage they did before it. `into` is the `id` of the ball they became |

## Testing without the game

- `tools/mock-mod/server.mjs` (`npm run mock` in `tools/`) speaks the same protocol and replays a
  recorded run from `tools/mock-mod/recordings/`.
- `mod/harness` runs the mod's real server, pairing and history code outside the game; `tools/tests/mod-real.test.mjs` drives the site against it.
- Neither proves the game reading (`GameReader.cs`). That needs a real run in the game.
