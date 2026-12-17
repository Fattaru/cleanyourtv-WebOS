// Renders the launcher's home screen with a theme, in headless Chrome, with made-up apps. Use it to look at a theme while you write it and to
// make themes/<id>/preview.jpg.
//   node tools/theme-preview.mjs <id> [--out <folder>] [--write]
// <id> is a folder in themes/ (or "classic"). It writes <out>/rest.png (the home screen), <out>/grid.png (the focus moved down into the app
// grid) and <out>/menu.png (the Customise menu), 1920 x 1080. With --write it also writes themes/<id>/preview.jpg (800 x 450, the screenshot
// the TV shows). Needs Node.js 22 or newer and Google Chrome (set CHROME to its path when it is not found); nothing is installed.
// The page talks to a small stand-in for the TV's service on 127.0.0.1:8765, so stop anything else that uses that port.
import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawn, spawnSync } from 'node:child_process'; import { createRequire } from 'node:module';
import { quietApps, quietInputs, quietIcon } from './quiet-preview-apps.mjs';
const require = createRequire(import.meta.url), ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const args = process.argv.slice(2), id = args.find(a => /^[a-z0-9-]{1,30}$/.test(a) && args[args.indexOf(a) - 1] !== '--out');
const out = args.includes('--out') ? path.resolve(args[args.indexOf('--out') + 1]) : path.join(os.tmpdir(), 'cytv-theme-preview'), write = args.includes('--write');
if (!id) { console.error('usage: node tools/theme-preview.mjs <theme id> [--out <folder>] [--write]'); process.exit(2); }
if (id !== 'classic' && !fs.existsSync(path.join(ROOT, 'themes', id, 'theme.json'))) { console.error('there is no themes/' + id + '/theme.json'); process.exit(2); }
if (typeof WebSocket === 'undefined') { console.error('this needs Node.js 22 or newer (WebSocket)'); process.exit(2); }
const chromePath = process.env.CHROME || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(p => fs.existsSync(p));
if (!chromePath) { console.error('Chrome was not found: set CHROME to its path'); process.exit(2); }

// the theme module reads themes from a folder: give it a copy of this theme
const store = fs.mkdtempSync(path.join(os.tmpdir(), 'cytv-themes-')); fs.mkdirSync(out, { recursive: true });
if (id !== 'classic') fs.cpSync(path.join(ROOT, 'themes', id), path.join(store, id), { recursive: true });
let base = null; const baseId = id !== 'classic' ? (JSON.parse(fs.readFileSync(path.join(ROOT, 'themes', id, 'theme.json'), 'utf8')).extends || '') : '';
if (baseId && baseId !== 'classic' && fs.existsSync(path.join(ROOT, 'themes', baseId))) fs.cpSync(path.join(ROOT, 'themes', baseId), path.join(store, baseId), { recursive: true });
process.env.CYTV_THEMES = store;
const theme = require(path.join(ROOT, 'helper', 'theme.js')).create({ config: require(path.join(ROOT, 'helper', 'config.js')).memory({ theme: { id } }), noStartup: true });

