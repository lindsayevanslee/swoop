'use strict';
// All sounds are made in the browser: no audio files. Each one is a small recipe: (ctx, out, t) => schedule it.
const SwoopSound = (() => {
  let ctx = null, on = true, tapped = 0, noiseBuf = null;
  const noise = c => {
    if (!noiseBuf || noiseBuf.sampleRate !== c.sampleRate) { noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const n = c.createBufferSource(); n.buffer = noiseBuf; return n;
  };
  const env = (c, out, t, pts) => { const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); for (const [dt, v] of pts) g.gain.exponentialRampToValueAtTime(Math.max(v, 0.0001), t + dt); g.connect(out); return g; };
  function hiss(c, out, t, {type = 'bandpass', q = 1, sweep, pts}) {
    const n = noise(c), f = c.createBiquadFilter(), len = pts.at(-1)[0]; f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(sweep[0][1], t); for (const [dt, v] of sweep.slice(1)) f.frequency.exponentialRampToValueAtTime(v, t + dt);
    n.connect(f); f.connect(env(c, out, t, pts)); n.start(t, Math.random()); n.stop(t + len + 0.05);
  }
  function tone(c, out, t, {type = 'sine', from, to = from, len, vol}) {
    const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + len * 0.8);
    o.connect(env(c, out, t, [[0.012, vol], [len, 0.0001]])); o.start(t); o.stop(t + len + 0.05);
  }
  const flick = (c, out, t, vol = 0.5, hz = 2600) => { hiss(c, out, t, {q: 0.8, sweep: [[0, hz], [0.06, hz * 0.45]], pts: [[0.004, vol], [0.07, 0.0001]]}); tone(c, out, t, {from: 190, to: 95, len: 0.06, vol: vol * 0.35}); };
  const SOUNDS = {
    card: (c, o, t, k = 1) => { for (let i = 0; i < Math.min(k, 5); i++) flick(c, o, t + i * 0.07); },
    deal: (c, o, t) => { for (let i = 0; i < 9; i++) flick(c, o, t + i * 0.065, 0.32, 2200 + (i % 3) * 350); },
    take: (c, o, t) => { for (let i = 0; i < 6; i++) flick(c, o, t + i * 0.05, 0.3, 2400 - i * 260); tone(c, o, t + 0.1, {type: 'triangle', from: 300, to: 130, len: 0.4, vol: 0.22}); },
    flip: (c, o, t) => { flick(c, o, t, 0.35, 1800); [659, 784, 988].forEach((f, i) => tone(c, o, t + 0.08 + i * 0.07, {type: 'triangle', from: f, len: 0.22, vol: 0.13})); },
    // One breathy whoosh, like a bamboo stick swung through the air: it swells, peaks as the stick passes, then drops away fast.
    // A thin stick hums at a pitch that follows its speed, so a narrow band of noise rises and falls with it. No notes, no splash.
    swoop: (c, o, t) => {
      const p = c.createStereoPanner(); p.pan.setValueAtTime(0.6, t); p.pan.linearRampToValueAtTime(-0.6, t + 0.5); p.connect(o);
      hiss(c, p, t, {q: 3.2, sweep: [[0, 260], [0.24, 980], [0.5, 300]], pts: [[0.1, 0.12], [0.24, 1.5], [0.34, 0.5], [0.52, 0.0001]]});
      hiss(c, p, t, {q: 0.9, sweep: [[0, 500], [0.24, 2100], [0.48, 600]], pts: [[0.12, 0.06], [0.24, 0.62], [0.33, 0.2], [0.48, 0.0001]]});
      hiss(c, p, t, {type: 'lowpass', q: 0.5, sweep: [[0, 140], [0.24, 420], [0.5, 150]], pts: [[0.24, 0.5], [0.5, 0.0001]]});
    },
    // Woodpecker: two quick drum rolls on hollow wood.
    peck: (c, o, t) => { for (const [d, k] of [[0, 9], [0.8, 11]]) for (let i = 0; i < k; i++) SOUNDS.knock(c, o, t + d + i * 0.052, 0, 0.45 + 0.4 * Math.sin((i + 1) / (k + 1) * Math.PI)); },
    knock: (c, o, t, k, vol = 0.6) => { tone(c, o, t, {type: 'triangle', from: 880, to: 520, len: 0.05, vol: vol * 0.8}); hiss(c, o, t, {q: 2.5, sweep: [[0, 1900], [0.03, 1100]], pts: [[0.002, vol], [0.035, 0.0001]]}); },
    turn: (c, o, t) => { tone(c, o, t, {from: 659, len: 0.2, vol: 0.18}); tone(c, o, t + 0.13, {from: 880, len: 0.32, vol: 0.18}); },
    // A short tweet; k shifts the pitch so each character has its own voice.
    chat: (c, o, t, k = 0) => { const f = 1250 + (k % 12) * 110; tone(c, o, t, {from: f, to: f * 1.45, len: 0.09, vol: 0.16}); tone(c, o, t + 0.11, {from: f * 1.2, to: f * 0.9, len: 0.12, vol: 0.14}); },
    join: (c, o, t) => tone(c, o, t, {from: 420, to: 840, len: 0.2, vol: 0.4}),
    end: (c, o, t) => [523, 659, 784, 1047].forEach((f, i) => tone(c, o, t + i * 0.12, {type: 'triangle', from: f, len: i === 3 ? 0.7 : 0.25, vol: 0.2}))
  };
  const master = c => { const g = c.createGain(), k = c.createDynamicsCompressor(); g.gain.value = 1.4; g.connect(k); k.connect(c.destination); return g; };
  let out = null, stale = false, way = 'web', pool = null, turn = 0, files = {}, last = '';
  const session = () => { try { if (navigator.audioSession) navigator.audioSession.type = on ? 'playback' : 'auto'; } catch {} }; // without this, iPhones on silent mute the game
  // Browsers only allow sound after a tap, so this runs on every one.
  function wake() {
    tapped = Date.now(); if (!on) return; session();
    if (way === 'file') return unlock();
    try {
      // After the page has been in the background, iPhones can say "running" yet stay silent. Start afresh.
      if (ctx && (stale || ctx.state === 'closed')) { const old = ctx; ctx = null; old.close?.().catch(() => {}); }
      stale = false;
      if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); out = master(ctx); const b = ctx.createBufferSource(); b.buffer = ctx.createBuffer(1, 1, 22050); b.connect(ctx.destination); b.start(); }
      if (ctx.state !== 'running') ctx.resume().catch(() => {});
      const c = ctx, t = c.currentTime; setTimeout(() => { if (c === ctx && (c.state !== 'running' || c.currentTime === t)) stale = true; }, 700); // clock not moving: replace it at the next tap
    } catch (e) { last = e.name; }
  }
  // Second way: turn each sound into a small audio file in memory and play it like a music file.
  function wav(buf) {
    const n = buf.length, d = new DataView(new ArrayBuffer(44 + n * 4)), txt = (o, x) => [...x].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0))), L = buf.getChannelData(0), R = buf.getChannelData(1);
    txt(0, 'RIFF'); d.setUint32(4, 36 + n * 4, true); txt(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 2, true); d.setUint32(24, buf.sampleRate, true); d.setUint32(28, buf.sampleRate * 4, true); d.setUint16(32, 4, true); d.setUint16(34, 16, true); txt(36, 'data'); d.setUint32(40, n * 4, true);
    for (let i = 0; i < n; i++) { d.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * 32767, true); d.setInt16(46 + i * 4, Math.max(-1, Math.min(1, R[i])) * 32767, true); }
    return URL.createObjectURL(new Blob([d], {type: 'audio/wav'}));
  }
  function file(name, k) {
    return files[name + (k || '')] ??= (async () => { const c = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(2, 44100 * 1.6, 44100); if (name) SOUNDS[name](c, master(c), 0.01, k); return wav(await c.startRendering()); })();
  }
  function unlock() { // each player must first be started by a tap; a silent file does that
    if (pool) return; pool = Array.from({length: 4}, () => new Audio());
    file('').then(u => pool.forEach(a => { a.src = u; a.play().catch(e => { last = e.name; pool = null; }); }));
  }
  function play(name, delay = 0, k, always) { // always: even if the page is in the background
    if (!on || (document.visibilityState !== 'visible' && !always)) return;
    if (way === 'file') {
      if (!pool) unlock(); const a = pool[turn++ % 4], u = file(name, name === 'card' ? Math.min(k || 1, 5) : name === 'chat' ? k : 0);
      setTimeout(() => u.then(x => { a.src = x; return a.play(); }).then(() => { last = ''; }).catch(e => { last = e.name; }), delay * 1000); return;
    }
    if (!ctx) return; const c = ctx;
    const go = () => { try { SOUNDS[name](c, out, c.currentTime + 0.01 + delay, k); } catch {} };
    if (c.state === 'running') go(); else if (Date.now() - tapped < 800) c.resume().then(go).catch(() => {});
  }
  const info = () => [way === 'file' ? 'second way' : 'first way', way === 'web' ? `${ctx ? ctx.state : 'not started'}, clock ${ctx ? ctx.currentTime.toFixed(1) : '-'}` : '', last && 'error ' + last, 'silent-mode fix ' + (navigator.audioSession ? navigator.audioSession.type : 'not available'), navigator.standalone || matchMedia('(display-mode: standalone)').matches ? 'Home Screen app' : 'browser tab', (navigator.userAgent.match(/(iPhone OS|Version|Chrome)[ \/][\d_.]+/g) || []).join(' ')].filter(Boolean).join('; ');
  if (typeof document !== 'undefined') {
    for (const e of ['pointerup', 'click', 'keydown']) document.addEventListener(e, wake, true);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') { stale = true; pool = null; } });
    addEventListener('pageshow', e => { if (e.persisted) { stale = true; pool = null; } });
  }
  return {play, SOUNDS, master, info, file, get way() { return way; }, set way(v) { way = v; wake(); }, get on() { return on; }, set on(v) { on = v; session(); if (v && tapped) wake(); }};
})();
