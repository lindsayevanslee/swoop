// Browser check: plays the real page on one shared device, then as separate devices joined by code.
// Run: node e2e.cjs   (needs playwright). The public relays are replaced by a small stand-in in this process.
const {chromium} = require(process.env.PW || 'playwright'), http = require('http'), fs = require('fs'), path = require('path'), A = require('assert');
const TYPES = {'.js': 'text/javascript', '.html': 'text/html', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json'};
const srv = http.createServer((q, r) => { const f = q.url.split(/[?#]/)[0].slice(1) || 'index.html'; if (!['index.html', 'engine.js', 'relay.js', 'net.js', 'sound.js', 'birds.js', 'app.js', 'icon.svg', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'manifest.webmanifest'].includes(f)) return r.writeHead(404).end(); r.setHeader('content-type', TYPES[path.extname(f)]); r.end(fs.readFileSync(path.join(__dirname, f))); }).listen(0);
const errors = [], ears = new Set(), R = require('./relay.js');
function broker(ws) { // the relay's side of one connection
  let topic = null;
  const ear = (t, d) => { if (t === topic) ws.send(Buffer.from(R.publish(t, d))); };
  const read = R.reader((type, b, f) => {
    if (type === 1) ws.send(Buffer.from([0x20, 2, 0, 0]));
    if (type === 8) { topic = b.subarray(4, 4 + (b[2] << 8 | b[3])).toString ? Buffer.from(b.subarray(4, 4 + (b[2] << 8 | b[3]))).toString() : ''; ears.add(ear); ws.send(Buffer.from([0x90, 3, b[0], b[1], 0])); }
    if (type === 3) { const m = R.parsePublish(b, f); ears.forEach(x => x(m.topic, m.data)); }
    if (type === 12) ws.send(Buffer.from([0xd0, 0]));
  });
  ws.onMessage(d => read(new Uint8Array(Buffer.from(d)))); ws.onClose(() => ears.delete(ear));
}
async function device(b, url, online) {
  const ctx = await b.newContext({viewport: {width: 390, height: 844}, reducedMotion: 'reduce'}), p = await ctx.newPage();
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (/Content Security/.test(m.text()) && !/font/.test(m.text())) errors.push(m.text()); });
  if (online) {
    await p.routeWebSocket(/^wss:/, ws => { if (ws.url().includes('mosquitto')) return ws.close(); broker(ws); }); // one relay is down
  }
  await p.goto(url); return p;
}
async function turn(p) { // one tap-through turn, if it is this page's turn
  if (await p.locator('#reveal').count()) await p.click('#reveal');
  if (!(await p.locator('#play').count())) return false; // the play button only exists on your turn
  if (!(await p.locator('#play:not([disabled])').count())) await p.locator('#mine button.c:not([disabled]):not(.dim)').first().click();
  await p.click('#play', {timeout: 3000}); return true;
}
(async () => {
  const b = await chromium.launch(process.env.CHROME ? {executablePath: process.env.CHROME} : {}), url = `http://127.0.0.1:${srv.address().port}/`;
  const one = await device(b, url);
  await one.screenshot({path: 'shot-setup.png', fullPage: true});
  A.ok(await one.locator('#host').isVisible() && await one.locator('#join').isVisible() && !(await one.locator('#startL').isVisible()), 'playing by code comes first');
  A.match(await one.locator('#setup > p').first().innerText(), /by making fours of a kind or playing SWOOP! cards/); A.ok(await one.locator('#subpic .mc svg').isVisible());
  A.ok(await one.evaluate(() => [...document.querySelectorAll('#herocards use')].every(u => u.getBoundingClientRect().width > 15 && document.querySelector(u.getAttribute('href')))), 'real birds on the home page cards'); A.ok(await one.locator('#heroswoop').isVisible()); A.match(await one.locator('#herocards').textContent(), /12.*6|6.*12/);
  for (const [w, k] of [[390, 'phone'], [900, 'wide']]) { await one.setViewportSize({width: w, height: k === 'phone' ? 700 : 1500}); await one.click('#setup [data-rules]'); A.equal(await one.locator('#rules .ex').count(), 7); A.match(await one.locator('[data-ex=low]').textContent(), /Yes\s*9\s*or\s*77/); A.match(await one.locator('[data-ex=mystery]').textContent(), /Then on your next turn you can flip the mystery card/); A.ok(await one.evaluate(() => { const [x, y, z] = ['.mb', '.arr', '.pics'].map(q => document.querySelector('.turnover ' + q).getBoundingClientRect()); return x.right <= y.left && y.right <= z.left; }), 'arrow points from the covered card to the 4'); A.ok(!/plays itself/.test(await one.locator('#rules').textContent())); A.equal(await one.evaluate(() => document.querySelector('#rules').scrollTop), 0, 'rules open at the top'); A.ok(await one.evaluate(() => [...document.querySelectorAll('#rules .ex')].every(x => x.children.length && x.scrollWidth <= x.clientWidth)));
    await one.locator('#rules').screenshot({path: `shot-rules-${k}.png`}); await one.locator('#rules [data-close]').click(); } await one.setViewportSize({width: 390, height: 844}); console.log('ok pictures in the rules');
  const icons = await one.evaluate(async () => { // the Home Screen icon exists, is the right size and has no see-through parts (iPhones turn those black)
    const im = new Image(); im.src = document.querySelector('[rel=apple-touch-icon]').href; await im.decode(); const c = Object.assign(document.createElement('canvas'), {width: im.width, height: im.height}), x = c.getContext('2d'); x.drawImage(im, 0, 0); return [im.width, im.height, x.getImageData(0, 0, im.width, im.height).data.every((v, i) => i % 4 < 3 || v === 255)]; });
  A.deepEqual(icons, [180, 180, true]); console.log('ok home screen icon');
  A.ok(await one.locator('#count').isVisible() && await one.locator('#strict').isVisible(), 'settings are in plain sight');
  A.equal(await one.inputValue('#count'), '200'); await one.locator('#byRounds').check(); A.equal(await one.inputValue('#count'), '5');
  await one.fill('#count', '7'); await one.locator('#byPoints').check(); await one.fill('#count', ''); await one.locator('#strict').focus(); A.equal(await one.inputValue('#count'), '200', 'blank goes back to the default');
  await one.fill('#count', '1234'); await one.reload(); A.equal(await one.inputValue('#count'), '1234', 'remembered'); await one.locator('#byRounds').check(); A.equal(await one.inputValue('#count'), '7'); await one.screenshot({path: 'shot-rounds.png', fullPage: true}); await one.click('#local summary');
  A.equal(await one.locator('#names input').count(), 1); A.match(await one.locator('#names').innerText(), /Player 1 \(you\)/); A.equal(await one.inputValue('#bots'), '2'); await one.screenshot({path: 'shot-open.png', fullPage: true}); await one.click('#addName');
  A.equal(await one.inputValue('#bots'), '1'); await one.click('#addName'); A.equal(await one.inputValue('#bots'), '0'); await one.selectOption('#bots', '2'); await one.click('[data-drop="2"]'); A.equal(await one.inputValue('#bots'), '2', 'a chosen number is kept'); await one.selectOption('#bots', '1');
  await one.click('[data-pick="0"]'); A.equal(await one.locator('#cpick button').count(), 12); A.ok(await one.evaluate(() => [...document.querySelectorAll('#cpick button')].every(x => x.scrollWidth <= x.clientWidth)), 'names fit their tiles'); A.ok(await one.locator('#cpick [data-char="1"]').isDisabled()); await one.screenshot({path: 'shot-chars.png'}); await one.click('#cpick [data-char="11"]'); A.ok((await one.locator('[data-pick="0"]').getAttribute('aria-label')).startsWith('Peacock'));
  await one.fill('#n0', '<b>Ana'); await one.fill('#n1', 'Ben'); await one.click('#startL'); await one.click('#bscore'); A.match(await one.locator('#sg').innerText(), /Round 1 of 7/); await one.locator('#scores [data-close]').click();
  await one.waitForSelector('#reveal', {timeout: 15000});
  A.equal(await one.locator('.hand').count(), 0, 'hand hidden before the tap');
  await one.screenshot({path: 'shot-pass.png'});
  await one.click('#reveal'); await one.locator('#mine button.c:not(.dim):not([disabled])').last().click(); await one.screenshot({path: 'shot-play.png'});
  let n = 0, seen = '', since = Date.now(); while (n < 8) { // fails only if the table really stops: nothing changes for 12 seconds
    if (await one.locator('#next').isVisible()) await one.click('#next'); else if (await turn(one)) n++; else await one.waitForTimeout(200);
    const now = await one.locator('#game').innerHTML(); if (now !== seen) { seen = now; since = Date.now(); } A.ok(Date.now() - since < 12000, `shared device stopped after ${n} turns: ` + (await one.locator('#game').innerText()).slice(0, 400)); }
  A.equal(await one.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'no sideways scroll');
  await one.reload(); A.ok(await one.locator('#game').isVisible(), 'game survives a reload');
  console.log('ok shared device');

  const h = await device(b, url, true), g = await device(b, url, true);
  await g.fill('#me', 'Dana'); await g.fill('#code', 'ZZZZZZ'); await g.click('#join'); await g.waitForFunction(() => document.querySelector('#errO').textContent.includes('No game'), null, {timeout: 40000});
  await h.fill('#me', 'Mum'); await h.click('#host'); await h.waitForSelector('#lobby:not([hidden])');
  const code = await h.locator('#lcode').innerText(); A.match(code, /^[A-Z]{6}$/);
  const link = await device(b, url + '#game-' + code, true); // a brand new phone opening the invite link
  await link.waitForFunction(() => document.querySelectorAll('#lseats li').length === 2); A.ok(await link.locator('#lname').isVisible() && !(await link.locator('#setup').isVisible()), 'link goes straight to the waiting room');
  A.match(await h.locator('#lseats').innerText(), /Player 2/);
  const third = await device(b, url + '#game-' + code, true), pick = () => h.locator('#lbots').inputValue(); // computers: only as many as needed
  await h.waitForFunction(() => document.querySelectorAll('#lseats li').length === 3); A.equal(await pick(), '0', 'three people need no computers');
  await third.click('#lleave'); await h.waitForFunction(() => document.querySelectorAll('#lseats li').length === 2, null, {timeout: 40000}); A.equal(await pick(), '1'); console.log('ok fewest computers by default'); await link.click('#lleave'); await g.goto('about:blank'); await g.goto(url + '#game-' + code);
  await h.waitForFunction(() => document.querySelector('#lseats').textContent.includes('Dana'), null, {timeout: 60000});
  await h.waitForFunction(() => document.querySelectorAll('#lseats li').length === 2, null, {timeout: 40000}); await g.screenshot({path: 'shot-invite.png'});
  await g.fill('#lname', ''); await h.waitForFunction(() => /Player 2/.test(document.querySelector('#lseats').textContent)); await g.fill('#lname', 'Dee'); await h.waitForFunction(() => /Dee/.test(document.querySelector('#lseats').textContent));
  const has = (p, c, q) => p.waitForFunction(([c, q]) => document.querySelector(`#lpick [data-char="${c}"]`).matches(q), [c, q], {timeout: 8000}); // everyone picks a character
  await g.click('#lpick [data-char="10"]'); await has(h, 10, ':disabled'); await has(g, 10, '[aria-pressed=true]'); await h.click('#lpick [data-char="4"]'); await has(g, 4, ':disabled'); await g.screenshot({path: 'shot-pick.png', fullPage: true}); console.log('ok picking characters');
  await h.screenshot({path: 'shot-lobby.png'}); A.ok(await g.locator('#begin').isHidden(), 'only the host deals'); console.log('ok invite link, names');
  await h.click('#begin'); await g.waitForSelector('#game:not([hidden])');
  let hn = 0, gn = 0;
  // Play until each has had their turns. Fails only if the table really stops: nothing changes for 15 seconds.
  const some = async (a, c) => { hn = gn = 0; let last = '', at = Date.now(); while (hn < a || gn < c) {
    if (await turn(h)) hn++; if (await turn(g)) gn++; await h.waitForTimeout(300);
    const now = await h.locator('#game').innerText(); if (now !== last) { last = now; at = Date.now(); }
    if (await h.locator('#next').isVisible()) await h.click('#next');
    A.ok(Date.now() - at < 15000, `play stopped (${hn}, ${gn}): ${now.slice(0, 400)}`); } };
  for (const p of [h, g]) { const f = await p.evaluate(() => [document.querySelector('#mine h2 svg').innerHTML, document.querySelectorAll('.opp > svg').length, new Set([...document.querySelectorAll('#mine h2 svg:not(.ci), .opp > svg')].map(x => x.innerHTML)).size]); A.ok(f[0].includes(p === g ? '#ffd23f' : '#3a1512'), 'keeps the chosen character in the game'); A.equal(f[2], f[1] + 1, 'all different'); }
  // messages: guest to host, host to guest, still there after a redraw, gone after a few seconds, and on the score screen
  A.equal(await g.locator('#quips button').count(), await g.evaluate(() => SwoopNet.QUIPS)); await g.click('#mine .chatb'); await g.waitForTimeout(80); await g.screenshot({path: 'shot-quips.png'}); await g.click('#quips [data-q="0"]'); A.ok(await g.locator('#quips').isHidden());
  await h.waitForSelector('.bub'); A.match(await h.locator('.bub').innerText(), /Dee says\s*Y’all be swoopin’/); A.ok(await h.locator('.opp svg.jig').count() === 1); await h.evaluate(() => dispatchEvent(new Event('resize'))); A.equal(await h.locator('.bub').count(), 1); await h.screenshot({path: 'shot-bubble.png'});
  await h.click('#mine .chatb'); await h.click('#quips [data-q="6"]'); await g.waitForFunction(() => /Mum says/.test(document.querySelector('#talk').textContent)); await g.screenshot({path: 'shot-bubble2.png'}); A.equal(await g.locator('.bub .emo').count(), 1, 'a drawing stands in for the new emoji where it is missing');
  A.ok(await g.evaluate(() => { const n = document.querySelector('.opp[data-seat="0"] b').getBoundingClientRect(), b = document.querySelector('.bub[data-from="0"]').getBoundingClientRect(); return b.top >= n.bottom; }), 'the name stays readable');
  const okBox = p => p.evaluate(() => [...document.querySelectorAll('.bub')].every(b => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; })); A.ok(await okBox(h) && await okBox(g), 'bubbles stay on screen');
  await h.waitForFunction(() => !document.querySelector('.bub'), null, {timeout: 7000}); await h.click('#bscore'); await g.waitForTimeout(1600); await g.click('#mine .chatb'); await g.click('#quips [data-q="13"]'); await h.waitForSelector('#scores .bub'); A.match(await h.locator('#scores .bub').innerText(), /I hate this game/); A.ok(await g.evaluate(() => [...document.querySelectorAll('#quips button')].map(b => b.className).join() === [...Array(8).fill(''), ...Array(6).fill('em')].join()), 'phrases first, then emoji'); await h.screenshot({path: 'shot-bubble3.png'}); await h.click('#schat'); await h.click('#quips [data-q="8"]'); await g.waitForFunction(() => /👀/.test(document.querySelector('#talk').textContent)); await h.locator('#scores [data-close]').click();
  for (const [width, height] of [[382, 580], [678, 340], [951, 543], [375, 548], [820, 1106], [390, 844]]) { await g.setViewportSize({width, height}); await g.waitForTimeout(60); const m = await g.evaluate(() => { const r = document.querySelector('#mine .chatb').getBoundingClientRect(); return {hit: [...document.querySelectorAll('#mine .c')].filter(c => { const q = c.getBoundingClientRect(); return q.left < r.right - 1 && q.right > r.left + 1 && q.top < r.bottom - 1 && q.bottom > r.top + 1; }).length, out: r.right > innerWidth || r.bottom > innerHeight, cls: document.querySelector('#game').className}; }); A.deepEqual([m.hit, m.out], [0, false], `chat button at ${width}x${height} ${JSON.stringify(m)}`); }
  console.log('ok messages');
  await some(4, 4); await g.screenshot({path: 'shot-guest.png'}); console.log('ok two devices');
  for (const [from, to] of [[g, h], [h, g]]) { // each pokes the other when it is their turn
    let ok = false; for (let i = 0; i < 100 && !ok; i++) { if (await from.locator('#poke').count()) { A.match(await from.locator('#poke').innerText(), /Peck them/); A.ok(await from.locator('#poke .wp').isVisible()); await from.screenshot({path: 'shot-peck.png'}); await from.click('#poke'); ok = true; } else { await turn(from); if (!(await from.locator('#poke').count())) await turn(to); await from.waitForTimeout(300); } }
    A.ok(ok, 'poke button shown'); await to.waitForSelector('#pecker:not([hidden])', {timeout: 5000}); A.match(await to.locator('#ptext').innerText(), /says hurry up/); await to.screenshot({path: 'shot-poke.png'}); A.match(await from.locator('#act').innerText(), /Pecked/); A.ok(await from.locator('#pecker').isHidden());
    await to.waitForSelector('#pecker', {state: 'hidden', timeout: 6000});
  }
  console.log('ok pokes both ways');
  await g.reload(); await g.waitForSelector('#game:not([hidden])'); await some(1, 2); console.log('ok guest reloads and carries on');
  await h.reload(); await h.waitForSelector('#game:not([hidden])'); await g.waitForTimeout(16000); await some(2, 2); console.log('ok host reloads and carries on');
  const late = await device(b, url, true); await late.fill('#code', code); await late.click('#join'); await late.waitForFunction(() => document.querySelector('#errO').textContent.includes('already started')); console.log('ok late joiner refused');

  // A full table of eight on a small phone, and the end of a round.
  const big = await device(b, url);
  await big.setViewportSize({width: 360, height: 740});
  await big.evaluate(() => { const s = Swoop.newGame({n: 8}); s.turn = 0; for (const q of s.players.slice(1)) { s.players[0].hand.push(...q.hand.splice(0, 4)); } localStorage.setItem('swoop.local', JSON.stringify({s, seats: ['Alexandria May', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].map((name, i) => ({name, bot: i > 0}))})); });
  await big.reload(); await big.screenshot({path: 'shot-eight.png', fullPage: true});
  A.equal(await big.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await big.evaluate(() => { const s = Swoop.newGame({n: 3}); s.turn = 0; s.unused.push(s.players[0].up[2]); s.players[0].up[2] = null; localStorage.setItem('swoop.local', JSON.stringify({s, seats: [{name: 'Ana'}, {name: 'Owl', bot: true}, {name: 'Heron', bot: true}]})); });
  // One screen on every device: small and folded phones, sideways, tablets, laptops; few and many players; normal and huge hands.
  const sizes = {duoFolded: [382, 580], duoFoldedSide: [678, 340], duoOpen: [669, 825], duoOpenSide: [951, 543], iphone13: [390, 664], iphone13Side: [750, 342], iphone13App: [390, 763], se: [375, 548], small: [360, 640], ipad: [820, 1106], ipadSide: [1180, 746], macbook: [1440, 789], big: [1920, 990]};
  const table = [];
  for (const [n, extra] of [[3, 0], [3, 24], [5, 6], [8, 0], [8, 20]]) for (const [name, [width, height]] of Object.entries(sizes)) {
    await big.setViewportSize({width, height});
    await big.evaluate(([n, extra]) => { const s = Swoop.newGame({n}); s.turn = 0; s.players[0].hand.push(...s.unused.splice(0, extra)); if (s.players[0].hand.length < 11 + extra) for (const q of s.players.slice(1)) s.players[0].hand.push(...q.hand.splice(0, 2)); s.last = {type: 'play', who: 1, r: '2', k: 3, took: 5, swoop: false}; localStorage.setItem('swoop.local', JSON.stringify({s, seats: ['Alexandria May', 'Christopher', 'Owl', 'D', 'E', 'F', 'G', 'H'].slice(0, n).map((name, i) => ({name, bot: i > 0}))})); }, [n, extra]); await big.reload(); await big.waitForTimeout(60);
    const m = await big.evaluate(() => { const g = document.querySelector('#game'), out = [...document.querySelectorAll('.bar button,.opp,#pond,#say,#say .ev,#mine .c,#act button')].filter(x => { const r = x.getBoundingClientRect(); return r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1; }).length;
      const box = q => document.querySelector(q).getBoundingClientRect(), hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1; const parts = ['.bar', '#opps', '#pond', '#say', '#mine', '#act'].map(box); let clash = document.querySelector('.bar h1').scrollWidth > document.querySelector('.bar h1').clientWidth + 1 ? 1 : 0; parts.forEach((a, i) => parts.slice(i + 1).forEach(b => { if (hit(a, b)) clash++; }));
      scrollTo(50, 500); return {out, clash, moved: scrollX + scrollY, tight: g.classList.contains('tight'), card: Math.round(document.querySelector('#mine .c').getBoundingClientRect().width), cls: g.className}; });
    table.push(`${name} ${n}p+${extra}: card ${m.card}px ${m.cls}`); if (!m.tight) A.equal(m.out, 0, name + n + ' off screen ' + JSON.stringify(m)); A.equal(m.clash, 0, name + n + ' overlap ' + JSON.stringify(m)); A.equal(m.moved, 0, name + ' page scrolls');
    if ((n === 3 && !extra) || (n === 8 && extra)) await big.screenshot({path: `fit-${name}-${n}.png`});
  }
  console.log('ok one screen everywhere\n  ' + table.join('\n  '));
  await big.setViewportSize({width: 360, height: 740});
  await big.evaluate(() => { const s = Swoop.newGame({n: 3}); s.turn = 0; s.unused.push(s.players[0].up[2]); s.players[0].up[2] = null; localStorage.setItem('swoop.local', JSON.stringify({s, seats: [{name: 'Ana'}, {name: 'Owl', bot: true}, {name: 'Heron', bot: true}]})); });
  await big.reload(); await big.click('#bmenu'); await big.click('#mtest'); await big.waitForTimeout(600); A.match(await big.locator('#sinfo').innerText(), /first way; running/); await big.click('#sno'); await big.waitForTimeout(900);
  A.match(await big.locator('#sinfo').innerText(), /second way/); A.ok(!/error/.test(await big.locator('#sinfo').innerText())); await big.screenshot({path: 'shot-sound.png'}); await big.click('#syes'); await big.evaluate(() => localStorage.removeItem('swoop.way')); console.log('ok sound test');
  // Every card in the pile is visible, in the pond, with its number uncovered; then the bird takes them all.
  const pile = (n, last) => big.evaluate(([n, last]) => { const s = Swoop.newGame({n: 3}); s.turn = 0; const take = r => { for (const z of [s.unused, ...s.players.slice(1).map(p => p.hand)]) { const i = z.findIndex(c => c.r === r); if (i >= 0) return z.splice(i, 1)[0]; } }, any = () => { for (const z of [s.unused, s.players[2].hand, s.players[1].hand]) { const i = z.findIndex(c => c.r !== 'SW'); if (i >= 0) return z.splice(i, 1)[0]; } };
    if (!s.players[0].hand.some(c => c.r === 'SW')) { const c = take('SW'); s.unused.push(s.players[0].hand.pop()); s.players[0].hand.push(c); } while (s.pile.length < n) s.pile.push(any()); localStorage.setItem('swoop.local', JSON.stringify({s, seats: [{name: 'Ana'}, {name: 'Owl', bot: true}, {name: 'Heron', bot: true}]})); }, [n, last]);
  for (const [w, hh] of [[382, 580], [390, 664], [678, 340], [951, 543], [1440, 789]]) for (const n of [1, 5, 9, 16, 30, 50]) {
    await big.setViewportSize({width: w, height: hh}); await pile(n); await big.reload(); await big.waitForTimeout(40);
    const m = await big.evaluate(() => { const P = document.querySelector('#pond').getBoundingClientRect(), c = [...document.querySelectorAll('#pile .c')].map(e => { const t = document.createRange(); t.selectNodeContents(e.querySelector('u') || e.firstChild); return [e.getBoundingClientRect(), t.getBoundingClientRect(), parseFloat(getComputedStyle(e).fontSize)]; });
      let hidden = 0, out = 0; c.forEach(([r, t], i) => { if (r.left < P.left - 1 || r.right > P.right + 1 || r.top < P.top - 1 || r.bottom > P.bottom + 1) out++; if (c.slice(i + 1).some(([q]) => q.left < t.right - 1.5 && q.right > t.left && q.top < t.bottom - 2 && q.bottom > t.top + 2)) hidden++; }); return {n: c.length, hidden, out, font: Math.round(Math.min(...c.map(x => x[2])))}; });
    A.deepEqual([m.n, m.hidden, m.out], [n, 0, 0], `pile of ${n} at ${w}x${hh}: ${JSON.stringify(m)}`); if (n > 9) console.log(`  pile of ${n} at ${w}x${hh}: smallest number ${m.font}px`); if (n === 30) await big.screenshot({path: `fit-pile-${w}.png`});
  }
  const fly = await (await b.newContext({viewport: {width: 390, height: 664}})).newPage(); fly.on('pageerror', x => errors.push(x.message)); await fly.goto(url);
  await big.setViewportSize({width: 390, height: 664}); await pile(12); const saved = await big.evaluate(() => localStorage.getItem('swoop.local')); await fly.evaluate(k => localStorage.setItem('swoop.local', k), saved); await fly.reload();
  await fly.locator('#mine .hand .c.sp').last().click(); await fly.evaluate(() => { document.querySelector('#play').click(); document.getAnimations().forEach(a => a.pause()); }); A.equal(await fly.locator('.loot .c').count(), 13, 'the bird takes the whole pile');
  for (const t of [0, 300, 520, 700, 850, 1000]) { await fly.evaluate(t => document.getAnimations().forEach(a => { a.currentTime = t; }), t); await fly.screenshot({path: `fit-fly-${t}.png`}); }
  await fly.waitForTimeout(1900); A.equal(await fly.locator('#fx > *').count(), 0, 'cleared away'); await fly.close(); console.log('ok whole pile shown, and carried off');
  await big.setViewportSize({width: 360, height: 740}); await big.evaluate(() => { const s = Swoop.newGame({n: 3}); s.turn = 0; s.unused.push(s.players[0].up[2]); s.players[0].up[2] = null; localStorage.setItem('swoop.local', JSON.stringify({s, seats: [{name: 'Ana'}, {name: 'Owl', bot: true}, {name: 'Heron', bot: true}]})); });
  // pictures in place of words: card backs for hands, mini cards and bird icons in the move text
  await big.evaluate(() => { const d = JSON.parse(localStorage.getItem('swoop.local')); window._keep = d; const t = structuredClone(d), s = t.s; s.last = {type: 'play', who: 1, r: '2', k: 3, took: 0, swoop: false}; s.players[2].hand.push(...s.unused.splice(0, 26)); localStorage.setItem('swoop.local', JSON.stringify(t)); });
  const keep = await big.evaluate(() => JSON.stringify(window._keep)); await big.reload();
  A.equal(await big.locator('#say .mc').count(), 3); A.equal(await big.locator('#say .pics').getAttribute('aria-label'), '3 twos'); A.ok(await big.locator('#say .ev .who svg').isVisible()); A.ok(!/twos/.test(await big.locator('#say').innerText()));
  A.deepEqual(await big.locator('.opp .backs').evaluateAll(x => x.map(y => y.children.length)), [11, 37]); A.equal(await big.locator('.opp .backs').first().evaluate(x => new Set([...x.children].map(c => c.offsetTop)).size), 1, 'a dealt hand is one row'); A.ok(!/in hand/.test(await big.locator('#opps').innerText())); await big.screenshot({path: 'shot-words.png'}); console.log('ok pictures in place of words');
  await big.evaluate(k => localStorage.setItem('swoop.local', k), keep);
  await big.reload(); await big.screenshot({path: 'shot-table.png'}); await big.click('[data-slot="2"]'); await big.click('#play'); await big.waitForFunction(() => /flipped a mystery card/.test(document.querySelector('#say').textContent)); A.equal(await big.locator('#play').count(), 0);
  await big.waitForFunction(() => /You played/.test(document.querySelector('#say').textContent), null, {timeout: 4000}); console.log('ok mystery card plays itself after one tap');
  await big.evaluate(() => { const s = Swoop.newGame({n: 3}); s.turn = 0; const p = s.players[0], all = [s.unused, p.hand, ...s.players.slice(1).map(q => q.hand)], swap = (i, r) => { for (const z of all) { const j = z.findIndex((c, k) => c.r === r && !(z === p.hand && k < 12)); if (j >= 0) { [p.hand[i], z[j]] = [z[j], p.hand[i]]; return; } } }; p.hand.push(s.unused.pop()); for (let i = 0; i < 12; i++) if (p.hand[i].r !== String(i + 1)) swap(i, String(i + 1)); localStorage.setItem('swoop.local', JSON.stringify({s, seats: [{name: 'Ana'}, {name: 'Owl', bot: true}, {name: 'Heron', bot: true}]})); });
  await big.reload(); A.equal(await big.locator('symbol[id^=b]').count(), 12); const bare = await big.locator('#mine button.c:not(.bk):not(.sp):not(:has(.bird))').count(); A.equal(bare, 0, 'every number card has a bird'); await big.locator('#mine').screenshot({path: 'shot-birds.png'}); console.log('ok a bird on every number');
  await big.evaluate(() => { let s; do { s = Swoop.newGame({n: 3}); s.turn = 0; const i = s.unused.findIndex(c => c.r === '1'); if (i >= 0) s.pile.push(...s.unused.splice(i, 1)); const p = s.players[0]; for (const k of ['hand', 'up']) p[k].forEach((c, j) => { if (c.r === '1' || c.r === 'SW') { const m = s.unused.findIndex(x => x.r !== '1' && x.r !== 'SW'); if (m >= 0) [p[k][j], s.unused[m]] = [s.unused[m], c]; } }); } while (!s.pile.length || !Swoop.stuck(s)); localStorage.setItem('swoop.local', JSON.stringify({s, seats: [{name: 'Ana'}, {name: 'Owl', bot: true}, {name: 'Heron', bot: true}]})); });
  await big.reload(); const say = await big.locator('#say').innerText(); A.ok(say.includes('Nothing low enough') && !say.includes('Your turn'));
  A.ok(await turn(big), 'a stuck player can still move'); A.match(await big.locator('#say').innerText(), /You showed[\s\S]*and took 1 card/); console.log('ok nothing low enough');
  await big.evaluate(() => { const s = Swoop.newGame({n: 3}); s.turn = 0; const p = s.players[0]; s.unused.push(...p.up, ...p.down, ...p.hand.splice(1)); p.up = [null, null, null, null]; p.down = [null, null, null, null]; localStorage.setItem('swoop.local', JSON.stringify({s, seats: [{name: 'Ana'}, {name: 'Owl', bot: true}, {name: 'Heron', bot: true}]})); });
  await big.reload(); await turn(big); await big.waitForSelector('#scores[open]'); A.equal(await big.locator('.left').nth(1).locator('i').count(), 19); A.equal(await big.locator('.left').nth(1).locator('.my').count(), 4); await big.waitForTimeout(100); await big.screenshot({path: 'shot-scores.png'});
  await big.click('#next'); A.ok(await big.locator('.opp').count() === 2); console.log('ok eight players and round end');
  const loud = await big.evaluate(async () => { const out = {}; for (const n of Object.keys(SwoopSound.SOUNDS)) { const c = new OfflineAudioContext(2, 44100 * 2, 44100); SwoopSound.SOUNDS[n](c, SwoopSound.master(c), 0, 2); const x = (await c.startRendering()).getChannelData(0); let pk = 0, last = 0; x.forEach((v, i) => { pk = Math.max(pk, Math.abs(v)); if (Math.abs(v) > 0.003) last = i; }); out[n] = [Number(pk.toFixed(2)), Number((last / 44100).toFixed(2))]; } return out; });
  console.log('sounds [peak, seconds]', JSON.stringify(loud)); for (const [pk, s] of Object.values(loud)) A.ok(pk > 0.02 && pk < 1 && s < 1.6);
  A.deepEqual(errors, []); console.log('all passed'); await b.close(); srv.close();
})().catch(e => { console.error(e, errors); process.exit(1); });