// made-up apps with plain coloured icons
const NAMES = ['Streaming', 'Video', 'Music', 'Photos', 'Games', 'Browser', 'News', 'Weather', 'Sports', 'Movies', 'Kids', 'Radio', 'Podcasts', 'Maps', 'Cooking', 'Fitness', 'Calendar', 'Notes', 'Files', 'Camera', 'Settings', 'Store'];
const quiet = id === 'quiet-home';
const apps = quiet ? quietApps : NAMES.map((n, i) => ({ id: 'app.' + i, title: n, hue: (i * 47) % 360 }));
let savedLayout, appRequests = 0, inputRequests = 0, pointerEnabled = false, pointerRequests = 0;
const svg = a => `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256"><rect width="256" height="256" fill="hsl(${a.hue},62%,46%)"/><circle cx="128" cy="116" r="54" fill="rgba(255,255,255,.88)"/><text x="128" y="205" font-family="Helvetica,Arial,sans-serif" font-size="40" font-weight="700" text-anchor="middle" fill="#fff">${a.title.slice(0, 6)}</text></svg>`;
const page = fs.readFileSync(path.join(ROOT, 'app', 'index.html'), 'utf8').replace('<script>', '<script>window.webOSSystem={launchParams:"{}"};', 1);
const body = req => new Promise(res => { let b = ''; req.on('data', c => b += c); req.on('end', () => { try { res(JSON.parse(b || '{}')); } catch (_) { res({}); } }); });
const srv = http.createServer(async (q, r) => {
  const u = q.url.split('?')[0]; r.setHeader('Access-Control-Allow-Origin', '*'); r.setHeader('Access-Control-Allow-Headers', 'content-type');
  if (q.method === 'OPTIONS') { r.writeHead(204); return r.end(); }
  const j = o => { r.writeHead(200, { 'content-type': 'application/json' }); r.end(JSON.stringify(o)); };
  if (u === '/home.html') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end(page); }
  if (u.startsWith('/api/theme/')) return theme.handle(q, r, u, body);
  if (u === '/api/config' && q.method === 'POST' && quiet) { savedLayout = (await body(q)).quietLayout; return j({ returnValue: true }); }
  if (u === '/api/apps/stamp') return j({ stamp: 1 });
  if (u === '/api/quiet-hide-pointer') {
    if (q.method === 'GET') return j({ enabled: pointerEnabled });
    pointerRequests++;
    return j({ done: pointerEnabled });
  }
  if (u === '/api/apps') {
    appRequests++;
    return j({ apps: apps.map(a => ({ id: a.id, title: a.title })), tuner: quiet, stamp: 1, config: { dock: quiet ? undefined : apps.slice(0, 6).map(a => a.id), quietLayout: savedLayout, theme: theme.resolved(), lang: quiet ? 'de' : '' }, usage: Object.fromEntries(apps.map((a, i) => [a.id, 1000 - i])), version: '9.9.9' });
  }
  if (u === '/api/inputs') {
    inputRequests++;
    return j({ devices: quiet ? quietInputs : [{ hdmiPlugIn: true, label: 'Game console', port: 1, appId: 'hdmi1', activate: false }, { hdmiPlugIn: false, label: 'HDMI 2', port: 2, appId: 'hdmi2', activate: false }] });
  }
  // the launcher's own files: the scenes and the glass clock's typeface (effects.scenes, clock.style)
  const sf = /^\/([\w-]{1,60}\.(?:jpg|webp|woff2))$/.exec(u);
  if (sf && fs.existsSync(path.join(ROOT, 'app', sf[1]))) { r.writeHead(200, { 'content-type': { jpg: 'image/jpeg', webp: 'image/webp', woff2: 'font/woff2' }[sf[1].split('.').pop()] }); return r.end(fs.readFileSync(path.join(ROOT, 'app', sf[1]))); }
  const m = /^\/icon\/([\w.-]+)$/.exec(u), a = m && apps.find(x => x.id === m[1]);
  if (a) { r.writeHead(200, { 'content-type': 'image/svg+xml' }); return r.end(quiet ? quietIcon(a) : svg(a)); }
  j({ returnValue: true });
});
await new Promise((res, rej) => { srv.on('error', rej); srv.listen(8765, '127.0.0.1', res); }).catch(e => { console.error('port 8765 is in use: ' + e.message); process.exit(2); });

