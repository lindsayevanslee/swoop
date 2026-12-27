const test = require('node:test'), A = require('node:assert'), S = require('./engine.js');
function rng(a) { return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
let id = 0;
const c = r => ({id: ++id, r});
function set({hand, pile = [], up = [], down = [], strict = true}) {
  const s = S.newGame({n: 3, strict}, rng(1));
  s.turn = 0; s.pile = pile.map(c);
  const pad = a => [0, 1, 2, 3].map(i => a[i] ? c(a[i]) : null);
  s.players[0] = {hand: hand.map(c), up: pad(up), down: pad(down)};
  return s;
}
const ids = (s, r, k = 9) => S.open(s, 0).filter(x => x.r === r).slice(0, k).map(x => x.id);

test('deal: 19 cards each; 108 cards for 3-5 players, 162 for 6-8', () => {
  for (const n of [3, 4, 5, 6, 7, 8]) { const s = S.newGame({n}, rng(2)); for (let i = 0; i < n; i++) A.equal(S.count(s, i), 19); A.equal(s.unused.length, (n < 6 ? 108 : 162) - 19 * n); }
  A.throws(() => S.newGame({n: 2})); A.throws(() => S.newGame({n: 9}));
});
test('deck: eight of each number and twelve Swoop cards in two decks', () => {
  const d = S.deck(4), n = r => d.filter(x => x.r === r).length; A.equal(n('1'), 8); A.equal(n('10'), 8); A.equal(n('12'), 8); A.equal(n('SW'), 12);
});
test('equal or lower goes on the pile and the turn passes', () => {
  const s = set({hand: ['7', '7', '12'], pile: ['9']}); S.play(s, ids(s, '7')); A.equal(s.pile.length, 3); A.equal(s.turn, 1);
});
test('too high: refused while something lower can be played', () => {
  const s = set({hand: ['12', '2'], pile: ['9']}); A.throws(() => S.play(s, ids(s, '12'))); A.equal(s.turn, 0);
  const w = set({hand: ['12', 'SW'], pile: ['9']}); A.throws(() => S.play(w, ids(w, '12')));
});
test('nothing low enough: show one card, take the pile, turn ends', () => {
  const s = set({hand: ['12', '12', '10'], pile: ['9', '4']}); A.ok(S.stuck(s)); A.throws(() => S.play(s, ids(s, '12')));
  const e = S.play(s, ids(s, '12', 1)); A.equal(e.took, 2); A.equal(s.players[0].hand.length, 5); A.equal(s.pile.length, 0); A.equal(s.turn, 1);
});
test('a Swoop card clears the pile and gives another turn; a 10 is just a 10', () => {
  const s = set({hand: ['SW', '2'], pile: ['3', '2']}); A.ok(S.play(s, ids(s, 'SW')).swoop); A.equal(s.pile.length, 0); A.equal(s.turn, 0);
  const t = set({hand: ['10', '2'], pile: ['11']}); A.equal(S.play(t, ids(t, '10')).swoop, false); A.equal(t.turn, 1);
});
test('four or more of a kind swoops, across players', () => {
  for (const k of [1, 2]) { const s = set({hand: ['5', '5', '2'], pile: ['9', '5', '5', '5']}); A.ok(S.play(s, ids(s, '5', k)).swoop); A.equal(s.turn, 0); }
  const s = set({hand: ['8', '8', '8', '8', '8', '1']}); A.ok(S.play(s, ids(s, '8')).swoop);
});
test('house option: pick up, then play the higher card', () => {
  const s = set({hand: ['12', '2'], pile: ['9', '4'], strict: false}); const e = S.play(s, ids(s, '12'));
  A.equal(e.took, 2); A.deepEqual(s.pile.map(x => x.r), ['12']); A.equal(s.players[0].hand.length, 3); A.equal(s.turn, 1);
});
test('illegal input is refused and changes nothing', () => {
  const s = set({hand: ['5', '6'], pile: ['9'], down: ['1']}), before = JSON.stringify(s), h = s.players[0].hand;
  for (const bad of [[], [h[0].id, h[1].id], [h[0].id, h[0].id], [s.players[1].hand[0].id], [s.players[0].down[0].id], null]) A.throws(() => S.play(s, bad));
  A.equal(JSON.stringify(s), before);
});
test('mystery card: locked while covered, must be played once flipped', () => {
  const s = set({hand: ['6', '3'], up: ['4'], down: ['6', '8'], pile: ['9']});
  A.throws(() => S.flip(s, 0)); S.flip(s, 1); A.throws(() => S.play(s, ids(s, '3'))); A.throws(() => S.flip(s, 0));
  S.play(s, ids(s, '8')); A.equal(S.top(s).r, '8');
});
test('a flipped mystery card is played alone, but can still complete a swoop', () => {
  const s = set({hand: ['6', '3'], down: ['6'], pile: ['9']}); S.flip(s, 0); A.throws(() => S.play(s, ids(s, '6'))); S.play(s, [s.flip.id]); A.equal(s.pile.length, 2); A.equal(s.players[0].hand.length, 2);
  const w = set({hand: ['3'], down: ['6'], pile: ['6', '6', '6']}); S.flip(w, 0); A.ok(S.play(w, [w.flip.id]).swoop); A.equal(w.turn, 0);
});
test('mystery card too high: it joins the pile in your hand, turn ends', () => {
  const s = set({hand: ['1'], down: ['11'], pile: ['3']}); S.flip(s, 0); S.play(s, ids(s, '11')); A.equal(s.players[0].hand.length, 3); A.equal(s.pile.length, 0); A.equal(s.turn, 1);
});
test('going out ends the round and scores cards left', () => {
  const s = set({hand: ['2'], pile: ['9']});
  s.players[1] = {hand: ['1', '9', '10', '12', 'SW'].map(c), up: [c('2'), null, null, null], down: [c('3'), null, null, null]};
  S.play(s, ids(s, '2')); A.equal(s.gained[0], 0); A.equal(s.gained[1], 5 + 5 + 10 + 10 + 50 + 5 + 5); A.equal(s.phase, 'roundEnd');
});
test('one round each: the game ends after everyone has started once', () => {
  const R = rng(3), s = S.newGame({n: 4, target: 0}, R); let rounds = 0;
  for (;;) { while (!/End/.test(s.phase)) S.act(s, S.choose(s)); rounds++; if (s.phase === 'gameEnd') break; S.nextRound(s, R); } A.equal(rounds, 4);
});
test('computer never peeks at hidden cards', () => {
  for (let k = 0; k < 200; k++) {
    const s = S.newGame({}, rng(k)); for (let i = 0; i < k % 25; i++) if (s.phase === 'play' || s.phase === 'flip') S.act(s, S.choose(s));
    if (s.phase !== 'play') continue;
    const a = S.choose(s), t = structuredClone(s);
    t.players.forEach((p, i) => { p.down = p.down.map(x => x && c('12')); if (i !== t.turn) p.hand = p.hand.map(() => c('1')); });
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
    A.ok(Math.max(...s.scores) >= 200);
  }
  console.log({avgMovesPerRound: Math.round(turns / rounds), longest: max, roundsPerGame: rounds / 1000});
});
test('tampered or broken saved games are refused', () => {
  const good = S.newGame({}, rng(5)); A.ok(S.valid(good));
  const bad = [s => { s.players[0].hand[0].r = '<img>'; }, s => { s.turn = 9; }, s => { s.scores[0] = '<b>'; }, s => { s.players[0].hand.pop(); }, s => { s.players[0].hand[0].id = s.players[0].hand[1].id; }, s => { delete s.players; }, s => { s.phase = 'x'; }, s => { s.last = {type: 'play', who: 0, r: '12', k: '<img src=x>', took: 0, swoop: false}; }, s => { s.last = {type: 'take', who: 0, took: '<b>'}; }];
  for (const f of bad) { const t = structuredClone(good); f(t); A.equal(S.valid(t), false); }
  A.equal(S.valid(null), false);
});
test('a set number of rounds: ends after exactly that many, whatever the scores', () => {
  for (const want of [1, 5, 12]) { const R = rng(want), s = S.newGame({n: 3, target: 0, rounds: want}, R); let k = 0;
    for (;;) { while (!/End/.test(s.phase)) S.act(s, S.choose(s)); k++; A.ok(S.valid(JSON.parse(JSON.stringify(s)))); if (s.phase === 'gameEnd') break; S.nextRound(s, R); } A.equal(k, want); }
});
test('points: ends in the first round that someone reaches the target', () => {
  for (const target of [1, 137, 200, 1000]) { const R = rng(target), s = S.newGame({n: 3, target}, R); let before = 0;
    for (;;) { while (!/End/.test(s.phase)) S.act(s, S.choose(s)); if (s.phase === 'gameEnd') break; before = Math.max(...s.scores); A.ok(before < target); S.nextRound(s, R); } A.ok(Math.max(...s.scores) >= target); }
});
test('bad round counts from another device are refused', () => {
  const s = S.newGame({}); for (const bad of [-1, 1.5, '<b>', 1e9]) A.equal(S.valid({...structuredClone(s), rounds: bad}), false);
  const old = structuredClone(s); delete old.rounds; A.ok(S.valid(old), 'games saved before this change still load');
});
