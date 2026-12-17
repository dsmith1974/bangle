#!/usr/bin/env python3
"""Grab what's on the watch screen as a PNG: tools/screenshot.py out.png ['js to run first']"""
import asyncio, base64, re, sys
from bleak import BleakScanner, BleakClient
from PIL import Image
RX, TX = "6e400002-b5a3-f393-e0a9-e50e24dcca9e", "6e400003-b5a3-f393-e0a9-e50e24dcca9e"

async def main(path, pre):
    d = await BleakScanner.find_device_by_filter(lambda d, a: (d.name or "").startswith("Bangle.js"), timeout=10)
    out = bytearray()
    async with BleakClient(d) as c:
        await c.start_notify(TX, lambda _, b: out.extend(b))
        async def send(t):
            b = t.encode()
            for i in range(0, len(b), 20):
                await c.write_gatt_char(RX, b[i:i + 20], response=False)
        if pre:
            await send("\x10" + pre + "\n"); await asyncio.sleep(1.5)
        out.clear()
        await send('\x10print("<<"+btoa(g.asImage("string"))+">>")\n')
        for _ in range(300):
            await asyncio.sleep(0.1)
            if b">>" in out: break
    data = base64.b64decode(re.search(rb"<<([^>]*)>>", bytes(out).replace(b"\r\n", b"")).group(1))
    w, h, bpp = data[0], data[1], data[2] & 63
    px = data[3:]
    if data[2] & 128: px = px[1:]       # transparent colour byte
    im = Image.new("RGB", (w, h))
    bits = int.from_bytes(px, "big"); n = len(px) * 8
    for i in range(w * h):
        v = (bits >> (n - (i + 1) * bpp)) & ((1 << bpp) - 1)
        # Bangle.js 2 3-bit colour: R,G,B bits
        im.putpixel((i % w, i // w), (255 * (v >> 2 & 1), 255 * (v >> 1 & 1), 255 * (v & 1)))
    im.resize((w * 3, h * 3), Image.NEAREST).save(path)
    print("saved", path)

asyncio.run(main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else ""))
