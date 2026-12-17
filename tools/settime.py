#!/usr/bin/env python3
"""Set the watch's clock from this computer's (NTP-synced) clock, if the watch is in range.

Measures the drift first, then sends the exact time at the moment of sending.
Prints one line for the log. Exits quietly (status 0) if the watch isn't around.
"""
import asyncio, re, sys, time
from bleak import BleakScanner, BleakClient

RX, TX = "6e400002-b5a3-f393-e0a9-e50e24dcca9e", "6e400003-b5a3-f393-e0a9-e50e24dcca9e"
stamp = time.strftime("%Y-%m-%d %H:%M:%S")


async def main():
    d = await BleakScanner.find_device_by_filter(
        lambda d, a: (d.name or "").startswith("Bangle.js"), timeout=15)
    if not d:
        print(stamp, "watch not in range")
        return
    out = bytearray()
    async with BleakClient(d, timeout=20) as c:
        await c.start_notify(TX, lambda _, b: out.extend(b))

        async def send(text):
            b = text.encode()
            for i in range(0, len(b), 20):
                await c.write_gatt_char(RX, b[i:i + 20], response=False)

        # Drift: ask for the watch's time and halve the round trip.
        t0 = time.time()
        await send("\x10print('T'+Date.now())\n")
        for _ in range(50):
            await asyncio.sleep(0.05)
            m = re.search(rb"T(\d+(\.\d+)?)", out)
            if m:
                break
        t1 = time.time()
        drift = (float(m.group(1)) / 1000 - (t0 + t1) / 2) if m else None

        # Set it. The command is built at the last moment, plus the measured one-way delay.
        lag = (t1 - t0) / 2 if m else 0.1
        await send("\x10setTime(%.3f);print('SET')\n" % (time.time() + lag))
        await asyncio.sleep(1)
    ok = b"SET" in out
    msg = f"drift {drift:+.1f}s" if drift is not None else "drift unknown"
    print(stamp, msg, "-> set" if ok else "-> FAILED: " + out.decode(errors="replace").strip())
    sys.exit(0 if ok else 1)


try:
    asyncio.run(main())
except Exception as e:                       # e.g. busy, or it walked out of range mid-sync
    print(stamp, "error:", e)
    sys.exit(1)
