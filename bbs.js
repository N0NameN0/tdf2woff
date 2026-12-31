// TDF BBS. One page, no server code: the part of the address after # says what is on screen.
//   #/                         main menu
//   #/files?q=&type=&h=&sort=&p=&t=   font files
//   #/font/acid3dx?v=&t=       one font, version v, text t
//   #/help  #/info  #/bye
// The fonts come from fonts.js, the colors from tdf.js.
{
const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const SITE = 'TDF BBS', PER = 24, SAMPLE = 'ANSI';
const REPO = 'https://github.com/N0NameN0/MOTD-ANSI-Logo-Maker', TDF = 'https://raw.githubusercontent.com/N0NameN0/MOTD-ANSI-Logo-Maker/main/fonts/';
const FONTS = TDF_FONTS.map(([id, size, name, type, rows, slots, versions, chars]) => ({
  id, size, name, type: ['Outline', 'Block', 'Color'][type], rows, slots, chars,
  versions: versions.map(([name, code, main, from]) => ({ name, code, main, from })),
}));
const BY = new Map(FONTS.map(f => [f.id, f]));
const TOTAL = FONTS.reduce((n, f) => n + f.versions.length, 0), number = n => n.toLocaleString('en');
const LOGOS = '1911 acid3dx banshee castlex courierx descentx dimentox dustnbnx eclipsex evolutx fatalx font26x font26ox font28x font42x font60x greedx grnchaox grndzsml'.split(' ').filter(id => BY.has(id));
const kb = n => (n / 1024).toFixed(1) + ' KB', file = f => f.id.toUpperCase() + '.WOFF2';
const plural = (n, word) => `${number(n)} ${word}${n === 1 ? '' : 's'}`;
const main = $('#screen'), calm = matchMedia('(prefers-reduced-motion: reduce)');
const store = (box => (key, value) => { try { if (value === undefined) return box().getItem(key); box().setItem(key, value); } catch { return null; } });
const kept = store(() => localStorage), session = store(() => sessionStorage);

// ---------------------------------------------------------------- addresses
const link = (path, params = {}) => {
  const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined && v !== 0));
  return '#/' + path + (String(q) ? '?' + q : '');
};
const here = () => {
  const [path, query = ''] = location.hash.replace(/^#\/?/, '').split('?');
  let parts; try { parts = path.split('/').map(decodeURIComponent); } catch { parts = ['?']; }
  return { page: parts[0], id: parts[1] || '', q: new URLSearchParams(query) };
};
let text = '', from = [], hand = null, fresh = true;  // text typed by the visitor, list it came from, what the keys do on this page
const scrolls = new Map();
const go = to => { fresh = true; location.hash = to; };

// ---------------------------------------------------------------- fonts
const sheet = document.head.appendChild(document.createElement('style')).sheet, known = new Set();
function face(f) {
  if (!known.has(f.id)) { known.add(f.id); sheet.insertRule(`@font-face{font-family:"${f.id}";src:url("fonts/${f.id}.woff2") format("woff2");font-display:block}`, sheet.cssRules.length); }
  return document.fonts.load(`16px "${f.id}"`).catch(() => {});
}
// Colors of version v. Version 0 is the one stored in the file.
function wear(el, f, v) {
  el.style.fontFamily = `"${f.id}"`; el.classList.toggle('mono', !f.slots.length);
  const name = `--v-${f.id}-${v}`;
  if (v && f.slots.length && !known.has(name)) {
    known.add(name);
    const colors = Object.entries(tdfPalette({ slots: f.slots, code: f.versions[v].code })).map(c => c.join(' ')).join(', ');
    try { sheet.insertRule(`@font-palette-values ${name}{font-family:"${f.id}";override-colors:${colors}}`, sheet.cssRules.length); } catch { /* old browser: the first version */ }
  }
  el.style.fontPalette = v && f.slots.length ? name : 'normal';
}
// The largest size that fits: x2, x1, 1/2... where the blocks still end on whole pixels.
function fit(el, f, max = 1) {
  const room = el.parentElement.clientWidth;
  for (const z of [4, 2, 1, .5, .25, .125]) if (z <= max) { el.style.fontSize = f.rows * z + 'rem'; if (el.offsetWidth <= room) return z; }
  return .125;
}
// Double size only when it leaves room for the rest of the page.
const most = f => f.rows * 32 <= innerHeight * .36 ? 2 : 1;
// The main color of the logo colors the frames.
function theme(f, v) {
  const m = f.slots.length ? f.versions[v].main : 3, dark = m === 7 || m === 15 || m === 0 ? 7 : m & 7;
  document.documentElement.style.setProperty('--a', TDF_VGA[dark]); document.documentElement.style.setProperty('--b', TDF_VGA[dark | 8]);
}

// ---------------------------------------------------------------- modem
// Draws a logo the way it came down the line: row by row, character by character. A colored character is about 3 bytes of
// ANSI codes, and a byte takes 10 bits.
const SPEEDS = [2400, 14400, 57600, 0]; let speed = SPEEDS.includes(+(kept('speed') ?? 14400)) ? +(kept('speed') ?? 14400) : 14400, line = 0;
function dial(el, f) {
  cancelAnimationFrame(line); el.style.clipPath = '';
  if (!speed || calm.matches || !el.offsetHeight) return;
  const cols = Math.max(1, Math.round(el.offsetWidth / el.offsetHeight * f.rows * 2)), rate = speed / 30, start = performance.now();
  const step = now => {
    const n = Math.floor((now - start) / 1000 * rate);
    if (n >= cols * f.rows || !el.isConnected) { el.style.clipPath = ''; return; }
    const y = Math.floor(n / cols) / f.rows * 100, x = n % cols / cols * 100, h = 100 / f.rows;
    el.style.clipPath = `polygon(0 0, 100% 0, 100% ${y}%, ${x}% ${y}%, ${x}% ${y + h}%, 0 ${y + h}%)`;
    line = requestAnimationFrame(step);
  };
  step(start);
}
const hangUp = el => { cancelAnimationFrame(line); el.style.clipPath = ''; };
const showSpeed = () => { $('#speed').textContent = speed ? speed + ' baud' : 'No delay'; };
$('#speed').onclick = () => {
  speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]; kept('speed', speed); showSpeed();
  const el = $('.logo .art, .stage .art'); if (el?.font) dial(el, el.font);
};
showSpeed();

