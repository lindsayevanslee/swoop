'use strict';
// Online play. The host's device is the dealer: it checks every move and sends each player only what that player may see.
// Messages travel through public relays (relay.js), so everything is encrypted end to end first.
const SwoopNet = (() => {
  const S = typeof Swoop !== 'undefined' ? Swoop : require('./engine.js');
  const R = typeof SwoopRelay !== 'undefined' ? SwoopRelay : require('./relay.js');
  const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ', CODE = /^[A-HJ-NP-Z]{6}$/, KEY = /^[a-z0-9]{16}$/;
  const int = (x, a, b) => Number.isInteger(x) && x >= a && x <= b;
  const tidy = t => String(t || '').replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e]/g, '').trim().slice(0, 14);
  const newCode = () => [...crypto.getRandomValues(new Uint8Array(6))].map(x => ABC[x % 24]).join('');

  // Characters: 12 to pick from, never two the same. Keeps each wish that is still free, in seat order, then fills the gaps.
  const QUIPS = 12; // how many ready-made messages there are (the words are in app.js)
  const CHARS = 12, isChar = c => int(c, 0, CHARS - 1);
  const free = used => { for (let c = 0; c < CHARS; c++) if (!used.includes(c)) return c; };
  function chars(wishes) {
    const out = []; for (const w of wishes) out.push(isChar(w) && !out.includes(w) ? w : null);
    return out.map((c, i) => c ?? (out[i] = free(out)));
  }
  const over = s => s.phase === 'roundEnd' || s.phase === 'gameEnd';
  // One player's view: other hands become a count, mystery cards become 1, set-aside cards are left out.
  // Once the round is over, everyone's leftover cards are shown.
  function redact(s, seat) {
    const c = JSON.parse(JSON.stringify(s));
    if (!over(s)) c.players.forEach((p, i) => { if (i !== seat) p.hand = p.hand.map(() => 0); p.down = p.down.map(x => x ? 1 : null); });
    c.unused = []; c.out = []; if (c.last) delete c.last.cards;
    return c;
  }
  function validView(m) {
    try {
      const s = m.s, card = c => c && int(c.id, 0, 161) && S.RANK.has(c.r);
      return s.v === 2 && int(m.rev, 0, 1e7) && int(s.n, 3, 8) && int(m.me, 0, s.n - 1) && int(s.turn, 0, s.n - 1) && int(s.round, 1, 9999) && int(s.moves, 0, 1e6)
        && typeof s.strict === 'boolean' && int(s.target, 0, 1e5) && int(s.rounds ?? 0, 0, 999) && ['play', 'flip', 'roundEnd', 'gameEnd'].includes(s.phase)
        && (s.phase === 'flip' ? card(s.flip) : s.flip === null) && S.validLast(s.last, s.n)
        && s.scores.length === s.n && s.scores.every(x => int(x, 0, 1e6))
        && (!/End$/.test(s.phase) || (int(s.winner, 0, s.n - 1) && s.gained.length === s.n && s.gained.every(x => int(x, 0, 1e5))))
        && s.pile.length < 217 && s.pile.every(card) && s.players.length === s.n
        && s.players.every((p, i) => p.hand.length < 217 && p.hand.every(c => i === m.me || over(s) ? card(c) : c === 0) && p.up.length === 4 && p.up.every(c => c === null || card(c)) && p.down.length === 4 && p.down.every(c => c === null || (over(s) ? card(c) : c === 1)))
        && m.seats.length === s.n && m.seats.every(x => typeof x.name === 'string' && typeof x.bot === 'boolean' && (x.c === undefined || isChar(x.c)));
    } catch { return false; }
  }
  const validPeople = p => Array.isArray(p) && p.length > 0 && p.length < 9 && p.every((x, i) => x && typeof x.name === 'string' && (i === 0 ? x.key === '' : KEY.test(x.key)));

  // The host's side of the table. Knows nothing about the network: a "conn" only needs send() and close().
  class Room {
    constructor(people, on) { const cs = chars(people.map(x => x.c)); this.seats = people.map((x, i) => ({...x, c: cs[i], conn: null})); this.on = on; this.started = false; this.last = null; }
    label(i) { return this.seats[i].name || 'Player ' + (i + 1); } // no name given: numbered by seat
    people() { return this.seats.map(({key, c}, i) => ({name: this.label(i), key, c})); }
    pick(i, c) { if (this.started || !isChar(c) || this.seats.some(x => x.c === c)) return; this.seats[i].c = c; this.lobby(); } // first come, first served
    rename(i, name) { const t = tidy(name); if (this.started || this.seats[i].name === t) return; this.seats[i].name = t; this.lobby(); }
    say(conn, m) { try { conn.send(m); } catch {} }
    refuse(conn, why) { this.say(conn, {t: 'no', why}); setTimeout(() => { try { conn.close(); } catch {} }, 500); }
    receive(conn, m) {
      if (!m || typeof m !== 'object' || JSON.stringify(m).length > 2000) return;
      if (m.t === 'ping') { // also repairs a message that got lost on the way
        const x = this.seats.find(y => y.conn === conn);
        if (x && this.started && this.last && m.rev !== this.last.rev) return this.show(x);
        if (x && !this.started) { this.rename(this.seats.indexOf(x), m.name); this.pick(this.seats.indexOf(x), m.c); return this.say(conn, this.lobbyFor(this.seats.indexOf(x))); }
        return this.say(conn, {t: 'pong'});
      }
      if (m.t === 'hi') {
        if (!KEY.test(m.key)) return;
        let x = this.seats.find(y => y.key === m.key);
        if (!x && this.started) return this.refuse(conn, 'started');
        if (!x && this.seats.length > 7) return this.refuse(conn, 'full');
        if (!x) { if (this.seats.some(y => y.conn === conn)) return; const used = this.seats.map(y => y.c); this.seats.push(x = {key: m.key, name: tidy(m.name), c: isChar(m.c) && !used.includes(m.c) ? m.c : free(used), conn: null}); }
        if (x.conn && x.conn !== conn) { const old = x.conn; x.conn = null; try { old.close(); } catch {} }
        x.conn = conn;
        if (this.started) { if (this.last) this.show(x); } else this.lobby();
        return;
      }
      const seat = this.seats.findIndex(y => y.conn === conn);
      if (m.t === 'poke' && seat > 0 && this.started) { // at most one every five seconds from each player
        const x = this.seats[seat], now = Date.now(); if (now - (x.poked || 0) < 4500) return;
        x.poked = now; this.on.poke(seat);
      }
      if (m.t === 'say' && seat > 0 && this.started && int(m.q, 0, QUIPS - 1)) { // only ever a number from the list, never text
        const x = this.seats[seat], now = Date.now(); if (now - (x.said || 0) < 1400) return;
        x.said = now; this.on.say(seat, m.q); this.tell(seat, m.q);
      }
      if (m.t === 'act' && seat > 0 && this.started) {
        const a = m.a || {};
        if (a.do === 'play' && Array.isArray(a.ids) && a.ids.length < 13 && a.ids.every(Number.isInteger)) this.on.act(seat, m.rev, {do: 'play', ids: a.ids});
        else if (a.do === 'flip' && int(a.slot, 0, 3)) this.on.act(seat, m.rev, {do: 'flip', slot: a.slot});
      }
    }
    tell(from, q) { this.seats.forEach((x, i) => { if (x.conn && i !== from) this.say(x.conn, {t: 'say', from, q}); }); }
    poke(to, from) { const c = this.seats[to]?.conn; if (c) this.say(c, {t: 'poke', from}); }
    drop(conn) {
      const x = this.seats.find(y => y.conn === conn); if (!x) return;
      x.conn = null;
      if (!this.started) { this.seats = this.seats.filter(y => y !== x); this.lobby(); }
    }
    lobbyFor(me) { const p = this.people(); return {t: 'lobby', names: p.map(x => x.name), chars: p.map(x => x.c), me}; }
    lobby() {
      this.seats.forEach((x, me) => x.conn && this.say(x.conn, this.lobbyFor(me)));
      const p = this.people(); this.on.people(p.map(x => x.name), p.map(x => x.c));
    }
    show(x) {
      const {s, rev, seats} = this.last, me = this.seats.indexOf(x);
      this.say(x.conn, {t: 'game', me, rev, seats: seats.map(({name, bot, c}) => ({name, bot, c})), s: redact(s, me)});
    }
    deal(g) { this.last = g; this.seats.forEach(x => x.conn && this.show(x)); }
  }

  // ---------- encryption ----------
  // The code gives the room's address and a room key, used only to swap public keys. Each player then gets a
  // private key with the host, so players cannot read each other's cards and the relays cannot read anything.
  const sub = () => globalThis.crypto.subtle, enc = new TextEncoder(), dec = new TextDecoder();
  const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  const aes = raw => sub().importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  async function roomKeys(code) {
    const base = await sub().importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveBits']);
    const b = await sub().deriveBits({name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('swoop-cards-v2'), iterations: 300000}, base, 384);
    return {key: await aes(b.slice(0, 32)), salt: b.slice(0, 32), topic: 'swoop-cards/' + hex(b.slice(32))};
  }
  const pair = () => sub().generateKey({name: 'ECDH', namedCurve: 'P-256'}, false, ['deriveBits']);
  const pub = async k => [...new Uint8Array(await sub().exportKey('raw', k.publicKey))];
  async function shared(mine, theirs, salt) {
    const p = await sub().importKey('raw', new Uint8Array(theirs), {name: 'ECDH', namedCurve: 'P-256'}, false, []);
    const h = await sub().importKey('raw', await sub().deriveBits({name: 'ECDH', public: p}, mine.privateKey, 256), 'HKDF', false, ['deriveBits']);
    return aes(await sub().deriveBits({name: 'HKDF', hash: 'SHA-256', salt, info: enc.encode('swoop')}, h, 256));
  }
  // First byte: 0 = key swap (room key), 1 = private. The topic is authenticated, so a message cannot be bounced elsewhere.
  async function seal(kind, key, topic, m) {
    const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await sub().encrypt({name: 'AES-GCM', iv, additionalData: enc.encode(kind + topic)}, key, enc.encode(JSON.stringify(m))));
    const o = new Uint8Array(13 + c.length); o[0] = kind; o.set(iv, 1); o.set(c, 13); return o;
  }
  async function unseal(key, topic, d) {
    try { const m = JSON.parse(dec.decode(await sub().decrypt({name: 'AES-GCM', iv: d.slice(1, 13), additionalData: enc.encode(d[0] + topic)}, key, d.slice(13)))); return m && typeof m === 'object' ? m : null; } catch { return null; }
  }
  const GID = /^[a-f0-9]{16}$/, isPub = p => Array.isArray(p) && p.length === 65 && p.every(x => int(x, 0, 255));
  // One encrypted line. Numbered both ways, so repeats (each relay delivers a copy) and old messages are dropped.
  function line(key, bus, to, tag) {
    let out = 0, seen = 0, q = Promise.resolve();
    return {
      send(m) { const n = ++out; q = q.then(async () => bus.send(to, await seal(1, key, to + tag, {n, m}))).catch(() => {}); },
      async read(from, d) { const x = await unseal(key, from + tag, d); if (!x || !Number.isInteger(x.n) || x.n <= seen) return null; seen = x.n; return x.m; }
    };
  }

  async function serve(code, room, relay = R) {
    const k = await roomKeys(code), me = await pair(), mine = await pub(me), top = k.topic + '/h', lines = new Map();
    let q = Promise.resolve();
    const drop = g => { const x = lines.get(g); if (x) { lines.delete(g); room.drop(x.conn); } };
    async function handle(d) {
      if (d.length < 30 || d.length > 6000) return;
      if (d[0] === 0) {
        const m = await unseal(k.key, top, d); if (!m || !GID.test(m.g) || !isPub(m.p)) return;
        const to = k.topic + '/' + m.g;
        if (!lines.has(m.g)) {
          if (lines.size > 23) return;
          const l = line(await shared(me, m.p, k.salt), bus, to, m.g);
          lines.set(m.g, {l, heard: Date.now(), conn: {send: x => l.send(x), close: () => drop(m.g)}});
        }
        return bus.send(to, await seal(0, k.key, to, {p: mine}));
      }
      if (d[0] !== 1) return;
      const g = hex(d.slice(1, 9)); // private messages to the host start with the sender's id
      const x = lines.get(g); if (!x) return;
      const inner = d.slice(8); inner[0] = 1;
      const m = await x.l.read(top, inner); if (!m) return;
      x.heard = Date.now(); room.receive(x.conn, m);
    }
    const bus = relay.open(top, d => { q = q.then(() => handle(d)).catch(() => {}); });
    const sweep = setInterval(() => { for (const [g, x] of lines) if (Date.now() - x.heard > 20000) drop(g); }, 5000);
    return {code, room, bus, kick: () => bus.kick(), close() { clearInterval(sweep); setTimeout(() => bus.close(), 300); }};
  }
  const within = (p, ms) => Promise.race([p, new Promise(r => setTimeout(r, ms, false))]);
  async function host({people, on, relay}) {
    const x = await serve(newCode(), new Room(people, on), relay);
    if (await within(x.bus.ready, 15000)) return x;
    x.close(); throw Error('Couldn’t start an online game. Check your internet connection and try again.');
  }
  // The host's page was reloaded: carry on with the same code and seats.
  function reopen({code, people, on, relay}) {
    const room = new Room(people, on); room.started = true; let x = null, stop = false;
    serve(code, room, relay).then(async y => { x = y; if (stop) return y.close(); await y.bus.ready; on.note(''); });
    return {code, room, kick: () => x?.kick(), close() { stop = true; x?.close(); }};
  }
  function join({code, key, name, char, on, relay = R}) {
    let wish = null, wished = 0; // a character just tapped, repeated until the host answers
    let stop = false, been = false, bus = null, l = null, timer = 0, rev = -1, want = null, round = 0;
    const quit = m => { close(); on.stop(m); };
    function close() { stop = true; clearInterval(timer); bus?.close(); }
    async function go() {
      const turn = ++round; clearInterval(timer); bus?.close(); bus = null; l = null;
      const k = await roomKeys(code), me = await pair(), p = await pub(me), g = hex(crypto.getRandomValues(new Uint8Array(8)));
      if (stop || turn !== round) return;
      const top = k.topic + '/h', from = k.topic + '/' + g; let q = Promise.resolve(), heard = 0; const began = Date.now();
      const b = bus = relay.open(from, d => { q = q.then(() => handle(d)).catch(() => {}); });
      const wrap = {send(to, d) { const o = new Uint8Array(d.length + 8); o[0] = 1; o.set(gid, 1); o.set(d.subarray(1), 9); b.send(to, o); }};
      const gid = Uint8Array.from(g.match(/../g), x => parseInt(x, 16));
      async function handle(d) {
        if (stop || turn !== round) return;
        if (d[0] === 0 && !l) {
          const m = await unseal(k.key, from, d); if (!m || !isPub(m.p) || l) return;
          l = line(await shared(me, m.p, k.salt), wrap, top, g); heard = Date.now(); l.send({t: 'hi', key, name, c: char}); return;
        }
        if (d[0] !== 1 || !l) return;
        const m = await l.read(from, d); if (!m || stop) return;
        heard = Date.now();
        if (m.t === 'no') return quit(m.why === 'full' ? 'That game already has eight players.' : 'That game has already started without you.');
        if (m.t === 'lobby' && Array.isArray(m.names) && m.names.length < 9 && int(m.me, 0, 7)) {
          m.chars = chars(m.names.map((_, i) => Array.isArray(m.chars) ? m.chars[i] : null)); char = m.chars[m.me]; if (char === wish || Date.now() - wished > 6000) wish = null;
          if (!been) on.note(''); been = true; on.lobby(m); }
        if (m.t === 'poke' && int(m.from, 0, 7)) on.poke(m.from);
        if (m.t === 'say' && int(m.from, 0, 7) && int(m.q, 0, QUIPS - 1)) on.say(m.from, m.q);
        if (m.t === 'game' && validView(m)) { been = true; if (m.rev >= rev) { rev = m.rev; want = null; } on.game(m); }
      }
      let n = 0;
      async function tick() {
        if (stop || turn !== round) return;
        if (!l) {
          if (been ? Date.now() - began > 25000 : Date.now() - began > 20000) {
            if (been) return go();
            return quit(b.isUp() ? `No game found with the code ${code}. Check the code, and that the host still has the page open.` : 'Couldn’t reach the internet relays. Check your connection and try again.');
          }
          if (b.isUp()) b.send(top, await seal(0, k.key, top, {g, p}));
          return;
        }
        if (Date.now() - heard > 14000) { on.note('Reconnecting to the host…'); return go(); }
        if (++n % 2) return;
        if (want) l.send({t: 'act', ...want}); // still no answer: ask again
        l.send({t: 'ping', rev, name, ...(wish !== null && {c: wish})});
      }
      timer = setInterval(tick, 2000); b.ready.then(tick);
    }
    go().catch(() => quit('This browser can’t play online. Try a current version of Safari, Chrome or Firefox.'));
    return {say(q) { l?.send({t: 'say', q}); }, poke() { l?.send({t: 'poke'}); }, pick(c) { wish = c; wished = Date.now(); l?.send({t: 'ping', rev, name, c}); }, rename(x) { name = x; l?.send({t: 'ping', rev, name}); }, act(r, a) { want = {rev: r, a}; l?.send({t: 'act', ...want}); }, kick: () => bus?.kick(), close};
  }
  return {CODE, QUIPS, CHARS, chars, redact, validView, validPeople, Room, host, reopen, join};
})();
if (typeof module !== 'undefined') module.exports = SwoopNet;
