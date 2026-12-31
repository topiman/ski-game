// 最多 6 台设备一起滑。线路用 rtc.js（和「升级枪战」一样：先直连，不行走中转），这里管房间、别人的位置和比赛。
// 每台设备只算自己的人，把位置发给房主；房主把所有人的位置一起发给每位客人。时间都换算成房主的钟。
import { runById } from './world.js';
export const MAX = 6;
const num = (v, a, b, d = 0) => typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d;
const cleanLook = l => l && typeof l === 'object' ? { skin: num(l.skin, 0, 7) | 0, gear: l.gear === 'board' ? 'board' : 'ski', deck: num(l.deck, 0, 5) | 0 } : null;
const cleanFin = f => f && typeof f === 'object' ? { id: num(f.id, 0, 1e9), ms: num(f.ms, -1, 1e7, -1) } : null;
const cleanState = s => Array.isArray(s) && s.length >= 14 ? s.slice(0, 14).map(v => num(v, -1e5, 1e5)) : null;
const me = (() => { const n = Math.random().toString(36).slice(2, 12) + Date.now().toString(36); try { const o = sessionStorage.getItem('xuefeng.gid') || n; sessionStorage.setItem('xuefeng.gid', o); return o; } catch { return n; } })(); // 刷新网页后还是同一个人
export function makeNet(cb) {
  const room = window.Peer && window.makeRtc ? window.makeRtc() : null;
  // others：编号 → 别人。房主是 0 号，客人是 1–5 号
  const S = { role: null, code: '', slot: 0, others: new Map(), offset: 0, race: null, joined: 0 }; let mine = {}, lastSeen = 0, raceSeen = null, trying = false, gone = 0, fresh = false;
  const put = o => { Object.assign(mine, o); room.presence({ ...o, now: Date.now() }); };
  const follow = (off, o, first) => first ? o : off + (o > off ? (o - off) * .5 : (o - off) * .002); // 两台设备的钟差，取延迟最小的那次
  function meet(slot, look, extra) { const o = { slot, look, buf: [], fin: null, last: Date.now(), ...extra }; S.others.set(slot, o); cb.join(o); return o; }
  function part(o, why) { if (S.others.get(o.slot) !== o) return; S.others.delete(o.slot); cb.leave(o, why); }
  function dress(o, look) { if (JSON.stringify(look) !== JSON.stringify(o.look)) { o.look = look; cb.look(o); } }
  function push(o, t, s) { const b = o.buf; if (!s || b.length && t <= b[b.length - 1].t) return; o.last = Date.now(); b.push({ t, s }); if (b.length > 40) b.shift(); }

  /* 房主：认人、分编号、转发 */
  function hostHear() {
    const all = room.peers().filter(p => !p.sameTab && typeof p.presence.gid === 'string').sort((a, b) => a.updatedAt - b.updatedAt), now = Date.now(), here = new Map(); for (const p of all) here.set(p.presence.gid, p); // 同一个人断线重来，用最新的那条
    for (const o of [...S.others.values()]) if (now - (here.get(o.gid)?.updatedAt ?? o.last) > 9000) part(o, 'left');
    let changed = false;
    for (const [gid, p] of here) {
      const d = p.presence, look = cleanLook(d.look); if (!look || now - p.updatedAt > 9000) continue; let o = [...S.others.values()].find(q => q.gid === gid);
      if (!o) { if (S.others.size >= MAX - 1) { const old = [...S.others.values()].find(q => !here.has(q.gid)); if (!old) continue; part(old, 'left'); } let slot = 1; while (S.others.has(slot)) slot++; o = meet(slot, look, { gid, ask: d.ask?.n ?? 0, seen: 0, off: 0 }); changed = true; }
      if (p.updatedAt === o.seen && p.peer === o.peer) continue; const t = num(d.now, 0, 1e14); if (t) { o.off = follow(o.off, t - p.updatedAt, !o.seen || p.peer !== o.peer); push(o, t - o.off, cleanState(d.s)); } o.seen = p.updatedAt; o.peer = p.peer; o.last = now;
      dress(o, look); o.fin = cleanFin(d.fin); if (d.ask && typeof d.ask.n === 'number' && d.ask.n !== o.ask) { o.ask = d.ask.n; if (runById(d.ask.run)) startRace(d.ask.run); }
    }
    const list = [...S.others.values()], st = {}, members = list.map(o => ({ i: o.slot, gid: o.gid, look: o.look, fin: o.fin })); for (const o of list) { const b = o.buf[o.buf.length - 1]; if (b) st[o.slot] = [Math.round(b.t), ...b.s]; }
    const sig = JSON.stringify([members, st]); if (sig !== hostHear.sig) { hostHear.sig = sig; put({ members, st, full: list.length >= MAX - 1 }); } if (changed) cb.change();
  }
  /* 客人：所有人都从房主那里来 */
  function guestHear() {
    const p = room.peers().find(q => !q.sameTab); if (!p) return; const d = p.presence, look = cleanLook(d.look); if (!look || p.updatedAt === lastSeen) return;
    if (d.bye) { api.leave(); cb.closed('房主把房间关了。'); return; }
    const old = !Array.isArray(d.members), members = old ? [] : d.members.slice(0, MAX - 1).filter(m => m && typeof m === 'object'), self = members.find(m => m.gid === me); lastSeen = p.updatedAt; gone = 0;
    if (!self && !old) { if (d.full && Date.now() - S.joined > 11000) { api.leave(); cb.full(); } return; } // 房主还没认出我
    S.slot = self ? num(self.i, 1, MAX - 1, 1) | 0 : 1; const t = num(d.now, 0, 1e14); if (t) { S.offset = follow(S.offset, t - p.updatedAt, fresh); fresh = false; }
    const host = S.others.get(0) || meet(0, look); dress(host, look); host.fin = cleanFin(d.fin); push(host, t, cleanState(d.s)); host.last = Date.now(); const seen = new Set([0]);
    for (const m of members) { if (m === self) continue; const i = num(m.i, 1, MAX - 1, 0) | 0, l = cleanLook(m.look); if (!i || !l || i === S.slot) continue; seen.add(i); let o = S.others.get(i); if (o && o.gid !== m.gid) { part(o, 'left'); o = null; } o ||= meet(i, l, { gid: m.gid, far: true }); dress(o, l); o.fin = cleanFin(m.fin); const s = d.st?.[i]; if (Array.isArray(s)) push(o, num(s[0], 0, 1e14), cleanState(s.slice(1))); }
    for (const o of [...S.others.values()]) if (!seen.has(o.slot)) part(o, 'left');
    const r = d.race; if (r && runById(r.run)) { const id = num(r.id, 0, 1e9), at = num(r.at, 0, 1e14); if (raceSeen !== id) { const first = raceSeen === null; raceSeen = id; S.race = { id, run: r.run, at: at - S.offset, slots: Array.isArray(r.slots) ? r.slots.slice(0, MAX).map(v => num(v, 0, MAX - 1) | 0) : [0, 1] }; if ((!first || at > t) && S.race.slots.includes(S.slot)) cb.race(S.race); } } else raceSeen ??= 0;
  }
  function startRace(run) { if (api.racing()) return; const r = { id: Math.random() * 1e8 | 0, run, at: Date.now() + 4600, slots: [0, ...[...S.others.keys()].sort()] }; S.race = r; put({ race: r }); cb.race(r); }
  if (room) room.onPeers(() => { if (S.role === 'host') hostHear(); else if (S.role === 'guest') guestHear(); });
  setInterval(() => { // 客人掉线自动重连
    if (S.role !== 'guest' || trying) return; if (Date.now() - lastSeen <= 5000) return; if (!gone) gone = Date.now(); if (Date.now() - gone > 75000) { api.leave(); cb.closed('和房主断开了。'); return; }
    trying = true; const keep = { ...mine }, code = S.code; room.join(code).then(() => { fresh = true; if (S.role === 'guest' && S.code === code) { room.presence({ ...keep, ...mine, now: Date.now() }); lastSeen = S.joined = Date.now(); } else if (!S.role) room.close(); }, () => { }).finally(() => { trying = false; });
  }, 1000);
  const api = {
    ok: !!room, S, put, get count() { return S.role ? S.others.size + 1 : 1; },
    get relay() { return !!room && room.via === 'relay'; },
    async host(look) { api.leave(); const code = await room.host(); S.role = 'host'; S.code = code; S.slot = 0; mine = {}; hostHear.sig = ''; put({ look, members: [] }); return code; },
    async join(code, look) { api.leave(); mine = {}; await room.join(code); S.role = 'guest'; S.code = code; S.slot = 1; S.joined = Date.now(); raceSeen = null; fresh = true; gone = 0; put({ gid: me, look }); lastSeen = Date.now(); },
    leave() { if (!room) return; const bye = S.role === 'host' && S.others.size, had = [...S.others.values()]; S.role = null; S.code = ''; S.offset = 0; S.slot = 0; S.race = null; mine = {}; for (const o of had) part(o, 'me'); if (bye) { room.presence({ bye: 1, now: Date.now() }); setTimeout(() => { if (!S.role) room.close(); }, 200); } else room.close(); },
    race(run) { if (S.role === 'host') startRace(run); else put({ ask: { n: Math.random(), run } }); },
    finOf(slot, id) { const f = slot === S.slot ? mine.fin : S.others.get(slot)?.fin; return f && f.id === id ? f.ms : null; },
    racing() { const r = S.race; return !!r && Date.now() < r.at + 240000 && r.slots.some(i => (i === S.slot || S.others.has(i)) && api.finOf(i, r.id) === null); }, // 还有人在比
    lost: o => Date.now() - o.last > 2500,
    clock: () => (Date.now() + (S.role === 'guest' ? S.offset : 0)) / 1000,
    // 取别人在“稍早一点”的位置，画面才平滑。经过房主转发的多等一会
    sample(o) {
      if (!o.buf.length) return null; const b = o.buf, t = Date.now() + (S.role === 'guest' ? S.offset : 0) - (api.relay ? 260 : 130) * (o.far ? 1.7 : 1); let i = b.length - 1; while (i > 0 && b[i].t > t) i--; const a = b[i], c = b[i + 1]; if (!c) { const p = b[i - 1], s = a.s.slice(), k = p ? Math.min(.25, Math.max(0, t - a.t) / 1000) / Math.max(.03, (a.t - p.t) / 1000) : 0; if (p && k && a.s[11] === p.s[11] && Math.hypot(a.s[0] - p.s[0], a.s[2] - p.s[2]) < 25) for (const j of [0, 1, 2]) s[j] += (a.s[j] - p.s[j]) * k; return s; }
      const k = Math.max(0, Math.min(1, (t - a.t) / Math.max(1, c.t - a.t))), far = Math.hypot(a.s[0] - c.s[0], a.s[2] - c.s[2]) > 25; if (far || a.s[11] !== c.s[11]) return (k < .5 ? a : c).s; return a.s.map((v, j) => j === 3 ? v + Math.atan2(Math.sin(c.s[3] - v), Math.cos(c.s[3] - v)) * k : j > 10 ? c.s[j] : v + (c.s[j] - v) * k);
    }
  };
  return api;
}
