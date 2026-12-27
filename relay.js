'use strict';
// Carries messages between devices through public MQTT relays over secure WebSockets.
// Every device only makes ordinary outgoing connections, so it works on mobile data and on different networks.
// All relays are used at once: if one is down, the others still deliver. Messages are encrypted before they get here.
const SwoopRelay = (() => {
  const URLS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/'];
  const enc = new TextEncoder(), dec = new TextDecoder();
  // MQTT 3.1.1 packets, only the few needed here (QoS 0).
  const size = n => { const o = []; do { let b = n % 128; n = Math.floor(n / 128); if (n) b |= 128; o.push(b); } while (n); return o; };
  const str = t => { const b = enc.encode(t); return [b.length >> 8, b.length & 255, ...b]; };
  const packet = (head, body) => { const l = size(body.length), out = new Uint8Array(1 + l.length + body.length); out[0] = head; out.set(l, 1); out.set(body, 1 + l.length); return out; };
  const connect = id => packet(0x10, [...str('MQTT'), 4, 2, 0, 60, ...str(id)]);
  const subscribe = (n, topic) => packet(0x82, [n >> 8, n & 255, ...str(topic), 0]);
  const publish = (topic, data) => { const t = str(topic), b = new Uint8Array(t.length + data.length); b.set(t); b.set(data, t.length); return packet(0x30, b); };
  const PING = new Uint8Array([0xc0, 0]);
  // Returns a function that takes raw chunks and calls got(type, body, flags) per whole packet.
  function reader(got) {
    let buf = new Uint8Array(0);
    return chunk => {
      const j = new Uint8Array(buf.length + chunk.length); j.set(buf); j.set(chunk, buf.length); buf = j;
      for (;;) {
        let n = 0, m = 1, i = 1, b;
        do { if (i >= buf.length) return; b = buf[i++]; n += (b & 127) * m; m *= 128; if (i > 5) throw Error('bad packet'); } while (b & 128);
        if (n > 1e6) throw Error('too big');
        if (buf.length < i + n) return;
        const head = buf[0], body = buf.slice(i, i + n); buf = buf.slice(i + n); got(head >> 4, body, head & 15);
      }
    };
  }
  const parsePublish = (b, flags) => { const n = b[0] << 8 | b[1]; return {topic: dec.decode(b.subarray(2, 2 + n)), data: b.slice(2 + n + (flags & 6 ? 2 : 0))}; };

  // Stays connected to every relay it can reach, listening on one topic.
  function open(topic, onData) {
    const lines = URLS.map(url => ({url, ws: null, up: false, wait: 1000, timer: 0, beat: 0})); let closed = false, first; const ready = new Promise(r => { first = r; });
    function dial(l) {
      if (closed) return;
      clearTimeout(l.timer);
      const ws = l.ws = new WebSocket(l.url, 'mqtt'); ws.binaryType = 'arraybuffer';
      const lost = () => { if (l.ws !== ws) return; l.ws = null; l.up = false; clearInterval(l.beat); clearTimeout(l.timer); try { ws.close(); } catch {} if (!closed) l.timer = setTimeout(dial, l.wait, l); l.wait = Math.min(15000, l.wait * 2); };
      l.timer = setTimeout(lost, 12000);
      const read = reader((type, body, flags) => {
        if (type === 2) { if (body[1] !== 0) return lost(); ws.send(subscribe(1, topic)); }
        if (type === 9) { if (body[2] === 128) return lost(); clearTimeout(l.timer); l.up = true; l.wait = 1000; l.beat = setInterval(() => ws.send(PING), 25000); first(true); }
        if (type === 3) { const m = parsePublish(body, flags); if (m.topic === topic) onData(m.data); }
      });
      ws.onopen = () => ws.send(connect('sw' + crypto.getRandomValues(new Uint32Array(2)).join('')));
      ws.onmessage = e => { if (l.ws !== ws) return; try { read(new Uint8Array(e.data)); } catch { lost(); } };
      ws.onclose = ws.onerror = lost;
    }
    lines.forEach(dial);
    return {
      ready, isUp: () => lines.some(l => l.up),
      send(to, data) { const p = publish(to, data); lines.forEach(l => { if (l.up && l.ws.readyState === 1) l.ws.send(p); }); },
      kick() { lines.forEach(l => { if (!l.ws) { l.wait = 1000; dial(l); } }); }, // the phone was just unlocked: do not wait
      close() { closed = true; lines.forEach(l => { clearTimeout(l.timer); clearInterval(l.beat); const w = l.ws; l.ws = null; l.up = false; try { w?.close(); } catch {} }); }
    };
  }
  return {open, connect, subscribe, publish, reader, parsePublish, URLS};
})();
if (typeof module !== 'undefined') module.exports = SwoopRelay;
