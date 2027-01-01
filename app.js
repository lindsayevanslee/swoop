'use strict';
{
const $ = id => document.getElementById(id), S = Swoop;
const esc = t => String(t).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const store = {get(k) { try { return JSON.parse(localStorage.getItem('swoop.' + k)); } catch { return null; } }, set(k, v) { try { v === null ? localStorage.removeItem('swoop.' + k) : localStorage.setItem('swoop.' + k, JSON.stringify(v)); } catch {} }};
const clean = t => String(t || '').replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e]/g, '').trim().slice(0, 14);
const rid = (n, abc) => [...crypto.getRandomValues(new Uint8Array(n))].map(x => abc[x % abc.length]).join('');
const NAME = {1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six', 7: 'seven', 8: 'eight', 9: 'nine', 10: 'ten', 11: 'eleven', 12: 'twelve', SW: 'Swoop card'};
const many = (k, r) => k === 1 ? (/^(8|11)$/.test(r) ? 'an ' : 'a ') + NAME[r] : k + ' ' + NAME[r] + (r === '6' ? 'es' : 's');
// One colour per number, so matches are easy to spot.
const INK = {1: '#c8281e', 2: '#1565b3', 3: '#8a3fa0', 4: '#0b7a70', 5: '#b34700', 6: '#33408f', 7: '#b0215f', 8: '#4c6b12', 9: '#7a4a1e', 10: '#14282b', 11: '#8c1d18', 12: '#0a4f8f'};
const ink = r => S.special(r) ? '' : `color:${INK[r]};`;
const digits = r => r === '6' || r === '9' ? `<u>${r}</u>` : r;
const cardsN = n => n + (n === 1 ? ' card' : ' cards');
// The characters players can pick: name, feathers, face, beak, and anything extra drawn on top.
const BIRDS = [
  ['Kingfisher', '#1674c4', '#ff8142', '#14282b'], ['Puffin', '#22292e', '#ffffff', '#ff6a2b'],
  ['Owl', '#8a5a34', '#f3dcb4', '#e8a13a', '<path fill="#8a5a34" d="M9 20L8 3l13 7zM51 20l1-17-13 7z"/>'], ['Heron', '#8fa3b3', '#eef4f7', '#f2b632', '<path fill="none" stroke="#14282b" stroke-width="2.6" stroke-linecap="round" d="M37 11q11-5 17 2M36 14q9-1 14 5"/>'],
  ['Cardinal', '#c8281e', '#3a1512', '#f7a035', '<path fill="#c8281e" d="M19 13Q23 1 35-3q0 9 6 15z"/>'], ['Flamingo', '#f29ab0', '#ffd9e2', '#22292e'],
  ['Canary', '#f4c92e', '#fff3b8', '#d9581e'], ['Starling', '#6b4aa0', '#d9c9f2', '#ffc04a', '<g fill="#e9d5f7"><circle cx="18" cy="15" r="1.3"/><circle cx="25" cy="12" r="1.3"/><circle cx="35" cy="12" r="1.3"/><circle cx="42" cy="15" r="1.3"/><circle cx="30" cy="17" r="1.3"/></g>'],
  ['Parrot', '#3f9b3a', '#f6e27a', '#33363a', '<path fill="#d3301f" d="M15 15Q30-2 45 15q-15-6-30 0z"/>'], ['Robin', '#7b5a3c', '#e8452c', '#e8a13a'],
  ['Toucan', '#1b1f22', '#ffd23f', '#ff7a1a', '<path fill="#ff7a1a" d="M20 33q10-5 20 0-1 15-10 19-9-4-10-19z"/><path fill="#14282b" d="M25 46q5 3 10 0-2 5-5 6-3-1-5-6z"/><path fill="none" stroke="#c9540a" stroke-width="1.5" d="M21 39q9 3 18 0"/>'],
  ['Peacock', '#0f8f8a', '#c6f2e7', '#f2b632', '<path fill="none" stroke="#0f8f8a" stroke-width="1.8" d="M30 8V0M26 8l-7-6M34 8l7-6"/><g fill="#33408f" stroke="#f2b632" stroke-width="1.4"><circle cx="30" cy="0" r="2.6"/><circle cx="19" cy="1.5" r="2.6"/><circle cx="41" cy="1.5" r="2.6"/></g>']
];
const face = c => { const [, a, b, k, extra = ''] = BIRDS[c] || BIRDS[0]; return `<svg viewBox="0 -4 60 58" aria-hidden="true"><path fill="${a}" d="M8 54Q2 8 30 6t22 48z"/><path fill="${a}" d="M24 10Q22 0 32 0q-2 6 4 10z"/><path fill="${b}" d="M14 34q0-16 16-10 16-6 16 10-2 14-16 14T14 34z"/><path fill="${k}" d="M23 33h14L30 45z"/>${extra}<circle cx="21" cy="28" r="5" fill="#fff"/><circle cx="39" cy="28" r="5" fill="#fff"/><circle cx="22" cy="28" r="2.8" fill="#14282b"/><circle cx="38" cy="28" r="2.8" fill="#14282b"/></svg>`; };
const seatFace = i => face(G.seats[i].c);
const withChars = seats => { const cs = SwoopNet.chars(seats.map(x => x.c)); return seats.map((x, i) => ({...x, c: cs[i]})); };
// The grid to pick from. Only redrawn when something changed, so a tap is never lost.
function picker(el, mine, taken) {
  const html = BIRDS.map(([name], c) => `<button type="button" data-char="${c}" aria-label="${name}${taken.includes(c) ? ', taken' : ''}" aria-pressed="${c === mine}"${taken.includes(c) ? ' disabled' : ''}>${face(c)}<span>${name}</span></button>`).join('');
  if (el.dataset.now === html) return; const f = el.contains(document.activeElement) && document.activeElement.dataset.char; el.dataset.now = html; el.innerHTML = html; if (f) el.querySelector(`[data-char="${f}"]`)?.focus({preventScroll: true});
}
const myChar = () => { const c = store.get('char'); return Number.isInteger(c) ? c : undefined; };

// G: the game on screen. seats: [{name, bot, id}], in the engine's player order.
let G = null, sel = [], slot = null, unlocked = null, seen = 0, timer = 0, err = '';
let cid = store.get('cid'); if (!/^[a-z0-9]{16}$/.test(cid)) store.set('cid', cid = rid(16, 'abcdefghijklmnopqrstuvwxyz012345'));
const humans = () => G.seats.map((x, i) => i).filter(i => !G.seats[i].bot);
const live = () => G.s.phase === 'play' || G.s.phase === 'flip';
function view() {
  if (G.code) return G.me;
  const h = humans(); if (h.length === 1) return h[0];
  if (!G.seats[G.s.turn].bot) seen = G.s.turn;
  return h.includes(seen) ? seen : h[0];
}
const shown = () => !!G.code || humans().length === 1 || unlocked === G.s.turn;
const mine = () => live() && G.sent !== G.rev && G.s.turn === view() && shown();
function show(id) { for (const x of ['setup', 'lobby', 'game']) $(x).hidden = x !== id; document.body.classList.toggle('playing', id === 'game'); }

// ---------- drawing ----------
const cls = c => 'c' + (S.special(c.r) ? ' sp' : '');
const BIRD = '<svg viewBox="-20 -180 200 190" aria-hidden="true"><use href="#king"/></svg>';
const inner = c => S.special(c.r) ? '<svg viewBox="-20 -180 200 190" aria-hidden="true"><use href="#king"/></svg><small>Swoop</small>' : digits(c.r) + `<svg class="bird" aria-hidden="true"><use href="#b${c.r}"/></svg>`;
const btn = (c, on) => `<button class="${cls(c)}${sel.includes(c.id) ? ' sel' : ''}${on && !sel.includes(c.id) && S.check(G.s, G.s.flip ? [...new Set([G.s.flip.id, c.id])] : [c.id]) ? ' dim' : ''}" style="${ink(c.r)}" data-id="${c.id}" aria-label="${NAME[c.r]}" aria-pressed="${sel.includes(c.id)}"${on ? '' : ' disabled'}>${inner(c)}</button>`;
// Small pictures used in place of words. Each carries a spoken label for screen readers.
const who = (i, name = esc(G.seats[i].name)) => `<span class="who">${seatFace(i)}${name}</span>`;
const pics = (k, r) => `<span class="pics${k > 5 ? ' lots' : ''}" role="img" aria-label="${many(k, r)}">${`<i class="mc${S.special(r) ? ' sw' : ''}" style="${ink(r)}">${S.special(r) ? BIRD : digits(r) + `<svg class="bird"><use href="#b${r}"/></svg>`}</i>`.repeat(k)}</span>`;
const backs = n => n ? `<div class="backs" role="img" aria-label="${cardsN(n)} in hand" title="${cardsN(n)} in hand">${'<i></i>'.repeat(n)}</div>` : '<div class="backs none">No hand left</div>'; // rows of 11, so a freshly dealt hand is one full row
function describe(e) {
  if (!e) return '';
  const w = who(e.who, e.who === view() && shown() ? 'You' : undefined);
  if (e.type === 'flip') return `${w} flipped a mystery card: ${pics(1, e.r)}`;
  if (e.type === 'take') return `${w} showed ${pics(1, e.r)} and took ${cardsN(e.took)}`;
  return `${w} ${e.took ? `took ${cardsN(e.took)}, then ` : ''}played ${pics(e.k, e.r)}${e.swoop && !S.special(e.r) ? ' and swooped' : ''}`;
}
function render() {
  const s = G.s, v = view(), p = s.players[v], on = mine(), focus = document.activeElement?.dataset?.id;
  const order = G.seats.map((_, i) => (v + i) % s.n).slice(1);
  $('opps').innerHTML = order.map(i => {
    const q = s.players[i];
    return `<div class="opp${live() && s.turn === i ? ' on' : ''}" data-seat="${i}">${seatFace(i)}<b>${esc(G.seats[i].name)}</b>${backs(q.hand.length)}<div class="mini">${q.up.map((c, k) => c ? `<i class="${S.special(c.r) ? 'sw' : ''}${q.down[k] ? ' on' : ''}" style="${ink(c.r)}" title="${NAME[c.r]}">${S.special(c.r) ? BIRD : digits(c.r)}</i>` : q.down[k] ? '<i class="bk"></i>' : '<i class="no"></i>').join('')}</div></div>`;
  }).join('');
  shownPile = s.pile.slice(); // drawn at the end, once fit() has settled the size of the pond
  const k = s.pile.length ? S.run(s) : 0;
  $('cnt').textContent = s.pile.length ? cardsN(s.pile.length) + (k > 1 ? `, ${k} of a kind` : '') : 'Empty: play anything';
  const t = G.seats[s.turn];
  if (G.note) { $('cnt').textContent = G.note; }
  $('say').innerHTML = [describe(s.last) && `<span class="ev">${describe(s.last)}</span>`, live() && s.phase === 'play' ? (on ? s.strict && s.phase === 'play' && S.stuck(s) ? '<b>Nothing low enough. Pick a card to show, then take the pile' + ([0, 1, 2, 3].some(i => S.canFlip(s, i)) ? ', or try a mystery card' : '') + '.</b>' : '<b>Your turn.</b>' : `<b>${who(s.turn, esc(t.name) + '’s')} turn</b>`) : ''].join(' ');
  const table = `<div class="set">${p.up.map((c, i) => `<div class="slot">${p.down[i] ? c ? '<span class="c bk under"></span>' : `<button class="c bk under${slot === i ? ' sel' : ''}" data-slot="${i}" aria-label="Mystery card" ${on && S.canFlip(s, i) ? '' : 'disabled'}></button>` : '<span class="c no under"></span>'}${c ? btn(c, on) : ''}</div>`).join('')}</div>`;
  let hand;
  if (shown()) {
    const g = {}; for (const c of p.hand) (g[c.r] ??= []).push(c);
    const ord = r => S.special(r) ? 99 : S.VAL[r];
    hand = `<div class="hand">${Object.keys(g).sort((a, b) => ord(a) - ord(b)).map(r => `<div class="g">${g[r].map(c => btn(c, on)).join('')}</div>`).join('')}</div>`;
  } else if (live() && !t.bot) hand = `<div class="cover"><div class="big">Pass to ${esc(t.name)}</div><button class="go" id="reveal">I’m ${esc(t.name)}, show my cards</button></div>`;
  else hand = `<div class="cover">${backs(p.hand.length)}Hand hidden</div>`;
  $('mine').innerHTML = `<h2>${G.code ? `<button class="chatb" aria-label="Send a message">${seatFace(v)}${BUBBLE}</button>` : seatFace(v)}<span>${esc(G.seats[v].name)}</span></h2>${table}${hand}`;
  drawAct(on);
  fit();
  if (focus) document.querySelector(`#mine [data-id="${Number(focus)}"]`)?.focus({preventScroll: true});
}
// Makes the table fill exactly one screen, whatever the device. Tries the roomiest layout first, then more compact ones
// (level: how small the other players are drawn; step: how much matching cards overlap), and uses the biggest cards that fit.
function fit() {
  const g = $('game'), W = innerWidth, H = innerHeight; if (g.hidden) return;
  const wide = W > H * 1.1 && W >= 560, max = wide ? Math.min(1.8, Math.max(1, Math.min(H / 400, W / 720))) : Math.min(1.7, Math.max(1, Math.min(H / 760, W / 400) * 1.15));
  const set = (level, step, z) => { g.className = (wide ? 'wide ' : '') + (level === 3 ? 'l2 l3' : 'l' + level); g.style.setProperty('--pm', Math.round(Math.max([84, 78, 74, wide ? 46 : 60][level], H * [.22, .2, .17, .13][level])) + 'px'); g.style.setProperty('--step', step); g.style.setProperty('--z', z); };
  const over = e => e.scrollHeight > e.clientHeight + 1, ok = z => !over(g) && (z && wide || !over($('lcol'))) && !over($('rcol')) && ![...g.querySelectorAll('.set,.hand,#opps,.opp')].some(e => e.scrollWidth > e.clientWidth + 1);
  let pick = null;
  for (const c of [[0, 28], [1, 28], [1, 19], [2, 19], [2, 11], [3, 11]]) { set(...c, .85); if (ok()) { pick = c; break; } }
  let lo = pick ? 17 : 8, hi = Math.floor(max * 20); const [l, st] = pick || [3, 11]; // sizes go in steps of 1/20, so cards do not twitch
  while (lo < hi) { const m = Math.ceil((lo + hi) / 2); set(l, st, m / 20); if (ok(true)) lo = m; else hi = m - 1; }
  set(l, st, lo / 20);
  if (!ok(true)) g.classList.add('tight');
  drawPile(G.s.pile, G.s.flip); placeTalk();
  // an enormous hand on a tiny screen: only the hand scrolls
}
addEventListener('resize', () => { if (G) fit(); }); document.fonts?.ready.then(() => { if (G) fit(); });
// Every card in the pile is on show. While they fit, they fan out at full size. After that the older ones line up in rows,
// oldest first, shrunk only as much as needed to keep every number readable, with the top card still large beside them.
let shownPile = [];
const WOODPECKER = `<svg class="wp" viewBox="88 34 132 100" aria-hidden="true">${$('phead').innerHTML}</svg>`; // the head from the big animation
function drawPile(pile, flip) {
  const box = $('pond').getBoundingClientRect(), H = box.height, W = box.width, n = pile.length, out = [];
  const w = W - Math.min(W, H) * .34, top = H * .06, h = Math.min(H * .7, 170, w * .62), cw = h * .7, extra = flip ? cw + 14 : 0;
  const put = (c, x, y, hh, k = '') => out.push(`<div class="${cls(c)} pc ${k}" style="${ink(c.r)}--h:${hh.toFixed(1)}px;left:${x.toFixed(1)}px;top:${y.toFixed(1)}px${k.includes('old') ? ';--f:.38' : ''}">${inner(c)}</div>`);
  let x0 = (W - w) / 2, step = n > 1 ? Math.min(h * .42, (w - cw - extra) / (n - 1)) : 0;
  if (n < 2 || step >= h * .4) { // a simple fan
    const full = (n ? cw + step * (n - 1) : 0) + (flip ? cw + (n ? 14 : 0) : 0); x0 = (W - full) / 2;
    pile.forEach((c, i) => put(c, x0 + i * step, top, h)); if (flip) put(flip, x0 + full - cw, top, h, 'new');
  } else {
    const m = n - 1, room = w - cw - 8 - extra; let best = {hh: 0};
    for (let r = 1; r <= 8; r++) { const per = Math.ceil(m / r), hh = Math.min((h - 3 * (r - 1)) / r, h * .8, room / (.7 + .5 * (per - 1))); if (hh > best.hh) best = {r, per, hh}; }
    const {r, per, hh} = best, st = per > 1 ? Math.min(hh * .74, (room - hh * .7) / (per - 1)) : 0, short = m - per * (r - 1), y0 = top + (h - r * hh - 3 * (r - 1)) / 2;
    x0 = (W - (hh * .7 + st * (per - 1) + 8 + cw + extra)) / 2;
    pile.slice(0, m).forEach((c, i) => { const q = i < short ? [0, i + per - short] : [1 + Math.floor((i - short) / per), (i - short) % per]; put(c, x0 + q[1] * st, y0 + q[0] * (hh + 3), hh, hh < 26 ? 'old tiny' : 'old'); });
    const bx = x0 + hh * .7 + st * (per - 1) + 8; put(pile[m], bx, top, h); if (flip) put(flip, bx + cw + 14, top, h, 'new');
  }
  $('pile').innerHTML = out.join('');
}
function drawAct(on) {
  const s = G.s, a = $('act'); a.hidden = !shown();
  if (!live()) { a.innerHTML = '<button class="go" id="seeScores">See scores</button>'; return; }
  if (s.phase === 'flip') { a.innerHTML = '<button disabled>Playing the mystery card…</button>'; return; }
  if (!on) {
    const t = G.seats[s.turn], name = esc(t.name);
    a.innerHTML = s.turn === view() ? '<button disabled>Sending…</button>' : !G.code || t.bot ? `<button disabled>Waiting for ${name}</button>`
      : Date.now() - poked < 5000 ? `<button disabled>Pecked ${name}! ${WOODPECKER}</button>` : `<button id="poke">Waiting for ${name}. <u>Peck them</u> ${WOODPECKER}</button>`;
    return;
  }
  let text = 'Choose your cards', ok = false;
  if (slot !== null) { text = 'Flip and play mystery card'; ok = true; }
  else if (sel.length) {
    const why = S.check(s, sel); ok = !why;
    if (ok) {
      const r = S.open(s, s.turn).find(c => c.id === sel[0]).r, h = S.higher(s, r);
      const sw = S.special(r) || sel.length + (!h && s.pile.length && S.top(s).r === r ? S.run(s) : 0) >= 4;
      text = h && s.strict ? `Show ${many(1, r)}, take ${cardsN(s.pile.length)}` : (h ? `Take ${cardsN(s.pile.length)}, ${sw ? 'swoop with' : 'play'} ` : sw ? 'Swoop with ' : 'Play ') + many(sel.length, r);
      if (S.special(r)) text = 'Play the Swoop card';
    } else text = why;
  }
  a.innerHTML = `<button class="go" id="play"${ok ? '' : ' disabled'}>${text}</button>`;
}
// The kingfisher dives in, takes the whole pile in its beak and carries it off. Called just before the emptied table is drawn.
function swoopFx(cards) {
  const fx = $('fx'), pond = $('pond').getBoundingClientRect(); drawPile(cards);
  fx.innerHTML = `<div class="loot"></div><div class="big" style="left:${pond.left}px;top:${pond.top}px;width:${pond.width}px;height:${pond.height}px">SWOOP!</div>`;
  const word = fx.lastChild, loot = fx.firstChild; setTimeout(() => { if (fx.lastChild === word) fx.innerHTML = ''; }, 1750);
  if (matchMedia('(prefers-reduced-motion:reduce)').matches || !loot.animate) return;
  const list = [...$('pile').children].map(e => { const r = e.getBoundingClientRect(), k = e.cloneNode(true); k.style.left = r.left + 'px'; k.style.top = r.top + 'px'; loot.append(k); return [k, r]; });
  const hold = Math.min(pond.height * .6, 110), X = pond.left + pond.width / 2, Y = pond.top + pond.height * .16, T = 1300, B = Math.min(230, Math.max(130, innerWidth * .4)); // X, Y: where the beak closes
  const bird = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); bird.setAttribute('class', 'flyer'); bird.setAttribute('viewBox', '-20 -180 200 190'); bird.innerHTML = $('king').innerHTML;
  Object.assign(bird.style, {width: B + 'px', height: B * .95 + 'px', left: X - B * .02 + 'px', top: Y + 6 - B * .91 + 'px', transformOrigin: '2% 95.8%'}); loot.style.transformOrigin = `${X}px ${Y}px`; fx.insertBefore(bird, word);
  const away = `translate(${-X - B * 1.3}px, ${-Y - B * .5}px) rotate(10deg)`, still = 'translate(0px, 0px) rotate(0deg)', lift = 'cubic-bezier(.45,0,.8,.55)', opt = {duration: T, fill: 'both'};
  bird.animate([{transform: `translate(${innerWidth - X + B * .3}px, ${-Y - B * .4}px) rotate(-14deg)`, easing: 'cubic-bezier(.3,.1,.4,1)'}, {offset: .38, transform: still}, {offset: .46, transform: still, easing: lift}, {transform: away}], opt);
  loot.animate([{transform: still}, {offset: .46, transform: still, easing: lift}, {transform: away}], opt);
  [...bird.querySelectorAll('path')].slice(0, 2).forEach((wing, i) => { wing.style.transformOrigin = i ? '62px -72px' : '70px -74px'; wing.animate([{transform: 'scaleY(1)'}, {transform: 'scaleY(-.3)'}], {duration: 130, iterations: 12, direction: 'alternate', easing: 'ease-in-out'}); });
  const spread = Math.min(56, list.length * 7);
  list.forEach(([e, r], i) => { // gathered into a fan hanging from the beak, then swinging behind
    const a = list.length > 1 ? (i / (list.length - 1) - .5) * -spread : 0, at = `translate(${X - r.left - r.width / 2}px, ${Y - r.top}px)`, z = `scale(${hold / r.height})`;
    e.animate([{transform: 'none'}, {offset: .3, transform: 'none', easing: 'ease-in'}, {offset: .45, transform: `${at} rotate(${a}deg) ${z}`, easing: 'ease-out'}, {offset: .7, transform: `${at} rotate(${a - 26}deg) ${z}`}, {transform: `${at} rotate(${a - 14}deg) ${z}`}], opt);
  });
}
// ---------- ready-made messages ----------
const QUIPS = ['Y’all be swoopin’', 'SWOOP!', 'SWOOP there it is!', 'Quit cheating', 'Nooooo!', 'Good game!', '\u{1FAEA}', '🙄', '👀', '😂', '😭', '🎉', 'I love this game', 'I hate this game']; // add new ones at the end: devices send the position, so moving them would mix up older versions
const isEmoji = q => q > 5 && q < 12;
// The distorted face is new; phones without it would show an empty box, so they get a drawing of it instead.
// Real emoji are drawn in colour and missing ones as a plain box, so draw it in black and look for any colour.
const hasNewFace = (() => { try { const c = document.createElement('canvas'); c.width = c.height = 40; const x = c.getContext('2d', {willReadFrequently: true}); x.font = '30px sans-serif'; x.fillText('\u{1FAEA}', 2, 32); const d = x.getImageData(0, 0, 40, 40).data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200 && Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) > 60) return true; } catch {} return false; })();
const FACE = '<svg class="emo" viewBox="0 0 40 40" role="img" aria-label="distorted face"><path fill="#ffcc3d" d="M6 18Q4 4 20 5t16 13q3 8-4 14-9 8-20 2Q7 30 6 18z"/><ellipse cx="13" cy="16" rx="7.5" ry="8.5" fill="#fff" stroke="#8a5a00" stroke-width="1.2"/><ellipse cx="28" cy="18" rx="5" ry="6" fill="#fff" stroke="#8a5a00" stroke-width="1.2"/><circle cx="14" cy="17" r="2.4" fill="#3a2500"/><circle cx="27.5" cy="19" r="2" fill="#3a2500"/><path fill="none" stroke="#7a4b00" stroke-width="2.2" stroke-linecap="round" d="M13 30q4-4 7-1t8-2"/></svg>';
const quip = q => q === 6 && !hasNewFace ? FACE : QUIPS[q];
const TALK = 4500; let talking = {}, saidAt = 0;
function hear(from, q) { // someone said something: their character jiggles and a speech bubble shows for a few seconds
  if (!G || !G.seats[from] || !QUIPS[q]) return;
  const at = Date.now(); talking[from] = {q, at}; SwoopSound.play('chat', 0, G.seats[from].c); placeTalk();
  setTimeout(() => { if (talking[from]?.at === at) { delete talking[from]; if (G) placeTalk(); } }, TALK);
}
function say(q) {
  $('quips').hidden = true; if (!G?.code || Date.now() - saidAt < 1500) return; saidAt = Date.now();
  if (G.host) link.room.tell(0, q); else link.say(q); hear(view(), q);
}
// Puts each bubble beside its character. Runs after every redraw, because the table is rebuilt whenever someone moves.
function placeTalk() {
  const box = $('talk'), up = $('scores').open ? $('scores') : document.body, v = view(); for (const e of [box, $('quips')]) if (e.parentNode !== up) up.append(e); // an open score screen covers everything else
  for (const e of [...box.children]) if (talking[e.dataset.from]?.at !== Number(e.dataset.at)) e.remove();
  document.querySelectorAll('.jig').forEach(e => { e.classList.remove('jig'); e.style.animationDelay = ''; });
  for (const [from, {q, at}] of Object.entries(talking)) {
    const i = Number(from), home = $('scores').open ? document.querySelector(`#sb [data-seat="${i}"]`) : i === v ? document.querySelector('#mine h2') : document.querySelector(`.opp[data-seat="${i}"]`), bird = home?.querySelector('svg'); if (!bird) continue;
    bird.classList.add('jig'); bird.style.animationDelay = at - Date.now() + 'ms';
    let b = box.querySelector(`[data-from="${i}"]`);
    if (!b) { b = document.createElement('div'); b.className = 'bub' + (isEmoji(q) ? ' em' : ''); b.dataset.from = i; b.dataset.at = at; b.innerHTML = `<span class="sr">${esc(G.seats[i].name)} says </span>${quip(q)}`; box.append(b); }
    const r = bird.getBoundingClientRect(), nm = home.matches('.opp') ? home.querySelector('b').getBoundingClientRect().bottom : 0, foot = Math.max(r.bottom, nm), w = b.offsetWidth, h = b.offsetHeight, below = foot + h + 14 < innerHeight && r.top < innerHeight / 2, x = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2));
    b.style.left = x + 'px'; b.style.top = (below ? foot + 9 : Math.max(8, r.top - h - 9)) + 'px'; b.classList.toggle('up', below); b.style.setProperty('--tail', Math.max(14, Math.min(w - 14, r.left + r.width / 2 - x)) + 'px');
  }
}
function openQuips(from) {
  const q = $('quips'); placeTalk(); q.hidden = !q.hidden; if (q.hidden) return;
  const r = from.getBoundingClientRect(), h = q.offsetHeight, w = q.offsetWidth;
  q.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w)) + 'px'; q.style.top = Math.max(8, Math.min(innerHeight - h - 8, r.top > h + 16 ? r.top - h - 8 : r.bottom + 8)) + 'px';
}
$('quips').innerHTML = QUIPS.map((_, q) => q).sort((x, y) => isEmoji(x) - isEmoji(y) || x - y).map(q => `<button data-q="${q}" class="${isEmoji(q) ? 'em' : ''}">${quip(q)}</button>`).join('');
document.addEventListener('click', e => {
  const q = e.target.closest('[data-q]'), c = e.target.closest('.chatb');
  if (q) say(Number(q.dataset.q)); else if (c) openQuips(c); else if (!e.target.closest('#quips')) $('quips').hidden = true;
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('quips').hidden) { $('quips').hidden = true; e.preventDefault(); } });
$('scores').addEventListener('close', () => { $('quips').hidden = true; if (G) placeTalk(); else { document.body.append($('talk'), $('quips')); } });
const BUBBLE = '<svg class="ci" viewBox="0 0 24 22" aria-hidden="true"><path fill="#fff5e2" stroke="#07474f" stroke-width="1.6" d="M4 2h16q3 0 3 3v8q0 3-3 3h-8l-6 5v-5H4q-3 0-3-3V5q0-3 3-3z"/><g fill="#07474f"><circle cx="7.5" cy="9" r="1.6"/><circle cx="12" cy="9" r="1.6"/><circle cx="16.5" cy="9" r="1.6"/></g></svg>';

