#!/usr/bin/env python3
"""Turns TheDraw fonts (.TDF) into WOFF2 web fonts, with their colors.

    python3 convert.py FONT.TDF
    python3 convert.py folder/ other/*.TDF -o fonts

It writes one WOFF2 per design and fonts.json, which describes them. Needs the libraries of requirements.txt.

A TDF letter is a grid of DOS characters. One DOS character is 8 x 16 pixels, so a letter of 10 rows is 160 pixels high.
In the WOFF2, 1em is the full height of the font: font-size = rows x 16 px shows one VGA pixel as one CSS pixel.

Fonts that differ only by their colors share one WOFF2, which holds the colors of the first one. fonts.json lists the
other color versions, and tdf.js applies them:
    slots      the palette entries the font uses
    versions   name, code (one sign per slot), main color, and the TDF fonts it stands for ([file, number, name])
    code       0-9 a-f = VGA color 0 to 15, g = black background, transparent unless you make it solid, h = always hidden
Entries 0-15 hold the VGA color of the same number in the first version, and 16 its black background. Entries from 17 are
the extra ones: two places with the same color in the first version, but not in another one.
Block and Outline fonts have no color of their own: they are ordinary fonts and follow the CSS color.
"""
import argparse, collections, functools, io, json, os, re, struct, sys, time
os.environ.setdefault("OMP_NUM_THREADS", "1"); os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
import numpy as np
from multiprocessing import Pool
from PIL import Image
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

HERE = os.path.dirname(os.path.abspath(__file__))
CW, CH = 8, 16                     # one DOS character, in pixels
MARK = b"\x55\xaa\x00\xff"
TYPES = ["Outline", "Block", "Color"]
VGA = ["000000", "0000aa", "00aa00", "00aaaa", "aa0000", "aa00aa", "aa5500", "aaaaaa",
       "555555", "5555ff", "55ff55", "55ffff", "ff5555", "ff55ff", "ffff55", "ffffff"]
BACK, NONE = 16, 17                # black background, nothing at all
CODE = "0123456789abcdefgh"
DATE = 3881520000                  # 31 December 2026, in seconds since 1904: the same TDF always gives the same WOFF2
# Outline fonts store letters that stand for line characters. "&" only marks the end of a letter.
OUTLINE = {65: 205, 66: 196, 67: 179, 68: 186, 69: 213, 70: 187, 71: 214, 72: 191, 73: 200, 74: 190, 75: 192, 76: 189, 77: 181, 78: 199, 79: 247, 64: 32}
FULL, UP, DOWN, LEFT, RIGHT = 0xDB, 0xDF, 0xDC, 0xDD, 0xDE
ACCENTS = {"ÀÁÂÃÄÅàáâãäå": "A", "Çç": "C", "ÉÈÊËéèêë": "E", "ÌÍÎÏìíîï": "I", "Ññ": "N", "ÒÓÔÕÖòóôõö": "O", "ÙÚÛÜùúûü": "U", "ÝŸýÿ": "Y"}


# ---------------------------------------------------------------- reading

def read_tdf(data):
    """Every font of a file: dict(name, type, spacing, glyphs {code: (width, height, rows of (character, attribute))})."""
    if data[:19] != b"\x13TheDraw FONTS file": raise ValueError("not a TheDraw font file")
    fonts, p = [], data.find(MARK)
    while p >= 0 and p + 213 <= len(data):
        name = data[p + 5:p + 17][:data[p + 4]].split(b"\0")[0].decode("cp437").strip()
        kind, gap, size = data[p + 21], data[p + 22], struct.unpack_from("<H", data, p + 23)[0]
        block = data[p + 213:p + 213 + size]; glyphs = {}
        for i, o in enumerate(struct.unpack_from("<94H", data, p + 25)):
            if o != 0xFFFF and o + 2 <= len(block): glyphs[33 + i] = read_glyph(block, o, kind)
        fonts.append(dict(name=name, type=kind, spacing=max(0, gap - 1), glyphs=glyphs))
        p = data.find(MARK, p + 213 + size)
    return fonts


