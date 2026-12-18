#!/usr/bin/env python3
"""Upload a Bangle.js app straight from this computer over Bluetooth.

Usage: tools/upload.py bigclock [--default-clock] [--name "Bangle.js 1234"] [--address F0:...]

Reads <app>/metadata.json, writes each storage file to the watch, writes the
.info file so the launcher knows about it, and optionally makes it the
default clock. Uses the Nordic UART service, like the Espruino Web IDE.
"""
import argparse, asyncio, base64, json, sys
from pathlib import Path
from bleak import BleakScanner, BleakClient

RX = "6e400002-b5a3-f393-e0a9-e50e24dcca9e"   # we write here
TX = "6e400003-b5a3-f393-e0a9-e50e24dcca9e"   # watch replies here
ROOT = Path(__file__).resolve().parent.parent
CHUNK = 768                                    # bytes of file per command


def commands(app_dir, default_clock):
    meta = json.loads((app_dir / "metadata.json").read_text())
    app_id = meta["id"]
    cmds = []
    for f in meta["storage"]:
        data = (app_dir / f["url"]).read_bytes()
        total = len(data)
        for off in range(0, total, CHUNK):
            part = base64.b64encode(data[off:off + CHUNK]).decode()
            if off == 0:
                cmds.append(f'require("Storage").write({json.dumps(f["name"])},atob("{part}"),0,{total});')
            else:
                cmds.append(f'require("Storage").write({json.dumps(f["name"])},atob("{part}"),{off});')
    info = {"id": app_id, "name": meta["name"], "type": meta.get("type"),
            "src": f"{app_id}.app.js" if meta.get("type") != "bootloader" else None,
            "icon": f"{app_id}.icon.img" if meta.get("icon") else None,
            "version": meta["version"], "files": ",".join(f["name"] for f in meta["storage"]) + f",{app_id}.info"}
    cmds.append(f'require("Storage").writeJSON("{app_id}.info",{json.dumps(info)});')
    if default_clock:
        cmds.append('var s=require("Storage").readJSON("setting.json",1)||{};'
                    f's.clock="{app_id}.app.js";require("Storage").writeJSON("setting.json",s);')
    if any(f["name"].endswith(".boot.js") for f in meta["storage"]):
        cmds.append('eval(require("Storage").read("bootupdate.js"));')   # rebuild the boot code
    cmds.append('print("UPLOAD_OK");load();')
    return cmds


async def find(name):
    print("Looking for the watch...")
    devs = await BleakScanner.discover(timeout=8)
    for d in devs:
        if d.name and (d.name == name if name else d.name.startswith("Bangle.js")):
            print("Found", d.name, d.address)
            return d
    sys.exit("No Bangle.js found. Is it awake, and not connected to the phone (Gadgetbridge)?")


async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("app")
    ap.add_argument("--default-clock", action="store_true")
    ap.add_argument("--name")
    ap.add_argument("--address", help="connect straight to this address (e.g. when BlueZ already holds a link, so the watch isn't advertising)")
    a = ap.parse_args()
    cmds = commands(ROOT / a.app, a.default_clock)
    dev = a.address or await find(a.name)
    reply = bytearray()
    async with BleakClient(dev) as c:
        await c.start_notify(TX, lambda _, d: reply.extend(d))
        size = c.mtu_size - 3 if c.mtu_size > 23 else 20
        async def send(text):
            b = text.encode()
            for i in range(0, len(b), size):
                await c.write_gatt_char(RX, b[i:i + size], response=False)
                await asyncio.sleep(0.02)
        await send("\x03\x10reset();\n")          # Ctrl-C, then a clean start
        await asyncio.sleep(1.5)
        for n, cmd in enumerate(cmds, 1):
            await send("\x10" + cmd + "\n")
            await asyncio.sleep(0.15)
            print(f"\r{n}/{len(cmds)}", end="", flush=True)
        await asyncio.sleep(2)
    out = reply.decode(errors="replace")
    print()
    if "UPLOAD_OK" in out and "Uncaught" not in out:
        print("Uploaded OK.")
    else:
        print("Watch said:\n" + out)
        sys.exit(1)

asyncio.run(main())
