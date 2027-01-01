const test = require('node:test'), A = require('node:assert'), S = require('./engine.js'), N = require('./net.js');
const key = k => String(k).padStart(16, 'a');
const conn = () => ({got: [], closed: false, send(m) { this.got.push(JSON.parse(JSON.stringify(m))); }, close() { this.closed = true; }, get last() { return this.got.at(-1); }});
function table(k = 2) {
  const acts = [], pokes = [], says = [], r = new N.Room([{name: 'Host', key: ''}], {people() {}, poke: x => pokes.push(x), say: (...x) => says.push(x), act: (...a) => acts.push(a)}), c = [];
  for (let i = 0; i < k; i++) { c.push(conn()); r.receive(c[i], {t: 'hi', key: key(i), name: 'P' + i}); }
  return {r, c, acts, pokes, says};
}
const start = t => { t.r.started = true; const s = S.newGame({n: 3}); t.r.deal({s, rev: 1, seats: ['Host', 'P0', 'P1'].map(name => ({name, bot: false}))}); return s; };

test('a player is never sent another hand, a mystery card or the set-aside cards', () => {
  const t = table(), s = start(t);
  for (let i = 0; i < 60; i++) {
    if (!/End/.test(s.phase)) S.act(s, S.choose(s));
    if (/End/.test(s.phase)) break;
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
  t.r.receive(conn(), {t: 'act', rev: 1, a: {do: 'flip', slot: 0}}); A.equal(t.acts.length, 1, 'strangers cannot move');
});
test('when the round is over everyone sees the leftover cards, mysteries included', () => {
  const t = table(), s = start(t); while (!/End/.test(s.phase)) S.act(s, S.choose(s));
  t.r.deal({...t.r.last, s, rev: 99}); const m = t.c[0].last; A.ok(N.validView(m)); A.deepEqual(m.s.players, s.players); A.deepEqual(m.s.unused, []);
});
test('names: blank ones are numbered by seat, and can be changed until the deal', () => {
  const t = table(0), a = conn(), b = conn(), names = () => t.r.people().map(x => x.name);
  t.r.receive(a, {t: 'hi', key: key(1), name: ' '}); t.r.receive(b, {t: 'hi', key: key(2)}); A.deepEqual(names(), ['Host', 'Player 2', 'Player 3']); A.deepEqual(b.last.names, names());
  t.r.receive(b, {t: 'ping', rev: -1, name: 'Dana'}); A.deepEqual(a.last.names, ['Host', 'Player 2', 'Dana']);
  t.r.drop(a); A.deepEqual(names(), ['Host', 'Dana']); t.r.rename(0, ''); A.equal(names()[0], 'Player 1');
  t.r.started = true; t.r.receive(b, {t: 'ping', rev: 1, name: 'Zed'}); A.equal(names()[1], 'Dana');
});
test('pokes: named by connection, limited in rate, sent only to the player poked', () => {
  const t = table(); t.r.receive(t.c[0], {t: 'poke'}); A.equal(t.pokes.length, 0, 'not in the lobby'); start(t);
  t.r.receive(t.c[0], {t: 'poke', from: 2}); t.r.receive(t.c[0], {t: 'poke'}); t.r.receive(conn(), {t: 'poke'}); A.deepEqual(t.pokes, [1]);
  const n = t.c[0].got.length; t.r.poke(2, 1); A.deepEqual(t.c[1].last, {t: 'poke', from: 1}); A.equal(t.c[0].got.length, n); t.r.poke(7, 1);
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
  for (const f of [m => { m.s.players[1].hand[0].r = '<img>'; }, m => { m.s.players[0].hand[0] = '<b>'; }, m => { m.s.pile.push({id: 1, r: '"'}); }, m => { m.s.scores[0] = '<b>'; }, m => { m.s.last = {type: 'play', who: 0, r: '12', k: '<b>', took: 0, swoop: false}; }, m => { m.me = 9; }]) { const c = structuredClone(m); f(c); A.equal(N.validView(c), false); }
});

// ---------- through a pretend relay ----------
const wait = async (f, ms = 8000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw Error('timed out: ' + f); await new Promise(r => setTimeout(r, 20)); } };
function relay({copies = 1, lose = () => false} = {}) {
  const subs = new Map(), wire = [];
  return {wire, open(topic, f) { subs.set(topic, f); return {ready: Promise.resolve(true), isUp: () => true, kick() {}, close() { if (subs.get(topic) === f) subs.delete(topic); },
    send(to, d) { wire.push([to, d]); if (lose(wire.length)) return; for (let i = 0; i < copies; i++) setTimeout(() => subs.get(to)?.(d.slice()), i * 3); }}; }};
}
async function online(opt) {
  const net = relay(opt), acts = []; let names = [];
  const h = await N.host({people: [{name: 'Host', key: ''}], relay: net, on: {people(x) { names = x; }, act: (...a) => acts.push(a), note() {}}});
  const guest = k => { const g = {games: [], lobby: null, stopped: null}; g.link = N.join({code: h.code, key: key(k), name: 'G' + k, relay: net, on: {lobby(m) { g.lobby = m; }, game(m) { g.games.push(m); }, note() {}, stop(m) { g.stopped = m; }}}); return g; };
  return {net, h, acts, guest, names: () => names};
}
const deal = (h, s, rev) => { h.room.started = true; h.room.deal({s, rev, seats: ['Host', 'G0', 'G1'].map(name => ({name, bot: false}))}); };