def read_glyph(b, o, kind):
    w, h, i, rows = b[o], b[o + 1], o + 2, [[]]
    while i < len(b) and b[i]:
        c = b[i]; i += 1
        if c == 13: rows.append([]); continue
        if kind == 2: rows[-1].append((c, b[i] if i < len(b) else 0)); i += 1
        elif kind == 1: rows[-1].append((c, None))
        elif c != 38: rows[-1].append((OUTLINE.get(c, c), None))
    if not rows[-1]: rows.pop()
    return max([w] + [len(r) for r in rows]), max(h, len(rows)), rows


# ---------------------------------------------------------------- drawing

def outlines(m):
    """Follows the edge of a mask and returns polygons, y downwards."""
    q = np.pad(m, 1); edges = {}
    def add(sel, a, b):
        for y, x in zip(*np.nonzero(sel)): edges.setdefault((int(x) + a[0], int(y) + a[1]), []).append((int(x) + b[0], int(y) + b[1]))
    i = q[1:-1, 1:-1]
    add(i & ~q[:-2, 1:-1], (0, 0), (1, 0)); add(i & ~q[1:-1, 2:], (1, 0), (1, 1))
    add(i & ~q[2:, 1:-1], (1, 1), (0, 1)); add(i & ~q[1:-1, :-2], (0, 1), (0, 0))
    polys = []
    for start in sorted(edges):
        while start in edges:
            cur, prev, poly = start, None, []
            while True:
                nxt = edges[cur]; k = 0
                if prev and len(nxt) > 1: k = nxt.index((cur[0] - cur[1] + prev[1], cur[1] + cur[0] - prev[0]))  # two pixels touching by a corner
                n = nxt.pop(k)
                if not nxt: del edges[cur]
                poly.append(cur); prev, cur = cur, n
                if cur == start: break
            n = len(poly)
            polys.append([p for i, p in enumerate(poly) if not (poly[i - 1][0] == p[0] == poly[(i + 1) % n][0] or poly[i - 1][1] == p[1] == poly[(i + 1) % n][1])])
    return polys


def load_vga():
    a = np.asarray(Image.open(os.path.join(HERE, "vga.png")).convert("RGB"))[15 * CH:16 * CH]
    return [a[:, c * CW:(c + 1) * CW].any(2) for c in range(256)]


TILES = load_vga()
SPLIT = int(TILES[UP][:, 0].sum())  # rows of the upper half block: 7 on a VGA card, the lower half has 9
assert TILES[FULL].all() and (TILES[UP] ^ TILES[DOWN]).all() and (TILES[LEFT] ^ TILES[RIGHT]).all() and TILES[LEFT][:, :4].all()
STEPS = [0, 2, SPLIT - 2, SPLIT, SPLIT + 2, CH - 2]  # rows where a solid shape may start or stop
SOLID = {FULL: [[1, 1], [1, 1]], UP: [[1, 1], [0, 0]], DOWN: [[0, 0], [1, 1]], LEFT: [[1, 0], [1, 0]], RIGHT: [[0, 1], [0, 1]]}


def grow(m):
    """The mask, one step larger on every side."""
    p = np.pad(m, 1); p = p | np.roll(p, 1, 0) | np.roll(p, -1, 0); return (p | np.roll(p, 1, 1) | np.roll(p, -1, 1))[1:-1, 1:-1]


def flatten(font, rows):
    """The whole font as three lists of numbers: color of each quarter of cell, character drawn over each cell, its color."""
    solid, tile, ink = [], [], []
    for c in sorted(font["glyphs"]):
        w, _, lines = font["glyphs"][c]; q = np.full((2 * rows, 2 * w), NONE, np.uint8); t = np.zeros((rows, w), np.uint8); v = np.full((rows, w), NONE, np.uint8)
        for y, line in enumerate(lines):
            for x, (ch, a) in enumerate(line):
                fg, bg = (1, NONE) if a is None else ((a & 15) or BACK, (a >> 4 & 7) or BACK)
                s = q[2 * y:2 * y + 2, 2 * x:2 * x + 2]; s[:] = bg
                if ch in SOLID: s[np.array(SOLID[ch]) == 1] = fg
                elif TILES[ch].any(): t[y, x] = ch; v[y, x] = 0 if fg == BACK != bg else fg  # black over a color is ink, not background
        solid.append(q.ravel()); tile.append(t.ravel()); ink.append(v.ravel())
    return np.concatenate(solid), np.concatenate(tile), np.concatenate(ink)


