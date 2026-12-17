#!/usr/bin/env python3
"""Run one line of JavaScript on the watch and print the reply: tools/ask.py 'E.getBattery()'"""
import asyncio, sys
from bleak import BleakScanner, BleakClient
RX, TX = "6e400002-b5a3-f393-e0a9-e50e24dcca9e", "6e400003-b5a3-f393-e0a9-e50e24dcca9e"
async def main(js):
    d = await BleakScanner.find_device_by_filter(lambda d, a: (d.name or "").startswith("Bangle.js"), timeout=8)
    if not d: sys.exit("No Bangle.js found")
    out = bytearray()
    async with BleakClient(d) as c:
        await c.start_notify(TX, lambda _, b: out.extend(b))
        b = ("\x10print(JSON.stringify(" + js + "))\n").encode()
        for i in range(0, len(b), 20):
            await c.write_gatt_char(RX, b[i:i+20], response=False)
        await asyncio.sleep(1.5)
    print(out.decode(errors="replace").strip())
asyncio.run(main(sys.argv[1]))
