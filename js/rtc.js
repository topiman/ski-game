'use strict';
// 免登录联机的线路，来自「升级枪战」，这里为了实时性改过：
// - 先试 WebRTC 直接相连；三秒半没连上就同时试 relay.js 的外网中转，哪条先通先用哪条。
// - 用着中转时，后台继续试直连，一通就换过去。
// - 两种内容分开发：presence（皮肤、比赛、成绩）必须送到；fast（位置、对时）走不重传的快速通道，丢一个就等下一个。
function makeRtc() {
  const PREFIX = 'xuefeng-xiaodui3-', TOPIC = 'xfxd-ski/v3/', links = new Map(), hs = [], fs = []; let peer = null, id = 'me', mine = {}, queued = false, lines = [], timers = [];
  const ICE = { config: { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }], sdpSemantics: 'unified-plan' } };
  const changed = () => { if (queued) return; queued = true; setTimeout(() => { queued = false; for (const h of hs) h(); }, 0); };
  const link = (c, line = null) => ({ c, line, presence: {}, updatedAt: Date.now(), dirty: true, beat: 0, sent: 0, pend: null, ch: null, ok: false });
  /* 必须送到的内容 */
  const shared = l => rtc.role === 'host' && l.c.relay; // 房主走中转时只发一份给大家，人多也不会超过服务器的限速
  function flush(l) { const now = Date.now(); if (!l.c.open || (l.c.dataChannel?.bufferedAmount || 0) > 24000) return; if (shared(l)) { for (const o of links.values()) if (o.line === l.line) { o.dirty = false; o.beat = now; } l.line.send(TOPIC + rtc.code + '/a', { all: { p: mine } }); return; } l.dirty = false; l.beat = now; l.c.send({ p: mine }); }
  /* 位置：直连走快速通道；中转隔一小段时间合并发一次 */
  const mix = (a, b) => a ? { ...a, ...b, ...(a.s || b.s ? { s: { ...a.s, ...b.s } } : {}), ...(a.bs || b.bs ? { bs: { ...a.bs, ...b.bs } } : {}) } : b;
  function quick(l, o) {
    if (!l.c.open) return; if (l.ok && l.ch.readyState === 'open') { if (l.ch.bufferedAmount < 6000) l.ch.send(JSON.stringify(o)); return; }
    if (!l.c.relay) { if ((l.c.dataChannel?.bufferedAmount || 0) < 4000) l.c.send({ f: o }); return; } l.pend = mix(l.pend, o); drain(l);
  }
  function drain(l) { const now = Date.now(); if (!l.pend || now - l.sent < l.line.gap || l.c.dataChannel.bufferedAmount > 8000) return; l.sent = now; const o = l.pend; l.pend = null; l.c.send({ f: o }); }
  function pour(line) { const now = Date.now(); if (!line.pend || now - (line.sent || 0) < line.gap || line.load > 8000) return; line.sent = now; const f = line.pend; line.pend = null; line.send(TOPIC + rtc.code + '/a', { all: { f } }); }
  function take(l, d) { if (!d || typeof d !== 'object') return; l.updatedAt = Date.now(); if (d.p && typeof d.p === 'object') { l.presence = d.p; changed(); } if (d.f && typeof d.f === 'object') for (const f of fs) f(l.c.peer, d.f, !!l.c.relay); }
  setInterval(() => { const now = Date.now(); for (const l of links.values()) { if (l.dirty || now - l.beat > 1000) flush(l); if (l.pend) drain(l); } if (rtc.role === 'host') for (const l of lines) pour(l); }, 12);
  setInterval(() => { if (rtc.role !== 'host') return; for (const [k, l] of links) if (l.c.relay && Date.now() - l.updatedAt > 12000) links.delete(k); changed(); }, 500); // 换回直连时“再见”可能丢，没声音的中转自己清掉

  /* 直连 */
  function wire(c, key = c.peer, onOpen) {
    const l = link(c), gone = () => { clearInterval(l.hello); if (links.get(key) === l) { links.delete(key); changed(); } };
    if (!links.get(key)?.c.open) links.set(key, l);
    c.on('open', () => {
      const old = links.get(key); links.set(key, l); if (old && old !== l) l.presence = old.presence;
      try { // 两边约好同一个编号，不用再商量；收到过对方的包才确认能用
        const ch = l.ch = c.peerConnection.createDataChannel('fast', { negotiated: true, id: 100, ordered: false, maxRetransmits: 0 });
        ch.onmessage = e => { l.ok = true; if (e.data === 'hi' || e.data.length > 8000) return; let d; try { d = JSON.parse(e.data); } catch { return; } take(l, { f: d }); };
        let n = 0; l.hello = setInterval(() => { if (++n > 25) return clearInterval(l.hello); if (ch.readyState === 'open') ch.send('hi'); }, 200);
      } catch { }
      flush(l); onOpen?.(l); changed();
    });
    c.on('data', d => take(l, d)); c.on('close', gone); c.on('error', gone); return l;
  }
  function start(want) { // 连上找人的服务器
    return new Promise((ok, no) => {
      const p = peer = new Peer(want, window.PEER_OPTS || ICE), t = setTimeout(() => no({ type: 'timeout' }), 12000);
      p.on('open', v => { clearTimeout(t); if (peer === p && !lines.some(l => l.used)) id = v; ok(p); }); p.on('error', e => { clearTimeout(t); no(e); p.lastError?.(e); });
      p.on('disconnected', () => { if (peer === p && !p.destroyed) setTimeout(() => { if (peer === p && !p.destroyed && p.disconnected) p.reconnect(); }, 1500); });
    });
  }
  /* 中转：客人发到 …/h，房主第一次回到 …/g/客人编号，之后发一份到 …/a 给大家 */
  const relayConn = (line, to, wrap, peerId) => ({ peer: peerId, open: true, relay: true, dataChannel: { get bufferedAmount() { return line.load; } }, send: d => line.send(to, wrap(d)) });
  const closeLines = () => { for (const l of lines) l.close(); lines = []; };
  function hostLines(code) {
    lines = RELAYS.map(u => { const line = mqttLink(u, TOPIC + code + '/h', () => changed(), m => {
      if (typeof m.f !== 'string' || !/^[\w-]{6,64}$/.test(m.f)) return; let l = links.get(m.f); if (m.bye) { if (l?.c.relay) { links.delete(m.f); changed(); } return; }
      if (!l || (m.hi && !l.c.open) || (m.hi && l.c.relay && l.line !== line && Date.now() - l.updatedAt > 3000)) { if (!m.hi || !l && links.size >= 12) return; l = link(relayConn(line, TOPIC + code + '/g/' + m.f, d => ({ d }), m.f), line); links.set(m.f, l); }
      if (l.line !== line) return; l.updatedAt = Date.now(); if (m.hi) l.c.send({ p: mine }); if (m.d) take(l, m.d); changed();
    }); return line; });
  }
  const rtc = {
    role: null, code: '', get url() { return [...links.values()].map(l => l.line?.url || 'direct').join(); }, get via() { return [...links.values()].some(l => l.c.open && l.c.relay) ? 'relay' : 'direct'; }, get lineUp() { return lines.filter(l => l.up).length; },
    // 房主十秒没听到某位客人就当他离开，客人回来会自动接回去
    peers: () => [...links].filter(([, l]) => l.c.open && (rtc.role !== 'host' || Date.now() - l.updatedAt < 10000)).map(([k, l]) => ({ peer: k, presence: l.presence, updatedAt: l.updatedAt, relay: !!l.c.relay })),
    onPeers(h) { hs.push(h); }, onFast(f) { fs.push(f); },
    presence(o) { mine = { ...mine }; for (const k in o) if (o[k] === null) delete mine[k]; else mine[k] = o[k]; for (const l of links.values()) l.dirty = true; },
    fast(o, to) { const told = new Set(); for (const [k, l] of links) { if (to !== undefined && to !== k) continue; if (!shared(l)) { quick(l, o); continue; } if (told.has(l.line)) continue; told.add(l.line); l.line.pend = mix(l.line.pend, to === undefined ? o : { bs: { [k]: o.b } }); pour(l.line); } },
    async host() {
      rtc.close(); for (let i = 0; ; i++) {
        const code = String(1000 + Math.random() * 9000 | 0); let p = null; try { p = await start(PREFIX + code); } catch (e) { if (e.type === 'unavailable-id' && i < 5) { peer?.destroy(); continue; } }
        if (p) p.on('connection', c => { if (links.size < 12 || links.has(c.peer)) wire(c); else c.close(); }); else { peer?.destroy(); peer = null; id = PREFIX + code; }
        rtc.role = 'host'; rtc.code = code; hostLines(code); if (p) return code;
        for (let t = 0; t < 40; t++) { if (rtc.lineUp) return code; await new Promise(r => setTimeout(r, 200)); } rtc.close(); throw { type: 'network' };
      }
    },
    join(code) {
      rtc.close(); const to = PREFIX + code, my = 'g' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36); let done = false, missing = false, found = false, hello = false, hiAt = 0, tries = 0; const mineTimers = timers;
      return new Promise((ok, no) => {
        const t0 = Date.now(), alive = () => mineTimers === timers;
        const end = (e, line) => {
          if (done) return; done = true; clearInterval(tick); clearTimeout(limit); if (e) { if (alive()) rtc.close(); return no(e); } if (!alive()) return no({ type: 'network' });
          for (const l of lines) if (l !== line) l.close(); lines = line ? [line] : []; if (line) { line.used = true; later(5000); } rtc.role = 'guest'; rtc.code = code; changed(); ok(to);
        };
        const direct = () => { const line = lines[0]; if (done && line) { line.send(TOPIC + code + '/h', { f: my, bye: 1 }); setTimeout(() => line.close(), 300); lines = []; } end(null); };
        const attempt = want => start(want).then(p => { if (!alive()) { p.destroy(); return; } found = true; p.lastError = e => { if (e.type === 'peer-unavailable') missing = true; hello = true; }; wire(p.connect(to, { reliable: true, serialization: 'json' }), to, direct); }, () => { hello = true; });
        // 用着中转：过一阵换个编号重新试直连
        const later = ms => { mineTimers.push(setTimeout(() => { if (!alive() || !links.get(to)?.c.relay || ++tries > 8) return; const p = peer; peer = null; p?.destroy(); attempt(my + 'r' + tries); later(5000 + tries * 3000); }, ms)); };
        const why = () => ({ type: missing ? 'peer-unavailable' : found ? 'no-route' : 'network' }), limit = setTimeout(() => end(why()), 20000);
        lines = RELAYS.map(u => { const line = mqttLink(u, [TOPIC + code + '/g/' + my, TOPIC + code + '/a'], () => { }, m => {
          if (m.all && typeof m.all === 'object') { const l = links.get(to); if (!done || l?.line !== line) return; const f = m.all.f; if (f?.bs && typeof f.bs === 'object') { if (Object.hasOwn(f.bs, my)) f.b = f.bs[my]; delete f.bs; } take(l, m.all); return; }
          if (!m.d || typeof m.d !== 'object') return; if (!done) { id = my; links.set(to, link(relayConn(line, TOPIC + code + '/h', d => ({ f: my, d }), to), line)); end(null, line); }
          const l = links.get(to); if (l?.line === line) take(l, m.d);
        }); return line; });
        const tick = setInterval(() => { if (!alive()) return end({ type: 'network' }); if (Date.now() - t0 > 3500) hello = true; if (hello) { hiAt ||= Date.now(); for (const l of lines) if (!l.slow || Date.now() - hiAt > 2500) l.send(TOPIC + code + '/h', { f: my, hi: 1 }); } if (missing && rtc.lineUp && Date.now() - t0 > 9000) end(why()); }, 700);
        attempt(my);
      });
    },
    close() { for (const t of timers) clearTimeout(t); timers = []; if (rtc.role === 'guest') for (const l of links.values()) if (l.c.relay) l.c.relay && l.line.send(TOPIC + rtc.code + '/h', { f: id, bye: 1 }); closeLines(); const p = peer; peer = null; rtc.role = null; rtc.code = ''; mine = {}; for (const l of links.values()) clearInterval(l.hello); links.clear(); id = 'me'; p?.destroy(); changed(); },
    // 实际走的是哪种线路：lan 同一个网络直连，net 外网直连，relay 中转
    async route() {
      let worst = 'lan'; for (const l of links.values()) { if (!l.c.open) continue; if (l.c.relay) return 'relay'; try { const st = await l.c.peerConnection.getStats(); let pair = null; st.forEach(r => { if (r.type === 'candidate-pair' && r.state === 'succeeded' && (r.nominated || r.selected) && (!pair || (r.bytesSent || 0) > (pair.bytesSent || 0))) pair = r; }); if (!pair) continue; const a = st.get(pair.localCandidateId)?.candidateType, b = st.get(pair.remoteCandidateId)?.candidateType; if (a === 'relay' || b === 'relay') return 'relay'; const far = /^(?!10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|127\.|100\.)\d+\.\d+\.\d+\.\d+$/.test(st.get(pair.remoteCandidateId)?.address || ''); if (!/host|prflx/.test(a) || !/host|prflx/.test(b) || far) worst = 'net'; /* prflx 也可能是外网地址 */ } catch { } } return worst;
    }
  };
  addEventListener('pagehide', e => { if (!e.persisted) rtc.close(); });
  return rtc;
}