def under(solid, sizes, rows):
    """The background color of each cell (first quarter)."""
    out, p = [], 0
    for _, w in sizes: q = solid[p:p + 4 * rows * w].reshape(2 * rows, 2 * w); out.append(q[::2, ::2].ravel()); p += 4 * rows * w
    return np.concatenate(out)


# ---------------------------------------------------------------- grouping

def load(path):
    """The fonts of a file, and what went wrong if it could not be read."""
    try:
        with open(path, "rb") as f: fonts = read_fonts(os.path.basename(path), f.read())
        return fonts, None if fonts else f"{path}: no font inside"
    except OSError as e: return [], f"{path}: {e.strerror}"
    except ValueError as e: return [], f"{path}: {e}"
    except Exception: return [], f"{path}: damaged file"


def read_fonts(name, data):
    out = []
    for i, f in enumerate(read_tdf(data)):
        if not f["glyphs"]: continue
        rows = max(g[1] for g in f["glyphs"].values())
        out.append(dict(file=name, n=i + 1, name=f["name"] or os.path.splitext(name)[0], type=f["type"], gap=f["spacing"], rows=rows,
                        sizes=tuple((c, f["glyphs"][c][0]) for c in sorted(f["glyphs"])), data=flatten(f, rows)))
    return out


def group(fonts):
    """Puts together the color versions of one design: same letters, same widths, and nearly the same drawing."""
    same = collections.defaultdict(list); most = {}
    for f in fonts: same[f["type"], f["gap"], f["rows"], f["sizes"]].append(f)
    count = collections.Counter(f["file"] for f in fonts)
    for L in same.values():
        for file, n in collections.Counter(f["file"] for f in L).items(): most[file] = max(most.get(file, 0), n)
    word = lambda f: re.sub(r"[^a-z0-9]", "", f["name"].lower())[:3]
    inked = lambda f: f["data"][0] < BACK
    def close(a, b):
        (s, t, _), (s2, t2, _) = a["data"], b["data"]
        if a["type"] != 2: return (s == s2).all() and (t == t2).all()
        tiles = (t != t2).mean(); edge = (inked(a) != inked(b)).mean()
        if tiles <= .02 and edge <= .02: return True
        # A file made of color versions of one font, or two files with related names.
        if word(a) != word(b) or tiles > .35: return False
        return a["file"] == b["file"] and most[a["file"]] * 2 >= count[a["file"]] or edge <= .15
    groups = []
    for L in same.values():
        mine = []
        for f in L:
            g = next((g for g in mine if close(g[0], f)), None)
            g.append(f) if g else mine.append([f])
        groups += mine
    return groups


def title(names):
    """Acid Blue, Acid Green, Acid Red: Acid."""
    if len(names) == 1: return names[0]
    p = os.path.commonprefix([n.lower() for n in names]); p = names[0][:len(p)]
    if " " in p.strip() and any(len(n) > len(p) and n[len(p)] != " " for n in names) and not p.endswith(" "): p = p[:p.rindex(" ")]
    p = p.rstrip(" -_(."); return p if len(p) >= 2 else names[0]


# ---------------------------------------------------------------- building