// A big logo on top of a page. The room is kept while the font loads, so nothing jumps.
async function logo(box, f, v, words, max = most(f)) {
  const el = $('.art', box); el.textContent = words; el.font = f; hangUp(el); theme(f, v);
  box.style.height = f.rows * (box.clientWidth >= 1100 ? max : 1) + 'rem'; el.style.visibility = 'hidden';
  await face(f); if (el.font !== f || !el.isConnected) return;
  wear(el, f, v); fit(el, f, max); box.style.height = ''; el.style.visibility = ''; dial(el, f);
}

// ---------------------------------------------------------------- pieces of page
const box = (title, body, cls = '') => `<section class="box ${cls}"><h2>${title}</h2>${body}</section>`;
const swatch = y => `style="--c:${TDF_VGA[y.main]}"`;
const pick = list => list[Math.floor(Math.random() * list.length)];
const item = (key, label, note, href) => `<li><a href="${href}"><span class="key">[<b>${key}</b>]</span><span>${label}</span><span class="dots" aria-hidden="true"></span><i>${note}</i></a></li>`;
const textField = (value, hint) => `<label>Text <input type="text" id="text" maxlength="60" value="${esc(value)}" placeholder="${hint}" autocomplete="off" spellcheck="false"></label>`;
const setText = s => { text = s.slice(0, 60); session('text', text); };
text = session('text') || '';

// ---------------------------------------------------------------- main menu
let front = null;  // font and version of the logo on the main menu
const another = () => { let f; do f = BY.get(pick(LOGOS)); while (front && f === front.f); return { f, v: Math.floor(Math.random() * f.versions.length) }; };
function mainPage() {
  front ??= another();
  main.innerHTML = `<h1 class="logo" aria-label="${SITE}"><span class="art" aria-hidden="true"></span></h1>
<p class="prose" style="margin-bottom:2rem">${number(FONTS.length)} TheDraw fonts from the BBS years, converted for the web. Each one is a single WOFF2 file with all its color versions.</p>
<div class="cols even">${box('Main menu', `<ul class="menu">
${item('F', 'Font files', number(FONTS.length), '#/files')}
${item('R', 'Random font', '', '#/random')}
${item('Z', 'Everything in one ZIP', '5.6 MB', 'TDFWOFF2.ZIP')}
${item('H', 'How to use them', '', '#/help')}
${item('I', 'Info', '', '#/info')}
${item('G', 'Goodbye', '', '#/bye')}
</ul><p class="prompt" aria-hidden="true">Your choice: </p>`)}
${box('This font', `<p style="margin-bottom:1rem">Type your own text. It follows you to the font files.</p>
<div class="fields">${textField(text, SITE)}</div>
<p style="margin-top:1.5rem" id="which" aria-live="polite"></p>
<div class="btns" style="margin-top:1rem"><button type="button" class="btn" id="next"><b>N</b>ext font</button><a class="btn" id="open"><b>O</b>pen this font</a></div>`)}</div>`;
  const stage = $('.logo'), art = $('.art', stage), words = () => text.trim() || SITE;
  const show = () => {
    const { f, v } = front, y = f.versions[v];
    $('#which').innerHTML = `Drawn with <strong>${esc(f.name)}</strong>${f.versions.length > 1 ? `, version ${v + 1} of ${f.versions.length}` : ''}.`;
    $('#open').href = link('font/' + f.id, { v }); logo(stage, f, v, words());
  };
  $('#text').oninput = e => { setText(e.target.value); hangUp(art); art.textContent = words(); fit(art, front.f, most(front.f)); };
  const next = $('#next').onclick = () => { front = another(); show(); };
  show();
  hand = {
    keys: { n: next, o: () => go($('#open').hash), z: () => $('.menu a[href$=ZIP]').click() }, resize: () => fit(art, front.f, most(front.f)),
    arrows: (dx, dy) => { const L = $$('.menu a'), i = L.indexOf(document.activeElement); if (!dy) return false; L[i < 0 ? 0 : (i + dy + L.length) % L.length].focus(); return true; },
  };
  return 'Main menu';
}