const port = 9700 + Math.floor(Math.random() * 200), sleep = ms => new Promise(r => setTimeout(r, ms));
const chrome = spawn(chromePath, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--remote-debugging-port=' + port, '--user-data-dir=' + fs.mkdtempSync(path.join(os.tmpdir(), 'cytv-chrome-')), '--window-size=1920,1080', 'about:blank'], { stdio: 'ignore' });
const done = code => { try { chrome.kill(); } catch (_) {} srv.close(); fs.rmSync(store, { recursive: true, force: true }); process.exit(code); };
try {
  let tabs; for (let i = 0; i < 80; i++) { try { tabs = await (await fetch('http://127.0.0.1:' + port + '/json')).json(); if (tabs.find(t => t.type === 'page')) break; } catch (_) {} await sleep(250); }
  const ws = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl); await new Promise(r => ws.addEventListener('open', r));
  let n = 0; const pend = new Map(); ws.addEventListener('message', m => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } });
  const send = (method, params = {}) => new Promise(r => { const i = ++n; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: 'http://127.0.0.1:8765/home.html' }); await sleep(3000);
  const shot = async name => { await sleep(700); const r = await send('Page.captureScreenshot', { format: 'png' }); const f = path.join(out, name + '.png'); fs.writeFileSync(f, Buffer.from(r.result.data, 'base64')); console.log(f); return f; };
  const key = async (code, name, hold = 0) => { await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', windowsVirtualKeyCode: code, key: name }); if (hold) await sleep(hold); await send('Input.dispatchKeyEvent', { type: 'keyUp', windowsVirtualKeyCode: code, key: name }); await sleep(350); };
  const restFile = await shot('rest');
  if (quiet) {
    await sleep(1100);
    if (appRequests !== 1 || inputRequests !== 1) throw new Error('Quiet Home retried an up-to-date list on startup');
    await send('Runtime.evaluate', { expression: 'refreshHome(); refreshHome();' });
    await sleep(450);
    if (appRequests !== 2 || inputRequests !== 2) throw new Error('The two Home events performed separate refreshes');
    console.log('Quiet Home: one full app and input refresh per Home visit');
    const focusTile = async label => {
      const result = await send('Runtime.evaluate', {
        expression: `(function () {
          var tile = Array.from(document.querySelectorAll('#grid > .tile'))
            .find(function (entry) { return entry.getAttribute('data-app-name') === ${JSON.stringify(label)}; });
          if (!tile) return false;
          var position = posOf(tile);
          setFocus(position[0], position[1]);
          return true;
        })()`,
        returnByValue: true,
      });
      if (!result.result.result.value) throw new Error('Missing tile: ' + label);
    };
    const check = await send('Runtime.evaluate', {
      expression: `(function () {
        var tiles = Array.prototype.slice.call(document.querySelectorAll('#grid > .tile'));
        var shortcuts = tiles.filter(function (tile) { return tile.classList.contains('shortcut'); });
        var labels = tiles.map(function (tile) { return tile.getAttribute('data-app-name'); });
        if (labels[0] !== 'Live-TV' || labels[1] !== 'Netflix' ||
            labels.slice(-5).join(',') !== 'HDMI 1,HDMI 2,HDMI 3,HDMI 4,Kacheln hinzufügen') return false;
        var dazn = tiles[labels.indexOf('DAZN')];
        var icon = dazn && dazn.querySelector('img');
        if (!icon || !icon.naturalWidth || getComputedStyle(icon).objectFit !== 'contain' ||
            parseFloat(getComputedStyle(icon).paddingBottom) < 28) return false;
        var columnGap = tiles[1].offsetLeft - (tiles[0].offsetLeft + tiles[0].offsetWidth);
        var rowGap = tiles[8].offsetTop - (tiles[0].offsetTop + tiles[0].offsetHeight);
        if (columnGap < 32 || rowGap < 32) return false;
        return shortcuts.length === 6 && tiles.length > shortcuts.length && tiles.every(function (tile) {
          var artwork = tile.querySelector('img, svg');
          var tileBounds = tile.getBoundingClientRect();
          var artBounds = artwork && artwork.getBoundingClientRect();
          return artBounds && Math.abs(artBounds.width - tileBounds.width) < 0.1 &&
            Math.abs(artBounds.height - tileBounds.height) < 0.1 &&
            Math.abs(tile.offsetWidth - tiles[0].offsetWidth) <= 1 && tile.offsetHeight === tiles[0].offsetHeight;
        });
      })()`,
      returnByValue: true,
    });
    if (!check.result.result.value) throw new Error('Quiet Home tile order, sizing, spacing or icon fit is incorrect');
    await focusTile('Kacheln hinzufügen');
    await key(13, 'Enter'); await shot('add-apps');
    const menu = await send('Runtime.evaluate', { expression: "document.querySelector('#ov h2').textContent", returnByValue: true });
    if (menu.result.result.value !== 'Kacheln hinzufügen') throw new Error('The Add tiles shortcut did not open the menu');
    await key(13, 'Enter');
    const sortMenu = await send('Runtime.evaluate', { expression: "document.querySelector('#ov h2').textContent", returnByValue: true });
    if (sortMenu.result.result.value !== 'Kacheln sortieren') throw new Error('The Sort tiles menu did not open');
    await shot('sort-tiles');
    await key(13, 'Enter');
    await key(39, 'ArrowRight');
    await key(13, 'Enter');
    if (!savedLayout || savedLayout.order[1] !== 'action:live') throw new Error('Live TV did not move after Netflix');
    await key(13, 'Enter', 750); await shot('edit-tile');
    await key(40, 'ArrowDown');
    await key(13, 'Enter');
    if (!savedLayout.hidden.includes('action:live')) throw new Error('Live TV was not removed');
    await key(13, 'Enter', 750);
    await key(40, 'ArrowDown'); await key(40, 'ArrowDown');
    await key(13, 'Enter'); await shot('restore-tile');
    await key(40, 'ArrowDown');
    await key(13, 'Enter');
    if (savedLayout.hidden.length) throw new Error('Live TV was not restored');
    await send('Page.reload'); await sleep(1800);
    const restored = await send('Runtime.evaluate', {
      expression: "document.querySelectorAll('#grid > .tile')[1].getAttribute('data-app-name')",
      returnByValue: true,
    });
    if (restored.result.result.value !== 'Live-TV') throw new Error('The restored tile did not keep its position after reload');
    await focusTile('HDMI 1');
    await key(13, 'Enter', 750);
    await key(13, 'Enter');
    const pointer = await send('Runtime.evaluate', {
      expression: `(function () {
        var tile = document.querySelector('[data-app-name="Prime Video"]');
        var box = tile.getBoundingClientRect();
        return {
          x: box.left + box.width / 2, y: box.top + box.height / 2,
          cursor: getComputedStyle(tile).cursor, events: getComputedStyle(tile).pointerEvents
        };
      })()`,
      returnByValue: true,
    });
    const { x, y, cursor, events } = pointer.result.result.value;
    const point = { x, y };
    if (cursor !== 'none' || events !== 'none') throw new Error('Quiet Home did not hide and disable the pointer');
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point });
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', clickCount: 1 });
    const move = await send('Runtime.evaluate', {
      expression: '(function () { var tile = document.querySelector("#grid .moving"); return { key: moving, previous: quietKey(tile && tile.previousElementSibling) }; })()',
      returnByValue: true,
    });
    const { key: movingKey, previous } = move.result.result.value;
    if (movingKey !== 'input:hdmi1' || !previous) throw new Error('An ordinary mouse click changed the move');
    await key(37, 'ArrowLeft');
    await key(13, 'Enter');
    if (savedLayout.order.indexOf(movingKey) + 1 !== savedLayout.order.indexOf(previous))
      throw new Error('The arrow key did not move HDMI 1 before ' + previous);
    await send('Runtime.evaluate', {
      expression: 'document.dispatchEvent(new CustomEvent("cursorStateChange", {detail:{visibility:true}}))',
    });
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', clickCount: 1 });
    await sleep(750);
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', clickCount: 1 });
    const heldMenu = await send('Runtime.evaluate', {
      expression: 'document.querySelector("#ov h2").textContent',
      returnByValue: true,
    });
    if (heldMenu.result.result.value !== 'HDMI 1') throw new Error('Magic Remote long OK did not use the focused tile');
    await key(27, 'Escape');
    await focusTile('Jellyfin');
    await key(13, 'Enter', 750);
    for (let i = 0; i < 3; i++) await key(40, 'ArrowDown');
    await key(13, 'Enter');
    if (savedLayout.order.length) throw new Error('The Restore default order action did not reset the layout');
    await focusTile('Jellyfin');
    await key(13, 'Enter');
    await send('Page.reload'); await sleep(750);
    const focus = await send('Runtime.evaluate', {
      expression: "document.querySelector('#grid > .f').getAttribute('data-app-name')",
      returnByValue: true,
    });
    if (focus.result.result.value !== 'Jellyfin') throw new Error('Home did not restore the last launched tile');
    console.log('Quiet Home: default order restored and Jellyfin focused after reload');
    await focusTile('HDMI 2');
    pointerEnabled = true;
    await send('Runtime.evaluate', {
      expression: 'quietPointerEnabled = null; pointerShown = false; webOSSystem.cursor = {visibility:true}; document.dispatchEvent(new Event("visibilitychange")); document.dispatchEvent(new Event("webOSRelaunch"));',
    });
    for (let i = 0; i < 10 && !pointerRequests; i++) await sleep(30);
    if (pointerRequests !== 1) throw new Error('Quiet Home did not request native cursor hiding once');
    await key(38, 'ArrowUp');
    const afterHide = await send('Runtime.evaluate', {
      expression: 'quietKey(rows[r][c])',
      returnByValue: true,
    });
    if (afterHide.result.result.value !== 'input:hdmi2') throw new Error('The UP used to hide the cursor moved the focus');
    await key(38, 'ArrowUp');
    const afterArrow = await send('Runtime.evaluate', {
      expression: 'quietKey(rows[r][c])',
      returnByValue: true,
    });
    if (afterArrow.result.result.value === 'input:hdmi2') throw new Error('Quiet Home swallowed the next regular UP key');
    console.log('Quiet Home: the synthetic UP is ignored once; the next UP moves focus');
  }
  await key(40, 'ArrowDown'); await shot('grid'); await key(38, 'ArrowUp');
  await send('Runtime.evaluate', { expression: "openMenu('Customise',[{label:'Edit the top buttons'},{label:'Add a button'},{label:'Hidden apps',sub:'2'}]);0" }); await shot('menu');
  if (write) {
    const dest = path.join(ROOT, 'themes', id, 'preview.jpg');
    const r = spawnSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', restFile, '-vf', 'scale=800:450', '-q:v', '4', dest]);
    if (r.status === 0) console.log(dest); else console.error('ffmpeg is needed for --write (or convert rest.png to an 800 x 450 preview.jpg yourself)');
  }
  ws.close(); done(0);
} catch (e) { console.error(e.message || e); done(1); }