def build(group):
    first = group[0]; kind, rows, sizes = first["type"], first["rows"], first["sizes"]
    # Versions with exactly the same colors count once.
    solid, tile_, ink_ = (np.stack([f["data"][k] for f in group]) for k in range(3)); below = np.stack([under(s, sizes, rows) for s in solid])
    slot, area = {}, collections.Counter()
    def slots(columns, weight):
        """One palette entry for each combination of colors met across the versions."""
        kinds, back, n = np.unique(columns, axis=1, return_inverse=True, return_counts=True); ids = np.full(kinds.shape[1], -1)
        for i in range(kinds.shape[1]):
            k = kinds[:, i].tobytes()
            if (kinds[:, i] != NONE).any(): ids[i] = slot.setdefault(k, len(slot)); area[k] += int(n[i]) * weight
        return ids[back.ravel()]
    base_of = slots(solid, 32); over = collections.defaultdict(list)
    for c in np.unique(tile_[tile_ > 0]):
        here = tile_ == c; at = np.flatnonzero((here & (ink_ != below)).any(0))  # a character in the color of its background is invisible
        if len(at):
            for p, s in zip(at, slots(np.where(here, ink_, NONE)[:, at], int(TILES[c].sum()))): over[int(p)].append((int(c), int(s)))
    keys = sorted(slot, key=lambda k: -area[k]); entry = {}
    for k in keys:
        if k[0] < BACK and k[0] not in entry.values(): entry[k] = k[0]
        elif set(k) == {BACK}: entry[k] = BACK
    for k in keys:
        if k not in entry: entry[k] = max(max(entry.values(), default=0), BACK) + 1
    number = {slot[k]: e for k, e in entry.items()}; solid_everywhere = {e for k, e in entry.items() if max(k) < BACK}
    look = {e: k[0] for k, e in entry.items()}; seen = {e for e, v in look.items() if v < BACK}  # what the first version shows

    parts, G, p, o = {}, {}, 0, 0
    for c, w in sizes:
        q = np.array([number.get(int(s), -1) for s in base_of[p:p + 4 * rows * w]]).reshape(2 * rows, 2 * w); p += 4 * rows * w; tiles = {}
        for i in range(o, o + rows * w):
            for t, s in over.get(i, ()): tiles.setdefault(number[s], []).append((t, (i - o) % w, (i - o) // w))
        o += rows * w; parts[c] = (q, tiles); G[c] = w
    def last(c):  # row under the lowest drawn row
        q, tiles = parts[c]; y = [int(v) // 2 + 1 for v in np.flatnonzero(np.isin(q, list(seen)).any(1))] + [t[2] + 1 for e, L in tiles.items() if e in seen for t in L]
        return max(y, default=0)
    caps = [v for v in map(last, (c for c in G if 65 <= c <= 90)) if v] or [v for v in map(last, G) if v] or [rows]
    base = max(set(caps), key=lambda v: (caps.count(v), v))  # the capitals stand on the baseline
    n = rows * CH; u = max(1 << max(0, round(np.log2(1024 / n))), 1)
    top = base * CH * u

    empty = TTGlyphPen(None).glyph(); glyphs = {".notdef": empty, "space": empty}; cmap = {32: "space", 160: "space"}
    parts_order, colr, known = {}, {}, {}

    def shape(q):
        """A solid shape. q is a mask of steps: 4 across and 6 down in each character."""
        k = ("q", q.shape, q.tobytes())
        if k not in known:
            pen = TTGlyphPen(None)
            for poly in outlines(q):
                pts = [((x // 4 * CW + x % 4 * 2) * u, top - (y // 6 * CH + STEPS[y % 6]) * u) for x, y in poly]; pen.moveTo(pts[0]); [pen.lineTo(p) for p in pts[1:]]; pen.closePath()
            known[k] = f"s{len(known)}"; parts_order[known[k]] = pen.glyph()
        return known[k]

    def tile(c):
        k = ("t", c)
        if k not in known:
            pen = TTGlyphPen(None)
            for poly in outlines(TILES[c]):
                pts = [(x * u, -y * u) for x, y in poly]; pen.moveTo(pts[0]); [pen.lineTo(p) for p in pts[1:]]; pen.closePath()
            known[k] = f"t{c:02X}"; parts_order[known[k]] = pen.glyph()
        return known[k]

    def compose(items):
        """A glyph made of other glyphs: [(name, x, y)]."""
        k = ("c", tuple(items))
        if k not in known:
            pen = TTGlyphPen(dict.fromkeys(parts_order))
            for name, x, y in items: pen.addComponent(name, (1, 0, 0, 1, x, y))
            known[k] = f"c{len(known)}"; parts_order[known[k]] = pen.glyph()
        return known[k]

    advance, final = {}, {}
    for c in sorted(G):
        q, tiles = parts[c]; g = f"uni{c:04X}"; cmap[c] = g; advance[g] = (G[c] + first["gap"]) * CW * u; L = []
        # Each solid color goes 2 pixels under the ones painted after it: no gap shows between two colors when the size
        # is not a whole multiple. Never under a color that some version hides, or it would show there.
        q = q.repeat(3, 0).repeat(2, 1); used = sorted(set(np.unique(q).tolist()) - {-1}, key=lambda e: (e in solid_everywhere, e != BACK, e))
        for i, e in enumerate(used):
            m = q == e; L.append((shape(m | grow(m) & np.isin(q, [v for v in used[i + 1:] if v in solid_everywhere])), e))
        for e in sorted(tiles): L.append((compose([(tile(t), x * CW * u, top - y * CH * u) for t, x, y in tiles[e]]), e))
        final[g] = [(s, 0, 0) for s, e in L if e in seen]
        if L and kind == 2: colr[g] = L
    for g, items in final.items():
        if items:
            pen = TTGlyphPen(dict.fromkeys(parts_order)); [pen.addComponent(s, (1, 0, 0, 1, x, y)) for s, x, y in items]; glyphs[g] = pen.glyph()
        else: glyphs[g] = empty
    glyphs.update(parts_order)

    # The space is as wide as the letter A. A missing case or accent falls back to the letter that exists.
    advance["space"] = next((advance[f"uni{ord(c):04X}"] for c in "AaEeOo" if ord(c) in G), 0) or int(np.median(list(advance.values())))
    advance[".notdef"] = advance["space"]
    for a in range(65, 91):
        if a in cmap: cmap.setdefault(a + 32, cmap[a])
        elif a + 32 in cmap: cmap[a] = cmap[a + 32]
    for accents, b in ACCENTS.items():
        for ch in accents:
            v = ord(b.lower() if ch.islower() else b)
            if v in cmap: cmap[ord(ch)] = cmap[v]
    for ch, b in {"’": "'", "‘": "'", "”": '"', "“": '"', "–": "-", "—": "-"}.items():
        if ord(b) in cmap: cmap[ord(ch)] = cmap[ord(b)]

    order = list(glyphs); down = n * u - top
    fb = FontBuilder(n * u, isTTF=True); fb.setupGlyphOrder(order); fb.setupCharacterMap(cmap); fb.setupGlyf(glyphs)
    glyf = fb.font["glyf"]
    for g in order: glyf[g].recalcBounds(glyf)
    fb.setupHorizontalMetrics({g: (advance.get(g, 0), getattr(glyf[g], "xMin", 0) or 0) for g in order})
    fb.setupHorizontalHeader(ascent=top, descent=-down)
    fb.setupOS2(sTypoAscender=top, sTypoDescender=-down, sTypoLineGap=0, usWinAscent=top, usWinDescent=down, sxHeight=top, sCapHeight=top)
    names = list(dict.fromkeys(f["name"] for f in group)); family = title(names); ps = re.sub(r"[^A-Za-z0-9]", "", family) or "TDF"
    fb.setupNameTable({"familyName": family, "styleName": "Regular", "uniqueFontIdentifier": f"{first['file']} {first['n']}", "fullName": family,
                       "psName": ps[:50] + "-Regular", "version": "Version 2.000", "description": f"Converted from {first['file']}."})
    fb.setupPost(keepGlyphNames=False)
    used = sorted(entry.values())
    if colr:
        rgb = lambda v: tuple(int(VGA[v][i:i + 2], 16) / 255 for i in (0, 2, 4)) + (1.0,) if v < BACK else (0.0,) * 4
        fb.setupCOLR(colr, version=0); fb.setupCPAL([[rgb(look.get(e, e)) for e in range(max(used + [BACK]) + 1)]])
    fb.updateHead(created=DATE, modified=DATE); fb.font.flavor = "woff2"; out = io.BytesIO(); fb.font.save(out)

    versions, areas = {}, {}; by = {e: k for k, e in entry.items()}
    for i, f in enumerate(group):
        code = "".join(CODE[by[e][i]] for e in used) if kind == 2 else ""
        v = versions.setdefault(code, dict(name=f["name"], code=code, main=0, fonts=[])); areas.setdefault(code, [(k[i], area[k]) for k in slot])
        v["fonts"].append([f["file"], f["n"], f["name"]])
    for v, m in zip(versions.values(), main_colors(list(areas.values()))): v["main"] = m
    return out.getvalue(), dict(name=family, type=TYPES[kind], gap=first["gap"], rows=rows, base=base, slots=used if kind == 2 else [], versions=list(versions.values()),
                                chars="".join(map(chr, sorted(G))))


GREYS = {0, 7, 8, 15}


def main_colors(versions):
    """The color of the square that stands for each version, from its list of (color, area), one per slot.

    Only the places whose color changes between the versions count: a grey version often keeps a few pixels of another
    color, the same ones as everywhere else. The largest color wins, and a grey one if the others cover less than 10 %.
    """
    def pick(group):
        change = [len(group) == 1 or len({a[i][0] for a in group}) > 1 for i in range(len(group[0]))]; out = []
        for areas in group:
            n, grey = collections.Counter(), collections.Counter()
            for (v, a), c in zip(areas, change):
                if c and v < BACK: (grey if v in GREYS else n)[v] += a
            total = sum(n.values()) + sum(grey.values()); del grey[0]
            top, top_grey = (max(c, key=c.get, default=None) for c in (n, grey))
            out.append(top if top is not None and (top_grey is None or n[top] >= total / 10) else 7 if top_grey is None else top_grey)
        return out

    main = pick(versions)
    for _ in range(3):  # versions with the same square: look at what tells them apart
        for color in list(dict.fromkeys(main)):
            same = [i for i, m in enumerate(main) if m == color]
            if len(same) < 2: continue
            new = pick([versions[i] for i in same])
            for choice in ([color if m in GREYS and color not in GREYS else m for m in new], new):
                trial = main[:]
                for i, m in zip(same, choice): trial[i] = m
                if len(set(trial)) > len(set(main)): main = trial; break
    return main


# What the DOS screen shows for codes 1 to 31, and for 127.
SYMBOLS = dict(enumerate("☺☻♥♦♣♠•◘○◙♂♀♪♫☼►◄↕‼¶§▬↨↑↓→←∟↔▲▼", 1)) | {127: "⌂"}


def vga_font(path, width=CW, base=12):
    """The DOS character set itself, as a font of 8 x 16 pixels. The site uses it for its text.

    With a width of 9, the characters have the 9 pixels of a real DOS text screen. The VGA card adds an empty column, except
    to characters C0 to DF (lines and blocks), whose last column it repeats. Made with base=16, the baseline is the bottom of
    the character, so that rows join at any size: browsers move a baseline that falls between two pixels.
    """
    empty = TTGlyphPen(None).glyph(); glyphs = {".notdef": empty}; cmap = {}; u = 64
    for c in range(1, 256):
        pen = TTGlyphPen(None); tile = TILES[c]
        if width > CW: tile = np.hstack([tile, tile[:, -1:] if 0xC0 <= c <= 0xDF else np.zeros_like(tile[:, -1:])])
        for poly in outlines(tile):
            pts = [(x * u, (base - y) * u) for x, y in poly]; pen.moveTo(pts[0]); [pen.lineTo(p) for p in pts[1:]]; pen.closePath()
        glyphs[f"g{c}"] = pen.glyph(); cmap[ord(SYMBOLS.get(c) or bytes([c]).decode("cp437"))] = f"g{c}"
    cmap[160] = "g32"
    for ch, b in {"’": "'", "‘": "'", "”": '"', "“": '"', "–": "-", "—": "-", "×": "x"}.items(): cmap[ord(ch)] = cmap[ord(b)]
    fb = FontBuilder(16 * u, isTTF=True); fb.setupGlyphOrder(list(glyphs)); fb.setupCharacterMap(cmap); fb.setupGlyf(glyphs)
    glyf = fb.font["glyf"]; fb.setupHorizontalMetrics({g: (width * u, getattr(glyf[g], "xMin", 0) or 0) for g in glyphs})
    fb.setupHorizontalHeader(ascent=base * u, descent=(base - CH) * u)
    fb.setupOS2(sTypoAscender=base * u, sTypoDescender=(base - CH) * u, sTypoLineGap=0, usWinAscent=base * u, usWinDescent=(CH - base) * u)
    fb.setupNameTable({"familyName": f"VGA {width}x16", "styleName": "Regular", "psName": f"VGA{width}x16-Regular"}); fb.setupPost(isFixedPitch=1, keepGlyphNames=False)
    fb.updateHead(created=DATE, modified=DATE); fb.font.flavor = "woff2"; fb.font.save(path)


def write(out, job):
    slug, group = job
    try:
        woff, info = build(group)
        with open(os.path.join(out, slug + ".woff2"), "wb") as f: f.write(woff)
        return dict(slug=slug, size=len(woff), **info)
    except Exception as e: return dict(slug=slug, error=f"{group[0]['file']}, font {group[0]['n']}: {type(e).__name__}: {e}")


def natural(s):
    """Sorts FONT2 before FONT10."""
    return [(0, int(x), "") if x.isdigit() else (1, 0, x) for x in re.findall(r"\d+|\D+", s.lower())]


def find(sources):
    """The TDF files behind a list of files and folders."""
    files = []
    for s in sources: files += [os.path.join(s, f) for f in os.listdir(s) if f.lower().endswith(".tdf")] if os.path.isdir(s) else [s]
    return sorted(dict.fromkeys(files), key=lambda f: natural(os.path.splitext(os.path.basename(f))[0]))


def convert(sources, out):
    """Converts the files and folders of a list into the folder "out". Returns the fonts, as in fonts.json, and the problems."""
    os.makedirs(out, exist_ok=True)
    with Pool(max(1, min(8, (os.cpu_count() or 2) // 2))) as pool:
        read = list(pool.imap(load, find(sources), 8)); jobs, taken = [], set()
        for g in group([f for fonts, _ in read for f in fonts]):
            stem = re.sub(r"[^a-z0-9_-]+", "-", os.path.splitext(g[0]["file"])[0].lower()).strip("-") or "font"; slug = stem
            if slug in taken: slug = f"{stem}-{g[0]['n']}"
            while slug in taken: slug += "x"
            taken.add(slug); jobs.append((slug, g))
        done = list(pool.imap(functools.partial(write, out), jobs, 4))
    fonts = [r for r in done if "error" not in r]; first = lambda r: r["versions"][0]["fonts"][0]
    fonts.sort(key=lambda r: (natural(os.path.splitext(first(r)[0])[0]), first(r)[1]))
    with open(os.path.join(out, "fonts.json"), "w", encoding="utf-8") as f: json.dump(fonts, f, ensure_ascii=False, separators=(",", ":"))
    return fonts, [e for _, e in read if e] + [r["error"] for r in done if "error" in r]


def main():
    p = argparse.ArgumentParser(description="Turns TheDraw fonts (.TDF) into WOFF2 web fonts, with their colors.")
    p.add_argument("source", nargs="+", help="TDF files, or folders of TDF files")
    p.add_argument("-o", "--out", default="woff2", help="folder to write to (default: woff2)")
    a = p.parse_args(); t = time.time(); fonts, problems = convert(a.source, a.out)
    if len(fonts) <= 30:
        for f in fonts: print(f"{f['slug']}.woff2: {f['name']}, {f['type']}, {f['rows'] * CH}px, {len(f['versions'])} version{'s' * (len(f['versions']) != 1)}")
    for e in problems: print("Skipped:", e, file=sys.stderr)
    print(f"{len(fonts)} fonts, {sum(len(f['versions']) for f in fonts)} color versions, {sum(f['size'] for f in fonts) / 1e3:.0f} KB in {a.out}, {time.time() - t:.0f} s")
    return 0 if fonts else 1


if __name__ == "__main__": sys.exit(main())
