// Browser check: plays the real page on one shared device, then as separate devices joined by code.
// Run: node e2e.cjs   (needs playwright). PeerJS is replaced by a stand-in that passes messages through this process.
const {chromium} = require(process.env.PW || 'playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const TYPES = {'.js': 'text/javascript', '.html': 'text/html'};
const srv = http.createServer((q, r) => { const f = q.url.split(/[?#]/)[0].slice(1) || 'index.html'; if (!['index.html', 'engine.js', 'net.js', 'app.js'].includes(f)) return r.writeHead(404).end(); r.setHeader('content-type', TYPES[path.extname(f)]); r.end(fs.readFileSync(path.join(__dirname, f))); }).listen(0);
const peers = new Map(), errors = [];
const tell = (id, m) => peers.get(id)?.evaluate(x => window._rx(x), m).catch(() => {});
async function device(b, url, online) {
  const ctx = await b.newContext({viewport: {width: 390, height: 844}, reducedMotion: 'reduce'}), p = await ctx.newPage();
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (/Content Security/.test(m.text()) && !/font/.test(m.text())) errors.push(m.text()); });
  if (online) {
    await p.exposeFunction('_tx', (op, a, b, m) => {
      if (op === 'fresh') { // the page was reloaded: its old connections are gone
        for (const [k, v] of peers) if (v === p) { peers.delete(k); peers.forEach((q, id) => q !== p && tell(id, {op: 'close', from: k, to: id})); }
        return;
      }
      if (op === 'claim') { if (peers.has(a)) return false; peers.set(a, p); return true; }
      if (op === 'free') return void (peers.get(a) === p && peers.delete(a));
      if (op === 'open' && !peers.has(b)) return false;
      tell(b, {op, from: a, to: b, m}); return true;
    });
    await p.addInitScript(() => {
      const all = new Map(); _tx('fresh');
      const ev = o => { const h = {}; o.on = (n, f) => { (h[n] ??= []).push(f); return o; }; o.fire = (n, x) => (h[n] || []).forEach(f => f(x)); return o; };
      const link = (me, to) => { const c = ev({send: m => _tx('data', me.id, to, JSON.parse(JSON.stringify(m))), close() { _tx('close', me.id, to); me.links.delete(to); c.fire('close'); }}); me.links.set(to, c); return c; };
      window._rx = x => {
        const me = all.get(x.to); if (!me) return;
        if (x.op === 'open') { me.fire('connection', link(me, x.from)); _tx('ready', x.to, x.from); return; }
        const c = me.links.get(x.from); if (!c) return;
        if (x.op === 'ready') c.fire('open'); if (x.op === 'data') c.fire('data', x.m); if (x.op === 'close') { me.links.delete(x.from); c.fire('close'); }
      };
      window.Peer = class {
        constructor(id) { ev(this); this.id = id || 'r' + Math.random(); this.links = new Map(); all.set(this.id, this); _tx('claim', this.id).then(ok => ok ? this.fire('open') : this.fire('error', {type: 'unavailable-id'})); }
        connect(to) { const c = link(this, to); _tx('open', this.id, to).then(ok => ok || this.fire('error', {type: 'peer-unavailable'})); return c; }
        destroy() { this.destroyed = true; for (const c of [...this.links.values()]) c.close(); all.delete(this.id); _tx('free', this.id); }
        reconnect() {}
      };
    });
  }
  await p.goto(url); return p;
}
async function turn(p) { // one tap-through turn, if it is this page's turn
  if (await p.locator('#reveal').count()) await p.click('#reveal');
  if (!(await p.locator('#say').innerText()).includes('Your turn')) return false;
  if (!(await p.locator('#play:not([disabled])').count())) await p.locator('#mine button.c:not([disabled])').first().click();
  await p.click('#play', {timeout: 3000}); return true;
}
(async () => {
  const b = await chromium.launch(process.env.CHROME ? {executablePath: process.env.CHROME} : {}), url = `http://127.0.0.1:${srv.address().port}/`;
  const one = await device(b, url);
  await one.screenshot({path: 'shot-setup.png', fullPage: true});
  await one.fill('#n0', '<b>Ana'); await one.fill('#n1', 'Ben'); await one.click('#startL');
  await one.waitForSelector('#reveal', {timeout: 15000});
  A.equal(await one.locator('.hand').count(), 0, 'hand hidden before the tap');
  await one.screenshot({path: 'shot-pass.png'});
  await one.click('#reveal'); await one.locator('#mine button.c').nth(6).click(); await one.screenshot({path: 'shot-play.png'});
  let n = 0; for (let i = 0; i < 40 && n < 8; i++) { if (await turn(one)) n++; else await one.waitForTimeout(400); }
  A.ok(n >= 8, 'shared device: 8 turns');
  A.equal(await one.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'no sideways scroll');
  await one.reload(); A.ok(await one.locator('#game').isVisible(), 'game survives a reload');
  console.log('ok shared device');

  const h = await device(b, url, true), g = await device(b, url, true);
  await g.fill('#me', 'Dana'); await g.fill('#code', 'ZZZZZZ'); await g.click('#join'); await g.waitForFunction(() => document.querySelector('#errO').textContent.includes('No game'));
  await h.fill('#me', 'Mum'); await h.click('#host'); await h.waitForSelector('#lobby:not([hidden])');
  const code = await h.locator('#lcode').innerText(); A.match(code, /^[A-Z]{6}$/);
  await g.goto(url + '#game-' + code); await g.reload(); A.equal(await g.inputValue('#code'), code, 'invite link fills in the code');
  await g.click('#join'); await h.waitForFunction(() => document.querySelectorAll('#lseats li').length === 2);
  await h.screenshot({path: 'shot-lobby.png'}); A.ok(await g.locator('#begin').isHidden(), 'only the host deals');
  await h.click('#begin'); await g.waitForSelector('#game:not([hidden])');
  let hn = 0, gn = 0;
  const some = async (a, c) => { hn = gn = 0; for (let i = 0; i < 90 && (hn < a || gn < c); i++) { if (await turn(h)) hn++; if (await turn(g)) gn++; await h.waitForTimeout(300); } A.ok(hn >= a && gn >= c, `both play (${hn}, ${gn})`); };
  await some(4, 4); await g.screenshot({path: 'shot-guest.png'}); console.log('ok two devices');
  await g.reload(); await g.waitForSelector('#game:not([hidden])'); await some(1, 2); console.log('ok guest reloads and carries on');
  await h.reload(); await h.waitForSelector('#game:not([hidden])'); await g.waitForTimeout(4500); await some(2, 2); console.log('ok host reloads and carries on');
  const late = await device(b, url, true); await late.fill('#code', code); await late.click('#join'); await late.waitForFunction(() => document.querySelector('#errO').textContent.includes('already started')); console.log('ok late joiner refused');

  // A full table of eight on a small phone, and the end of a round.
  const big = await device(b, url);
  await big.setViewportSize({width: 360, height: 740});
  await big.evaluate(() => { const s = Swoop.newGame({n: 8}); s.turn = 0; for (const q of s.players.slice(1)) { s.players[0].hand.push(...q.hand.splice(0, 4)); } localStorage.setItem('swoop.local', JSON.stringify({s, seats: ['Alexandria May', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].map((name, i) => ({name, bot: i > 0}))})); });
  await big.reload(); await big.screenshot({path: 'shot-eight.png', fullPage: true});
  A.equal(await big.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await big.evaluate(() => { const s = Swoop.newGame({n: 3}); s.turn = 0; const p = s.players[0]; s.unused.push(...p.up, ...p.down, ...p.hand.splice(1)); p.up = [null, null, null, null]; p.down = [null, null, null, null]; localStorage.setItem('swoop.local', JSON.stringify({s, seats: [{name: 'Ana'}, {name: 'Owl', bot: true}, {name: 'Heron', bot: true}]})); });
  await big.reload(); await turn(big); await big.waitForSelector('#scores[open]'); await big.waitForTimeout(100); await big.screenshot({path: 'shot-scores.png'});
  await big.click('#next'); A.ok(await big.locator('.opp').count() === 2); console.log('ok eight players and round end');
  A.deepEqual(errors, []); console.log('all passed'); await b.close(); srv.close();
})().catch(e => { console.error(e, errors); process.exit(1); });
