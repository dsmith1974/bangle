#!/usr/bin/env python3
"""Build the Big Clock app for Bangle.js 2.

Draws the digits 0-9 in Atkinson Hyperlegible Next ExtraBold, as 1-bit
images sized to fill a quarter of the 176x176 screen each (hours on top,
minutes underneath). Writes bigclock/bigclock.img (the digits),
bigclock/icon.img, plus preview PNGs.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

FONT = "/usr/share/fonts/truetype/atkinson-hyperlegible-next/AtkinsonHyperlegibleNext-ExtraBold.ttf"
OUT = Path(__file__).resolve().parent.parent / "bigclock"
SCREEN = 176
W, H = 86, 84            # each digit image (cell is 88x88)
MAX_STRETCH = 1.25       # allow digits up to 25% wider than the font's shape


def glyph(ch, font):
    im = Image.new("L", (600, 600), 0)
    ImageDraw.Draw(im).text((50, 0), ch, font=font, fill=255)
    return im.crop(im.getbbox())


def digit_images(w, h):
    font = ImageFont.truetype(FONT, 400)
    gl = {d: glyph(d, font) for d in "0123456789"}
    gh = max(g.height for g in gl.values())
    gw = max(g.width for g in gl.values())
    scale_y = h / gh
    scale_x = min(w / gw, scale_y * MAX_STRETCH)
    out = {}
    for d, g in gl.items():
        nw = max(1, round(g.width * scale_x))
        nh = round(g.height * scale_y)
        small = g.resize((nw, nh), Image.LANCZOS)
        cell = Image.new("L", (w, h), 0)
        cell.paste(small, ((w - nw) // 2, h - nh))   # sit on the baseline
        out[d] = cell.point(lambda v: 255 if v >= 110 else 0).convert("1")
    return out


def to_espruino(im):
    """Espruino image string: width, height, bpp, then rows of bits MSB first."""
    w, h = im.size
    bits, data = [], bytearray([w, h, 1])
    px = im.load()
    for y in range(h):
        for x in range(w):
            bits.append(1 if px[x, y] else 0)
    bits += [0] * (-len(bits) % 8)
    for i in range(0, len(bits), 8):
        b = 0
        for bit in bits[i:i + 8]:
            b = (b << 1) | bit
        data.append(b)
    return bytes(data)


def preview(digits, text, fg, bg, path):
    im = Image.new("RGB", (SCREEN, SCREEN), bg)
    for i, ch in enumerate(text):
        x = (i % 2) * 88 + (88 - W) // 2
        y = (i // 2) * 88 + (88 - H) // 2
        mask = digits[ch].convert("L")
        im.paste(Image.new("RGB", mask.size, fg), (x, y), mask)
    im.resize((SCREEN * 3, SCREEN * 3), Image.NEAREST).save(path)
    return im


def main():
    digits = digit_images(W, H)
    blob = b"".join(to_espruino(digits[d]) for d in "0123456789")
    (OUT / "bigclock.img").write_bytes(blob)
    print("digit file", len(blob), "bytes,", len(blob) // 10, "per digit")

    icon_digits = digit_images(22, 22)
    icon = Image.new("1", (48, 48), 0)
    for i, ch in enumerate("1820"):
        icon.paste(icon_digits[ch], ((i % 2) * 24 + 1, (i // 2) * 24 + 1))
    (OUT / "icon.img").write_bytes(to_espruino(icon))
    icon.convert("L").point(lambda v: 255 - v).save(OUT / "app.png")

    pv = OUT / "preview"
    pv.mkdir(exist_ok=True)
    preview(digits, "1820", (255, 255, 255), (0, 0, 0), pv / "dark-1820.png")
    preview(digits, "0120", (0, 0, 0), (255, 255, 255), pv / "light-0120.png")
    sheet = Image.new("RGB", (SCREEN * 3 * 2 + 40, SCREEN * 3 + 40), (60, 60, 60))
    sheet.paste(Image.open(pv / "dark-1820.png"), (10, 20))
    sheet.paste(Image.open(pv / "light-0120.png"), (SCREEN * 3 + 30, 20))
    sheet.save(pv / "both.png")


if __name__ == "__main__":
    main()
