// Swoop rules engine. No DOM access, so it can be tested in Node: node --test
const Swoop = (() => {
  const RANKS = ['A','2','3','4','5','6','7','8','9','10','J','Q','K'];
  const VAL = {A:1,2:2,3:3,4:4,5:5,6:6,7:7,8:8,9:9,J:11,Q:12,K:13};
  const special = r => r === '10' || r === 'JK';
  const points = r => special(r) ? 50 : VAL[r] > 9 ? 10 : VAL[r];

  // 2 packs for 3-4 players, 3 for 5-6, 4 for 7-8.
  const packs = n => n <= 4 ? 2 : n <= 6 ? 3 : 4;
  function deck(n = 3) {
    const d = [];
    for (let k = 0; k < packs(n); k++) {
      for (const s of 'SHDC') for (const r of RANKS) d.push({r, s});
      d.push({r:'JK', s:'S'}, {r:'JK', s:'H'});
    }
    return d.map((c, id) => ({id, ...c}));
  }
  function shuffle(a, rng) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  function deal(s, rng) {
    const d = shuffle(deck(s.n), rng);
    s.players = Array.from({length: s.n}, () => ({down: d.splice(0, 4), up: d.splice(0, 4), hand: d.splice(0, 11)}));
    s.unused = d; s.pile = []; s.out = []; s.flip = null; s.phase = 'play'; s.last = null; s.moves = 0;
    s.turn = s.starter;
    return s;
  }
  function newGame({n = 3, target = 500, strict = false} = {}, rng = Math.random) {
    if (!(n >= 3 && n <= 8)) throw Error('Swoop needs 3 to 8 players');
    return deal({v: 1, n, target, strict, round: 1, starter: Math.floor(rng() * n), scores: Array(n).fill(0)}, rng);
  }
  function nextRound(s, rng = Math.random) {
    if (s.phase !== 'roundEnd') throw Error('Round is still going');
    s.round++; s.starter = (s.starter + 1) % s.n;
    return deal(s, rng);
  }

  const top = s => s.pile[s.pile.length - 1];
  function run(s) {
    let k = 0;
    for (let i = s.pile.length - 1; i >= 0 && s.pile[i].r === top(s).r; i--) k++;
    return k;
  }
  // Cards a player may choose from right now. Mystery cards are never included until flipped.
  const open = (s, p) => [...(s.flip && p === s.turn ? [s.flip] : []), ...s.players[p].up.filter(Boolean), ...s.players[p].hand];
  const count = (s, p) => open(s, p).length + s.players[p].down.filter(Boolean).length;
  const higher = (s, r) => !special(r) && s.pile.length > 0 && VAL[r] > VAL[top(s).r];
  const maxOf = (s, r) => !special(r) && s.pile.length && top(s).r === r ? 4 - run(s) : 4;
  const canFlip = (s, slot) => s.phase === 'play' && !!s.players[s.turn].down[slot] && !s.players[s.turn].up[slot];

  // Returns an error string, or '' if the play is allowed.
  function check(s, ids) {
    if (s.phase !== 'play' && s.phase !== 'flip') return 'The round is over';
    if (!Array.isArray(ids) || !ids.length) return 'Choose a card';
    if (new Set(ids).size !== ids.length) return 'Same card twice';
    const pool = open(s, s.turn), cards = ids.map(id => pool.find(c => c.id === id));
    if (cards.some(c => !c)) return 'That card is not available';
    const r = cards[0].r;
    if (cards.some(c => c.r !== r)) return 'Cards must match';
    if (s.flip && !ids.includes(s.flip.id)) return 'Play the flipped card';
    if (cards.length > maxOf(s, r)) return 'No more than four of a kind on the pile';
    if (s.strict && higher(s, r)) {
      if (!s.flip) return 'Too high for the pile';
      if (cards.length > 1) return 'Only the flipped card';
    }
    return '';
  }
  const pass = s => { s.turn = (s.turn + 1) % s.n; };

  function play(s, ids) {
    const err = check(s, ids);
    if (err) throw Error(err);
    const who = s.turn, p = s.players[who], pool = open(s, who);
    const cards = ids.map(id => pool.find(c => c.id === id)), r = cards[0].r;
    const up = higher(s, r), took = up ? s.pile.length : 0;
    p.hand = p.hand.filter(c => !ids.includes(c.id));
    p.up = p.up.map(c => c && ids.includes(c.id) ? null : c);
    s.flip = null; s.phase = 'play';
    if (up) { p.hand.push(...s.pile); s.pile = []; }
    if (up && s.strict) {
      p.hand.push(...cards); pass(s);
      return s.last = {type: 'take', who, took: took + 1, r};
    }
    s.pile.push(...cards);
    const swoop = special(r) || run(s) === 4, cleared = swoop ? s.pile.length : 0;
    if (swoop) { s.out.push(...s.pile); s.pile = []; }
    s.last = {type: 'play', who, r, k: cards.length, took, swoop, cleared, cards};
    if (count(s, who) === 0) endRound(s, who);
    else if (!swoop) pass(s);
    return s.last;
  }
  function flip(s, slot) {
    if (!canFlip(s, slot)) throw Error('That mystery card is not available');
    const p = s.players[s.turn];
    s.flip = p.down[slot]; p.down[slot] = null; s.phase = 'flip';
    return s.last = {type: 'flip', who: s.turn, r: s.flip.r};
  }
  // House rule only: pick up the pile and lose the turn.
  function take(s) {
    if (!s.strict || s.phase !== 'play' || !s.pile.length) throw Error('You cannot take the pile now');
    const who = s.turn, took = s.pile.length;
    s.players[who].hand.push(...s.pile); s.pile = []; pass(s);
    return s.last = {type: 'take', who, took};
  }
  function endRound(s, winner) {
    s.winner = winner;
    s.gained = s.players.map(p => [...p.hand, ...p.up, ...p.down].filter(Boolean).reduce((t, c) => t + points(c.r), 0));
    s.scores = s.scores.map((x, i) => x + s.gained[i]);
    s.phase = s.scores.some(x => x >= s.target) ? 'gameEnd' : 'roundEnd';
  }

  // Every matching card that fits, table cards first.
  function matching(s, r) {
    return open(s, s.turn).filter(c => c.r === r).slice(0, s.strict && higher(s, r) ? 1 : maxOf(s, r)).map(c => c.id);
  }
  // Computer player. Uses only its open cards, the pile and card counts.
  function choose(s) {
    if (s.phase === 'flip') return {do: 'play', ids: matching(s, s.flip.r)};
    const me = s.turn, p = s.players[me], pool = open(s, me), size = s.pile.length;
    const rush = Math.min(...s.players.map((_, i) => i === me ? 99 : count(s, i))) <= 3;
    const opts = [];
    for (const r of new Set(pool.map(c => c.r))) {
      let ids = matching(s, r);
      const onTable = id => p.up.some(c => c && c.id === id) ? 3 : 0;
      if (special(r)) {
        if (!rush) ids = ids.slice(0, 1);
        opts.push([8 + size * 1.5 + onTable(ids[0]) + (rush ? 30 : 0), {do: 'play', ids}]);
        continue;
      }
      const over = higher(s, r);
      if (over && s.strict) continue;
      const same = size && top(s).r === r ? run(s) : 0;
      const sw = ids.length + same === 4;
      opts.push([(over ? 4 - size * 2.5 : 10) + VAL[r] + ids.length * 4 + ids.reduce((t, i) => t + onTable(i), 0) + (sw ? 30 : 0), {do: 'play', ids}]);
    }
    const slot = [0, 1, 2, 3].find(i => canFlip(s, i));
    if (slot !== undefined) opts.push([size ? 14 - size * 3 : 32, {do: 'flip', slot}]);
    if (s.strict && size) opts.push([-99, {do: 'take'}]);
    // Very long rounds: vary the choices so computers cannot repeat a loop forever.
    // Worked out from the move number, so every device picks the same move.
    if (s.moves > 150) opts.forEach((o, i) => {
      const h = Math.abs(Math.sin((s.moves * 31 + i * 17 + s.turn) * 12.9898) * 43758.5453) % 1;
      o[0] += h * Math.min(40, (s.moves - 150) / 8);
    });
    return opts.sort((a, b) => b[0] - a[0])[0][1];
  }
  const act = (s, a) => (s.moves++, a).do === 'play' ? play(s, a.ids) : a.do === 'flip' ? flip(s, a.slot) : take(s);

  const RANK = new Set([...RANKS, 'JK']);
  // The last-move record is shown on screen, so it must hold only known ranks and small numbers.
  function validLast(l, n) {
    const int = (x, a, b) => Number.isInteger(x) && x >= a && x <= b;
    if (l === null) return true;
    if (!l || !int(l.who, 0, n - 1)) return false;
    if (l.type === 'flip') return RANK.has(l.r);
    if (l.type === 'take') return int(l.took, 1, 250) && (l.r === undefined || RANK.has(l.r));
    return l.type === 'play' && RANK.has(l.r) && int(l.k, 1, 4) && int(l.took, 0, 250) && typeof l.swoop === 'boolean';
  }
  // Checks a game that came from storage or another device before it is used.
  function valid(s) {
    try {
      const int = (x, a, b) => Number.isInteger(x) && x >= a && x <= b;
      if (s.v !== 1 || !int(s.n, 3, 8) || !int(s.turn, 0, s.n - 1) || !int(s.starter, 0, s.n - 1) || !int(s.round, 1, 9999) || !int(s.moves, 0, 1e6)) return false;
      if (!int(s.target, 1, 1e5) || typeof s.strict !== 'boolean' || !['play', 'flip', 'roundEnd', 'gameEnd'].includes(s.phase)) return false;
      if ((s.phase === 'flip') !== !!s.flip || s.players.length !== s.n || s.scores.length !== s.n || !s.scores.every(x => int(x, 0, 1e6))) return false;
      if (/End$/.test(s.phase) && !(int(s.winner, 0, s.n - 1) && s.gained.length === s.n && s.gained.every(x => int(x, 0, 1e5)))) return false;
      if (!validLast(s.last, s.n)) return false;
      if (s.players.some(p => p.up.length !== 4 || p.down.length !== 4)) return false;
      const all = [...s.unused, ...s.pile, ...s.out, ...(s.flip ? [s.flip] : []), ...s.players.flatMap(p => [...p.hand, ...[...p.up, ...p.down].filter(Boolean)])];
      const want = deck(s.n);
      return all.length === want.length && new Set(all.map(c => c.id)).size === want.length && all.every(c => want[c.id] && want[c.id].r === c.r && want[c.id].s === c.s);
    } catch { return false; }
  }

  return {valid, validLast, RANK, VAL, special, points, deck, newGame, nextRound, top, run, open, count, higher, maxOf, canFlip, check, play, flip, take, matching, choose, act};
})();
if (typeof module !== 'undefined') module.exports = Swoop;
