// Colors for the TheDraw fonts converted to WOFF2.
//
//   tdfPaint(element, font, colors)
//
//   font     {family, slots, code}. "family" is the name used in @font-face. The page of each font gives the three values,
//            and fonts.json has them all: code is a color version, for example versions[2].code.
//   colors   optional changes, by VGA color number (0 to 15):
//              {4: '#ff8800'}      red (4) becomes orange everywhere in the font
//              {hue: 120}          turns every color by 120 degrees, greys stay grey
//              {black: '#000000'}  fills the black background, which is transparent otherwise
//
// The colors are inherited: paint a container and all the text inside follows. Call it again to change them.
const TDF_VGA = ['#000000', '#0000aa', '#00aa00', '#00aaaa', '#aa0000', '#aa00aa', '#aa5500', '#aaaaaa',
                 '#555555', '#5555ff', '#55ff55', '#55ffff', '#ff5555', '#ff55ff', '#ffff55', '#ffffff'];

function tdfTurn(color, degrees) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16)), max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  if (!d || !degrees) return color;
  const h = (max === r ? (g - b) / d : max === g ? (b - r) / d + 2 : (r - g) / d + 4) + degrees / 60;
  // Same lightness and strength, other hue.
  return '#' + [5, 3, 1].map(n => { const k = ((n + h) % 6 + 6) % 6; return Math.round(max - d * Math.max(0, Math.min(k, 4 - k, 1))).toString(16).padStart(2, '0'); }).join('');
}

// The color of each palette entry: {1: '#0000aa', 16: '#0000', ...}
function tdfPalette(font, colors = {}) {
  const out = {};
  font.slots.forEach((entry, i) => {
    const v = parseInt(font.code[i], 36);  // 0-15 a VGA color, 16 the black background, 17 hidden in this version
    out[entry] = v < 16 ? colors[v] ?? tdfTurn(TDF_VGA[v], colors.hue || 0) : v === 16 && colors.black || '#0000';
  });
  return out;
}

function tdfPaint(element, font, colors) {
  if (!font.slots.length) return '';  // Block and Outline fonts follow the CSS color
  const sheets = tdfPaint.sheets ??= new Map();
  if (!sheets.has(element)) sheets.set(element, { name: '--tdf-' + (sheets.size + 1), style: document.head.appendChild(document.createElement('style')) });
  const { name, style } = sheets.get(element);
  style.textContent = `@font-palette-values ${name} { font-family: "${font.family}"; override-colors: ${Object.entries(tdfPalette(font, colors)).map(e => e.join(' ')).join(', ')}; }`;
  element.style.fontPalette = name;
}
