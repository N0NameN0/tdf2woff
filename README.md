# tdf2woff

**1,130 TheDraw fonts from the BBS years, as WOFF2 web fonts with their colors.**

<p align="center">
  <a href="https://tdf2woff.santo.fr"><img src="docs/fonts.png" width="800" alt="Eight fonts, each drawing its own name: Acid, Courier, Fatal, Banshee, Castle, Greed, Eclipse and 1911"></a>
</p>

<p align="center">
  <b>▶ Live site: <a href="https://tdf2woff.santo.fr">https://tdf2woff.santo.fr</a></b>
</p>

TheDraw was the DOS program people used to draw the colored text screens of bulletin boards. It came with big letters you could type with, and artists drew many more, saved as `.TDF` files.

Here they are for the web, with TDF BBS, a DOS-style site to browse them:

- **Real fonts.** The text stays text: you can select it, copy it and restyle it.
- **One file per font.** The 3,551 color versions share 1,130 files, and the colors change in the page.
- **True to the screen.** Every block and every shade sits where DOS put it.

## Use a font

Take a file from [`fonts/`](fonts), or download it from its page on the site, and put it next to your page.

```html
<style>
@font-face {
  font-family: "1911";
  src: url("1911.woff2") format("woff2");
}
.title {
  font: 160px/1 "1911";
  white-space: pre;
}
</style>

<div class="title">HELLO</div>
```

The real size of a font is 16 pixels for each row. 1911 has 10 rows, so that is 160 pixels. Half or double that size stays sharp too.

## Change the colors

<img src="docs/colors.png" width="800" alt="The 1911 font in blue, green and red, then with its red turned orange, then with every color turned by 270 degrees">

[`tdf.js`](tdf.js) switches between the color versions of a font, or puts in the colors you want.

```html
<script src="tdf.js"></script>
<script>
const font = { family: '1911', slots: [1, 3, 7, 9, 15, 16], code: '437cfg' };
const title = document.querySelector('.title');

tdfPaint(title, font);                     // the red version
tdfPaint(title, font, { 4: '#ff8800' });   // its red (4) becomes orange
tdfPaint(title, font, { hue: 270 });       // every color turned by 270 degrees
tdfPaint(title, font, { black: '#000' });  // black background filled, for a light page
</script>
```

- Colors go by their VGA number, 0 to 15, the same in every font.
- The page of each font on the site writes this code for you. It also gives a CSS version that needs no JavaScript.
- `fonts.json`, inside `TDFWOFF2.ZIP`, lists `slots` and `code` for every font and every version.

## Good to know

- **Three types.** 998 Color fonts bring their own colors. 128 Block fonts and 4 Outline fonts take the color of your text.
- **Missing letters.** Many fonts only have capitals. Small letters then show the capitals.
- **Black.** The black parts are transparent unless you fill them.
- **Browsers.** The colors need Chrome or Edge 101, Safari 15.4, Firefox 107, or newer.

## Convert your own fonts

The converter that made these fonts is in [`converter/`](converter). It needs Python 3 and four libraries.

```bash
pip install -r converter/requirements.txt
python3 converter/convert.py MYFONT.TDF -o converted
```

It takes files and whole folders. Fonts that differ only by their colors become versions of a single WOFF2, and `converted/fonts.json` gives the `slots` and `code` that `tdf.js` needs.

To rebuild all the fonts of the site from the original collection:

```bash
git clone https://github.com/N0NameN0/MOTD-ANSI-Logo-Maker.git ../MOTD-ANSI-Logo-Maker
python3 converter/build_site.py ../MOTD-ANSI-Logo-Maker/fonts
```

## Run the site

<a href="https://tdf2woff.santo.fr"><img src="cover.png" width="800" alt="The main menu of the site, with TDF BBS drawn in the Banshee font"></a>

It is a static site: no build, no database, nothing loaded from other sites.

```bash
git clone https://github.com/N0NameN0/tdf2woff.git
cd tdf2woff
python3 -m http.server
```

Then open <http://localhost:8000>. The whole site works from the keyboard, and the How to page lists the keys.

| File | What it is |
| --- | --- |
| `index.html`, `bbs.css`, `bbs.js` | The site |
| `fonts/` | The 1,130 WOFF2 files |
| `fonts.js` | The list of fonts, versions and colors used by the site |
| `tdf.js` | The color switcher, for your own pages too |
| `vga.woff2` | The VGA text font of the site, 8 x 16 pixels |
| `vga9.woff2` | The same with the 9 x 16 pixels of a real DOS text screen, handy for showing ANSI files. The site does not use it |
| `TDFWOFF2.ZIP` | All the fonts, `tdf.js` and `fonts.json` |
| `converter/` | The scripts that turn `.TDF` files into WOFF2 and rebuild the site's fonts |

## Credits

- TheDraw was written by Ian E. Davis.
- The fonts belong to the artists who drew them. They come from the classic ANSI art archives, through the collection of [MOTD ANSI Logo Maker](https://github.com/N0NameN0/MOTD-ANSI-Logo-Maker).
- Fonts converted by Antoine Santo aka NoNameNo, who also made [MOTD ANSI Logo Maker](https://malm.santo.fr), which turns the same fonts into ANSI logos for the login screen of a server.