// ---------------------------------------------------------------- font files
const HEIGHTS = { small: ['1 to 5 rows', 1, 5], medium: ['6 to 8 rows', 6, 8], large: ['9 to 11 rows', 9, 11], huge: ['12 rows and more', 12, 99] };
const SORTS = { '': 'Name', most: 'Most versions', small: 'Smallest', tall: 'Tallest' };
for (const f of FONTS) { f.find = `${f.name} ${f.id}`.toLowerCase(); for (const y of f.versions) y.find = `${f.find} ${y.name} ${y.from.map(x => x[0]).join(' ')}`.toLowerCase(); }
// Every word must be there. A card opens on the first version that has them all: "acid red" shows the red one.
function search(s) {
  const words = s.q.toLowerCase().split(/\s+/).filter(Boolean), [, low, high] = HEIGHTS[s.h] || ['', 0, 99], out = [];
  for (const f of FONTS) {
    if (s.type && f.type !== s.type || f.rows < low || f.rows > high) continue;
    const v = f.versions.findIndex(y => words.every(w => y.find.includes(w))); if (v >= 0) out.push({ f, v });
  }
  if (s.sort === 'most') out.sort((a, b) => b.f.versions.length - a.f.versions.length);
  if (s.sort === 'small') out.sort((a, b) => a.f.rows - b.f.rows);
  if (s.sort === 'tall') out.sort((a, b) => b.f.rows - a.f.rows);
  return out;
}
function filesPage(q) {
  const s = { q: q.get('q') || '', type: q.get('type') || '', h: q.get('h') || '', sort: q.get('sort') || '', p: Math.max(1, parseInt(q.get('p')) || 1) };
  if (q.has('t')) setText(q.get('t'));
  const options = (L, now) => L.map(([v, t]) => `<option value="${v}"${v === now ? ' selected' : ''}>${t}</option>`).join('');
  main.innerHTML = `<h1 class="skip">Font files</h1>${box('Font files', `<form class="fields" role="search">${textField(text, SAMPLE)}
<label>Search <input type="search" id="q" value="${esc(s.q)}" autocomplete="off" spellcheck="false" placeholder="acid red"></label>
<label>Type <select id="type">${options([['', 'All'], ['Color', 'Color'], ['Block', 'Block'], ['Outline', 'Outline']], s.type)}</select></label>
<label>Height <select id="h">${options([['', 'All'], ...Object.entries(HEIGHTS).map(([k, x]) => [k, x[0]])], s.h)}</select></label>
<label>Sort <select id="sort">${options(Object.entries(SORTS), s.sort)}</select></label></form><div class="letters"></div>`)}
<p class="count" aria-live="polite"></p><ul class="list"></ul><div class="pager"></div>`;
  let found = [], pages = 1, cards = [];
  const words = () => text.trim() || SAMPLE, address = change => link('files', { ...s, p: s.p > 1 ? s.p : '', ...change });
  const fitAll = () => { for (const c of cards) fit(c.art, c.f); };
  const show = () => {
    found = search(s); pages = Math.max(1, Math.ceil(found.length / PER)); s.p = Math.min(s.p, pages); from = found.map(x => x.f.id);
    $('.count').textContent = found.length ? `${found.length === FONTS.length ? '' : 'Found '}${plural(found.length, 'font')}${pages > 1 ? `, page ${s.p} of ${pages}` : ''}` : 'No font matches. Try fewer words, or another height or type.';
    const list = $('.list'); list.innerHTML = '';
    cards = found.slice((s.p - 1) * PER, s.p * PER).map(({ f, v }) => {
      const li = document.createElement('li');
      li.innerHTML = `<a><div class="sample" aria-hidden="true"><span class="art"></span></div><div class="line"><span class="file">${esc(file(f))}</span><span class="name">${esc(f.name)}</span><span class="rows">${plural(f.rows, 'row')}</span><span>${kb(f.size)}</span></div></a>
<div class="chips" role="group" aria-label="Color versions of ${esc(f.name)}">${f.versions.length > 1 ? f.versions.map((y, i) => `<button type="button" data-v="${i}" ${swatch(y)} title="${esc(y.name)}" aria-label="${esc(y.name)}"></button>`).join('') : ''}</div>`;
      list.append(li);
      const c = { f, art: $('.art', li), a: $('a', li) };
      c.art.textContent = words(); c.art.style.fontSize = f.rows + 'rem';
      c.show = v => { wear(c.art, f, v); c.a.href = link('font/' + f.id, { v }); for (const b of $$('.chips button', li)) b.setAttribute('aria-pressed', +b.dataset.v === v); };
      c.show(v); for (const b of $$('.chips button', li)) b.onclick = () => c.show(+b.dataset.v);
      face(f).then(() => c.art.isConnected && fit(c.art, f)); fit(c.art, f);
      return c;
    });
    $('.pager').innerHTML = pages > 1 ? `<a class="btn" ${s.p > 1 ? `href="${address({ p: s.p > 2 ? s.p - 1 : '' })}"` : 'hidden'} id="back"><b>P</b>revious page</a><a class="btn" ${s.p < pages ? `href="${address({ p: s.p + 1 })}"` : 'hidden'} id="more"><b>N</b>ext page</a><label class="field">Page <select id="page">${Array.from({ length: pages }, (_, i) => `<option${i + 1 === s.p ? ' selected' : ''}>${i + 1}</option>`).join('')}</select></label>` : '';
    if ($('#page')) $('#page').onchange = e => go(address({ p: +e.target.value > 1 ? e.target.value : '' }));
    // Letters lead to the page where they start.
    const initial = f => /[a-z]/i.test(f.name[0]) ? f.name[0].toUpperCase() : '#', first = new Map(), now = new Set(cards.map(c => initial(c.f)));
    if (!s.sort && pages > 1) found.forEach(({ f }, i) => { if (!first.has(initial(f))) first.set(initial(f), Math.floor(i / PER) + 1); });
    $('.letters').innerHTML = [...first].map(([c, p]) => `<a href="${address({ p: p > 1 ? p : '' })}"${now.has(c) ? ' aria-current="true"' : ''}>${c}</a>`).join('');
  };
  const change = () => { s.p = 1; Object.assign(s, { q: $('#q').value.trim(), type: $('#type').value, h: $('#h').value, sort: $('#sort').value }); history.replaceState(null, '', address({})); show(); };
  let wait; $('#q').oninput = () => { clearTimeout(wait); wait = setTimeout(() => $('#q') && change(), 200); };
  for (const x of ['#type', '#h', '#sort']) $(x).onchange = change;
  $('form').onsubmit = e => { e.preventDefault(); clearTimeout(wait); change(); document.activeElement.blur(); };
  $('#text').oninput = e => { setText(e.target.value); for (const c of cards) c.art.textContent = words(); fitAll(); };
  show();
  hand = {
    keys: { n: () => $('#more[href]')?.click(), p: () => $('#back[href]')?.click(), '/': () => $('#q').focus() }, resize: fitAll,
    // The light bar: arrow keys move from font to font.
    arrows: (dx, dy) => {
      const i = cards.findIndex(c => c.a === document.activeElement); if (!cards.length || i < 0 && (dx || dy < 0)) return false;
      const cols = Math.max(1, cards.filter(c => c.a.closest('li').offsetTop === cards[0].a.closest('li').offsetTop).length), to = i < 0 ? 0 : i + dx + dy * cols;
      cards[Math.max(0, Math.min(cards.length - 1, to))].a.focus(); return true;
    },
  };
  return 'Font files';
}

