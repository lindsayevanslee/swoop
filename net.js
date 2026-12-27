'use strict';
// Connects devices directly (WebRTC, through the PeerJS library). The host's device is the dealer:
// it checks every move and sends each player only what that player may see.
const SwoopNet = (() => {
  const S = typeof Swoop !== 'undefined' ? Swoop : require('./engine.js');
  const LIB = 'https://unpkg.com/peerjs@1.5.5/dist/peerjs.min.js', PRE = 'swoop-cards-v1-';
  const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ', CODE = /^[A-HJ-NP-Z]{6}$/, KEY = /^[a-z0-9]{16}$/;
  const int = (x, a, b) => Number.isInteger(x) && x >= a && x <= b;
  const tidy = t => String(t || '').replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e]/g, '').trim().slice(0, 14) || 'Player';
  const newCode = () => [...crypto.getRandomValues(new Uint8Array(6))].map(x => ABC[x % 24]).join('');

  // One player's view: other hands become a count, mystery cards become 1, set-aside cards are left out.
  function redact(s, seat) {
    const c = JSON.parse(JSON.stringify(s));
    c.players.forEach((p, i) => { if (i !== seat) p.hand = p.hand.map(() => 0); p.down = p.down.map(x => x ? 1 : null); });
    c.unused = []; c.out = []; if (c.last) delete c.last.cards;
    return c;
  }
  function validView(m) {
    try {
      const s = m.s, card = c => c && int(c.id, 0, 215) && S.RANK.has(c.r) && ['S', 'H', 'D', 'C'].includes(c.s);
      return s.v === 1 && int(m.rev, 0, 1e7) && int(s.n, 3, 8) && int(m.me, 0, s.n - 1) && int(s.turn, 0, s.n - 1) && int(s.round, 1, 9999) && int(s.moves, 0, 1e6)
        && typeof s.strict === 'boolean' && int(s.target, 1, 1e5) && ['play', 'flip', 'roundEnd', 'gameEnd'].includes(s.phase)
        && (s.phase === 'flip' ? card(s.flip) : s.flip === null) && S.validLast(s.last, s.n)
        && s.scores.length === s.n && s.scores.every(x => int(x, 0, 1e6))
        && (!/End$/.test(s.phase) || (int(s.winner, 0, s.n - 1) && s.gained.length === s.n && s.gained.every(x => int(x, 0, 1e5))))
        && s.pile.length < 217 && s.pile.every(card) && s.players.length === s.n
        && s.players.every((p, i) => p.hand.length < 217 && p.hand.every(c => i === m.me ? card(c) : c === 0) && p.up.length === 4 && p.up.every(c => c === null || card(c)) && p.down.length === 4 && p.down.every(c => c === null || c === 1))
        && m.seats.length === s.n && m.seats.every(x => typeof x.name === 'string' && typeof x.bot === 'boolean');
    } catch { return false; }
  }
  const validPeople = p => Array.isArray(p) && p.length > 0 && p.length < 9 && p.every((x, i) => x && typeof x.name === 'string' && (i === 0 ? x.key === '' : KEY.test(x.key)));

  // The host's side of the table. Knows nothing about WebRTC: a "conn" only needs send() and close().
  class Room {
    constructor(people, on) { this.seats = people.map(x => ({...x, conn: null})); this.on = on; this.started = false; this.last = null; }
    people() { return this.seats.map(({name, key}) => ({name, key})); }
    say(conn, m) { try { conn.send(m); } catch {} }
    refuse(conn, why) { this.say(conn, {t: 'no', why}); setTimeout(() => { try { conn.close(); } catch {} }, 500); }
    receive(conn, m) {
      if (!m || typeof m !== 'object' || JSON.stringify(m).length > 2000) return;
      if (m.t === 'ping') return this.say(conn, {t: 'pong'});
      if (m.t === 'hi') {
        if (!KEY.test(m.key)) return;
        let x = this.seats.find(y => y.key === m.key);
        if (!x && this.started) return this.refuse(conn, 'started');
        if (!x && this.seats.length > 7) return this.refuse(conn, 'full');
        if (!x) { if (this.seats.some(y => y.conn === conn)) return; this.seats.push(x = {key: m.key, name: tidy(m.name), conn: null}); }
        if (x.conn && x.conn !== conn) { const old = x.conn; x.conn = null; try { old.close(); } catch {} }
        x.conn = conn;
        if (this.started) { if (this.last) this.show(x); } else this.lobby();
        return;
      }
      const seat = this.seats.findIndex(y => y.conn === conn);
      if (m.t === 'act' && seat > 0 && this.started) {
        const a = m.a || {};
        if (a.do === 'play' && Array.isArray(a.ids) && a.ids.length < 5 && a.ids.every(Number.isInteger)) this.on.act(seat, m.rev, {do: 'play', ids: a.ids});
        else if (a.do === 'flip' && int(a.slot, 0, 3)) this.on.act(seat, m.rev, {do: 'flip', slot: a.slot});
        else if (a.do === 'take') this.on.act(seat, m.rev, {do: 'take'});
      }
    }
    drop(conn) {
      const x = this.seats.find(y => y.conn === conn); if (!x) return;
      x.conn = null;
      if (!this.started) { this.seats = this.seats.filter(y => y !== x); this.lobby(); }
    }
    lobby() {
      const names = this.seats.map(x => x.name);
      this.seats.forEach((x, me) => x.conn && this.say(x.conn, {t: 'lobby', names, me}));
      this.on.people(names);
    }
    show(x) {
      const {s, rev, seats} = this.last, me = this.seats.indexOf(x);
      this.say(x.conn, {t: 'game', me, rev, seats: seats.map(({name, bot}) => ({name, bot})), s: redact(s, me)});
    }
    deal(g) { this.last = g; this.seats.forEach(x => x.conn && this.show(x)); }
  }

  let loading;
  function library() {
    if (window.Peer) return Promise.resolve();
    return loading ??= new Promise((ok, no) => {
      const el = document.createElement('script'); el.src = LIB; el.crossOrigin = 'anonymous';
      el.onload = ok; el.onerror = () => { loading = null; el.remove(); no(Error('Couldn’t load the connection library. Check your internet connection.')); };
      document.head.append(el);
    });
  }
  function serve(peer, room) {
    let open = 0;
    peer.on('connection', c => {
      if (open > 23) return c.close();
      open++; let gone = false;
      const end = () => { if (!gone) { gone = true; open--; room.drop(c); } };
      const idle = setTimeout(() => { if (!room.seats.some(x => x.conn === c)) c.close(); }, 15000);
      c.on('data', m => room.receive(c, m)); c.on('close', () => { clearTimeout(idle); end(); }); c.on('error', end);
    });
    // Lost the meeting-point server: players already connected carry on, but new ones need it back.
    peer.on('disconnected', () => setTimeout(() => { if (!peer.destroyed) try { peer.reconnect(); } catch {} }, 3000));
  }
  async function host({people, on}) {
    await library();
    for (let k = 0; k < 5; k++) {
      const code = newCode(), peer = new window.Peer(PRE + code);
      const res = await new Promise(ok => { const t = setTimeout(() => ok('slow'), 15000); peer.on('open', () => { clearTimeout(t); ok('open'); }); peer.on('error', e => { clearTimeout(t); ok(e.type); }); });
      if (res === 'open') { const room = new Room(people, on); serve(peer, room); return {code, room, close: () => peer.destroy()}; }
      peer.destroy();
      if (res !== 'unavailable-id') break;
    }
    throw Error('Couldn’t start an online game. Check your connection and try again.');
  }
  // The host's page was reloaded: take the same code back. The old claim can take a while to lapse, so keep trying.
  function reopen({code, people, on}) {
    const room = new Room(people, on); room.started = true;
    let peer = null, stop = false, t = 0;
    (function go() {
      if (stop) return;
      const again = () => { clearTimeout(t); try { peer?.destroy(); } catch {} t = setTimeout(go, 4000); };
      library().then(() => {
        if (stop) return;
        let ok = false; peer = new window.Peer(PRE + code);
        peer.on('open', () => { if (!ok) { ok = true; serve(peer, room); on.note(''); } });
        peer.on('error', () => { if (!ok) again(); });
      }).catch(again);
    })();
    return {code, room, close() { stop = true; clearTimeout(t); peer?.destroy(); }};
  }
  function join({code, key, name, on}) {
    let peer = null, conn = null, stop = false, been = false, heard = 0, t = 0, beat = 0, tries = 0;
    const quit = m => { close(); on.stop(m); };
    function close() { stop = true; clearTimeout(t); clearInterval(beat); try { peer?.destroy(); } catch {} }
    function again(p, why) {
      if (stop || p !== peer) return;
      clearTimeout(t); clearInterval(beat); peer = null; try { p.destroy(); } catch {}
      if (!been && ++tries > 1) return quit(why === 'peer-unavailable' ? `No game found with the code ${code}. The host needs to have the page open.` : 'Couldn’t connect to the host. Try again, or put both devices on the same Wi-Fi.');
      if (been) on.note('Reconnecting to the host…');
      t = setTimeout(go, been ? 3000 : 500);
    }
    function go() {
      if (stop) return;
      library().then(() => {
        if (stop) return;
        const p = peer = new window.Peer();
        t = setTimeout(() => again(p, 'slow'), 15000);
        p.on('error', e => again(p, e.type));
        p.on('open', () => {
          if (stop || p !== peer) return;
          conn = p.connect(PRE + code, {reliable: true, serialization: 'json'});
          conn.on('open', () => {
            if (p !== peer) return;
            clearTimeout(t); heard = Date.now(); conn.send({t: 'hi', key, name});
            beat = setInterval(() => { if (Date.now() - heard > 13000) again(p, 'quiet'); else try { conn.send({t: 'ping'}); } catch {} }, 4000);
          });
          conn.on('close', () => again(p, 'closed')); conn.on('error', () => again(p, 'error'));
          conn.on('data', m => {
            if (stop || p !== peer || !m || typeof m !== 'object') return;
            heard = Date.now();
            if (m.t === 'no') return quit(m.why === 'full' ? 'That game already has eight players.' : 'That game has already started without you.');
            if (m.t === 'lobby' && Array.isArray(m.names) && m.names.length < 9 && int(m.me, 0, 7)) { been = true; on.note(''); on.lobby(m); }
            if (m.t === 'game' && validView(m)) { been = true; on.game(m); }
          });
        });
      }).catch(e => quit(e.message));
    }
    go();
    return {act(rev, a) { try { conn.send({t: 'act', rev, a}); } catch {} }, close};
  }
  return {CODE, redact, validView, validPeople, Room, host, reopen, join};
})();
if (typeof module !== 'undefined') module.exports = SwoopNet;
