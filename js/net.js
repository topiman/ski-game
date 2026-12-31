// 最多 6 台设备一起滑。线路用 rtc.js（和「升级枪战」一样：先直连，不行走中转），这里管房间、别人的位置和比赛。
// 每台设备只算自己的人，把位置发给房主，房主马上转发给其他客人。时间都换算成房主的钟。
// 位置带着速度和时刻，收到的人推算出“他现在在哪”，所以画面上看不出网络的延迟。
import { runById, groundY, rampY } from './world.js?v=7';
export const MAX = 6;
const num = (v, a, b, d = 0) => typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d;
const cleanLook = l => l && typeof l === 'object' ? { skin: num(l.skin, 0, 7) | 0, gear: l.gear === 'board' ? 'board' : 'ski', deck: num(l.deck, 0, 5) | 0, helmet: num(l.helmet, 0, 5) | 0, goggle: num(l.goggle, 0, 5) | 0, glove: num(l.glove, 0, 5) | 0, coat: num(l.coat, 0, 5) | 0 } : null;
const cleanFin = f => f && typeof f === 'object' ? { id: num(f.id, 0, 1e9), ms: num(f.ms, -1, 1e7, -1) } : null;
const cleanState = s => Array.isArray(s) && s.length >= 17 ? Array.from({ length: 30 }, (_, i) => num(s[i], -1e5, 1e5)) : null;
const me = (() => { const n = Math.random().toString(36).slice(2, 12) + Date.now().toString(36); try { const o = sessionStorage.getItem('xuefeng.gid') || n; sessionStorage.setItem('xuefeng.gid', o); return o; } catch { return n; } })(); // 刷新网页后还是同一个人
export function makeNet(cb) {
  const room = window.Peer && window.makeRtc ? window.makeRtc() : null;
  // others：编号 → 别人。房主是 0 号，客人是 1–5 号
  const S = { role: null, code: '', slot: 0, others: new Map(), offset: 0, rtt: 0, route: '', synced: false, race: null, joined: 0 }; let mine = {}, lastSeen = 0, raceSeen = null, trying = false, gone = 0, pings = [], pingAt = 0, fwd = null;
  const put = o => { Object.assign(mine, o); room.presence(o); }, clockMs = () => Date.now() + (S.role === 'guest' ? S.offset : 0);
  function meet(slot, look, extra) { const o = { slot, look, cur: null, sm: null, fin: null, last: Date.now(), ...extra }; S.others.set(slot, o); cb.join(o); return o; }
  function part(o, why) { if (S.others.get(o.slot) !== o) return; S.others.delete(o.slot); cb.leave(o, why); }
  function dress(o, look) { if (JSON.stringify(look) !== JSON.stringify(o.look)) { o.look = look; cb.look(o); } }
  function push(o, a) { // a：[时刻, ...位置]
    if (!Array.isArray(a)) return false; const s = cleanState(a.slice(1)), now = clockMs(), t = Math.min(num(a[0], 0, 1e14), now + 40); if (!s || o.cur && t <= o.cur.t && t > o.cur.t - 5000) return false; o.last = Date.now(); o.cur = { t, s }; return true;
  }
  /* 快速通道：位置和对时 */
  // 换了线路，旧线路量到的延迟马上作废
  function fast(from, d, relay) {
    const now = Date.now(); if (typeof d.a === 'number') room.fast({ b: [d.a, now] }, from);
    if (Array.isArray(d.b)) { const sent = num(d.b[0], 0, 1e14), rtt = now - sent; if (rtt < 0 || rtt > 5000) return; pings = pings.filter(p => p.from !== from || p.relay === relay); pings.push({ from, relay, rtt, off: num(d.b[1], 0, 1e14) + rtt / 2 - now, at: now }); if (pings.length > 60) pings.shift(); const open = room.peers().map(p => p.peer), near = pings.filter(p => now - p.at < 12000 && (p.from === from || open.includes(p.from))), med = l => l.sort((x, y) => x - y)[l.length >> 1]; S.rtt = Math.max(...[...new Set(near.map(p => p.from))].map(f => med(near.filter(p => p.from === f).slice(-7).map(p => p.rtt))));
      if (S.role === 'guest') { const best = near.reduce((x, y) => y.rtt < x.rtt ? y : x).off; if (!S.synced || Math.abs(best - S.offset) > 500) { S.offset = best; S.synced = true; guestHear(); } else S.offset += (best - S.offset) * .2; } }
    if (S.role === 'host' && d.g) { const o = [...S.others.values()].find(q => q.peer === from); if (o && push(o, d.g)) forward(o.slot, [Math.round(o.cur.t), ...o.cur.s]); }
    if (S.role === 'guest' && S.synced && d.s && typeof d.s === 'object') for (const o of S.others.values()) if (d.s[o.slot]) push(o, d.s[o.slot]);
  }
  function forward(slot, a) { if (fwd) { fwd[slot] = a; return; } fwd = { [slot]: a }; setTimeout(() => { const s = fwd; fwd = null; if (S.role === 'host') room.fast({ s }); }, 4); } // 四毫秒内到的并成一包

  /* 房主：认人、分编号、转发 */
  function hostHear() {
    const all = room.peers().filter(p => typeof p.presence.gid === 'string').sort((a, b) => a.updatedAt - b.updatedAt), now = Date.now(), here = new Map(); for (const p of all) here.set(p.presence.gid, p); // 同一个人断线重来，用最新的那条
    for (const o of [...S.others.values()]) if (now - (here.get(o.gid)?.updatedAt ?? o.last) > 9000) part(o, 'left');
    let changed = false;
    for (const [gid, p] of here) {
      const d = p.presence, look = cleanLook(d.look); if (!look || now - p.updatedAt > 9000) continue; let o = [...S.others.values()].find(q => q.gid === gid);
      if (!o) { if (S.others.size >= MAX - 1) { const old = [...S.others.values()].find(q => !here.has(q.gid)); if (!old) continue; part(old, 'left'); } let slot = 1; while (S.others.has(slot)) slot++; o = meet(slot, look, { gid, ask: d.ask?.n ?? 0 }); changed = true; }
      o.peer = p.peer; if (d === o.seen) continue; o.seen = d;
      dress(o, look); o.fin = cleanFin(d.fin); if (d.ask && typeof d.ask.n === 'number' && d.ask.n !== o.ask) { o.ask = d.ask.n; if (runById(d.ask.run)) startRace(d.ask.run, !!d.ask.items); }
    }
    const list = [...S.others.values()], members = list.map(o => ({ i: o.slot, gid: o.gid, look: o.look, fin: o.fin })), sig = JSON.stringify(members); if (sig !== hostHear.sig) { hostHear.sig = sig; put({ members, full: list.length >= MAX - 1 }); } if (changed) cb.change();
  }
  /* 客人：所有人都从房主那里来 */
  function guestHear() {
    const p = room.peers()[0]; if (!p) return; const d = p.presence, look = cleanLook(d.look); lastSeen = p.updatedAt; gone = 0; if (!look) return;
    if (d.bye) { api.leave(); cb.closed('房主把房间关了。'); return; }
    const members = (Array.isArray(d.members) ? d.members : []).slice(0, MAX - 1).filter(m => m && typeof m === 'object'), self = members.find(m => m.gid === me);
    if (!self) { if (d.full && Date.now() - S.joined > 11000) { api.leave(); cb.full(); } return; } // 房主还没认出我
    if (!S.synced) return; S.slot = num(self.i, 1, MAX - 1, 1) | 0; const t = clockMs();
    const host = S.others.get(0) || meet(0, look); dress(host, look); host.fin = cleanFin(d.fin); const seen = new Set([0]);
    for (const m of members) { if (m === self) continue; const i = num(m.i, 1, MAX - 1, 0) | 0, l = cleanLook(m.look); if (!i || !l || i === S.slot) continue; seen.add(i); let o = S.others.get(i); if (o && o.gid !== m.gid) { part(o, 'left'); o = null; } o ||= meet(i, l, { gid: m.gid }); dress(o, l); o.fin = cleanFin(m.fin); }
    for (const o of [...S.others.values()]) if (!seen.has(o.slot)) part(o, 'left');
    const r = d.race; if (r && runById(r.run)) { const id = num(r.id, 0, 1e9), at = num(r.at, 0, 1e14); if (raceSeen !== id) { const first = raceSeen === null; raceSeen = id; S.race = { id, run: r.run, items: !!r.items, at: at - S.offset, slots: Array.isArray(r.slots) ? r.slots.slice(0, MAX).map(v => num(v, 0, MAX - 1) | 0) : [0, 1] }; if ((!first || at > t) && S.race.slots.includes(S.slot)) cb.race(S.race); } } else raceSeen ??= 0;
  }
  function startRace(run, items) { if (api.racing()) return; const r = { id: Math.random() * 1e8 | 0, run, at: Date.now() + 4600, slots: [0, ...[...S.others.keys()].sort()], items: !!items }; S.race = r; put({ race: r }); cb.race(r); }
  if (room) room.onPeers(() => { if (S.role === 'host') hostHear(); else if (S.role === 'guest') guestHear(); });
  if (room) room.onFast((from, d, relay) => { if (S.role) fast(from, d, relay); });
  setInterval(() => { if (!S.role || !room) return; const now = Date.now(); if (S.role === 'guest') { const p = room.peers()[0]; if (p) lastSeen = Math.max(lastSeen, p.updatedAt); } if (now - pingAt > (pings.length < 12 ? 150 : 1000)) { pingAt = now; room.fast({ a: now }); } }, 50);
  setInterval(() => { if (S.role && S.others.size) room.route().then(r => { S.route = r; }); }, 1000);
  setInterval(() => { // 客人掉线自动重连
    if (S.role !== 'guest' || trying) return; if (Date.now() - lastSeen <= 3500) return; if (!gone) gone = Date.now(); if (Date.now() - gone > 75000) { api.leave(); cb.closed('和房主断开了。'); return; }
    trying = true; const keep = { ...mine }, code = S.code; room.join(code).then(() => { pings = []; if (S.role === 'guest' && S.code === code) { room.presence({ ...keep, ...mine }); lastSeen = S.joined = Date.now(); } else if (!S.role) room.close(); }, () => { }).finally(() => { trying = false; });
  }, 1000);
  const api = {
    ok: !!room, S, room, put, get count() { return S.role ? S.others.size + 1 : 1; },
    get relay() { return !!room && (room.via === 'relay' || S.route === 'relay'); },
    state(s) { if (S.role === 'host') forward(0, [Date.now(), ...s]); else if (S.synced) room.fast({ g: [Math.round(clockMs()), ...s] }); },
    async host(look) { api.leave(); const code = await room.host(); S.role = 'host'; S.code = code; S.slot = 0; mine = {}; hostHear.sig = ''; put({ look, members: [] }); return code; },
    async join(code, look) { api.leave(); mine = {}; await room.join(code); S.role = 'guest'; S.code = code; S.slot = 1; S.joined = Date.now(); raceSeen = null; gone = 0; put({ gid: me, look }); lastSeen = Date.now(); },
    leave() { if (!room) return; const bye = S.role === 'host' && S.others.size, had = [...S.others.values()]; S.role = null; S.code = ''; S.offset = 0; S.rtt = 0; S.route = ''; S.synced = false; pings = []; S.slot = 0; S.race = null; mine = {}; for (const o of had) part(o, 'me'); if (bye) { room.presence({ bye: 1 }); setTimeout(() => { if (!S.role) room.close(); }, 200); } else room.close(); },
    race(run, items) { if (S.role === 'host') startRace(run, items); else put({ ask: { n: Math.random(), run, items: !!items } }); },
    finOf(slot, id) { const f = slot === S.slot ? mine.fin : S.others.get(slot)?.fin; return f && f.id === id ? f.ms : null; },
    racing() { const r = S.race; return !!r && Date.now() < r.at + 480000 && r.slots.some(i => (i === S.slot || S.others.has(i)) && api.finOf(i, r.id) === null); }, // 还有人在比
    lost: o => Date.now() - o.last > 2500,
    clock: () => (Date.now() + (S.role === 'guest' ? S.offset : 0)) / 1000,
    // 推算别人此刻的位置：上次的位置 + 速度 × 过去的时间，再把误差慢慢抹平，不会一跳一跳
    sample(o, dt) {
      const c = o.cur; if (!c) return null; const s = c.s, age = Math.max(0, Math.min(.7, (clockMs() - c.t) / 1000)), x = s[0] + s[14] * age, z = s[2] + s[16] * age, on = s[11] === 1; let y = s[1] + (on ? s[15] * age : 0);
      if (on) { const g = groundY(x, z) + rampY(x, z); if (s[6]) y = Math.max(g, y - 4.9 * age * age); else if (Math.abs(g - y) < 3) y = g; }
      let m = o.sm; if (!m || m[11] !== s[11] || Math.hypot(m[0] - x, m[2] - z) > 14) return o.sm = [x, y, z, ...s.slice(3)];
      const k = 1 - Math.exp(-dt * 11), a = 1 - Math.exp(-dt * 16); m[0] += s[14] * dt; m[2] += s[16] * dt; m[0] += (x - m[0]) * k; m[2] += (z - m[2]) * k; m[1] += (y - m[1]) * (1 - Math.exp(-dt * 24)); m[3] += Math.atan2(Math.sin(s[3] - m[3]), Math.cos(s[3] - m[3])) * a; m[4] += (s[4] - m[4]) * a; m[5] += (s[5] - m[5]) * a;
      for (const j of [7, 8]) m[j] = Math.abs(s[j] - m[j]) > 3 ? s[j] : m[j] + (s[j] - m[j]) * a; m[6] = s[6]; for (let j = 9; j < s.length; j++) m[j] = s[j]; return m;
    }
  };
  return api;
}