// ---------------------------------------------------------------- one font
const mine = document.head.appendChild(document.createElement('style'));
function fontPage(id, q) {
  const f = BY.get(id); if (!f) return lostPage(`There is no font called "${id}" here.`);
  opened.add(f.id); if (q.has('t')) setText(q.get('t'));
  let v = Math.min(Math.max(0, parseInt(q.get('v')) || 0), f.versions.length - 1), own = {}, size = 1;
  const color = f.slots.length > 0, order = from.includes(id) ? from : FONTS.map(x => x.id), at = order.indexOf(id);
  const files = [...new Set(f.versions.flatMap(y => y.from.map(x => x[0])))], words = () => text.trim() || SAMPLE;
  main.innerHTML = `<h1 class="skip">${esc(f.name)}</h1><div class="stack">
${box(esc(file(f)), `<div class="stage"><span class="art" id="art"></span></div>
<div class="fields">${textField(text, SAMPLE)}<label class="short">Size <select id="size"><option value="0.5">x 1/2</option><option value="1">x 1</option><option value="2">x 2</option></select></label>
<label class="short">Page color <input type="color" id="paper" value="#000000"></label>${color ? '<label class="short"><input type="checkbox" id="solid"> Solid black</label>' : '<label class="short">Letters <input type="color" id="ink" value="#aaaaaa"></label>'}</div>
<div class="btns"><a class="btn go" id="get" href="fonts/${f.id}.woff2" download><b>D</b>ownload WOFF2</a><button type="button" class="btn" id="prev"${at ? '' : ' disabled'}><b>P</b>revious font</button><button type="button" class="btn" id="next"${at < order.length - 1 ? '' : ' disabled'}><b>N</b>ext font</button></div>`)}
<div class="cols even">${color ? box('Colors', `${f.versions.length > 1 ? `<div class="versions" role="group" aria-label="Color versions">${f.versions.map((y, i) => `<button type="button" data-v="${i}" ${swatch(y)}>${esc(y.name)}</button>`).join('')}</div>` : '<p>This font has one color version. Make your own:</p>'}
<div class="pal" role="group" aria-label="Colors of this version"></div>
<div class="fields"><label>Hue <input type="range" id="hue" min="0" max="359" value="0"></label><button type="button" class="btn" id="reset">Reset</button></div>`) : box('Colors', `<p class="prose">${f.type === 'Block' ? 'A Block font' : 'An Outline font'} has no colors of its own. It takes the CSS color of your text.</p>`)}
${box('File info', `<dl class="about"><dt>Name</dt><dd>${esc(f.name)}</dd><dt>Type</dt><dd>${f.type}</dd><dt>Height</dt><dd>${plural(f.rows, 'row')}, ${f.rows * 16} pixels</dd><dt>Size</dt><dd>${kb(f.size)}</dd><dt>Characters</dt><dd>${[...f.chars].length}</dd><dt>Versions</dt><dd>${f.versions.length}</dd><dt>Original</dt><dd>${files.map(x => `<a href="${TDF + encodeURIComponent(x)}">${esc(x)}</a>`).join(', ')}</dd></dl>`)}</div>
${box('Use it on your site', `<div class="code"><h3>CSS</h3><pre id="css" tabindex="0"></pre><button type="button" class="btn copy">Copy</button></div>${color ? '<div class="code"><h3>Or change the colors with JavaScript, with <a href="tdf.js" download>tdf.js</a></h3><pre id="js" tabindex="0"></pre><button type="button" class="btn copy">Copy</button></div>' : ''}`)}
${box('Characters', `<div class="chars">${[...f.chars].map(c => `<button type="button" data-char="${esc(c)}" aria-label="Add ${esc(c)} to the text"><span class="art" aria-hidden="true">${esc(c)}</span><span aria-hidden="true">${esc(c)}</span></button>`).join('')}</div>`)}</div>`;
  const art = $('#art'), pal = $('.pal'), hue = $('#hue'); art.font = f; art.textContent = words();
  const look = () => ({ family: f.id, slots: f.slots, code: f.versions[v].code });
  const colors = () => ({ ...own, ...(+hue?.value ? { hue: +hue.value } : {}), ...($('#solid')?.checked ? { black: '#000000' } : {}) });
  const now = n => own[n] ?? tdfTurn(TDF_VGA[n], +hue.value);
  const wrap = s => s.replace(/(.{56,76}?), /g, '$1,\n    ');
  const draw = () => {
    let over = [];
    if (color) {
      const want = Object.entries(tdfPalette(look(), colors())), base = tdfPalette({ slots: f.slots, code: f.versions[0].code });
      mine.textContent = `@font-palette-values --mine{font-family:"${f.id}";override-colors:${want.map(c => c.join(' ')).join(', ')}}`;
      for (const a of $$('.art', main)) a.style.fontPalette = '--mine';
      over = want.filter(([e, c]) => c !== base[e]).map(c => c.join(' '));  // only what differs from the file
    } else main.style.setProperty('--ink', $('#ink').value);
    $('#css').textContent = `@font-face {\n  font-family: "${f.id}";\n  src: url("${f.id}.woff2") format("woff2");\n}\n${over.length ? `@font-palette-values --mine {\n  font-family: "${f.id}";\n  override-colors: ${wrap(over.join(', '))};\n}\n` : ''}.title {\n  font: ${f.rows * 16 * size}px/1 "${f.id}";\n  white-space: pre;\n${over.length ? '  font-palette: --mine;\n' : ''}${color ? '' : `  color: ${$('#ink').value};\n`}}`;
    if (color) {
      const c = Object.entries(colors()).map(([k, x]) => `${k}: ${typeof x === 'number' ? x : `'${x}'`}`).join(', ');
      $('#js').textContent = `<script src="tdf.js"><\/script>\n<script>\nconst font = {\n  family: '${f.id}',\n  slots: [${wrap(f.slots.join(', '))}],\n  code: '${f.versions[v].code}'  // ${f.versions[v].name}\n};\ntdfPaint(document.querySelector('.title'), font${c ? `, {${c}}` : ''});\n<\/script>`;
    }
  };
  // One picker for each VGA color that this version shows.
  const pickers = () => {
    if (!color) return;
    const seen = [...new Set([...f.versions[v].code].map(c => parseInt(c, 36)))].filter(n => n < 16).sort((a, b) => a - b);
    pal.innerHTML = seen.map(n => `<input type="color" data-c="${n}" value="${now(n)}" aria-label="VGA color ${n}" title="VGA color ${n}">`).join('');
    for (const i of $$('input', pal)) i.oninput = () => { own[i.dataset.c] = i.value; draw(); };
  };
  const scale = z => { size = z; $('#size').value = z; art.style.fontSize = f.rows * z + 'rem'; };
  const turn = (to, slow) => {
    v = to; own = {}; if (hue) hue.value = 0; for (const b of $$('.versions button')) b.setAttribute('aria-pressed', +b.dataset.v === v);
    theme(f, v); pickers(); draw(); history.replaceState(null, '', link('font/' + f.id, { v, t: q.has('t') ? text : '' })); if (slow) dial(art, f);
  };
  for (const a of $$('.art', main)) { a.style.fontFamily = `"${f.id}"`; a.classList.toggle('mono', !color); }
  for (const a of $$('.chars .art')) a.style.fontSize = f.rows * (f.rows > 5 ? .5 : 1) + 'rem';
  for (const b of $$('.versions button')) b.onclick = () => turn(+b.dataset.v, true);
  for (const b of $$('.chars button')) b.onclick = () => { setText((text.trim() ? text : '') + b.dataset.char); $('#text').value = text; hangUp(art); art.textContent = words(); };
  if (color) { hue.oninput = () => { own = {}; pickers(); draw(); }; $('#reset').onclick = () => turn(v); $('#solid').onchange = draw; } else $('#ink').oninput = draw;
  $('#text').oninput = e => { setText(e.target.value); hangUp(art); art.textContent = words(); };
  $('#size').onchange = e => { scale(+e.target.value); draw(); };
  $('#paper').oninput = e => $('.stage').style.setProperty('--stage', e.target.value);
  for (const b of $$('.copy')) b.onclick = async () => {
    const p = b.previousElementSibling;
    try { await navigator.clipboard.writeText(p.textContent); b.textContent = 'Copied'; } catch { getSelection().selectAllChildren(p); b.textContent = 'Selected, press Ctrl+C'; }
    setTimeout(() => b.textContent = 'Copy', 2000);
  };
  const near = d => { const to = order[at + d]; if (to) go(link('font/' + to)); };
  $('#prev').onclick = () => near(-1); $('#next').onclick = () => near(1);
  turn(v); art.style.visibility = 'hidden';
  face(f).then(() => { if (!art.isConnected) return; scale(Math.max(.5, fit(art, f, most(f)))); draw(); art.style.visibility = ''; dial(art, f); });
  hand = {
    keys: { d: () => $('#get').click(), n: () => near(1), p: () => near(-1), v: () => f.versions.length > 1 && turn((v + 1) % f.versions.length, true) },
    escape: () => go(lastList),
  };
  return f.name;
}

