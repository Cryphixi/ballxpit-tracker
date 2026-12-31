# Testing by hand

The automatic tests (`cd tools`, then `npm test`) cover the rules, the screens and the mod's server. This list covers
what they can't: the real game, a real phone and the real site. Plan about an hour, mostly spent playing.

Write down for each part: date, device and browser, pass or fail, and what you saw.

## Before you start

- [ ] The mod is installed (`mod/README.md`) and the game starts from Steam.
- [ ] `BepInEx/LogOutput.log` says `BallxPit Tracker 0.1.0 loaded` and has no `[tracker]` warnings.
- [ ] The laptop and the phone are on the same Wi-Fi.
- [ ] On the site, **Log > Export data** saved a copy of your data, in case you want to go back.

## 1. The site after the update (laptop)

- [ ] Open https://cryphixi.github.io/ballxpit-tracker/ in the browser you already used. Your ticked items and team are still there.
- [ ] Close it, turn Wi-Fi off and open it again. It still opens, with pictures. Turn Wi-Fi back on.
- [ ] Tab through the page with the keyboard. You can always see where you are.

## 2. Connect the laptop

- [ ] Start the game. On the site: **Log > Connect the mod > Find the mod**.
- [ ] If Chrome or Edge asks to reach devices on your local network, allow it. Write down what it asked. *(Never tested on the live site.)*
- [ ] A 6-digit code shows at the top right of the game. Type it and press **Pair**. The page says "Connected to the mod".
- [ ] It says whether you own Risen Ballbylon, and that's right.
- [ ] **F9** in the game shows and hides the tracker's box.

## 3. Solo Warrior run (laptop)

- [ ] **Team**: Solo, Warrior. Set Hemorrhage as the goal and start the run on the site.
- [ ] Start a solo Warrior run in the game. The Run screen follows it: hunter, stage, Bleed.
- [ ] The number of ball and passive slots matches the game.
- [ ] At three level-ups, the choices on the site match the game, and the coach marks one as best.
- [ ] At a Fusion Reactor, every evolution and fusion the site offers can be made in the game.
- [ ] After an evolution or fusion, the site shows the new ball at the right level.
- [ ] The site never tells you to drop a ball.
- [ ] End the run. On the site, the Check step matches the results screen: time, result, and damage for every ball.
- [ ] "Before merging" shows the balls you used up, with the same damage as the results screen.
- [ ] Save it. It's in **Run history** once.

## 4. Connect the phone

Do this once with Android Chrome and once with iPhone Safari if you can. *(Neither has been tested on a real phone.)*

- [ ] On the laptop, **Log > Connect the mod** shows an address and a QR code. Scan it.
- [ ] If Windows asks about the firewall, allow **Private networks**. Write down whether it asked.
- [ ] The tracker opens on the phone. Press **Find the mod** and type the new code from the game.
- [ ] The run you saved on the laptop is in the phone's **Run history**.

## 5. Duo run (phone)

- [ ] Start a Duo run in the game with the phone beside you.
- [ ] The phone shows both hunters and both starting balls.
- [ ] Balls, levels and choices keep up while you play, within about a second.
- [ ] Everything is easy to tap with a thumb, nothing is cut off and the page doesn't scroll sideways.
- [ ] Lock the phone for a minute, then unlock it. It catches up by itself.
- [ ] End the run and save it on the phone. It also shows up on the laptop, once.
- [ ] Delete that run on the phone. It disappears on the laptop too.

## 6. Things that can go wrong

- [ ] Close the game while the site is connected. The site says it lost the mod. Start the game again and it reconnects.
- [ ] Win a run and pick **Continue Expedition**. The site keeps the same run, and the later end replaces the first one. *(Not tested yet.)*
- [ ] Die and accept the revive. The run goes on and isn't saved twice. *(Not tested yet.)*
- [ ] Set `Server.AllowLan = false` in the mod's config and restart the game. The laptop still connects and the phone can't.

## 7. Phone without the mod

- [ ] Open the live site on the phone and choose "Add to Home Screen" or "Install app". It opens like an app, with the right icon.
- [ ] Turn on airplane mode. It still opens.
- [ ] **Log > Take a photo of the screen** opens the camera, and you can type the numbers beside the picture.

## What has been checked in the real game

| Date | Run | Result |
|---|---|---|
| 21 Dec 2026 | Solo Warrior, The BONExYARD+, a loss | Balls, kills and levels matched. Two passives were slightly off; that hasn't come back since |
| 25 Dec 2026 | Duo, The BONExYARD Fast+, cleared, eight other mods on | Matched, apart from merged balls and the last second of the clock, both fixed since |
| 26 Dec 2026 | Duo, The BONExYARD Fast+, a loss, no other mods | Everything matched, including merged balls and the final time |

Details and field names are in [mod/GAME-HOOKS.md](mod/GAME-HOOKS.md).
