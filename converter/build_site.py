#!/usr/bin/env python3
"""Rebuilds the fonts of the site from a folder of TheDraw fonts.

    git clone https://github.com/N0NameN0/MOTD-ANSI-Logo-Maker.git
    python3 build_site.py MOTD-ANSI-Logo-Maker/fonts

It writes fonts/, fonts.js, vga.woff2, vga9.woff2 and TDFWOFF2.ZIP one folder up, and removes from fonts/ the WOFF2 that
are not in the collection anymore. It never touches the pages: index.html, bbs.css, bbs.js and tdf.js are written by hand.
"""
import json, os, shutil, sys, tempfile, zipfile
sys.dont_write_bytecode = True
from convert import TYPES, convert, natural, vga_font

SITE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def main(sources):
    with tempfile.TemporaryDirectory() as tmp:
        fonts, problems = convert(sources, tmp)
        for e in problems: print("Skipped:", e, file=sys.stderr)
        if not fonts: sys.exit("No font found: the site was not changed.")
        fonts.sort(key=lambda f: (not f["name"][:1].isalpha(), natural(f["name"]), f["slug"]))  # A to Z, then the names in digits
        names = sorted(f["slug"] + ".woff2" for f in fonts); folder = os.path.join(SITE, "fonts"); os.makedirs(folder, exist_ok=True)
        for old in os.listdir(folder):
            if old.endswith(".woff2") and old not in names: os.remove(os.path.join(folder, old))
        for n in names: shutil.copyfile(os.path.join(tmp, n), os.path.join(folder, n))
        vga_font(os.path.join(SITE, "vga.woff2")); vga_font(os.path.join(SITE, "vga9.woff2"), 9, 16)
        versions = sum(len(f["versions"]) for f in fonts)

        # One font: id, bytes, name, type, rows, palette entries, versions, characters. A version: name, code, main color, [TDF file, number].
        rows = [[f["slug"], f["size"], f["name"], TYPES.index(f["type"]), f["rows"], f["slots"],
                 [[v["name"], v["code"], v["main"], [x[:2] for x in v["fonts"]]] for v in f["versions"]], f["chars"]] for f in fonts]
        with open(os.path.join(SITE, "fonts.js"), "w", encoding="utf-8") as f:
            f.write("const TDF_FONTS=[\n" + ",\n".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in rows) + "\n];\n")
        with zipfile.ZipFile(os.path.join(SITE, "TDFWOFF2.ZIP"), "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
            def add(name, data):  # a fixed date: the same fonts always give the same ZIP
                info = zipfile.ZipInfo(name, (2026, 12, 31, 0, 0, 0)); info.compress_type = zipfile.ZIP_DEFLATED; info.external_attr = 0o644 << 16
                z.writestr(info, data, compresslevel=9)
            def read(*path):
                with open(os.path.join(*path), "rb") as f: return f.read()
            add("FILE_ID.DIZ", DIZ.format(fonts=len(fonts), versions=versions).replace("\n", "\r\n"))
            add("tdf.js", read(SITE, "tdf.js")); add("fonts.json", read(tmp, "fonts.json"))
            for n in names: add("fonts/" + n, read(tmp, n))
    print(f"{len(fonts)} fonts, {versions} color versions, ZIP {os.path.getsize(os.path.join(SITE, 'TDFWOFF2.ZIP')) / 1e6:.1f} MB")


DIZ = """TDF BBS - TheDraw fonts in WOFF2
{fonts} fonts, {versions} color versions

One WOFF2 file per font. tdf.js switches the
color versions and changes the colors,
fonts.json lists them all.

https://tdf2woff.santo.fr

Converted by Antoine Santo aka NoNameNo
github.com/N0NameN0
TheDraw by Ian E. Davis. The fonts belong to
the artists who drew them.
"""


if __name__ == "__main__":
    if len(sys.argv) < 2: sys.exit(__doc__)
    main(sys.argv[1:])