// ---------------------------------------------------------------- how to, info, goodbye
function helpPage() {
  const f = BY.get('1911'), code = f.versions.map(y => y.code), [green, red] = [2, 4].map(c => f.versions.findIndex(y => y.main === c));
  const chip = n => `<i class="chip${n > 15 ? ' none' : ''}" style="background:${TDF_VGA[n] || 'none'}"></i>`;
  // What the CSS of a version says: only the entries that are not already right in the file.
  const css = v => f.slots.map((e, i) => code[v][i] === code[0][i] ? '' : `${e} ${TDF_VGA[parseInt(code[v][i], 36)]}`).filter(Boolean).join(', ');
  main.innerHTML = `<h1 class="skip">How to use the fonts</h1><div class="stack">
${box('1. Use a font', `<div class="split"><div><p class="prose">Download a font, put it next to your page, and give your text the height of the font: 16 pixels for each row. ${esc(f.name)} has ${f.rows} rows, so its real size is ${f.rows * 16} pixels. Half or double that size stays sharp too.</p>
<div class="demo"><span class="art" style="font-size:${f.rows / 2}rem">HELLO</span></div></div>
<pre tabindex="0">@font-face {
  font-family: "1911";
  src: url("1911.woff2") format("woff2");
}
.title {
  font: ${f.rows * 16}px/1 "1911";
  white-space: pre;
}</pre></div>`)}
${box('2. Change its colors', `<div class="split"><div><p class="prose">A font file holds one set of colors, the ones of its first version. Your page replaces them with the colors of another version, or with your own.</p>
<p class="prose">There are two ways to do it, CSS or JavaScript. The page of each font writes both codes for you.</p>
<p class="prose">Block and Outline fonts are simpler. They have no colors of their own, so <code>color</code> is enough.</p></div>
<div><p class="prose">Each color of a font has its place in the file, its entry. ${esc(f.name)} has ${f.slots.length} entries, and each version puts its own colors in them:</p>
<table class="map"><tr><th scope="row">Entry</th>${f.slots.map(e => `<th scope="col">${e}</th>`).join('')}</tr>
${[['Blue', 0], ['Green', green], ['Red', red]].map(([n, i]) => `<tr><th scope="row">${n}</th>${[...code[i]].map(c => `<td>${chip(parseInt(c, 36))}${c}</td>`).join('')}</tr>`).join('\n')}</table>
<p class="prose">Read a row and you have the code of the version: ${code[red]} is the red one. 0 to 9 and a to f are the VGA colors, and g is the black background, which is transparent.</p></div></div>
<div class="demo">${f.versions.map((_, i) => `<span class="art" data-v="${i}" style="font-size:${f.rows / 2}rem">MOTD</span>`).join('')}</div>`)}
<div class="cols even">${box('With CSS', `<p class="prose">Best when the colors stay the same. There is no script to load.</p>
<div class="demo"><span class="art" data-v="${red}" style="font-size:${f.rows / 2}rem">CSS</span></div>
<pre tabindex="0">@font-palette-values --red {
  font-family: "1911";
  override-colors: ${css(red)};
}
.title {
  font-palette: --red;
}</pre>
<p class="prose">Here the numbers are the entries of the font. Entry 1, the border, becomes red, and entry 9, the bottom of the letters, light red. The entries you leave out keep their color.</p>
<p class="prose">The name is yours, but it starts with two dashes. The font-family is the one of your @font-face.</p>
<p class="prose">Make one set for each version you need, and switch like any other style:</p>
<pre tabindex="0">@font-palette-values --green {
  font-family: "1911";
  override-colors: ${css(green)};
}
.title:hover {
  font-palette: --green;
}</pre>
<p class="prose">To fill the black background, for a light page, add 16 #000000 to the list.</p>`)}
${box('With JavaScript', `<p class="prose">Best when the colors change while the page is open: a color picker, a random version, an animation. <a href="tdf.js" download>tdf.js</a> writes the CSS for you.</p>
<div class="demo" id="paints">${[0, 1, 2].map(() => `<span class="art" style="font-size:${f.rows / 2}rem">JS</span>`).join('')}</div>
<pre tabindex="0">&lt;script src="tdf.js">&lt;/script>
&lt;script>
const font = {
  family: '1911',
  slots: [${f.slots.join(', ')}],
  code: '${code[red]}'
};
const title = document.querySelector('.title');

tdfPaint(title, font);
&lt;/script></pre>
<p class="prose">The slots are the entries of the font, and the code gives the color of each one. For another version, change the code: ${code[green]} is the green one.</p>
<p class="prose">You can also change some colors. Here the numbers are VGA colors, the same in every font:</p>
<pre tabindex="0">// the red (4) becomes orange
tdfPaint(title, font, {4: '#ff8800'});

// every color turned by 120 degrees
tdfPaint(title, font, {hue: 120});

// black background filled, for a light page
tdfPaint(title, font, {black: '#000000'});</pre>
<p class="prose">Each call starts again from the version. To change several things, put them in the same call.</p>
<p class="prose">The 16 VGA colors, with their letter in a code:</p>
<ol class="vga">${TDF_VGA.map((_, n) => `<li>${chip(n)}${n}${n > 9 ? ' ' + n.toString(16) : ''}</li>`).join('')}</ol>`)}</div>
<div class="cols even">${box('Good to know', `<ul class="stack" style="gap:1rem"><li><strong>Three types.</strong> Color fonts bring their colors. Block and Outline fonts take the color of your text.</li><li><strong>Missing letters.</strong> Many fonts only have capitals. Small letters then show the capitals.</li><li><strong>Black.</strong> The black parts are transparent. "Solid black" on the font page fills them, for a light page.</li><li><strong>Browsers.</strong> The colors need Chrome or Edge 101, Safari 15.4, Firefox 107, or newer.</li></ul>`)}
${box('Keys on this BBS', `<dl class="keys"><dt>M F H I G</dt><dd>Main menu, files, how to, info, goodbye</dd><dt>R</dt><dd>Random font</dd><dt>N P</dt><dd>Next and previous page or font</dd><dt>V</dt><dd>Next color version of a font</dd><dt>D</dt><dd>Download the font</dd><dt>/</dt><dd>Search the font files</dd><dt>Arrows</dt><dd>Move in the menu and the font files</dd><dt>Enter</dt><dd>Open</dd><dt>Esc</dt><dd>Back to the font files</dd></dl>`)}</div></div>`;
  face(f); for (const a of $$('.art', main)) wear(a, f, +a.dataset.v || 0);
  $$('#paints .art').forEach((a, i) => tdfPaint(a, { family: f.id, slots: f.slots, code: code[red] }, [{}, { 4: '#ff8800' }, { hue: 120 }][i]));
  hand = {}; return 'How to use the fonts';
}
function infoPage() {
  const f = BY.get('fatalx') || FONTS[0], v = Math.min(1, f.versions.length - 1);
  main.innerHTML = `<h1 class="logo" aria-label="NoNameNo"><span class="art" aria-hidden="true"></span></h1><div class="stack"><div class="cols even">
${box('Author', `<dl class="about"><dt>Name</dt><dd>Antoine Santo</dd><dt>Alias</dt><dd>NoNameNo</dd><dt>GitHub</dt><dd><a href="https://github.com/N0NameN0">github.com/N0NameN0</a></dd><dt>Source</dt><dd><a href="https://github.com/N0NameN0/tdf2woff">github.com/N0NameN0/tdf2woff</a></dd></dl>
<p class="prose" style="margin-top:1rem">Also by NoNameNo: <a href="https://malm.santo.fr">MOTD ANSI Logo Maker</a>, which turns the same fonts into ANSI logos for the login screen of a server.</p>`)}
${box('On this board', `<dl class="about"><dt>Fonts</dt><dd>${number(FONTS.length)}</dd><dt>Color versions</dt><dd>${number(TOTAL)}</dd><dt>All fonts together</dt><dd>${(FONTS.reduce((n, f) => n + f.size, 0) / 1e6).toFixed(1)} MB</dd><dt>Shortest</dt><dd id="low"></dd><dt>Tallest</dt><dd id="high"></dd><dt>Most versions</dt><dd id="most"></dd></dl>`)}</div>
<div class="cols even">${box('What is this?', `<p class="prose">TheDraw was the DOS program people used to draw the colored text screens of bulletin boards. It came with big letters you could type with, and artists drew many more, saved as .TDF files.</p>
<p class="prose">This board has ${number(FONTS.length)} of those fonts as WOFF2, the font format of the web. They are real fonts: the text stays text, so you can select it, copy it and restyle it. Every block and every shade sits where the DOS screen put it.</p>
<p class="prose">Many fonts came in several colors, one copy for each. Here they share a single file, and the colors change in the page.</p>`)}
${box('Credits', `<p class="prose">TheDraw was written by Ian E. Davis. The fonts belong to the artists who drew them. They come from the classic ANSI art archives, through the collection of <a href="${REPO}">MOTD ANSI Logo Maker</a>.</p>
<p class="prose">Fonts converted by Antoine Santo aka NoNameNo.</p>`)}</div></div>`;
  const by = (n, up) => FONTS.reduce((a, b) => (up ? n(b) > n(a) : n(b) < n(a)) ? b : a), to = (x, note) => `<a href="${link('font/' + x.id)}">${esc(x.name)}</a>, ${note}`;
  const low = by(x => x.rows), high = by(x => x.rows, true), rich = by(x => x.versions.length, true);
  $('#low').innerHTML = to(low, plural(low.rows, 'row')); $('#high').innerHTML = to(high, plural(high.rows, 'row')); $('#most').innerHTML = to(rich, rich.versions.length);
  logo($('.logo'), f, v, 'NONAMENO'); hand = { resize: () => fit($('.logo .art'), f, most(f)) };
  return 'Info';
}
function byePage() {
  front ??= another(); const { f, v } = front, s = Math.round((Date.now() - since) / 1000), m = Math.floor(s / 60);
  main.innerHTML = `<h1 class="logo" aria-label="Goodbye"><span class="art" aria-hidden="true"></span></h1>
<p>You were online for ${m ? plural(m, 'minute') : plural(s, 'second')} and opened ${opened.size ? plural(opened.size, 'font') : 'no font'}.</p>
<p style="margin:1.5rem 0;color:#fff">NO CARRIER</p><p><a class="btn" href="#/"><b>C</b>all back</a></p>`;
  logo($('.logo'), f, v, 'GOODBYE'); hand = { keys: { c: () => go('#/') }, resize: () => fit($('.logo .art'), f, most(f)) };
  return 'Goodbye';
}
function lostPage(why) {
  main.innerHTML = box('File not found', `<h1 class="skip">Not found</h1><p>${esc(why)}</p><p style="margin-top:1.5rem"><a class="btn" href="#/files"><b>F</b>ont files</a></p>`);
  hand = {}; return 'Not found';
}

// ---------------------------------------------------------------- moving around
const since = +session('since') || Date.now(); session('since', since);
const opened = new Set((session('opened') || '').split(' ').filter(Boolean));
let lastList = '#/files', shown = null;
function route() {
  const { page, id, q } = here();
  if (page === 'random') { location.replace(link('font/' + pick(FONTS).id)); return; }
  hand = null; cancelAnimationFrame(line); main.style.removeProperty('--ink');
  const name = page === '' ? mainPage() : page === 'files' ? filesPage(q) : page === 'font' ? fontPage(id, q) : page === 'help' ? helpPage() : page === 'info' ? infoPage() : page === 'bye' ? byePage() : lostPage('This page does not exist.');
  if (page === 'files') lastList = location.hash;
  if (page !== '') session('opened', [...opened].join(' '));
  document.title = page === '' ? 'TDF BBS - TheDraw fonts in WOFF2' : `${name} - ${SITE}`; $('#where').textContent = name;
  for (const a of $$('.menubar a')) a.dataset.page === ({ '': 'main', font: 'files' }[page] ?? page) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  if (shown !== null) main.focus({ preventScroll: true });
  scrollTo(0, fresh ? 0 : scrolls.get(location.hash) || 0); fresh = false; shown = location.hash;
}
history.scrollRestoration = 'manual';
addEventListener('scroll', () => { if (shown === location.hash) scrolls.set(shown, scrollY); }, { passive: true });
addEventListener('hashchange', route);
document.addEventListener('click', e => { const a = e.target.closest('a[href^="#/"]'); if (a) { fresh = true; if (a.getAttribute('href') === location.hash || a.getAttribute('href') === '#/' && !location.hash) { e.preventDefault(); route(); } } });
$('#skip').onclick = e => { e.preventDefault(); main.focus(); };
let resized; addEventListener('resize', () => { clearTimeout(resized); resized = setTimeout(() => hand?.resize?.(), 100); });

const PLACES = { m: '#/', f: '#/files', h: '#/help', i: '#/info', g: '#/bye', r: '#/random' };
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
  const at = e.target, typing = at.matches?.('input:not([type=checkbox]):not([type=range]):not([type=color]), select, textarea');
  if (e.key === 'Escape') { if (typing) at.blur(); else hand?.escape?.(); return; }
  if (typing) return;
  const arrow = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
  if (arrow) { if (!at.matches?.('input, pre') && hand?.arrows?.(...arrow)) e.preventDefault(); return; }
  const key = e.key.toLowerCase(), act = hand?.keys?.[key];
  if (act) { e.preventDefault(); act(); } else if (PLACES[key]) { e.preventDefault(); go(PLACES[key]); }
});
const clock = () => { const s = Math.floor((Date.now() - since) / 1000), two = n => String(n).padStart(2, '0'); $('#online').textContent = `${two(Math.floor(s / 3600))}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`; };
clock(); setInterval(clock, 1000);
route();
}
