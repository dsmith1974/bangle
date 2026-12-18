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
    im = Image.new("L", (400 * len(ch) + 200, 600), 0)
    ImageDraw.Draw(im).text((50, 0), ch, font=font, fill=255)
    return im.crop(im.getbbox())


TALL = 1.3               # allow glyphs up to 30% taller than the font's shape


def fit_scales(gw, gh, w, h):
    sx, sy = w / gw, h / gh
    sy = min(sy, sx * TALL)
    sx = min(sx, sy * MAX_STRETCH)
    return sx, sy


def to_1bit(im):
    return im.point(lambda v: 255 if v >= 110 else 0).convert("1")


def digit_images(w, h, extra=""):
    """Digits (plus any extra chars, e.g. '-') scaled alike to fit a w x h cell."""
    font = ImageFont.truetype(FONT, 400)
    gl = {d: glyph(d, font) for d in "0123456789"}
    gh = max(g.height for g in gl.values())
    gw = max(g.width for g in gl.values())
    sx, sy = fit_scales(gw, gh, w, h)
    ch = round(gh * sy)                       # actual digit height
    out = {}
    for d, g in gl.items():
        nw, nh = max(1, round(g.width * sx)), round(g.height * sy)
        cell = Image.new("L", (w, ch), 0)
        cell.paste(g.resize((nw, nh), Image.LANCZOS), ((w - nw) // 2, ch - nh))
        out[d] = to_1bit(cell)
    for c, cw in extra:                       # e.g. ("-", 28): centred vertically
        g = glyph(c, font)
        nw, nh = max(1, min(cw - 2, round(g.width * sx))), max(2, round(g.height * sy))
        cell = Image.new("L", (cw, ch), 0)
        cell.paste(g.resize((nw, nh), Image.LANCZOS), ((cw - nw) // 2, (ch - nh) // 2))
        out[c] = to_1bit(cell)
    return out


def word_images(words, w, h, scale_from=None, boost=1.0):
    """Whole words, all at one scale (set by the widest of scale_from, default words),
    each centred in w x h."""
    font = ImageFont.truetype(FONT, 400)
    gl = {wd: glyph(wd, font) for wd in words}
    ref = [glyph(wd, font) for wd in scale_from] if scale_from else list(gl.values())
    gw = max(g.width for g in ref)
    gh = max(g.height for g in ref)
    sx, sy = fit_scales(gw, gh, w, h)
    out = {}
    for wd, g in gl.items():
        k = min(boost, (w - 2) / (g.width * sx), (h - 2) / (g.height * sy))   # grow, but fit
        nw, nh = round(g.width * sx * k), round(g.height * sy * k)
        cell = Image.new("L", (w, h), 0)
        cell.paste(g.resize((nw, nh), Image.LANCZOS), ((w - nw) // 2, (h - nh) // 2))
        out[wd] = to_1bit(cell)
    return out


MID_CHARS = " %-.0123456789:ABCDEFGHIJKLMNOPQRSTUVWXYZ"


def mid_font(cw=24, ch=36):
    """Monospaced cells for text lines: caps, digits and - . : %, all sharing a baseline."""
    font = ImageFont.truetype(FONT, 400)
    ims = {}
    for c in MID_CHARS:
        im = Image.new("L", (600, 600), 0)
        ImageDraw.Draw(im).text((100, 0), c, font=font, fill=255)
        ims[c] = im
    _, top, _, bot = ims["H"].getbbox()                    # cap height band
    band = {c: im.crop((0, top, 600, bot)) for c, im in ims.items()}
    k = ch / (bot - top)
    out = {}
    for c, im in band.items():
        cell = Image.new("L", (cw, ch), 0)
        bb = im.getbbox()
        if bb:
            g = im.crop((bb[0], 0, bb[2], im.height))
            nw = min(cw - 5, max(1, round(g.width * k)))     # squeeze W, M, %; keep a gap
            cell.paste(g.resize((nw, ch), Image.LANCZOS), ((cw - nw) // 2, 0))
        out[c] = to_1bit(cell)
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

    # Screen 2: day name over MM-DD
    days = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"]
    day_im = word_images(days, 172, 84)
    (OUT / "days.img").write_bytes(b"".join(to_espruino(day_im[d]) for d in days))
    date_im = digit_images(38, 84, extra=[("-", 24), ("%", 52), (":", 20)])
    (OUT / "date.img").write_bytes(b"".join(to_espruino(date_im[c]) for c in "0123456789"))
    (OUT / "dash.img").write_bytes(to_espruino(date_im["-"]))
    (OUT / "pct.img").write_bytes(to_espruino(date_im["%"]))
    (OUT / "colon.img").write_bytes(to_espruino(date_im[":"]))
    print("day", day_im["WED"].size, "date digit", date_im["0"].size, "dash", date_im["-"].size)

    # Morse read-out: big A-Z, the same size as the clock digits (one scale for all)
    # then the Koch symbols . , / ? = at the same scale as the letters (indices 26-30)
    letters = [chr(c) for c in range(65, 91)]
    syms = list(".,/?=+-:;'\"()!&@")
    abc = word_images(letters, W, H)
    abc.update(word_images(syms, W, H, scale_from=letters, boost=2.2))
    (OUT / "abc.img").write_bytes(b"".join(to_espruino(abc[c]) for c in letters + syms))
    # prosign names with an overbar, 172 x 64, for the Morse lookup screen
    pros = ["AR", "AS", "BK", "BT", "CL", "CT", "KN", "SK", "SN", "SOS", "HH"]
    pro_im = word_images(pros, 172, 50)
    out = []
    for p in pros:
        cell = Image.new("1", (172, 64), 0)
        cell.paste(pro_im[p], (0, 14))
        x0, y0, x1, y1 = cell.getbbox()
        ImageDraw.Draw(cell).rectangle((x0, 2, x1 - 1, 8), fill=1)      # the overbar
        out.append(cell)
    (OUT / "pro.img").write_bytes(b"".join(to_espruino(c) for c in out))
    psheet = Image.new("1", (172 * 4, 64 * 3), 0)
    for i, c in enumerate(out):
        psheet.paste(c, ((i % 4) * 172, (i // 4) * 64))
    psheet.convert("RGB").save(OUT / "preview" / "prosigns.png")

    # Wadokei: the 12 animals as silhouettes (from Noto Color Emoji, OFL) and their names
    EMOJI = "/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf"
    ANIMALS = [("RABBIT", "\U0001F407"), ("DRAGON", "\U0001F409"), ("SNAKE", "\U0001F40D"),
               ("HORSE", "\U0001F40E"), ("SHEEP", "\U0001F411"), ("MONKEY", "\U0001F412"),
               ("ROOSTER", "\U0001F413"), ("DOG", "\U0001F415"), ("BOAR", "\U0001F417"),
               ("RAT", "\U0001F400"), ("OX", "\U0001F402"), ("TIGER", "\U0001F405")]
    ef = ImageFont.truetype(EMOJI, 109)
    sil = []
    for name, e in ANIMALS:
        im = Image.new("RGBA", (136, 128), (0, 0, 0, 0))
        ImageDraw.Draw(im).text((0, 0), e, font=ef, embedded_color=True)
        im = im.crop(im.getbbox())
        k = min(W / im.width, H / im.height)
        a = im.split()[3].resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
        cell = Image.new("L", (W, H), 0)
        cell.paste(a, ((W - a.width) // 2, (H - a.height) // 2))
        sil.append(to_1bit(cell))
    (OUT / "ani.img").write_bytes(b"".join(to_espruino(c) for c in sil))
    names = word_images([n for n, _ in ANIMALS], 172, 34)
    (OUT / "aname.img").write_bytes(b"".join(to_espruino(names[n]) for n, _ in ANIMALS))

    mid = mid_font()
    (OUT / "mid.img").write_bytes(b"".join(to_espruino(mid[c]) for c in MID_CHARS))
    line = Image.new("1", (24 * 7, 36 * 3), 0)
    for r, t in enumerate(["52.711N", "WAX 45%", "12-18"]):
        for i, c in enumerate(t):
            line.paste(mid[c], (i * 24, r * 36))
    line.convert("RGB").resize((24 * 7 * 2, 216), Image.NEAREST).save(OUT / "preview" / "mid.png")

    sheet = Image.new("1", (W * 6, H), 0)
    for i, c in enumerate("KMR" + "".join(syms[:3])):
        sheet.paste(abc[c], (i * W, 0))
    sheet.convert("RGB").save(OUT / "preview" / "koch-chars.png")

    pv = OUT / "preview"
    pv.mkdir(exist_ok=True)
    preview(digits, "1820", (255, 255, 255), (0, 0, 0), pv / "dark-1820.png")
    preview(digits, "0120", (0, 0, 0), (255, 255, 255), pv / "light-0120.png")
    im = Image.new("1", (SCREEN, SCREEN), 0)
    im.paste(day_im["WED"], (2, 2))
    x, y = 2, 88 + (88 - date_im["0"].height) // 2
    for c in "12-17":
        im.paste(date_im[c], (x, y)); x += date_im[c].width
    im.convert("RGB").resize((SCREEN * 3, SCREEN * 3), Image.NEAREST).save(pv / "date-dark.png")


if __name__ == "__main__":
    main()