// ---------- poking a slow player ----------
let poked = 0, waitingPoke = null; const TITLE = document.title;
function sendPoke() {
  if (!G?.code || Date.now() - poked < 5000) return;
  poked = Date.now(); SwoopSound.play('knock');
  if (G.host) hostEvents.poke(0); else link.poke();
  render(); setTimeout(() => { if (G) render(); }, 5050);
}
function gotPoke(from) {
  if (!G || G.s.turn !== view()) return;
  SwoopSound.play('peck', 0.35, 0, true); try { navigator.vibrate?.([60, 50, 60, 50, 60, 200, 60, 50, 60]); } catch {}
  if (document.visibilityState !== 'visible') { waitingPoke = from; document.title = 'Your turn! ' + TITLE; return; } // show it when they come back
  $('pecker').hidden = true; void $('pecker').offsetWidth; // restart the animation
  $('ptext').textContent = (G.seats[from]?.name || 'Someone') + ' says hurry up!'; $('pecker').hidden = false;
  clearTimeout(gotPoke.t); gotPoke.t = setTimeout(() => { $('pecker').hidden = true; }, 3400);
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') return; document.title = TITLE; if (waitingPoke !== null) { const f = waitingPoke; waitingPoke = null; gotPoke(f); } });
function showScores() {
  const s = G.s, end = !live(), low = Math.min(...s.scores), over = s.phase === 'gameEnd';
  const champs = G.seats.filter((_, i) => s.scores[i] === low).map(x => x.name);
  $('sg').textContent = s.rounds ? `Round ${s.round} of ${s.rounds}` : s.target ? `Round ${s.round}, playing to ${s.target} ${s.target === 1 ? 'point' : 'points'}` : `Round ${s.round}`;
  $('sh').textContent = over ? champs.join(' and ') + (champs.length > 1 ? ' tie for the win' : ' wins the game') : end ? G.seats[s.winner].name + ' went out' : 'Scores';
  const chip = (c, my) => `<i class="${S.special(c.r) ? 'sw' : ''}${my ? ' my' : ''}" style="${ink(c.r)}" title="${NAME[c.r]}${my ? ', mystery card' : ''}">${S.special(c.r) ? BIRD : digits(c.r)}</i>`;
  const rank = c => S.special(c.r) ? 99 : S.VAL[c.r], left = i => { const q = s.players[i]; return [...[...q.hand, ...q.up.filter(Boolean)].sort((x, y) => rank(x) - rank(y)).map(c => chip(c)), ...q.down.filter(Boolean).map(c => chip(c, true))].join(''); };
  $('sb').innerHTML = '<div class="p"><b></b><span>Round</span><span>Total</span></div>' + G.seats.map((x, i) => [x, i]).sort((a, b) => s.scores[a[1]] - s.scores[b[1]]).map(([x, i]) => `<div class="p" data-seat="${i}"><b class="who">${seatFace(i)}${esc(x.name)}</b><span>${end ? '+' + s.gained[i] : '–'}</span><span><b>${s.scores[i]}</b></span>${end ? `<div class="left">${left(i) || 'No cards left'}</div>` : ''}</div>`).join('');
  $('skey').hidden = !end || !s.players.some(q => q.down.some(Boolean));
  const boss = !G.code || G.host;
  $('sbtn').innerHTML = (end ? boss ? `<button class="go" id="next">${over ? 'Play again' : 'Deal round ' + (s.round + 1)}</button>` : `<p>Waiting for ${esc(G.seats[0].name)} to deal.</p>` : '') + '<button data-close>Close</button>';
  $('schat').hidden = !G.code; if (!$('scores').open) $('scores').showModal(); placeTalk();
}

// ---------- playing ----------
function changed(old) {
  const s = G.s;
  sel = s.flip && mine() ? [s.flip.id] : []; slot = null;
  const l = s.last;
  if (l?.swoop && s.moves !== old) { // the pile as it was last seen, plus what was just played
    const all = [...shownPile, ...Array.from({length: l.k}, () => ({r: l.r}))]; swoopFx(l.took ? all.slice(-l.k) : all);
  }
  render();
  if (s.moves !== old || !s.moves) noises(s);
  schedule();
}
function noises(s) {
  const l = s.last, play = SwoopSound.play;
  if (!l) play('deal'); else if (l.type === 'flip') play('flip'); else if (l.type === 'take') play('take'); else if (l.swoop) { play('card', 0, 1); play('swoop', 0.28); } else play('card', 0, l.k);
  if (!live()) play('end', l?.swoop ? 1.2 : 0.4); else if (mine() && l && l.who !== s.turn) play('turn', 0.45);
}
function move(a) {
  if (G.code && !G.host) { G.sent = G.rev; link.act(G.rev, a); render(); return; } // the host checks and plays it
  const s = G.s, who = s.turn, old = s.moves;
  try { S.act(s, a); } catch (e) { $('say').textContent = e.message; return; }
  if (s.turn !== who || !live()) unlocked = null;
  G.rev++; save(); changed(old);
}
function schedule() {
  clearTimeout(timer);
  if (!live()) { timer = setTimeout(showScores, G.s.last?.swoop ? 1800 : 700); return; }
  if ($('scores').open) $('scores').close();
  const flipped = G.s.phase === 'flip'; // a flipped mystery card shows for a moment, then plays itself
  if (!G.seats[G.s.turn].bot && !flipped) return;
  if (G.code && !G.host) return; // the host's device moves the computers
  const wait = flipped ? 1500 : 1250, rev = G.rev;
  timer = setTimeout(function go() {
    if (!G || G.rev !== rev) return;
    if (!G.code && document.querySelector('dialog[open]')) { timer = setTimeout(go, 500); return; }
    move(S.choose(G.s));
  }, wait);
}
function save() { G.code ? push() : store.set('local', {seats: G.seats, s: G.s}); }
function startLocal(seats, s) {
  G = {seats, s, rev: 0, code: null}; unlocked = null; show('game'); scrollTo(0, 0); save(); changed(G.s.moves);
}
// How the game ends: points or rounds. Each keeps its own number, and both are remembered on this device.
const GOAL = {points: {start: 200, max: 99999, label: 'Points to reach'}, rounds: {start: 5, max: 999, label: 'Rounds to play'}};
const whole = (v, by) => { const x = Math.round(Number(v)); return String(v ?? '').trim() && x >= 1 ? Math.min(x, GOAL[by].max) : GOAL[by].start; };
const goal = (g => ({by: g?.by === 'rounds' ? 'rounds' : 'points', points: whole(g?.points, 'points'), rounds: whole(g?.rounds, 'rounds')}))(store.get('goal'));
function drawGoal() { $(goal.by === 'rounds' ? 'byRounds' : 'byPoints').checked = true; $('cl').textContent = GOAL[goal.by].label; $('count').max = GOAL[goal.by].max; $('count').value = goal[goal.by]; }
$('byPoints').onchange = $('byRounds').onchange = e => { goal.by = e.target.value; store.set('goal', goal); drawGoal(); };
$('count').oninput = () => { goal[goal.by] = whole($('count').value, goal.by); store.set('goal', goal); };
$('count').onchange = drawGoal; // tidies a blank or impossible number
$('count').onfocus = () => $('count').select();
drawGoal();
const options = () => ({target: goal.by === 'points' ? goal.points : 0, rounds: goal.by === 'rounds' ? goal.rounds : 0, strict: $('strict').value === '1'});
// Computers take the characters nobody picked, and are named after them.
const botSeats = (k, used) => { const left = BIRDS.map((_, c) => c).filter(c => !used.includes(c)).sort((x, y) => (x === 0) - (y === 0)); return left.slice(0, k).map(c => ({name: BIRDS[c][0], bot: true, id: '', c})); };

// ---------- online: the host's device runs the game; the others see only their own view ----------
// Computer players: just enough to start, unless the person has chosen a number themselves.
const chosen = {};
const bots = (id, lo, hi) => Math.min(hi, Math.max(lo, chosen[id] ?? lo));
for (const id of ['bots', 'lbots']) $(id).onchange = e => { chosen[id] = Number(e.target.value); };
let naming = 0, link = null, room = null, busy = false, lock = null;
const N = SwoopNet, CODE = N.CODE;
const awake = async () => { try { if (document.visibilityState === 'visible' && room) lock = await navigator.wakeLock?.request('screen'); } catch {} };
document.addEventListener('visibilitychange', () => { awake(); if (document.visibilityState === 'visible') link?.kick(); });
const note = m => { $('errO').textContent = $('errB').textContent = m; if (G) { G.note = m; render(); } };
function push() {
  store.set('host', {code: G.code, people: link.room.people(), seats: G.seats, s: G.s, rev: G.rev});
  link.room.deal(G);
}
function leave() {
  talking = {}; $('talk').innerHTML = ''; $('quips').hidden = true;
  delete chosen.lbots;
  link?.close(); link = null; room = null; G = null; clearTimeout(timer); store.set('online', null); store.set('host', null);
  lock?.release?.().catch(() => {}); history.replaceState(null, '', location.pathname);
  document.querySelectorAll('dialog[open]').forEach(d => d.close()); show('setup');
}
function enterLobby(r) {
  if (room?.names && r.names.length > room.names.length) SwoopSound.play('join');
  if ($('lobby').hidden) $('lname').value = clean(store.get('me'));
  room = r; history.replaceState(null, '', '#game-' + r.code); $('errO').textContent = $('errB').textContent = ''; show('lobby'); drawLobby(); awake(); }
function drawLobby() {
  if (!room || G) return;
  const boss = room.host, names = room.names;
  $('lcode').textContent = room.code;
  $('ltitle').textContent = boss ? 'Your game code' : room.joining ? 'Joining game' : 'You’re in game';
  picker($('lpick'), room.joining ? -1 : room.chars[room.me], room.joining ? [] : room.chars.filter((_, i) => i !== room.me)); $('lpickL').hidden = !!room.joining;
  $('lname').placeholder = 'Player ' + ((room.me || 0) + 1);
  $('lseats').innerHTML = names.map((x, i) => `<li>${face(room.chars[i])}<b>${esc(x)}</b>${i === room.me ? ' (you)' : ''}</li>`).join('');
  $('lbotsL').hidden = $('begin').hidden = $('invite').hidden = !boss;
  const lo = Math.max(0, 3 - names.length), hi = 8 - names.length;
  fill($('lbots'), lo, hi, bots('lbots', lo, hi));
  $('lhelp').textContent = boss ? 'Send the link, or have others open this page and type the code. Keep this page open: your device runs the game.' : room.joining ? 'Connecting to the host…' : 'The game starts when the host deals.';
}
function fill(el, lo, hi, v) { el.innerHTML = Array.from({length: hi - lo + 1}, (_, i) => `<option>${lo + i}</option>`).join(''); el.value = String(v); }
const hostEvents = {
  people(names, chars) { if (room) { room.chars = chars; if (!G && names.length > room.names.length) SwoopSound.play('join'); room.names = names; drawLobby(); } },
  say: (from, q) => hear(from, q),
  poke(from) { if (!G || !live() || G.seats[G.s.turn].bot || from === G.s.turn) return; if (G.s.turn === 0) gotPoke(from); else link.room.poke(G.s.turn, from); },
  act(seat, rev, a) { if (G && live() && rev === G.rev && seat === G.s.turn) move(a); else if (G) link.room.deal(G); },
  note
};
async function guard(f) {
  if (busy) return; busy = true; $('errO').textContent = 'Connecting…';
  try { await f(); } catch (e) { $('errO').textContent = e.message; } finally { busy = false; }
}
$('host').onclick = () => guard(async () => {
  const name = clean($('me').value); store.set('me', name);
  link = await N.host({people: [{name, key: '', c: myChar()}], on: hostEvents});
  enterLobby({code: link.code, host: true, me: 0, names: [name || 'Player 1'], chars: link.room.people().map(x => x.c), ...options()});
});
$('join').onclick = () => {
  const code = $('code').value.trim().toUpperCase(), name = clean($('me').value); store.set('me', name);
  if (!CODE.test(code)) { $('errO').textContent = 'Type the six-letter code.'; return; }
  enter(code, name);
};
function enter(code, name) {
  link?.close(); $('errO').textContent = 'Connecting…';
  link = N.join({code, key: cid, name, char: myChar(), on: {
    lobby(m) { store.set('online', code); const names = m.names.map((x, i) => clean(x) || 'Player ' + (i + 1)); if (G) return; enterLobby({code, host: false, me: m.me, names, chars: m.chars}); },
    game(m) {
      store.set('online', code);
      if (G && m.rev < G.rev) return;
      const first = !G, old = G ? G.s.moves : m.s.moves, same = G && G.rev === m.rev;
      const seats = withChars(m.seats.map(x => ({name: clean(x.name) || 'Player', bot: x.bot, c: x.c})));
      G = {seats, s: m.s, rev: m.rev, code, host: false, me: m.me}; room = {code}; awake();
      if (first) { history.replaceState(null, '', '#game-' + code); $('errO').textContent = ''; show('game'); scrollTo(0, 0); }
      if (same) render(); else changed(old);
    },
    note, poke: gotPoke, say: hear,
    stop(m) { leave(); $('errO').textContent = m; }
  }});
}
$('begin').onclick = () => {
  const names = link.room.people().map(x => x.name), k = Math.min(8 - names.length, Number($('lbots').value));
  if (names.length + k < 3) { $('errB').textContent = 'Swoop needs at least three players. Add a computer.'; return; }
  const cs = link.room.people().map(x => x.c), seats = [...names.map((name, i) => ({name, bot: false, c: cs[i]})), ...botSeats(k, cs)];
  link.room.started = true;
  G = {seats, s: S.newGame({n: seats.length, target: room.target, rounds: room.rounds, strict: room.strict}), rev: 1, code: room.code, host: true, me: 0};
  show('game'); scrollTo(0, 0); save(); changed(0);
};
$('invite').onclick = async () => {
  const url = location.origin + location.pathname + '#game-' + room.code;
  try { if (navigator.share) await navigator.share({title: 'Swoop', text: 'Join my Swoop game', url}); else { await navigator.clipboard.writeText(url); $('invite').textContent = 'Link copied'; setTimeout(() => { $('invite').textContent = 'Send invite link'; }, 2000); } }
  catch (e) { if (e.name !== 'AbortError') $('errB').textContent = url; }
};
$('lleave').onclick = leave;
$('lname').oninput = () => { // everyone's list updates as you type
  const name = clean($('lname').value); store.set('me', name); $('me').value = name; clearTimeout(naming);
  naming = setTimeout(() => { if (G || !link) return; if (room.host) link.room.rename(0, name); else link.rename(name); }, 350);
};
$('lpick').onclick = e => {
  const b = e.target.closest('[data-char]'); if (!b || b.disabled || !link) return; const c = Number(b.dataset.char); store.set('char', c); SwoopSound.play('join');
  if (room.host) link.room.pick(0, c); else { link.pick(c); $('lpick').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); delete $('lpick').dataset.now; } // shown at once; the host has the last word
};
$('lname').onkeydown = e => { if (e.key === 'Enter') $('lname').blur(); };
// Opened from an invite link: straight into the waiting room, which asks for a name.
function invited(code) {
  $('code').value = code; enter(code, clean(store.get('me'))); enterLobby({code, host: false, me: 1, names: [], chars: [], joining: true});
  if (!$('lname').value) $('lname').focus();
}
addEventListener('hashchange', () => { const m = location.hash.match(/^#game-([A-HJ-NP-Z]{6})$/); if (m && !G && !room) invited(m[1]); });
function resumeHost(d) {
  guard(async () => {
    G = {seats: withChars(d.seats.map(x => ({name: clean(x.name) || 'Player', bot: x.bot === true, c: x.c}))), s: d.s, rev: d.rev, code: d.code, host: true, me: 0};
    room = {code: d.code, host: true}; history.replaceState(null, '', '#game-' + d.code); show('game'); note('Reopening the game for the others…');
    link = N.reopen({code: d.code, people: d.people, on: hostEvents}); push(); awake(); changed(G.s.moves);
  });
}

// ---------- setup form and events ----------
let people = [clean((store.get('names') || [])[0])]; // just you; add the others
let chars = SwoopNet.chars([myChar()]), picking = 0;
function drawNames() {
  $('names').innerHTML = people.map((n, i) => `<div class="row"><button class="fb" data-pick="${i}" aria-label="${BIRDS[chars[i]][0]}. Change player ${i + 1}’s character">${face(chars[i])}</button><label>Player ${i + 1}${i ? '' : ' (you)'}<input id="n${i}" maxlength="14" autocomplete="off" value="${esc(n)}"></label>${i ? `<button data-drop="${i}" aria-label="Remove player ${i + 1}">Remove</button>` : ''}</div>`).join('');
  $('addName').hidden = people.length > 7;
  const lo = Math.max(0, 3 - people.length), hi = 8 - people.length; fill($('bots'), lo, hi, bots('bots', lo, hi));
}
$('code').onkeydown = e => { if (e.key === 'Enter') $('join').click(); };
$('names').oninput = e => { people[Number(e.target.id.slice(1))] = e.target.value; };
$('names').onclick = e => {
  const b = e.target.closest('[data-drop]'), f = e.target.closest('[data-pick]');
  if (b) { people.splice(Number(b.dataset.drop), 1); chars.splice(Number(b.dataset.drop), 1); drawNames(); }
  if (f) { picking = Number(f.dataset.pick); $('cwho').textContent = clean(people[picking]) || 'Player ' + (picking + 1); picker($('cpick'), chars[picking], chars.filter((_, i) => i !== picking)); $('chars').showModal(); }
};
$('cpick').onclick = e => { const b = e.target.closest('[data-char]'); if (!b) return; chars[picking] = Number(b.dataset.char); if (!picking) store.set('char', chars[0]); $('chars').close(); drawNames(); SwoopSound.play('join'); document.querySelector(`[data-pick="${picking}"]`).focus(); };
$('addName').onclick = () => { people.push(''); chars = SwoopNet.chars([...chars, null]); drawNames(); $('n' + (people.length - 1)).focus(); };
$('startL').onclick = () => {
  store.set('names', people);
  const seats = [...people.map((n, i) => ({name: clean(n) || 'Player ' + (i + 1), bot: false, id: '', c: chars[i]})), ...botSeats(Number($('bots').value), chars)];
  startLocal(seats, S.newGame({n: seats.length, ...options()}));
};
$('mine').onclick = e => {
  if (e.target.id === 'reveal') { unlocked = G.s.turn; sel = G.s.flip ? [G.s.flip.id] : []; render(); return; }
  const b = e.target.closest('button'); if (!b || !mine()) return;
  const s = G.s;
  if (b.dataset.slot) { const i = Number(b.dataset.slot); slot = slot === i ? null : i; sel = []; render(); return; }
  if (!b.dataset.id) return;
  const id = Number(b.dataset.id), pool = S.open(s, s.turn), c = pool.find(x => x.id === id), cur = pool.find(x => x.id === sel[0]);
  if (s.flip) return; // a flipped mystery card is played on its own
  slot = null;
  if (sel.includes(id)) sel = sel.filter(x => x !== id);
  else if (cur && cur.r === c.r) sel = [...sel, id];
  else sel = [id, ...S.matching(s, c.r).filter(x => x !== id)].slice(0, S.maxOf(s, c.r)); // first tap picks up every match that fits
  render();
};
$('act').onclick = e => {
  if (e.target.id === 'seeScores') return showScores();
  if (e.target.closest('#poke')) return sendPoke();
  if (!mine()) return;
  if (e.target.id === 'play') move(slot !== null ? {do: 'flip', slot} : {do: 'play', ids: sel});
};
$('sbtn').onclick = e => {
  if (e.target.id !== 'next' || live()) return;
  const s = G.s;
  if (s.phase === 'gameEnd') G.s = S.newGame({n: s.n, target: s.target, rounds: s.rounds, strict: s.strict}); else S.nextRound(s);
  $('scores').close(); unlocked = null; G.rev++; save(); changed(0);
};
$('bscore').onclick = showScores;
$('bmenu').onclick = () => { $('mcode').textContent = G.code ? 'Game code ' + G.code + (G.host ? '. Keep this page open: your device runs the game.' : '. To come back, open this page on the same device.') : ''; $('mstand').hidden = !(G.code && G.host && live() && !G.seats[G.s.turn].bot); $('menu').showModal(); };
const soundLabel = () => { $('msound').textContent = SwoopSound.on ? 'Turn sound off' : 'Turn sound on'; };
SwoopSound.on = store.get('sound') !== false; soundLabel();
$('msound').onclick = () => { SwoopSound.on = !SwoopSound.on; store.set('sound', SwoopSound.on); soundLabel(); SwoopSound.play('turn'); };
// The test can switch to a second way of making sound, because iPhones have faults that silence the first one.
function testSound() { SwoopSound.on = true; store.set('sound', true); soundLabel(); SwoopSound.play('swoop', 0, 1); setTimeout(() => { $('sinfo').textContent = 'Details: ' + SwoopSound.info(); }, 500); }
$('mtest').onclick = () => { $('menu').close(); $('st1').textContent = 'You should have just heard a swoop.'; $('sno').hidden = $('syes').hidden = false; $('sinfo').textContent = ''; $('stest').showModal(); testSound(); };
$('sagain').onclick = testSound; $('syes').onclick = () => $('stest').close();
let tries = 0;
$('sno').onclick = () => {
  SwoopSound.way = SwoopSound.way === 'web' ? 'file' : 'web'; store.set('way', SwoopSound.way); testSound();
  $('st1').textContent = ++tries % 2 ? 'I just tried a different way of playing it. Hear it now?' : 'Still nothing? Check the volume and that headphones aren’t connected. If this is the Home Screen app, delete it, open the game in Safari and test there, then add it again.';
};
if (store.get('way') === 'file') SwoopSound.way = 'file';
$('mstand').onclick = () => { $('menu').close(); if (live()) move(S.choose(G.s)); };
$('mquit').onclick = () => { if (!G.code) store.set('local', null); leave(); };
document.addEventListener('click', e => {
  if (e.target.closest('[data-close]')) e.target.closest('dialog').close();
  if (e.target.closest('[data-rules]')) { const st = G ? G.s.strict : options().strict; $('rhigh').textContent = st ? 'If nothing you have is low enough, show one card, then take it and the whole pile into your hand. Your turn ends.' : 'If your card is higher than the top of the pile, you take the whole pile first, then play your card to start a new one.'; document.querySelector('[data-ex=high] > span:last-child').textContent = st ? 'Take them all, turn ends' : 'Take the pile, then play it'; $('rules').showModal(); $('rules').scrollTop = 0; }
});

// Small worked examples for the rules, drawn with the game's own cards.
{
  const back = '<i class="mc mb"></i>', over = r => pics(1, r).replace('class="mc', 'class="mc on'), bird = BIRD.replace('<svg', '<svg class="wh"'), row = (...x) => x.map(y => `<span>${y}</span>`).join('');
  const EX = {
    deal: row(`Your hand <span class="fan">${back.repeat(11)}</span>`, `On the table <span>${['3', '9', '12', '6'].map(over).join('')}</span>`),
    low: row(`Pile ${pics(1, '9')}`, `<b class="yes">Yes</b> ${pics(1, '9')} or ${pics(2, '7')}`, `<b class="no2">Too high</b> ${pics(1, '12')}`),
    high: row(`Pile ${pics(1, '8')}${pics(1, '4')}`, `You have ${pics(1, '11')}`, 'Take them all'),
    four: row(`Pile ${pics(2, '6')}`, `You play ${pics(2, '6')}`, `Swoop! ${bird}`),
    card: row(`Pile ${pics(1, '10')}${pics(1, '5')}${pics(1, '2')}`, `You play ${pics(1, 'SW')}`, `Swoop! ${bird}`),
    mystery: row(`Play the card on top first ${over('3')}`, `Then on your next turn you can flip the mystery card <span class="turnover">${back}<svg class="arr" viewBox="0 0 24 16" role="img" aria-label="turns into"><path d="M2 8h18M14 2l6 6-6 6" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>${pics(1, '4')}</span>`),
    score: row(`1 to 9 ${pics(1, '7')} 5 points`, `10 to 12 ${pics(1, '11')} 10 points`, `${pics(1, 'SW')} 50 points`)
  };
  document.querySelectorAll('[data-ex]').forEach(e => { e.innerHTML = EX[e.dataset.ex]; }); $('subpic').innerHTML = pics(1, 'SW');
}
$('me').value = clean(store.get('me')); drawNames();
const invite = (location.hash.match(/^#game-([A-HJ-NP-Z]{6})$/) || [])[1], last = store.get('online'), saved = store.get('local'), hosted = store.get('host');
if (hosted && CODE.test(hosted.code) && (!invite || invite === hosted.code) && S.valid(hosted.s) && Number.isInteger(hosted.rev) && Array.isArray(hosted.seats) && hosted.seats.length === hosted.s.n && N.validPeople(hosted.people)) resumeHost(hosted);
else if (CODE.test(last) && (!invite || invite === last)) enter(last, clean(store.get('me')));
else if (!invite && saved && S.valid(saved.s) && Array.isArray(saved.seats) && saved.seats.length === saved.s.n && saved.seats.some(x => x && !x.bot)) startLocal(withChars(saved.seats.map(x => ({name: clean(x.name) || 'Player', bot: x.bot === true, id: '', c: x.c}))), saved.s);
else if (invite) invited(invite);
}
