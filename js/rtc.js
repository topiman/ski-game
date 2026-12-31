'use strict';
// 免登录联机：先试 WebRTC 直接相连（PeerJS 的公共服务器只负责按房号帮它们找到对方），
// 三秒半还没连上，就同时试 relay.js 的备用线路，哪条先通用哪条。
// 对外的样子和 Claude 网页里的 room 一样：peers()、onPeers()、presence()。
function makeRtc() {
  const PREFIX = 'xuefeng-xiaodui-', links = new Map(), hs = []; let peer = null, id = 'me', mine = {}, dirty = false, queued = false, beat = 0, lines = [];
  const changed = () => { if (queued) return; queued = true; setTimeout(() => { queued = false; for (const h of hs) h(); }, 0); };
  const self = () => ({ peer: id, presence: mine, sameTab: true, kind: 'viewer', updatedAt: Date.now() });
  const flush = () => { const now = Date.now(); dirty = false; beat = now; for (const l of links.values()) if (l.c.open && (l.c.dataChannel?.bufferedAmount || 0) < 24000 && now - (l.sent || 0) >= (l.c.gap || 0)) { l.sent = now; l.c.send(mine); } else dirty = true; };
  /* 备用线路：客人发到 …/h，房主发到 …/g/客人编号 */
  const topic = code => 'xfxd-ski/v1/' + code;
  const relayConn = (line, to, wrap, peerId) => ({ peer: peerId, open: true, relay: true, gap: 75, dataChannel: { get bufferedAmount() { return line.load; } }, send: d => line.send(to, wrap(d)), on() { }, close() { } });
  const closeLines = () => { for (const l of lines) l.close(); lines = []; };
  function hostLines(code) {
    lines = RELAYS.map(u => { const line = mqttLink(u, topic(code) + '/h', () => changed(), m => {
      if (typeof m.f !== 'string' || !/^[\w-]{6,64}$/.test(m.f)) return; let l = links.get(m.f); if (m.bye) { if (l?.c.relay) { links.delete(m.f); changed(); } return; }
      if (!l || (m.hi && !l.c.open) || (m.hi && l.c.relay && l.line !== line && Date.now() - l.updatedAt > 3000)) { if (!l && links.size >= 7) return; l = { c: relayConn(line, topic(code) + '/g/' + m.f, d => ({ d }), m.f), line, presence: {}, updatedAt: Date.now() }; links.set(m.f, l); flush(); }
      if (l.line !== line) return; l.updatedAt = Date.now(); if (m.hi) line.send(topic(code) + '/g/' + m.f, { d: mine }); if (m.d && typeof m.d === 'object') l.presence = m.d; changed();
    }); return line; });
  }
  setInterval(() => { if (links.size && (dirty || Date.now() - beat > 1000)) flush(); if (rtc.role === 'host') changed(); }, 50);
  function wire(c) {
    const l = { c, presence: {}, updatedAt: Date.now() }; links.set(c.peer, l); const gone = () => { if (links.get(c.peer) === l) { links.delete(c.peer); changed(); } };
    c.on('open', () => { flush(); changed(); }); c.on('data', d => { if (!d || typeof d !== 'object') return; l.presence = d; l.updatedAt = Date.now(); changed(); }); c.on('close', gone); c.on('error', gone);
  }
  function start(want, keep) { // 连上找人的服务器
    if (!keep) rtc.close(); return new Promise((ok, no) => {
      const p = peer = new Peer(want, window.PEER_OPTS || {}), t = setTimeout(() => no({ type: 'timeout' }), 12000);
      p.on('open', v => { clearTimeout(t); id = v; ok(p); }); p.on('error', e => { clearTimeout(t); no(e); p.lastError?.(e); });
      p.on('disconnected', () => { if (peer === p && !p.destroyed) setTimeout(() => { if (peer === p && !p.destroyed && p.disconnected) p.reconnect(); }, 1500); });
    });
  }
  const rtc = {
    rtc: true, role: null, code: '', get via() { return [...links.values()].some(l => l.c.open && l.c.relay) ? 'relay' : 'direct'; }, get lineUp() { return lines.filter(l => l.up).length; },
    // 房主十秒没听到某位客人就先让人机顶上，客人回来会自动接回去；客人这边由游戏自己判断房主是否离开
    peers: () => [self(), ...[...links].filter(([, l]) => l.c.open && (rtc.role !== 'host' || Date.now() - l.updatedAt < 10000)).map(([k, l]) => ({ peer: k, presence: l.presence, sameTab: false, kind: 'viewer', updatedAt: l.updatedAt }))],
    onPeers(h) { hs.push(h); changed(); },
    presence(o) { mine = { ...mine }; for (const k in o) if (o[k] === null) delete mine[k]; else mine[k] = o[k]; dirty = true; return Promise.resolve(); },
    async host() {
      for (let i = 0; ; i++) {
        const code = String(1000 + Math.random() * 9000 | 0); let p = null; try { p = await start(PREFIX + code); } catch (e) { if (e.type === 'unavailable-id' && i < 5) continue; }
        if (p) p.on('connection', c => { if (links.size < 7 || links.has(c.peer)) wire(c); else c.close(); }); else { peer?.destroy(); peer = null; id = PREFIX + code; }
        rtc.role = 'host'; rtc.code = code; hostLines(code); if (p) return code;
        for (let t = 0; t < 40; t++) { if (rtc.lineUp) return code; await new Promise(r => setTimeout(r, 200)); } rtc.close(); throw { type: 'network' };
      }
    },
    join(code) {
      rtc.close(); const to = PREFIX + code, my = 'g' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36); let done = false, missing = false, found = false, hello = false;
      return new Promise((ok, no) => {
        const t0 = Date.now(), end = (e, line) => { if (done) return; done = true; clearInterval(tick); clearTimeout(limit); if (e) { rtc.close(); return no(e); } for (const l of lines) if (l !== line) l.close(); lines = line ? [line] : []; if (line) { const p = peer; peer = null; p?.destroy(); } rtc.role = 'guest'; rtc.code = code; changed(); ok(to); };
        const why = () => ({ type: missing ? 'peer-unavailable' : found ? 'no-route' : 'network' });
        const limit = setTimeout(() => end(why()), 20000);
        lines = RELAYS.map(u => { const line = mqttLink(u, topic(code) + '/g/' + my, () => { }, m => {
          if (!m.d || typeof m.d !== 'object') return; if (!done) { id = my; links.clear(); links.set(to, { c: relayConn(line, topic(code) + '/h', d => ({ f: my, d }), to), line, presence: m.d, updatedAt: Date.now() }); end(null, line); return; }
          const l = links.get(to); if (l?.line === line) { l.presence = m.d; l.updatedAt = Date.now(); changed(); }
        }); return line; });
        const tick = setInterval(() => { if (!hello && Date.now() - t0 > 3500) hello = true; if (hello) for (const l of lines) l.send(topic(code) + '/h', { f: my, hi: 1 }); if (missing && rtc.lineUp && Date.now() - t0 > 9000) end(why()); }, 700);
        start(my, true).then(p => { if (done) return; found = true; p.lastError = e => { if (e.type === 'peer-unavailable') missing = true; hello = true; }; const c = p.connect(to, { reliable: true, serialization: 'json' }); wire(c); c.on('open', () => end(null)); }, () => { hello = true; });
      });
    },
    close() { if (rtc.role === 'guest') for (const l of links.values()) if (l.c.relay) l.line.send(topic(rtc.code) + '/h', { f: id, bye: 1 }); closeLines(); const p = peer; peer = null; rtc.role = null; rtc.code = ''; mine = {}; links.clear(); id = 'me'; p?.destroy(); changed(); }
  };
  addEventListener('pagehide', e => { if (!e.persisted) rtc.close(); });
  return rtc;
}