test('two guests join and play through the relay; copies count once; relays see only noise', async () => {
  const o = await online({copies: 3}), a = o.guest(0), b = o.guest(1);
  await wait(() => o.names().length === 3); const s = S.newGame({n: 3}); deal(o.h, s, 1);
  await wait(() => a.games.length && b.games.length);
  const seat = a.games[0].me; A.deepEqual(a.games[0].s.players[seat].hand, s.players[seat].hand); A.notEqual(b.games[0].me, seat);
  a.link.act(1, {do: 'play', ids: [3]}); await wait(() => o.acts.length); await new Promise(r => setTimeout(r, 100));
  A.deepEqual(o.acts, [[seat, 1, {do: 'play', ids: [3]}]]);
  for (const [topic, d] of o.net.wire) { const t = Buffer.from(d).toString('latin1'); A.ok(!/hand|name|G0|"r"/.test(t)); A.ok(!topic.includes(o.h.code)); }
  a.link.close(); b.link.close(); o.h.close();
});
test('lost messages are repaired', async () => {
  let drop = false; const o = await online({lose: () => drop}), a = o.guest(0); await wait(() => o.names().length === 2);
  drop = true; deal(o.h, S.newGame({n: 3}), 1); a.link.act(1, {do: 'flip', slot: 1}); await new Promise(r => setTimeout(r, 50)); A.equal(a.games.length, 0); drop = false;
  await wait(() => a.games.length && o.acts.length, 9000); a.link.close(); o.h.close();
});
test('relay packets follow the MQTT 3.1.1 layout', () => {
  const R = require('./relay.js');
  A.deepEqual([...R.connect('ab')], [0x10, 14, 0, 4, 77, 81, 84, 84, 4, 2, 0, 60, 0, 2, 97, 98]);
  A.deepEqual([...R.subscribe(1, 'a/b')], [0x82, 8, 0, 1, 0, 3, 97, 47, 98, 0]);
  const got = [], read = R.reader((t, b, f) => got.push([t, R.parsePublish(b, f)])), big = new Uint8Array(20000).fill(7), p = R.publish('t', big);
  A.deepEqual([...p.slice(0, 4)], [0x30, 0xa3, 0x9c, 0x01]);
  const two = new Uint8Array(p.length * 2); two.set(p); two.set(p, p.length);
  for (let i = 0; i < two.length; i += 777) read(two.slice(i, i + 777));
  A.equal(got.length, 2); A.equal(got[1][0], 3); A.equal(got[1][1].topic, 't'); A.deepEqual(got[1][1].data, big);
});

test('characters: never two the same, first come first served, locked at the deal', () => {
  A.deepEqual(N.chars([3, 3, undefined, '<b>', 99, 0]), [3, 1, 2, 4, 5, 0]); A.equal(new Set(N.chars(Array(8).fill(7))).size, 8);
  const r = new N.Room([{name: 'Host', key: '', c: 5}], {people() {}}), a = conn(), b = conn(), cs = () => r.people().map(x => x.c);
  r.receive(a, {t: 'hi', key: key(1), name: 'A', c: 5}); r.receive(b, {t: 'hi', key: key(2), name: 'B', c: 9}); A.deepEqual(cs(), [5, 0, 9]); A.deepEqual(a.last.chars, [5, 0, 9]);
  r.receive(a, {t: 'ping', rev: -1, name: 'A', c: 9}); A.deepEqual(cs(), [5, 0, 9], 'taken'); A.deepEqual(a.last.chars, [5, 0, 9], 'and told so');
  for (const c of ['<b>', -1, 12, 1.5, null]) r.receive(a, {t: 'ping', rev: -1, name: 'A', c}); A.deepEqual(cs(), [5, 0, 9]);
  r.receive(a, {t: 'ping', rev: -1, name: 'A', c: 11}); A.deepEqual(b.last.chars, [5, 11, 9]); r.receive(b, {t: 'ping', rev: -1, name: 'B', c: 0}); A.deepEqual(cs(), [5, 11, 0], 'a freed one can be taken');
  r.started = true; r.receive(a, {t: 'ping', rev: 1, c: 2}); r.pick(0, 3); A.deepEqual(cs(), [5, 11, 0]);
  const m = {rev: 1, me: 1, seats: [5, 11, '<b>'].map(c => ({name: 'a', bot: false, c})), s: N.redact(S.newGame({n: 3}), 1)}; A.equal(N.validView(m), false); m.seats[2].c = 0; A.ok(N.validView(m));
});
test('a guest picks a character through the relay', async () => {
  const o = await online({copies: 2}), a = o.guest(0); await wait(() => a.lobby); a.link.pick(8); await wait(() => a.lobby.chars[1] === 8); a.link.close(); o.h.close();
});

test('messages: only numbers from the list, named by connection, limited in rate, sent to everyone else', () => {
  const t = table(); t.r.receive(t.c[0], {t: 'say', q: 1}); A.equal(t.says.length, 0, 'not in the lobby'); start(t);
  for (const q of ['<b>hi</b>', -1, N.QUIPS, 1.5, null, undefined, {}]) t.r.receive(t.c[0], {t: 'say', q}); t.r.receive(conn(), {t: 'say', q: 1}); A.equal(t.says.length, 0);
  const mine = t.c[0].got.length; t.r.receive(t.c[0], {t: 'say', q: 3, from: 2, text: '<b>'}); t.r.receive(t.c[0], {t: 'say', q: 4}); A.deepEqual(t.says, [[1, 3]]);
  A.deepEqual(t.c[1].last, {t: 'say', from: 1, q: 3}); A.equal(t.c[0].got.length, mine, 'not echoed to the sender'); t.r.tell(0, 5); A.deepEqual(t.c[0].last, {t: 'say', from: 0, q: 5});
});
