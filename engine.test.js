const test = require('node:test'), A = require('node:assert'), S = require('./engine.js');
function rng(a) { return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
let id = 0;
const c = r => ({id: ++id, r, s: 'S'});
function set({hand, pile = [], up = [], down = [], strict = false}) {
  const s = S.newGame({n: 3, strict}, rng(1));
  s.turn = 0; s.pile = pile.map(c);
  const pad = a => [0, 1, 2, 3].map(i => a[i] ? c(a[i]) : null);
  s.players[0] = {hand: hand.map(c), up: pad(up), down: pad(down)};
  return s;
}
const ids = (s, r, k = 9) => S.open(s, 0).filter(x => x.r === r).slice(0, k).map(x => x.id);

test('deal: 19 cards each, 108 in total', () => {
  for (const n of [3, 4, 5, 6, 7, 8]) { const s = S.newGame({n}, rng(2)); for (let i = 0; i < n; i++) A.equal(S.count(s, i), 19); A.equal(s.unused.length, 54 * (n < 5 ? 2 : n < 7 ? 3 : 4) - 19 * n); }
  A.throws(() => S.newGame({n: 2})); A.throws(() => S.newGame({n: 9}));
});
test('equal or lower goes on the pile and the turn passes', () => {
  const s = set({hand: ['7', '7', 'K'], pile: ['9']}); S.play(s, ids(s, '7')); A.equal(s.pile.length, 3); A.equal(s.turn, 1);
});
test('higher picks up the pile, then starts a new one', () => {
  const s = set({hand: ['K', '2'], pile: ['9', '4']}); const e = S.play(s, ids(s, 'K'));
  A.equal(e.took, 2); A.deepEqual(s.pile.map(x => x.r), ['K']); A.equal(s.players[0].hand.length, 3); A.equal(s.turn, 1);
});
test('10 and joker swoop and give another turn', () => {
  for (const r of ['10', 'JK']) { const s = set({hand: [r, '2'], pile: ['3', '2']}); A.ok(S.play(s, ids(s, r)).swoop); A.equal(s.pile.length, 0); A.equal(s.turn, 0); }
});
test('fourth of a kind swoops, a fifth is refused', () => {
  const s = set({hand: ['5', '5', '2'], pile: ['9', '5', '5', '5']});
  A.throws(() => S.play(s, ids(s, '5'))); A.ok(S.play(s, ids(s, '5', 1)).swoop); A.equal(s.turn, 0);
});
test('four of a kind that is too high: pick up, then swoop', () => {
  const s = set({hand: ['K', 'K', 'K', 'K'], pile: ['3']}); const e = S.play(s, ids(s, 'K')); A.equal(e.took, 1); A.ok(e.swoop); A.equal(s.players[0].hand.length, 1);
});
test('illegal input is refused and changes nothing', () => {
  const s = set({hand: ['5', '6'], pile: ['9'], down: ['A']}), before = JSON.stringify(s), h = s.players[0].hand;
  for (const bad of [[], [h[0].id, h[1].id], [h[0].id, h[0].id], [s.players[1].hand[0].id], [s.players[0].down[0].id], null]) A.throws(() => S.play(s, bad));
  A.equal(JSON.stringify(s), before);
});
test('mystery card: locked while covered, must be played once flipped', () => {
  const s = set({hand: ['6', '3'], up: ['4'], down: ['6', '8'], pile: ['9']});
  A.throws(() => S.flip(s, 0)); S.flip(s, 1); A.throws(() => S.play(s, ids(s, '3'))); A.throws(() => S.flip(s, 0));
  S.play(s, ids(s, '8')); A.equal(S.top(s).r, '8');
});
test('mystery card can be joined by matching cards', () => {
  const s = set({hand: ['6', '3'], down: ['6'], pile: ['9']}); S.flip(s, 0); A.equal(S.play(s, S.matching(s, '6')).k, 2);
});
test('house rule: too high loses the turn', () => {
  const s = set({hand: ['K'], down: ['Q'], pile: ['3'], strict: true}); A.throws(() => S.play(s, ids(s, 'K')));
  S.flip(s, 0); S.play(s, ids(s, 'Q')); A.equal(s.players[0].hand.length, 3); A.equal(s.pile.length, 0); A.equal(s.turn, 1);
});
test('going out ends the round and scores cards left', () => {
  const s = set({hand: ['2'], pile: ['9']});
  s.players[1] = {hand: ['A', '9', 'K', '10', 'JK'].map(c), up: [c('2'), null, null, null], down: [c('3'), null, null, null]};
  S.play(s, ids(s, '2')); A.equal(s.gained[0], 0); A.equal(s.gained[1], 125); A.equal(s.phase, 'roundEnd');
});
test('computer never peeks at hidden cards', () => {
  for (let k = 0; k < 200; k++) {
    const s = S.newGame({}, rng(k)); for (let i = 0; i < k % 25; i++) if (s.phase === 'play' || s.phase === 'flip') S.act(s, S.choose(s));
    if (s.phase !== 'play') continue;
    const a = S.choose(s), t = structuredClone(s);
    t.players.forEach((p, i) => { p.down = p.down.map(x => x && c('K')); if (i !== t.turn) p.hand = p.hand.map(() => c('A')); });
    A.deepEqual(S.choose(t), a);
  }
});
test('1,000 full games with 3 to 8 players finish with no card lost or duplicated', () => {
  let turns = 0, rounds = 0, max = 0;
  for (let k = 0; k < 1000; k++) {
    const R = rng(k), s = S.newGame({n: 3 + k % 6, strict: k % 4 > 1}, R); let m = 0;
    for (;;) {
      if (s.phase === 'gameEnd') { rounds++; break; }
      if (s.phase === 'roundEnd') { S.nextRound(s, R); rounds++; m = 0; }
      S.act(s, S.choose(s)); turns++; max = Math.max(max, ++m); A.ok(m < 5000, 'stuck round, seed ' + k);
      const all = [...s.unused, ...s.pile, ...s.out, ...(s.flip ? [s.flip] : []), ...s.players.flatMap(p => [...p.hand, ...p.up, ...p.down])].filter(Boolean);
      A.equal(all.length, S.deck(s.n).length); A.equal(new Set(all.map(x => x.id)).size, all.length);
      if (turns % 50 === 0) A.ok(S.valid(JSON.parse(JSON.stringify(s))));
    }
    A.ok(Math.max(...s.scores) >= 500);
  }
  console.log({avgMovesPerRound: Math.round(turns / rounds), longest: max, roundsPerGame: rounds / 1000});
});
test('tampered or broken saved games are refused', () => {
  const good = S.newGame({}, rng(5)); A.ok(S.valid(good));
  const bad = [s => { s.players[0].hand[0].r = '<img>'; }, s => { s.turn = 9; }, s => { s.scores[0] = '<b>'; }, s => { s.players[0].hand.pop(); }, s => { s.players[0].hand[0].id = s.players[0].hand[1].id; }, s => { delete s.players; }, s => { s.phase = 'x'; }, s => { s.last = {type: 'play', who: 0, r: 'K', k: '<img src=x>', took: 0, swoop: false}; }, s => { s.last = {type: 'take', who: 0, took: '<b>'}; }];
  for (const f of bad) { const t = structuredClone(good); f(t); A.equal(S.valid(t), false); }
  A.equal(S.valid(null), false);
});
