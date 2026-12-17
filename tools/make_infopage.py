#!/usr/bin/env python3
"""Fonts for the Big Clock's info screen (ISO date/time, day + battery), plus a preview."""
import json
from pathlib import Path
from PIL import Image
import espfont

OUT = Path(__file__).resolve().parent.parent / "bigclock"
CHARS = "0123456789-:+%TZ MONTUEWEDTHUFRISATSUN"
CHARS = "".join(sorted(set(CHARS)))
# (file, cell width, max height): small for "T16:40:05+01" (12 chars), big for "THU 74%" (7)
SIZES = {"small": (14, 34), "big": (24, 54)}


def main():
    meta = {}
    made = {}
    for name, (cw, mh) in SIZES.items():
        cells, h = espfont.build(CHARS, cw, mh, stretch=1.7, weight="ExtraBold")
        bitmap, widths = espfont.espruino_font(cells, cw, h)
        (OUT / f"font-{name}.bin").write_bytes(bitmap)
        (OUT / f"font-{name}.w").write_bytes(widths)
        meta[name] = {"w": cw, "h": h}
        made[name] = cells
        print(name, "cell", cw, "x", h, len(bitmap), "bytes")
    (OUT / "fonts.json").write_text(json.dumps(meta))

    # preview, laid out the same way as app.js
    lines = [("small", "2026-12-17"), ("small", "T16:40:05Z"), ("big", "THU 74%")]
    pv = Image.new("1", (176, 176), 0)
    hs = [meta[s]["h"] for s, _ in lines]
    gap = (176 - sum(hs)) // 4
    y = gap
    for (s, t), h in zip(lines, hs):
        im = espfont.render(made[s], t, meta[s]["w"])
        pv.paste(im, ((176 - im.width) // 2, y))
        y += h + gap
    big = pv.convert("RGB").resize((528, 528), Image.NEAREST)
    big.save(OUT / "preview" / "info-dark.png")
    print("gap", gap)


if __name__ == "__main__":
    main()
