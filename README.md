# Bangle.js 2 apps

My own apps for my Bangle.js 2 watch (firmware 2v29).

## Apps

| Folder | What it is |
|---|---|
| `bigclock/` | **Big Clock**: 24-hour time as four huge digits (hours above minutes, e.g. 18 over 20), nothing else on screen. Font: Atkinson Hyperlegible Next ExtraBold (Braille Institute, OFL). Uses the watch's light/dark theme. Set as the default clock. **Swipe left or right** for screen 2: the day (`THU`) over month-day (`12-17`). Swipe again for screen 3: a battery gauge with a lightning bolt, over the percentage (e.g. `64%`). Screen 4 is a **Koch Morse trainer**: the level number over the newest character (e.g. `3` over `R`). Swipe up/down to change level (1-40, G4FON/IZ2UUF order `KMRSUAPTLOWI.NJEF0YV,G5/Q9ZH38B?427C1D6X`); **press the button** (or tap) to start random 5-character groups from the first <level> characters at 20 wpm, each shown big with its dots and dashes as it buzzes, light on; press again (or tap) to stop (10 minutes at most). Screen 5 is a **Morse lookup**: a character on the left and its code on the right; swipe up/down through A-Z, 0-9, `.,/?=+-:;'"()!&@` and the prosigns AR AS BK BT CL CT KN SK SN SOS HH (name with overbar on top, one row of code per letter underneath; played run together). Press the button (or tap) to play it over and over with a 1 s pause; press again to stop. The light stays on there (up to 5 idle minutes). Dots buzz 1.5 dits long (timing unchanged) so they're easier to feel. Screen 6 is a **wadokei** (Japanese temporal time): day (dawn to dusk twilight, sun 7.36 deg below the horizon as in Edo practice) and night are each split into six equal hours numbered 6 5 4 9 8 7, each with its zodiac animal (Rabbit at sunrise, Horse at noon, Rooster at sunset, Rat at midnight), shown as number + animal silhouette (Noto Color Emoji) + name, over a bar in thirds that fills smoothly through the hour. Sunrise/sunset are computed on the watch (sunrise equation, -0.833 deg); the location starts at Hednesford and is refreshed by GPS once a day while walking (50+ steps in a minute; GPS on for up to 3 minutes; retries after 2 hours). Further screens: an **analog face** (two thick hands, no numbers), **sunrise/sunset** times (big digits under horizon icons, standard -0.833 deg), **moon phase** (drawn disc, WAX/WANE/NEW/FULL and % lit, mean synodic month), and the **last GPS fix** (date, time, lat/lon; Hednesford until the first fix). Order swiping left from the clock: analog, date, sun, moon, wadokei, battery, GPS, Koch, lookup. It stays on whichever screen you left it on. The clock **takes over the button** (v0.07): it clears every other BTN1 watch and sets `btnLoadTimeout: 0`. A quick press only wakes the watch; **double-click** (second click within 1.6 s) to feel the screen in Morse (20 wpm, standard spacing, timed against the clock). While sending, the light stays on and the screen shows each character big (digits and A-Z in `abc.img`) with its dots and dashes as a column on the right (read top to bottom; elements 28 px tall, dot 32 px wide, dash 72 px), filling in as they buzz; any press stops it. **Hold 3 s** for the app list. The widget bar is hidden (widget draw functions stubbed). `bigclockMorse()` triggers the Morse over Bluetooth. |
| `ukdst/` | **UK Summer Time**: a boot file that gives the watch the UK daylight-saving rules, so it switches to BST at 01:00 GMT on the last Sunday in March and back on the last Sunday in October with no phone. |

## Building

```
python3 -m venv .venv && .venv/bin/pip install bleak pillow   # once
.venv/bin/python tools/make_bigclock.py     # redraws the digits, day/date images, icon and previews
```

Size and stretch are set at the top of `tools/make_bigclock.py` (W, H, MAX_STRETCH). If you change W or H, change them in `bigclock/app.js` too.

## Uploading (straight from the NUC over Bluetooth)

The watch must be awake and **not** connected to the phone (Gadgetbridge or the Bangle app), because it only takes one connection at a time.

```
.venv/bin/python tools/upload.py bigclock --default-clock
.venv/bin/python tools/ask.py 'E.getBattery()'      # run any line of JS on the watch
.venv/bin/python tools/screenshot.py shot.png        # save what's on the watch screen as a PNG
```

`upload.py` reads the app's `metadata.json`, writes each file into the watch's storage, writes the `.info` file for the launcher, sets it as the default clock if asked, rebuilds the boot code if the app has a `.boot.js` file, and restarts the clock.

Other ways to install: the Espruino Web IDE (https://www.espruino.com/ide/) in Chrome, or the App Loader (https://banglejs.com/apps/) with a fork of BangleApps. `metadata.json` follows the App Loader format.

## Undoing it

Settings → System → Clock on the watch: pick another clock. Or uninstall Big Clock in the App Loader.

## Keeping the time right (no phone)

`tools/settime.py` sets the watch's clock from the NUC's clock, which is kept exact from the internet. It measures the drift first and allows for the Bluetooth delay. A systemd user timer runs it every 2 hours and does nothing if the watch is out of range:

```
cp tools/bangle-settime.{service,timer} ~/.config/systemd/user/
systemctl --user daemon-reload && systemctl --user enable --now bangle-settime.timer
tail ~/.local/state/bangle-settime.log
```

UK summer time is handled on the watch by `ukdst/`.

## Known problems

**Button trigger for Morse (17 Dec 2026; FIXED in v0.07 by taking the button over).** The clock uses `Bangle.setUI({mode:"custom", clock:1, btn: ...})` plus its own `setWatch(BTN1, edge "both")` to tell a quick press from a hold. On firmware 2v29 the button never reaches that watch in practice:
- with no `btn` option, a press reloaded the clock (all JS globals were wiped right after the press-down), so nothing seemed to happen;
- with `btn: function(){}`, every press opens the app list at once.
There is also a native rising-edge watch on BTN1 (D17) that the firmware adds. Things to try next: plain `setWatch` without `setUI`; `Bangle.setUI` with `btnRelease`; watching `Bangle.on("lock")`/press timing on the watch; or reading the 2v29 setUI source.
