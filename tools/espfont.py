"""Make Espruino custom fonts (g.setFontCustom) from a TrueType font, monospaced cells."""
from PIL import Image, ImageDraw, ImageFont

MONO = "/home/dusmith/.local/share/fonts/atkinson-hyperlegible-mono/AtkinsonHyperlegibleMono[wght].ttf"
FIRST, LAST = 32, 90          # space .. Z (digits, - : + % and capitals)


def glyphs(chars, weight="Bold", path=MONO):
    f = ImageFont.truetype(path, 300)
    f.set_variation_by_name(weight)
    out = {}
    for ch in chars:
        im = Image.new("L", (500, 500), 0)
        ImageDraw.Draw(im).text((100, 50), ch, font=f, fill=255)
        out[ch] = im
    # common vertical band (so all glyphs share a baseline) and each glyph's own ink width
    boxes = {c: im.getbbox() for c, im in out.items() if im.getbbox()}
    top = min(b[1] for b in boxes.values()); bot = max(b[3] for b in boxes.values())
    return {c: (im.crop((boxes[c][0], top, boxes[c][2], bot)) if c in boxes else None)
            for c, im in out.items()}, bot - top


def build(chars, cell_w, max_h, gap=2, weight="Bold", stretch=1.35):
    """Every glyph scaled the same, centred in a cell_w-wide cell; height <= max_h."""
    gl, band = glyphs(chars, weight)
    ink_w = max(gl[d].width for d in "0123456789")      # size to the digits

    sx = (cell_w - gap) / ink_w
    sy = min(max_h / band, sx * stretch)
    h = round(band * sy)
    cells = {}
    for c, g in gl.items():
        cell = Image.new("L", (cell_w, h), 0)
        if g:
            nw = max(1, min(cell_w - 1, round(g.width * sx)))  # squeeze any wider letter
            cell.paste(g.resize((nw, h), Image.LANCZOS), ((cell_w - nw) // 2, 0))
        cells[c] = cell.point(lambda v: 255 if v >= 110 else 0).convert("1")
    return cells, h


def espruino_font(cells, cell_w, h):
    """bitmap (column-first, MSB-first, 1bpp) and widths string, for chars FIRST..LAST."""
    bits, widths = [], bytearray()
    for code in range(FIRST, LAST + 1):
        c = chr(code)
        if c not in cells:
            widths.append(0)
            continue
        px = cells[c].load()
        widths.append(cell_w)
        for x in range(cell_w):
            for y in range(h):
                bits.append(1 if px[x, y] else 0)
    bits += [0] * (-len(bits) % 8)
    data = bytearray()
    for i in range(0, len(bits), 8):
        b = 0
        for bit in bits[i:i + 8]:
            b = (b << 1) | bit
        data.append(b)
    return bytes(data), bytes(widths)


def render(cells, text, cell_w):
    h = next(iter(cells.values())).height
    im = Image.new("1", (cell_w * len(text), h), 0)
    for i, ch in enumerate(text):
        im.paste(cells[ch], (i * cell_w, 0))
    return im
