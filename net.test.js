const test = require('node:test'), A = require('node:assert'), S = require('./engine.js'), N = require('./net.js');
const key = k => String(k).padStart(16, 'a');
const conn = () => ({got: [], closed: false, send(m) { this.got.push(JSON.parse(JSON.stringify(m))); }, close() { this.closed = true; }, get last() { return this.got.at(-1); }});
function table(k = 2) {
  const acts = [], r = new N.Room([{name: 'Host', key: ''}], {people() {}, act: (...a) => acts.push(a)}), c = [];
  for (let i = 0; i < k; i++) { c.push(conn()); r.receive(c[i], {t: 'hi', key: key(i), name: 'P' + i}); }
  return {r, c, acts};
}
const start = t => { t.r.started = true; const s = S.newGame({n: 3}); t.r.deal({s, rev: 1, seats: ['Host', 'P0', 'P1'].map(name => ({name, bot: false}))}); return s; };

test('a player is never sent another hand, a mystery card or the set-aside cards', () => {
  const t = table(), s = start(t);
  for (let i = 0; i < 60; i++) {
    if (!/End/.test(s.phase)) S.act(s, S.choose(s));
    t.r.deal({...t.r.last, s, rev: i + 2});
    [1, 2].forEach(seat => {
      const m = t.c[seat - 1].last, text = JSON.stringify(m), secret = [...s.unused, ...s.players.flatMap((p, k) => [...p.down, ...(k === seat ? [] : p.hand)])].filter(Boolean);
      A.equal(m.me, seat); A.ok(N.validView(m));
      for (const x of secret) A.ok(!text.includes(`"id":${x.id},`), 'leaked a card');
      A.ok(!text.includes(key(0)) && !text.includes(key(1)), 'leaked a seat key');
    });
  }
});
test('moves carry the seat of the connection, whatever the message claims', () => {
  const t = table(); start(t);
  t.r.receive(t.c[1], {t: 'act', seat: 0, rev: 1, a: {do: 'play', ids: [5]}}); A.deepEqual(t.acts, [[2, 1, {do: 'play', ids: [5]}]]);
  t.r.receive(conn(), {t: 'act', rev: 1, a: {do: 'take'}}); A.equal(t.acts.length, 1, 'strangers cannot move');
});
test('junk messages are ignored', () => {
  const t = table(); start(t);
  for (const m of [null, 5, 'x', [], {}, {t: 'act'}, {t: 'act', a: {do: 'flip', slot: 'length'}}, {t: 'act', a: {do: 'play', ids: ['<b>']}}, {t: 'act', a: {do: 'endRound'}}, {t: 'hi', key: '../x'}, {t: 'hi', key: key(9), name: 'x'.repeat(5000)}]) t.r.receive(t.c[0], m);
  A.equal(t.acts.length, 0);
});
test('late strangers are refused, known players get their seat back', () => {
  const t = table(); start(t);
  const x = conn(); t.r.receive(x, {t: 'hi', key: key(7), name: 'Late'}); A.equal(x.last.why, 'started');
  t.r.drop(t.c[0]); const y = conn(); t.r.receive(y, {t: 'hi', key: key(0), name: 'P0'}); A.equal(y.last.t, 'game'); A.equal(y.last.me, 1);
});
test('lobby: eight seats at most, leaving frees one', () => {
  const t = table(7), x = conn(); t.r.receive(x, {t: 'hi', key: key(20), name: 'Ninth'}); A.equal(x.last.why, 'full');
  t.r.drop(t.c[3]); A.equal(t.r.people().length, 7); A.equal(t.c[6].last.me, 6);
});
test('a tampered view from the host is refused', () => {
  const s = S.newGame({n: 3}), m = {rev: 1, me: 1, seats: Array(3).fill({name: 'a', bot: false}), s: N.redact(s, 1)};
  A.ok(N.validView(m));
  for (const f of [m => { m.s.players[1].hand[0].r = '<img>'; }, m => { m.s.players[0].hand[0] = '<b>'; }, m => { m.s.pile.push({id: 1, r: 'K', s: '"'}); }, m => { m.s.scores[0] = '<b>'; }, m => { m.s.last = {type: 'play', who: 0, r: 'K', k: '<b>', took: 0, swoop: false}; }, m => { m.me = 9; }]) { const c = structuredClone(m); f(c); A.equal(N.validView(c), false); }
});
