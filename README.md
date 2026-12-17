# Bangle.js 2 apps

My own apps for my Bangle.js 2 watch (firmware 2v29).

## Apps

| Folder | What it is |
|---|---|
| `bigclock/` | **Big Clock**: 24-hour time as four huge digits (hours above minutes, e.g. 18 over 20), nothing else on screen. Font: Atkinson Hyperlegible Next ExtraBold (Braille Institute, OFL). Uses the watch's light/dark theme. Set as the default clock. |

## Building

```
python3 -m venv .venv && .venv/bin/pip install bleak pillow   # once
.venv/bin/python tools/make_bigclock.py     # redraws the digits, icon and previews
```

Size and stretch are set at the top of `tools/make_bigclock.py` (W, H, MAX_STRETCH). If you change W or H, change them in `bigclock/app.js` too.

## Uploading (straight from the NUC over Bluetooth)

The watch must be awake and **not** connected to the phone (Gadgetbridge or the Bangle app), because it only takes one connection at a time.

```
.venv/bin/python tools/upload.py bigclock --default-clock
.venv/bin/python tools/ask.py 'E.getBattery()'      # run any line of JS on the watch
```

`upload.py` reads the app's `metadata.json`, writes each file into the watch's storage, writes the `.info` file for the launcher, sets it as the default clock if asked, and restarts the clock.

Other ways to install: the Espruino Web IDE (https://www.espruino.com/ide/) in Chrome, or the App Loader (https://banglejs.com/apps/) with a fork of BangleApps. `metadata.json` follows the App Loader format.

## Undoing it

Settings → System → Clock on the watch: pick another clock. Or uninstall Big Clock in the App Loader.
