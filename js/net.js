// 两台设备一起滑。线路用 rtc.js（和「升级枪战」一样：先直连，不行走中转），这里管房间、对方的位置和比赛。
// 每台设备只算自己的人，把位置发给对方；比赛和缆车的时间以房主的钟为准。
import { runById, LIFT } from './world.js';
const num = (v, a, b, d = 0) => typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d;
const cleanLook = l => l && typeof l === 'object' ? { skin: num(l.skin, 0, 7) | 0, gear: l.gear === 'board' ? 'board' : 'ski', deck: num(l.deck, 0, 5) | 0 } : null;
const me = (() => { const n = Math.random().toString(36).slice(2, 12) + Date.now().toString(36); try { const o = sessionStorage.getItem('xuefeng.gid') || n; sessionStorage.setItem('xuefeng.gid', o); return o; } catch { return n; } })(); // 刷新网页后还是同一个人
export function makeNet(cb) {
  const room = window.Peer && window.makeRtc ? window.makeRtc() : null, S = { role: null, code: '', other: null, offset: 0, lost: 0, busy: false, retry: false }; let mine = {}, owner = null, ownerAt = 0, lastSeen = 0, raceSeen = null, askSeen = null, trying = false, gone = 0;
  const put = o => { Object.assign(mine, o); room.presence({ ...o, now: Date.now() }); };
  const drop = why => { if (S.other) { S.other = null; cb.leave(why); } };
  function hear() {
    if (!S.role) return; const all = room.peers().filter(p => !p.sameTab); let p;
    if (S.role === 'host') { // 只留一位朋友；同一位断线重来时直接接上
      const live = all.filter(q => typeof q.presence.gid === 'string'), fresh = q => Date.now() - q.updatedAt < 9000; p = live.filter(q => q.presence.gid === owner).sort((a, b) => b.updatedAt - a.updatedAt)[0];
      if (!p || !fresh(p)) { if (owner && (Date.now() - ownerAt > 9000 || !p && live.some(fresh))) owner = null; const n = !owner && live.find(fresh); if (n) p = n; else if (!owner) p = null; }
      if (p && fresh(p)) { ownerAt = Date.now(); if (owner !== p.presence.gid) { drop('swap'); owner = p.presence.gid; askSeen = p.presence.ask?.n ?? 0; put({ guest: owner }); } }
      if (!owner) { if (mine.guest) put({ guest: null }); drop('left'); return; }
      if (!p) return;
    } else { p = all[0]; if (!p) return; if (typeof p.presence.guest === 'string' && p.presence.guest !== me && Date.now() - S.joined > 11000) { const c = S.code; api.leave(); cb.full(c); return; } if (!p.presence.look) return; }
    const d = p.presence; if (p.updatedAt === lastSeen && S.other) return; lastSeen = p.updatedAt; gone = 0;
    const look = cleanLook(d.look); if (!look) return; const now = num(d.now, 0, 1e14); if (now) { const o = now - p.updatedAt; if (!S.other || S.fresh) { S.offset = o; S.fresh = false; } else S.offset += o > S.offset ? (o - S.offset) * .5 : (o - S.offset) * .002; }
    if (!S.other) { S.other = { look, buf: [], fin: null }; cb.join(look); } else if (JSON.stringify(look) !== JSON.stringify(S.other.look)) { S.other.look = look; cb.look(look); }
    if (Array.isArray(d.s) && d.s.length >= 14) { const b = S.other.buf, s = d.s.map(v => num(v, -1e5, 1e5)); if (!b.length || now > b[b.length - 1].t) { b.push({ t: now, s }); if (b.length > 30) b.shift(); } }
    if (d.fin && typeof d.fin === 'object') S.other.fin = { id: num(d.fin.id, 0, 1e9), ms: num(d.fin.ms, -1, 1e7, -1) };
    if (S.role === 'guest' && d.race && runById(d.race.run)) { const r = d.race, id = num(r.id, 0, 1e9); if (raceSeen === null) { raceSeen = id; if (r.at < now) return; } else if (raceSeen === id) return; raceSeen = id; cb.race({ id, run: r.run, at: num(r.at, 0, 1e14) - S.offset }); }
    if (S.role === 'host' && d.ask && typeof d.ask.n === 'number' && d.ask.n !== askSeen) { askSeen = d.ask.n; if (runById(d.ask.run)) startRace(d.ask.run); }
  }
  function startRace(run) { const r = { id: Math.random() * 1e8 | 0, run, at: Date.now() + 4600 }; put({ race: r }); cb.race(r); }
  if (room) room.onPeers(hear);
  setInterval(() => { // 掉线检查；客人自动重连
    if (!S.role || trying) return; const idle = Date.now() - lastSeen; S.lost = S.other && idle > 2500 ? idle : 0;
    if (S.role === 'guest' && idle > 5000) { if (!gone) gone = Date.now(); if (Date.now() - gone > 75000) { const w = S.other; api.leave(); if (w) cb.leave('left'); cb.closed(); return; } trying = true; const keep = { ...mine }; room.join(S.code).then(() => { S.fresh = true; if (S.role === 'guest') { room.presence({ ...keep, ...mine, now: Date.now() }); lastSeen = Date.now(); } else room.close(); }, () => { }).finally(() => { trying = false; }); }
  }, 1000);
  const api = {
    ok: !!room, S, put,
    get relay() { return !!room && room.via === 'relay'; },
    async host(look) { api.leave(); const code = await room.host(); S.role = 'host'; S.code = code; owner = null; mine = {}; put({ look, guest: null }); return code; },
    async join(code, look) { api.leave(); mine = {}; await room.join(code); S.role = 'guest'; S.code = code; S.joined = lastSeen = Date.now(); raceSeen = null; S.fresh = true; gone = 0; put({ gid: me, look }); },
    leave() { const had = S.other; S.role = null; S.code = ''; S.other = null; S.lost = 0; S.offset = 0; owner = null; mine = {}; if (room) room.close(); if (had) cb.leave('me'); },
    race(run) { if (S.role === 'host') startRace(run); else put({ ask: { n: Math.random(), run } }); },
    clock: () => (Date.now() + (S.role === 'guest' ? S.offset : 0)) / 1000,
    // 取对方在“稍早一点”的位置，画面才平滑
    sample() {
      const o = S.other; if (!o || !o.buf.length) return null; const b = o.buf, t = Date.now() + S.offset - (api.relay ? 260 : 130); let i = b.length - 1; while (i > 0 && b[i].t > t) i--; const a = b[i], c = b[i + 1]; if (!c) { const p = b[i - 1], s = a.s.slice(), k = p ? Math.min(.25, Math.max(0, t - a.t) / 1000) / Math.max(.03, (a.t - p.t) / 1000) : 0; if (p && k && a.s[11] === p.s[11]) for (const j of [0, 1, 2]) s[j] += (a.s[j] - p.s[j]) * k; return s; }
      const k = Math.max(0, Math.min(1, (t - a.t) / Math.max(1, c.t - a.t))), far = Math.hypot(a.s[0] - c.s[0], a.s[2] - c.s[2]) > 25; if (far || a.s[11] !== c.s[11]) return (k < .5 ? a : c).s; return a.s.map((v, j) => j === 3 ? v + Math.atan2(Math.sin(c.s[3] - v), Math.cos(c.s[3] - v)) * k : j > 10 ? c.s[j] : v + (c.s[j] - v) * k);
    }
  };
  return api;
}
