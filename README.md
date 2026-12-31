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

A font file holds one set of colors, the ones of its first version. Your page replaces them with the colors of another version, or with your own. There are two ways to do it, and the page of each font on the site writes both codes for you.

| | CSS | JavaScript |
| --- | --- | --- |
| Best when | the colors stay the same | the colors change while the page is open |
| You need | nothing more | [`tdf.js`](tdf.js) |
| The numbers are | the entries of the font | the 16 VGA colors |

Block and Outline fonts are simpler. They have no colors of their own, so `color` is enough.

### Entries and versions

Each color of a font has its place in the file, its entry. 1911 has 6 entries, and each version puts its own colors in them:

| Entry | 1 | 3 | 7 | 9 | 15 | 16 |
| --- | --- | --- | --- | --- | --- | --- |
| Blue, the first version | `1` | `3` | `7` | `9` | `f` | `g` |
| Green | `2` | `3` | `7` | `a` | `f` | `g` |
| Red | `4` | `3` | `7` | `c` | `f` | `g` |

Read a row and you have the code of the version: `437cfg` is the red one. `0` to `9` and `a` to `f` are the VGA colors, and `g` is the black background, which is transparent.

<details>
<summary>The 16 VGA colors</summary>

| Number | In a code | Color | | Number | In a code | Color |
| --- | --- | --- | --- | --- | --- | --- |
| 0 | `0` | `#000000` | | 8 | `8` | `#555555` |
| 1 | `1` | `#0000aa` | | 9 | `9` | `#5555ff` |
| 2 | `2` | `#00aa00` | | 10 | `a` | `#55ff55` |
| 3 | `3` | `#00aaaa` | | 11 | `b` | `#55ffff` |
| 4 | `4` | `#aa0000` | | 12 | `c` | `#ff5555` |
| 5 | `5` | `#aa00aa` | | 13 | `d` | `#ff55ff` |
| 6 | `6` | `#aa5500` | | 14 | `e` | `#ffff55` |
| 7 | `7` | `#aaaaaa` | | 15 | `f` | `#ffffff` |

</details>

`fonts.json`, inside `TDFWOFF2.ZIP`, lists the entries (`slots`) and the codes of every font.

### With CSS

Give new colors to the entries you want, under a name, then use this name:

```css
@font-palette-values --red {
  font-family: "1911";
  override-colors: 1 #aa0000, 9 #ff5555;
}
.title {
  font-palette: --red;
}
```

- Entry 1, the border, becomes red, and entry 9, the bottom of the letters, light red. The entries you leave out keep their color.
- The name is yours, but it starts with two dashes. The `font-family` is the one of your `@font-face`.
- To fill the black background, for a light page, add `16 #000000` to the list.

Make one set for each version you need, and switch like any other style:

```css
@font-palette-values --green {
  font-family: "1911";
  override-colors: 1 #00aa00, 9 #55ff55;
}
.title:hover {
  font-palette: --green;
}
```

### With JavaScript

`tdf.js` writes this CSS for you. Describe the font, then paint your text:

```html
<script src="tdf.js"></script>
<script>
const font = {
  family: '1911',                   // the font-family of your @font-face
  slots: [1, 3, 7, 9, 15, 16],      // the entries of the font
  code: '437cfg'                    // the color of each one: the red version
};
const title = document.querySelector('.title');

tdfPaint(title, font);
</script>
```

For another version, change the code: `237afg` is the green one. You can also change some colors. Here the numbers are VGA colors, the same in every font:

```js
tdfPaint(title, font, { 4: '#ff8800' });       // the red (4) becomes orange
tdfPaint(title, font, { hue: 270 });           // every color turned by 270 degrees
tdfPaint(title, font, { black: '#000000' });   // black background filled, for a light page
```

Each call starts again from the version. To change several things, put them in the same call.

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
