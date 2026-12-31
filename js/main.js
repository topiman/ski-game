import { RUNS, RAMPS, STARS, LIFT, FINISH_Z, FOOT_Z, BASE_Z, rampLocal, runById, runAt, lateral, centerX, trackYaw, groundY, rampY, grad, cabinPos, cabinPhase, nextCabin, clamp, lerp, smooth } from './world.js?v=7';
import { makePlayer, place, step, pilot, GEAR, wrap, touch, shove, spring, slip, knock, smash } from './physics.js?v=7';
import { build, makeSpray, makeTrail, textTexture } from './scene.js?v=7';
import { SKINS, DECKS, WEAR, deckCanvas, makeRider } from './rider.js?v=7';
import { makeNet, MAX } from './net.js?v=7';
import { ITEMS, PADS, MEN, KINDS, kindOf } from './items.js?v=7';
import { makeProps, model } from './props.js?v=7';
import * as snd from './audio.js?v=7';
const $ = id => document.getElementById(id), T = THREE, { sfx } = snd, UP = new T.Vector3(0, 1, 0);
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('xuefeng.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('xuefeng.' + k, JSON.stringify(v)); } catch { } } };
const saved = store.get('look', {}), look = { skin: clamp(saved.skin | 0, 0, SKINS.length - 1), gear: saved.gear === 'board' ? 'board' : 'ski', deck: clamp(saved.deck | 0, 0, DECKS.length - 1), ...Object.fromEntries(Object.keys(WEAR).map(k => [k, clamp(saved[k] | 0, 0, WEAR[k].length - 1)])) }, best = store.get('best2', {}); let starTotal = store.get('stars', 0) | 0; snd.setMuted(!!store.get('muted', false));
const G = build($('view')), { camera, scene, renderer } = G, spray = makeSpray(scene), props = makeProps(scene);

/* 画面大小和流畅度：慢的设备自动降一点清晰度 */
let dpr = Math.min(devicePixelRatio || 1, 2), slow = 0, W = 1, Hh = 1;
function resize() { W = innerWidth; Hh = innerHeight; renderer.setPixelRatio(dpr); renderer.setSize(W, Hh, false); camera.aspect = W / Hh; } addEventListener('resize', resize); resize();

/* 人 */
const P = makePlayer(look.gear), gone = new Map(); let rider = makeRider(look), trail = makeTrail(scene); scene.add(rider.root);
let itemsOn = !!store.get('items', false), lastItems = false, held = null, magnetT = 0, fullT = 0; const taken = new Map(), menGone = new Map(), drops = [], shots = [];
let mode = 'menu', view = 'menu', run = null, timer = null, race = null, cabin = -1, combo = 0, comboT = 0, offT = 0, freeze = false, editing = false, toastT = 0, camYaw = 0, camPitch = .28, orbit = 0, orbitP = 0, camInit = true, snapPose = true; // mode：menu / ski / wait / lift
const TINT = ['#c2371b', '#1f6fd0', '#1d8348', '#8e44c9', '#b0336f', '#7a5a10'], trails = [];
// 同一个房间里皮肤一样的人，按编号加上 1号、2号，每台设备看到的名字都一样
const nameOf = slot => { const all = [[net.S.slot, look.skin], ...[...net.S.others.values()].map(o => [o.slot, o.look.skin])].sort((a, b) => a[0] - b[0]), mine = all.find(a => a[0] === slot); if (!mine) return '朋友'; const same = all.filter(a => a[1] === mine[1]); return SKINS[mine[1]].name + (same.length > 1 ? same.indexOf(mine) + 1 + '号' : ''); };
const redress = () => { scene.remove(rider.root); rider = makeRider(look); scene.add(rider.root); P.gear = look.gear; snapPose = true; store.set('look', look); if (net.S.role) net.put({ look: { ...look } }); retag(); };
const toast = (t, ms = 1700) => { $('toast').textContent = t; $('toast').classList.add('on'); toastT = performance.now() + ms; };
const show = (...ids) => { for (const id of ['menu', 'net', 'runs', 'pause', 'end']) $(id).hidden = !ids.includes(id); view = ids[0] || 'play'; $('hud').hidden = mode === 'menu' || editing && view === 'menu'; if (view !== 'play') releaseAll(); };
const fmt = ms => { const s = ms / 1000, m = Math.floor(s / 60); return m + ':' + (s - m * 60).toFixed(2).padStart(5, '0'); };

/* 联机 */
const net = makeNet({
  join(o) { dressUp(o); retag(); toast(`${nameOf(o.slot)}来了！`); sfx.win(); netUI(); }, look(o) { dressUp(o); retag(); }, change() { netUI(); },
  leave(o, why) { if (o.v) scene.remove(o.v.rider.root, o.v.tag); trails[o.slot]?.clear(); if (why === 'left') toast(`${SKINS[o.look.skin].name}离开了`); retag(); netUI(); },
  race(r) { beginRace(r); }, full() { toast('这个房间已经满了', 3000); netUI(`这个房间已经有 ${MAX} 个人了，请让朋友重新开一个。`); }, closed(why) { toast(why, 3000); netUI(why); }
});
function dressUp(o) { if (o.v) scene.remove(o.v.rider.root, o.v.tag); trails[o.slot] ||= makeTrail(scene); o.v = { rider: makeRider(o.look), tag: new T.Sprite(new T.SpriteMaterial({ depthTest: false, sizeAttenuation: false, transparent: true })), label: '', snap: true, n: new T.Vector3(0, 1, 0), s: o.v?.s || null }; o.v.tag.scale.set(.13, .04, 1); o.v.tag.renderOrder = 9; o.v.rider.root.visible = o.v.tag.visible = false; scene.add(o.v.rider.root, o.v.tag); }
function retag() { for (const o of net.S.others.values()) { const n = nameOf(o.slot), v = o.v; if (!v || v.label === n) continue; v.label = n; v.tag.material.map?.dispose(); v.tag.material.map = textTexture(n, { bg: TINT[o.slot], w: 256, h: 80, size: 44, r: 24 }); v.tag.material.needsUpdate = true; } }
let busy = false;
function netUI(msg) {
  const S = net.S, on = !!S.role; $('setup').hidden = on; $('invite').hidden = !on || net.count >= MAX; $('nstart').hidden = !on; $('nleave').textContent = on ? (S.role === 'host' ? '关闭房间' : '退出房间') : '返回'; for (const b of ['nopen', 'njoin']) $(b).disabled = busy || !net.ok; $('nleave').disabled = busy && !on;
  if (on) drawInvite(S.code); $('crew').hidden = !on; $('crew').replaceChildren(...(on ? [S.slot, ...S.others.keys()].sort() : []).map(i => { const d = document.createElement('span'); d.textContent = nameOf(i) + (i === S.slot ? '（你）' : ''); d.style.background = TINT[i]; return d; }));
  $('netmsg').textContent = msg || (!net.ok ? '联机功能没有加载成功，请刷新网页再试。' : S.others.size ? `已经来了 ${net.count} 个人${net.count < MAX ? `，还能再来 ${MAX - net.count} 个` : '，房间满了'}。${net.relay ? '有设备没能直连，正在走中转线路，可能慢一点。' : ''}在“选一条滑道”里可以一起比赛。` : S.role === 'host' ? '房间开好了。朋友用 iPad 相机扫二维码就能进来，也可以打开游戏输入房号。' : on ? '已经进房间，正在等房主的画面…' : `一个人开房间，其他人扫码或输入房号进来，最多 ${MAX} 个人，不用登录。`);
  $('pnet').textContent = on ? `房间 ${S.code}` : '和朋友一起滑';
}
let drawn = ''; function drawInvite(code) { if (drawn === code) return; drawn = code; $('code').textContent = code; const q = qrcode(0, 'M'); q.addData(location.href.split('#')[0].split('?')[0] + '#' + code); q.make(); const n = q.getModuleCount(), c = $('qr'), k = 6; c.width = c.height = (n + 4) * k; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#17324d'; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) g.fillRect((x + 2) * k, (y + 2) * k, k, k); }
async function openRoom() { if (busy) return; busy = true; netUI('正在开房间…'); try { await net.host({ ...look }); busy = false; netUI(); } catch { busy = false; netUI('现在连不上联机服务器，请检查网络再试。'); } }
const WHY = { 'peer-unavailable': '没有找到这个房间，请看看房号对不对，朋友是不是还开着页面。如果都对，两台都刷新一下网页再试。', 'no-route': '找到房间了，但两台设备连不上。请两台连同一个 Wi-Fi 或手机热点再试。' };
async function joinRoom(code) { if (busy) return; if (!/^\d{4}$/.test(code)) return netUI('房号是 4 位数字。'); busy = true; netUI('正在进房间，最多等 20 秒…'); try { await net.join(code, { ...look }); busy = false; netUI(); } catch (e) { busy = false; netUI(WHY[e?.type] || '现在连不上联机服务器，请检查网络再试。'); } }

/* 去哪里 */
function reset() { trail.clear(); timer = null; offT = 0; cabin = -1; camInit = true; snapPose = true; orbit = orbitP = 0; run = null; held = null; magnetT = 0; }
function goRun(r, u = 0) { mode = 'ski'; reset(); const z = r.start - 14; place(P, centerX(r, z) + u, z, trackYaw(r, z)); show(); }
function goTop() { mode = 'ski'; reset(); place(P, LIFT.x - 5 + (net.S.slot - 2.5) * 1.6, 34, 0); show(); }
function goBase() { mode = 'ski'; reset(); place(P, 14, BASE_Z - 22, 0); show(); }
function callLift() { quitRace(); mode = 'wait'; trail.clear(); timer = null; const c = nextCabin(net.clock() + .5); cabin = c.i; place(P, LIFT.x + 3.4 + net.S.slot % 2 * 1.2, LIFT.z0 - 1 - (net.S.slot >> 1) * 1.1, -Math.PI / 2); P.y += .18; snapPose = true; camInit = true; orbit = 0; toast('缆车马上来…'); show(); }
function arrive() { goTop(); toast('到山顶了！'); setTimeout(() => { if (mode === 'ski' && view === 'play' && !race && P.z < 60) openRuns(); }, 900); }
function backToRun() { const r = race ? race.r : runAt(P.x, P.z, 60) || RUNS.reduce((a, b) => Math.abs(lateral(a, P.x, clamp(P.z, a.start, a.finish))) < Math.abs(lateral(b, P.x, clamp(P.z, b.start, b.finish))) ? a : b); const z = clamp(P.z, r.start - 14, r.finish - 12); trail.clear(); camInit = snapPose = true; offT = 0; place(P, centerX(r, z), z, trackYaw(r, z)); }

/* 比赛 */
function beginRace(r) { const R = runById(r.run); clearItems(); lastItems = !!r.items; race = { ...r, r: R, my: null, seen: 9, names: new Map(r.slots.map(i => [i, nameOf(i)])) }; result = null; mode = 'ski'; reset(); const z = R.start - 9; place(P, centerX(R, z) + (r.slots.length / 2 - .5 - r.slots.indexOf(net.S.slot)) * -(r.slots.length > 3 ? 1.9 : 3), z, trackYaw(R, z)); race.id = r.id; freeze = true; editing = false; show(); sfx.tap(); }
function quitRace() { if (!race) return; if (race.my === null) net.put({ fin: { id: race.id, ms: -1 } }); race = null; freeze = false; $('count').hidden = true; }
function raceTick() {
  if (!race) return; const left = race.at - Date.now();
  if (freeze) { const n = Math.ceil(left / 1000); if (left <= 0) { freeze = false; $('count').textContent = '出发！'; $('count').style.fontSize = '110px'; sfx.go(); setTimeout(() => { $('count').hidden = true; $('count').style.fontSize = ''; }, 800); } else if (n <= 3 && n !== race.seen) { race.seen = n; $('count').hidden = false; $('count').textContent = n; sfx.tick(); } else if (n > 3 && race.seen === 9) { race.seen = 8; toast(`${race.items ? '道具赛' : '比赛'}：${race.r.name}`, 1300); } }
  if (race.my === null && !freeze && P.z >= race.r.finish && !P.crash) { race.my = Date.now() - race.at; net.put({ fin: { id: race.id, ms: race.my } }); record(race.r, race.my, race.items); sfx.win(); toast(fmt(race.my), 2600); const R = race; setTimeout(() => { if (race !== R) return; result = R; result.sig = ''; lastRace = R.r.id; race = null; showEnd(); show('end'); }, 1100); }
}
// 成绩单：自己到终点就先出来，别人到了再补上
function showEnd() {
  if (!result) return; const { id, r, my, slots, names } = result, here = i => i === net.S.slot || net.S.others.has(i), rows = slots.map(i => { const ms = i === net.S.slot ? my : net.finOf(i, id); return { i, ms: ms > 0 ? ms : null, wait: ms === null && here(i) }; }).sort((a, b) => (a.ms ?? 1e9 + (a.wait ? 0 : 1)) - (b.ms ?? 1e9 + (b.wait ? 0 : 1))), left = rows.filter(q => q.wait).length, busyRace = net.racing(), sig = JSON.stringify([rows, busyRace, net.count]); if (sig === result.sig) return; result.sig = sig;
  const place = 1 + rows.filter(q => q.ms !== null && q.ms < my).length, tie = rows.filter(q => q.ms === my).length > 1, duo = slots.length === 2; $('end').querySelector('h2').textContent = left && place === 1 ? '你第一个到终点！' : place === 1 ? tie ? '同时到达！' : '你赢了！' : duo ? `${names.get(rows[0].i)}赢了！` : `你是第 ${place} 名`; $('end').querySelector('p').textContent = r.name + (left ? `，还有 ${left} 个人在滑` : place > 1 && rows[0].ms ? `，离第一名 ${((my - rows[0].ms) / 1000).toFixed(2)} 秒` : '，比赛结束');
  $('ranks').replaceChildren(...rows.map((q, k) => { const d = document.createElement('div'), a = document.createElement('span'), b = document.createElement('span'); d.className = q.ms !== null && q.ms === rows[0].ms ? 'w' : ''; a.textContent = `${q.ms === null ? '' : 1 + rows.filter(e => e.ms !== null && e.ms < q.ms).length + '. '}${names.get(q.i)}${q.i === net.S.slot ? '（你）' : ''}`; b.textContent = q.ms !== null ? fmt(q.ms) : q.wait ? '还在滑' : '未完成'; d.append(a, b); return d; })); $('again').disabled = busyRace || !net.S.others.size; $('again').textContent = busyRace ? '等大家到终点' : '再比一次';
}
function askRace(id, items = itemsOn) { quitRace(); if (net.racing()) { toast('上一局还没比完，等大家到终点', 2200); return; } net.race(id, items); show(); }
let lastRace = 'snake', result = null;
const bestKey = (r, items) => r.id + (items ? '+' : ''); function record(r, ms, items) { const k = bestKey(r, items); if (!best[k] || ms < best[k]) { best[k] = Math.round(ms); store.set('best2', best); return true; } return false; }

/* 选滑道 */
function openRuns() {
  for (const b of $('rule').children) { b.classList.toggle('on', +b.dataset.v === +itemsOn); b.onclick = () => { itemsOn = b.dataset.v === '1'; store.set('items', itemsOn); clearItems(); sfx.tap(); openRuns(); }; }
  $('legend').hidden = !itemsOn; if (itemsOn && !$('legend').children.length) $('legend').replaceChildren(...Object.entries(KINDS).map(([k, v]) => { const d = document.createElement('div'), i = new Image(), p = document.createElement('p'), b = document.createElement('b'); i.src = icon(k); i.alt = ''; b.textContent = v.name; p.append(b, v.note); d.append(i, p); return d; }));
  $('runtip').textContent = net.S.others.size ? '点“去滑”自己过去，点“比赛”大家一起出发。' : '点一下就到起点，过了起点自动计时。'; $('runclose').textContent = mode === 'menu' ? '返回' : '先不选，自己逛逛';
  $('runlist').replaceChildren(...RUNS.map(r => {
    const d = document.createElement('div'); d.className = 'run'; const pts = []; for (let z = r.start; z <= r.finish; z += 8) pts.push(`${(23 + clamp((centerX(r, z) - r.lane) * .42, -19, 19)).toFixed(1)},${(5 + (z - r.start) / (r.finish - r.start) * 94).toFixed(1)}`); const c = r.color;
    d.innerHTML = `<svg viewBox="0 0 46 104" fill="none" stroke-linecap="round" stroke-linejoin="round"><polyline points="${pts.join(' ')}" stroke="#fff" stroke-width="${8 + r.half * .25}"/><polyline points="${pts.join(' ')}" stroke="${c}" stroke-width="3.5"/></svg><div><b>${r.name}</b><em style="color:${c}">${r.level}</em><p>${r.note}</p>${best[bestKey(r, itemsOn)] ? `<small>最快 ${fmt(best[bestKey(r, itemsOn)])}</small>` : ''}</div><div></div>`;
    const go = document.createElement('button'); go.textContent = '去滑'; go.onclick = () => { sfx.tap(); quitRace(); goRun(r); }; d.lastChild.append(go); if (net.S.others.size) { const b = document.createElement('button'); b.className = 'r'; b.textContent = '比赛'; b.onclick = () => askRace(r.id); d.lastChild.append(b); } return d;
  })); show('runs');
}

/* 主页：换皮肤 */
let tab = 'skin'; const SHOT = { skin: [[.55, 1.2, 2.75], [0, 1.1, 0]], helmet: [[.75, 1.75, 2.1], [0, 1.33, .06]], goggle: [[.35, 1.35, 1.75], [0, 1.25, .1]], glove: [[.75, 1.25, 1.5], [.35, .87, .3]], coat: [[.7, 1.1, 2.6], [0, .88, .1]] };
const shoot = (() => { // 给穿戴好的人拍一张小照片
  const s = new T.Scene(), cam = new T.PerspectiveCamera(26, 1, .1, 20), n = 336, px = new Uint8Array(n * n * 4); s.add(new T.HemisphereLight('#ffffff', '#b9cfe6', 2.6)); const l = new T.DirectionalLight('#fff4e0', 2.4); l.position.set(2, 3, 4); s.add(l); let rt = null;
  return (l, view) => {
    if (!rt) { rt = new T.WebGLRenderTarget(n, n, { samples: 4 }); rt.texture.colorSpace = T.SRGBColorSpace; } const [from, to] = SHOT[view] || [[.6, .5, 3.2], [0, 0, 0]]; cam.position.set(...from); cam.lookAt(...to);
    const r = SHOT[view] ? makeRider(l) : { root: model(view) }; r.pose?.({ x: 0, y: 0, z: 0, yaw: .1, lean: 0, crouch: .1, spin: 0, flip: 0, crash: 0, speed: 0, snap: 1 }, UP, .01); s.add(r.root); renderer.setRenderTarget(rt); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(s, cam); renderer.readRenderTargetPixels(rt, 0, 0, n, n, px); s.remove(r.root); renderer.setRenderTarget(null); renderer.setClearColor(0, 1);
    const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = n; const im = g.createImageData(n, n); for (let y = 0; y < n; y++) im.data.set(px.subarray((n - 1 - y) * n * 4, (n - y) * n * 4), y * n * 4); g.putImageData(im, 0, 0); return c.toDataURL();
  };
})();
function choice(src, name, pick) { const b = document.createElement('button'), img = new Image(); img.src = src; img.alt = ''; b.append(img, name); b.onclick = () => { pick(); redress(); menuUI(); sfx.tap(); }; return b; }
function thumbs() {
  $('skins').replaceChildren(...SKINS.map((k, i) => choice(shoot({ skin: i, gear: 'ski', deck: 0 }, 'skin'), k.name, () => { look.skin = i; })));
  $('decks').replaceChildren(...DECKS.map((d, i) => { const b = document.createElement('button'); b.setAttribute('aria-label', d.name); b.append(deckCanvas(d, 40, 160)); b.onclick = () => { look.deck = i; redress(); menuUI(); sfx.tap(); }; return b; }));
}
function menuUI() {
  for (const b of $('tabs').children) { const on = b.dataset.v === tab; b.classList.toggle('on', on); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', on); } $('skins').hidden = tab !== 'skin'; $('decks').hidden = tab !== 'deck'; const w = WEAR[tab], sig = tab + look.skin; $('wear').hidden = !w;
  if (w && $('wear').dataset.sig !== sig) { $('wear').dataset.sig = sig; $('wear').replaceChildren(...w.map((name, i) => choice(shoot({ skin: look.skin, gear: 'ski', deck: 0, [tab]: i }, tab), name, () => { look[tab] = i; }))); }
  if (w) [...$('wear').children].forEach((b, i) => b.classList.toggle('on', i === look[tab])); [...$('skins').children].forEach((b, i) => b.classList.toggle('on', i === look.skin)); [...$('decks').children].forEach((b, i) => b.classList.toggle('on', i === look.deck)); for (const b of $('gear').children) b.classList.toggle('on', b.dataset.v === look.gear);
  $('geartip').textContent = look.gear === 'ski' ? '更快、更稳，适合比速度' : '转弯更灵、跳得更高，适合做动作'; $('homefoot').hidden = editing; $('editfoot').hidden = !editing;
}
for (const b of $('tabs').children) b.onclick = () => { tab = b.dataset.v; menuUI(); $('menu').scrollTop = 0; sfx.tap(); };
function home() { mode = 'menu'; editing = false; quitRace(); reset(); const r = runById('park'); place(P, centerX(r, 40) - 22, 44, Math.PI); menuUI(); show('menu'); }
for (const b of $('gear').children) b.onclick = () => { look.gear = b.dataset.v; redress(); menuUI(); sfx.tap(); };
$('solo').onclick = () => { openRuns(); }; $('duo').onclick = () => { netUI(); show('net'); }; $('editok').onclick = () => { editing = false; camInit = true; show(); };
$('nopen').onclick = openRoom; $('njoin').onclick = () => joinRoom($('incode').value.trim()); $('incode').onkeydown = e => { if (e.key === 'Enter') joinRoom(e.target.value.trim()); };
$('nstart').onclick = () => mode === 'menu' ? openRuns() : show(); $('nleave').onclick = () => { if (net.S.role) { net.leave(); netUI(); } else mode === 'menu' ? show('menu') : show('pause'); };
$('runclose').onclick = () => { if (mode === 'menu') show('menu'); else show(); };
$('bpause').onclick = () => { $('ptip').textContent = netLine(); $('psound').textContent = snd.muted ? '打开声音' : '关掉声音'; $('plook').hidden = mode !== 'ski' || !!race; $('pfull').hidden = !document.documentElement.requestFullscreen && !document.documentElement.webkitRequestFullscreen; netUI(); show('pause'); };
$('resume').onclick = () => show(); $('pruns').onclick = openRuns; $('pquit').onclick = home; $('pnet').onclick = () => { netUI(); show('net'); };
$('plook').onclick = () => { editing = true; menuUI(); camInit = true; show('menu'); }; $('psound').onclick = () => { snd.setMuted(!snd.muted); store.set('muted', snd.muted); $('psound').textContent = snd.muted ? '打开声音' : '关掉声音'; };
$('pfull').onclick = () => { const d = document, e = d.documentElement; if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen).call(d); else (e.requestFullscreen || e.webkitRequestFullscreen).call(e)?.catch?.(() => { }); show(); };
$('bback').onclick = () => { if (mode === 'ski' && !freeze) backToRun(); }; $('again').onclick = () => askRace(lastRace, lastItems); $('endruns').onclick = openRuns; $('endlift').onclick = callLift;
$('act').onclick = () => { sfx.tap(); if (mode === 'ski') callLift(); else if (mode === 'lift') arrive(); };

/* 操作：左手拖动转向，右手按钮；键盘也能玩 */
const keys = new Set(), hold = { go: 0, brake: 0 }; let steerId = null, steerX = 0, steer = 0, camId = null, camLast = null, jumpQ = 0;
const stickMove = v => { steer = clamp(v, -1, 1); $('stick').firstElementChild.style.transform = `translateX(${steer * 58}px)`; };
function releaseAll() { keys.clear(); hold.go = hold.brake = 0; steerId = camId = null; stickMove(0); for (const k of document.querySelectorAll('.k')) k.classList.remove('on'); }
const pad = $('pad'); pad.addEventListener('pointerdown', e => { snd.unlock(); try { pad.setPointerCapture(e.pointerId); } catch { } if (view === 'play' && mode === 'ski' && e.clientX < W * .55) { if (steerId === null) { steerId = e.pointerId; const s = $('stick').getBoundingClientRect(), cx = s.left + s.width / 2, near = Math.abs(e.clientX - cx) < s.width * .75 && Math.abs(e.clientY - s.top - s.height / 2) < 150; steerX = near ? cx : e.clientX; stickMove((e.clientX - steerX) / 62); } } else if (camId === null) { camId = e.pointerId; camLast = [e.clientX, e.clientY]; } });
pad.addEventListener('pointermove', e => { if (e.pointerId === steerId) { const v = (e.clientX - steerX) / 62; if (Math.abs(v) > 1.25) steerX = e.clientX - Math.sign(v) * 62 * 1.25; stickMove(v); } else if (e.pointerId === camId) { orbit -= (e.clientX - camLast[0]) * .007; orbitP = clamp(orbitP + (e.clientY - camLast[1]) * .004, -.25, .9); camLast = [e.clientX, e.clientY]; } });
const lift = e => { if (e.pointerId === steerId) { steerId = null; stickMove(0); } if (e.pointerId === camId) camId = null; }; for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(t, lift);
for (const [id, f] of [['kj', on => { if (on) jumpQ = .14; }], ['kg', on => { hold.go = on; }], ['kb', on => { hold.brake = on; }], ['ki', on => { if (on) useItem(); }]]) { const b = $(id); b.addEventListener('pointerdown', e => { snd.unlock(); try { b.setPointerCapture(e.pointerId); } catch { } b.classList.add('on'); f(1); }); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, () => { b.classList.remove('on'); f(0); }); }
addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; const k = e.code; if (/^(Arrow|Space)/.test(k) && view === 'play') e.preventDefault(); if (e.repeat) return; snd.unlock(); keys.add(k); if (k === 'Space' && view === 'play') jumpQ = .14; if (k === 'KeyE' || k === 'Enter') useItem(); if (k === 'Escape' && mode !== 'menu') view === 'play' ? $('bpause').click() : view === 'pause' && show(); }); addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', releaseAll);
document.addEventListener('pointerdown', () => snd.unlock(), true); for (const t of ['gesturestart', 'contextmenu', 'dblclick']) document.addEventListener(t, e => e.preventDefault()); document.addEventListener('touchmove', e => { if (!e.target.closest('.side,.ov')) e.preventDefault(); }, { passive: false });
const any = (...k) => k.some(c => keys.has(c));
function input(dt) { jumpQ = Math.max(0, jumpQ - dt); const k = (any('ArrowRight', 'KeyD') ? 1 : 0) - (any('ArrowLeft', 'KeyA') ? 1 : 0); return { steer: k || Math.sign(steer) * Math.pow(Math.abs(steer), 1.25), go: !!hold.go || any('ArrowUp', 'KeyW', 'ShiftLeft'), brake: !!hold.brake || any('ArrowDown', 'KeyS'), jump: false }; }

/* 滑行中的事件 */
function events() {
  for (const [t, a] of P.ev) {
    if (t === 'air' && a !== 'drop') sfx.jump(); if (t === 'crash') { sfx.crash(); if (a !== 'bump' && a !== 'ball') toast(a === 'tree' ? '撞树啦！' : '差一点就翻过来了'); spray.puff(P.x, P.y + .3, P.z, 0, 2, 0, 50, 2.2); trail.clear(); } if (t === 'block') { toast('护盾挡住了！'); sfx.block(); } if (t === 'wobble') { toast('没站稳'); sfx.land(); }
    if (t === 'land' && a.t > .25) { sfx.land(); spray.puff(P.x, P.y, P.z, P.vx * .4, 1, P.vz * .4, 16, 1.4); const names = []; if (a.flip) names.push('后空翻'); if (a.turns) names.push(a.turns * 360 + ' 度转体'); if (!names.length && a.t > 1.5) names.push('大飞跃'); if (names.length) { const n = (a.flip ? 3 : 0) + a.turns * 2 + (a.t > 1.5 ? 1 : 0); addStars(n); toast(`${names.join(' + ')}！星星 +${n}`); sfx.trick(); } }
  } P.ev.length = 0;
}
const addStars = n => { starTotal += n; store.set('stars', starTotal); };
function collect(now) { const far = now < magnetT ? 9 : 0; for (let i = 0; i < STARS.length; i++) { const s = STARS[i], dz = s.z - P.z; if (Math.abs(dz) > Math.max(3, far)) continue; const dx = s.x - P.x, dy = s.y - P.y - .7; if (dx * dx + dz * dz < Math.max(2.4, far * far) && Math.abs(dy) < (far ? 6 : 1.7) && !(gone.get(i) > now)) { gone.set(i, now + 25); combo = comboT > now ? combo + 1 : 0; comboT = now + 1.4; addStars(1); sfx.star(combo); if (propsOn() && !P.air && !P.crash && P.speed > 3 && P.speed < 28) { const k = 1 + .7 / P.speed; P.vx *= k; P.vz *= k; } } } }
function timing(dt, z0) {
  const r = runAt(P.x, P.z, 3); if (!race) {
    if (P.run && z0 < P.run.start && P.z >= P.run.start) { timer = { r: P.run, t: performance.now() }; toast(P.run.name + '，出发！', 1100); }
    if (timer) { const off = Math.abs(lateral(timer.r, P.x, P.z)) - timer.r.half; if (P.z >= timer.r.finish) { const ms = performance.now() - timer.t, had = best[bestKey(timer.r, itemsOn)], nb = record(timer.r, ms, itemsOn); toast(nb && had ? `${fmt(ms)}，新纪录！` : `${timer.r.name} ${fmt(ms)}`, 3200); sfx.win(); timer = null; } else if (off > 22 || P.z < timer.r.start - 5) { timer = null; toast('离开滑道，计时取消'); } }
  } else if (race.my === null) { const off = Math.abs(lateral(race.r, P.x, P.z)) - race.r.half; offT = off > 9 ? offT + dt : 0; if (offT > 1) { toast('回到滑道'); backToRun(); } }
  run = r;
}

/* 镜头 */
const cp = new T.Vector3(), ct = new T.Vector3(), look3 = new T.Vector3(); let fov = 60;
function cam(dt, t) {
  let shift = 0, want = 60; const port = W / Hh < 1;
  if (view === 'menu' || mode === 'menu') { const a = P.yaw + .42 + orbit + Math.sin(t * .25) * .12, near = view === 'menu' && WEAR[tab] ? tab === 'coat' || tab === 'glove' ? .8 : .62 : 1, d = (port ? 4.6 : 4.1) * near; cp.set(P.x + Math.sin(a) * d, P.y + 1.35 + orbitP, P.z + Math.cos(a) * d); cp.y = Math.max(cp.y, groundY(cp.x, cp.z) + .4); ct.set(P.x, P.y + (port ? near < .7 ? .75 : near < 1 ? .35 : .1 : near < .7 ? 1.1 : .82), P.z); want = 44; shift = view === 'menu' && !port ? .22 : 0; camera.position.copy(cp); look3.copy(ct); }
  else if (mode === 'lift' || mode === 'wait') { const c = cabinPos(cabin, net.clock()), on = mode === 'lift', a = on ? 1.98 + orbit : -1.9 + orbit, d = on ? 8.5 : 6.5, b = on ? c : { x: P.x, y: P.y, z: P.z }; ct.set(b.x, b.y + 1.5, b.z); cp.set(b.x + Math.sin(a) * d, b.y + 3 + orbitP * 6, b.z - Math.cos(a) * d); cp.y = Math.max(cp.y, groundY(cp.x, cp.z) + 1); camera.position.lerp(cp, camInit ? 1 : 1 - Math.exp(-dt * 7)); if (on && !camInit) camera.position.z += cabinV; look3.copy(ct); }
  else {
    const sp = P.speed, dir = sp > 2 && !P.crash ? Math.atan2(P.vx, P.vz) : P.yaw, to = P.air ? dir : dir + wrap(P.yaw - dir) * .35; if (camInit) camYaw = P.yaw; camYaw += wrap(to - camYaw) * (1 - Math.exp(-dt * (P.crash ? 1 : 4.2))); if (camId === null) { orbit *= Math.exp(-dt * 2.5); orbitP *= Math.exp(-dt * 2.5); }
    const a = camYaw + orbit, d = (port ? 6.6 : 5.6) + sp * .055, [, gz] = grad(P.x, P.z), h = 2.35 + (P.air ? .5 : 0) + orbitP * 5; cp.set(P.x - Math.sin(a) * d, P.y + h + .28 * d * .55, P.z - Math.cos(a) * d); cp.y = Math.max(cp.y, groundY(cp.x, cp.z) + 1.3); if (camInit) camera.position.copy(cp); else { camera.position.x = cp.x; camera.position.z = cp.z; camera.position.y += (cp.y - camera.position.y) * (1 - Math.exp(-dt * 11)); }
    ct.set(P.x + Math.sin(a) * 5, P.y + .75 + gz * 4 * Math.cos(a), P.z + Math.cos(a) * 5); if (camInit) look3.copy(ct); else { look3.x = ct.x; look3.z = ct.z; look3.y += (ct.y - look3.y) * (1 - Math.exp(-dt * 12)); } want = 60 + clamp(sp - 8, 0, 20) * .75;
  }
  camInit = false; fov += (want - fov) * Math.min(1, dt * 4); camera.fov = port ? Math.min(88, fov * 1.22) : fov; if (shift) camera.setViewOffset(W, Hh, W * shift, 0, W, Hh); else camera.clearViewOffset(); camera.updateProjectionMatrix(); camera.lookAt(look3);
}
let cabinV = 0;

/* 小地图 */
const mx = x => 120 + x / 540 * 112, mz = z => 14 + clamp(z, 0, FINISH_Z + 150) / (FINISH_Z + 150) * 352, mapBase = document.createElement('canvas'); mapBase.width = 240; mapBase.height = 380; { const g = mapBase.getContext('2d'); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#ffffff80'; g.setLineDash([5, 6]); g.lineWidth = 2; g.beginPath(); g.moveTo(mx(0), mz(LIFT.z1)); g.lineTo(mx(0), mz(LIFT.z0)); g.stroke(); g.setLineDash([]); for (const r of RUNS) { g.beginPath(); for (let z = r.start; z <= r.finish; z += 6) g.lineTo(mx(centerX(r, z)), mz(z)); g.strokeStyle = '#fff'; g.lineWidth = 9; g.stroke(); g.strokeStyle = r.color; g.lineWidth = 5; g.stroke(); } }
function drawMap() { const g = $('map').getContext('2d'); g.clearRect(0, 0, 240, 380); g.drawImage(mapBase, 0, 0); const dot = (x, z, c, rad) => { g.beginPath(); g.arc(mx(x), mz(z), rad, 0, 7); g.fillStyle = c; g.fill(); g.lineWidth = 4; g.strokeStyle = '#fff'; g.stroke(); }; for (const o of net.S.others.values()) if (o.v?.s && o.v.s[11]) dot(o.v.s[0], o.v.s[2], TINT[o.slot], 9); dot(P.x, P.z, net.S.role ? TINT[net.S.slot] : '#ff6a2b', 12); }

// 线路和延迟，慢的时候也显示在左上角
const ROUTE = { lan: '局域网直连', net: '直连', relay: '外网中转' }, netLine = () => net.S.others.size ? `朋友那边不会停下来。线路：${ROUTE[net.S.route] || '正在检查'}，延迟约 ${Math.round(net.S.rtt / 2)} 毫秒，这台每秒 ${Math.round(fps)} 帧。` : ''; let fps = 60;
let crewSig = ''; function crewHud(S) { // 左上角：每个人离你多远，近的排前面
  const rows = [...S.others.values()].map(o => { const s = o.v?.s, d = s && s[11] ? Math.hypot(s[0] - P.x, s[2] - P.z) : 1e9; return { slot: o.slot, d, t: `${nameOf(o.slot)} ${net.lost(o) ? '网络断了' : !s || !s[11] ? '在主页' : s[11] === 2 ? '在缆车上' : Math.round(d) + ' 米'}` }; }).sort((a, b) => a.d - b.d), slow = S.others.size && S.rtt > 240; if (slow) rows.push({ slot: -1, t: `网络慢，延迟 ${Math.round(S.rtt / 40) * 20} 毫秒` }); const sig = rows.map(r => r.t).join() + S.code; if (sig === crewSig) return; crewSig = sig;
  $('friend').replaceChildren(...(rows.length ? rows : [{ t: `房号 ${S.code}`, slot: -1 }]).map(r => { const d = document.createElement('div'); d.textContent = r.t; if (r.slot >= 0) d.style.background = TINT[r.slot]; return d; }));
}
function hud(now) {
  $('speed').textContent = Math.round((mode === 'ski' ? P.speed : 0) * 3.6); $('stars').textContent = starTotal; const r = race?.r || timer?.r || run; $('rname').textContent = mode === 'lift' ? '缆车' : mode === 'wait' ? '等缆车' : r ? r.name : P.z > FOOT_Z ? '山脚' : P.z < 70 ? '山顶' : '野雪';
  $('time').textContent = race && !freeze ? fmt(race.my ?? Math.max(0, Date.now() - race.at)) : timer ? fmt(performance.now() - timer.t) : ''; const base = mode === 'ski' && P.z > FOOT_Z - 10 && !race; $('act').hidden = !(base || mode === 'lift'); if (!$('act').hidden) $('act').textContent = base ? '坐缆车上山' : '直接到山顶';
  $('keys').hidden = $('stick').hidden = mode !== 'ski'; $('bback').hidden = mode !== 'ski' || P.z > FOOT_Z; const S = net.S; $('friend').hidden = !S.role; if (S.role) crewHud(S); drawMap(); if (view === 'end') showEnd(); itemHud();
}

/* 主循环 */
const nrm = new T.Vector3(), state = { }; const normal = (x, y, z) => { if (y - groundY(x, z) > 2.6) return UP; const e = .5, f = (a, b) => groundY(a, b) + rampY(a, b), gx = (f(x + e, z) - f(x - e, z)) / (2 * e), gz = (f(x, z + e) - f(x, z - e)) / (2 * e); return nrm.set(-clamp(gx, -.9, .9), 1, -clamp(gz, -.9, .9)).normalize(); };
let last = performance.now(), sent = 0, tipT = 0, hudT = 0, airN = new T.Vector3(0, 1, 0);
const SEATS = [[0, .86, Math.PI], [.76, .86, Math.PI], [-.76, .86, Math.PI], [0, -.86, 0], [.76, -.86, 0], [-.76, -.86, 0]]; // 一节缆车面对面坐六个人
function frame(ms) {
  requestAnimationFrame(frame); const raw = (ms - last) / 1000; last = ms; if (raw > 0 && raw < 1) fps += (1 / raw - fps) * .03; const dt = clamp(raw, .001, .1), now = ms / 1000, clock = net.clock(); if (toastT && ms > toastT) { toastT = 0; $('toast').classList.remove('on'); }
  if (raw > .024 && raw < .2 && view === 'play') { if (++slow > 90 && dpr > 1) { dpr = Math.max(1, dpr - .25); slow = 0; resize(); } } else slow = Math.max(0, slow - .5);
  raceTick(); const paused = view === 'pause' && !net.S.others.size && !race; let mounted = false;
  if (mode === 'ski' && !freeze && !paused && !editing) { const inp = view === 'play' ? input(dt) : { steer: 0, go: false, brake: true, jump: false }; if (race?.my != null) { inp.brake = P.z > race.r.finish + 25; inp.go = false; } if (window.__auto && run) Object.assign(inp, pilot(P, run)); if (jumpQ > 0 && view === 'play' && !P.crash) { inp.jump = true; jumpQ = 0; } const z0 = P.z; step(P, inp, dt); events(); timing(dt, z0); collect(now); if (propsOn()) pick(now, ms); if (!P.air && !P.crash && P.speed > 5) { const n = Math.min(4, P.slip * .55 + Math.abs(P.lean) * P.speed * .06); if (Math.random() < n) spray.puff(P.x - Math.sin(P.yaw) * .5, P.y, P.z - Math.cos(P.yaw) * .5, P.vx * .35 + Math.cos(P.yaw) * P.lean * 2, 1.1, P.vz * .35 - Math.sin(P.yaw) * P.lean * 2, Math.ceil(n), .7); } trail.tick(P, P.gear === 'board', !P.air && !P.crash); }
  if (mode === 'wait') { const p = cabinPhase(cabin, clock); if (p < .06) { mode = 'lift'; camInit = false; toast('上车！', 900); sfx.tap(); } }
  if (mode === 'lift') { const c = cabinPos(cabin, clock), b = cabinPos(cabin, clock - dt); if (!c.up || c.s > .985) arrive(); else { cabinV = c.z - b.z; const e = SEATS[net.S.slot]; P.x = c.x + e[0]; P.y = c.y + .42; P.z = c.z + e[1]; P.yaw = e[2]; P.speed = 0; mounted = true; } }
  if (mode === 'menu') P.yaw = Math.PI;
  Object.assign(state, { x: P.x, y: P.y, z: P.z, yaw: P.yaw, lean: P.lean, crouch: P.crouch, air: P.air, spin: P.spin + whirl(), flip: P.flip, crash: P.crash, sit: mounted, speed: mode === 'ski' && !freeze ? P.speed : 0, snap: snapPose }); snapPose = false;
  if (P.air) airN.lerp(UP, dt * 1.5).normalize(); else airN.copy(mounted ? UP : normal(P.x, P.y, P.z)); rider.pose(state, airN, dt);
  if (net.S.role) { if (ms - sent > 28) { sent = ms; const f = v => Math.round(v * 100) / 100; net.state([f(P.x), f(P.y), f(P.z), f(P.yaw), f(P.lean), f(P.crouch), P.air ? 1 : 0, f(P.spin + whirl()), f(P.flip), f(P.crash), f(state.speed), mode === 'lift' ? 2 : mode === 'menu' ? 0 : 1, cabin, P.brake, ...(mode === 'ski' && !freeze ? [f(P.vx), f(P.vy), f(P.vz)] : [0, 0, 0]), ...hitOut, solid() ? 1 : 0, ...actOut, (P.boost ? 1 : 0) | (P.shield ? 2 : 0), propsOn() ? 1 : 0]); } for (const o of net.S.others.values()) { drawFriend(o, dt, clock); bump(o, ms); heard(o, ms); } }
  itemFrame(ms, now);
  spray.tick(dt); cam(dt, now); snd.ride(mode === 'ski' && !paused ? P.speed : mode === 'lift' ? 5 : 0, mode === 'ski' ? P.slip : 0, P.air || mode !== 'ski'); G.frame(clock, dt, P, gone, now); if (ms - hudT > 70 && mode !== 'menu') { hudT = ms; hud(now); if (view === 'pause' && ms - tipT > 500) { tipT = ms; $('ptip').textContent = netLine(); } }
}
/* 道具模式。每台设备自己捡、自己算中没中；扔雪球、丢香蕉皮、踩掉香蕉皮夹在位置里告诉大家 */
function clearItems() { held = null; magnetT = 0; taken.clear(); menGone.clear(); drops.length = shots.length = 0; }
const propsOn = () => mode === 'ski' && (race ? !!race.items : itemsOn), many = () => race ? race.slots.length > 1 : net.S.others.size > 0, whirl = () => P.slide ? (1.1 - P.slide) / 1.1 * Math.PI * 4 : 0;
let actOut = [Math.random() * 9e4 | 0, 0, 0, 0, -1], actAt = 0; const acts = [], act = (code, x, z, to = -1) => { if (net.S.others.size) acts.push([code, Math.round(x * 100) / 100, Math.round(z * 100) / 100, to]); };
function pick(now, ms) {
  if (P.crash) return; const near = (p, r, h) => { const dx = p.x - P.x, dz = p.z - P.z; return dx * dx + dz * dz < r * r && Math.abs(P.y - p.y) < h; };
  for (let i = 0; i < ITEMS.length; i++) { const p = ITEMS[i]; if (Math.abs(p.z - P.z) > 3 || taken.get(i) > now || !near(p, 1.9, 2.6)) continue; if (held) { if (ms > fullT) { fullT = ms + 5000; toast('先用掉手里的道具'); } continue; } held = kindOf(p, many()); taken.set(i, now + 8); sfx.pick(); toast(KINDS[held].name + '！', 1000); }
  for (const p of PADS) { if (Math.abs(p.z - P.z) > 4 || P.air) continue; const dx = P.x - p.x, dz = P.z - p.z, s = Math.sin(p.yaw), c = Math.cos(p.yaw); if (Math.abs(dx * s + dz * c) < 2.7 && Math.abs(dx * c - dz * s) < 2.5) { if (P.boost < .4) sfx.boost(); P.boost = Math.max(P.boost, 1.1); } }
  for (let i = 0; i < MEN.length; i++) { const p = MEN[i]; if (Math.abs(p.z - P.z) > 3 || menGone.get(i) > now || !near(p, 1.2, 2.5)) continue; menGone.set(i, now + 25); spray.puff(p.x, p.y + 1, p.z, P.vx * .4, 2, P.vz * .4, 60, 2.6); sfx.bump(); if (smash(P)) toast('撞碎了雪人！'); }
  for (let i = drops.length - 1; i >= 0; i--) { const p = drops[i]; if (ms > p.end) { drops.splice(i, 1); continue; } if (ms < p.arm || P.air || P.safe || !near({ x: p.x, z: p.z, y: P.y }, 1.15, 1)) continue; drops.splice(i, 1); act(3, p.x, p.z); if (slip(P)) { toast('踩到香蕉皮！'); sfx.slip(); } }
}
function useItem() {
  if (!held || !propsOn() || freeze || P.crash || view !== 'play') return; const k = held, ms = performance.now();
  if (k === 'spring') { if (!spring(P)) return; } else if (k === 'rocket') { P.boost = 2.6; sfx.boost(); } else if (k === 'shield') { P.shield = 10; sfx.block(); } else if (k === 'magnet') { magnetT = ms / 1000 + 10; sfx.pick(); }
  else if (k === 'banana') { const x = P.x - Math.sin(P.yaw) * 2.2, z = P.z - Math.cos(P.yaw) * 2.2; drops.push({ x, z, arm: ms + 1200, end: ms + 45000 }); act(2, x, z); sfx.tap(); }
  else { // 雪球找前面最近的人，没有人就砸雪人
    let to = -1, d = 110; for (const o of net.S.others.values()) { const s = o.v?.s; if (!s || s[11] !== 1 || !s[29] || net.lost(o)) continue; const a = s[2] - P.z; if (a > 0 && a < d && Math.abs(s[0] - P.x) < 45) { d = a; to = o.slot; } }
    throwBall(P.x, P.y, P.z, P.yaw, to, ms); act(1, P.x, P.z, to); sfx.jump();
  } held = null; itemHud();
}
function throwBall(x, y, z, yaw, to, ms) {
  let man = -1, d = 80; if (to < 0) MEN.forEach((p, i) => { const a = p.z - z; if (a > 3 && a < d && Math.abs(p.x - x - Math.sin(yaw) * a) < 9 && !(menGone.get(i) > ms / 1000)) { d = a; man = i; } });
  const e = man >= 0 ? MEN[man] : { x: x + Math.sin(yaw) * 60, z: z + Math.cos(yaw) * 60 }; shots.push({ x, y: y + 1, z, x0: x, y0: y + 1, z0: z, ex: e.x, ez: e.z, to, man, t0: ms, len: 0 });
}
const whereIs = slot => { if (slot === net.S.slot) return [P.x, P.y, P.z]; const s = net.S.others.get(slot)?.v?.s; return s ? [s[0], s[1], s[2]] : null; };
function itemFrame(ms, now) {
  if (acts.length && ms - actAt > 260) { actAt = ms; sent = 0; actOut = [(actOut[0] + 1) % 9e4, ...acts.shift()]; } const on = propsOn();
  for (let i = shots.length - 1; i >= 0; i--) {
    const b = shots[i], w = b.to >= 0 ? whereIs(b.to) : null, ex = w ? w[0] : b.ex, ez = w ? w[2] : b.ez, ey = (w ? w[1] : groundY(ex, ez)) + 1; b.len ||= clamp(Math.hypot(ex - b.x0, ez - b.z0) / 38, .7, 2.4) * 1000; const k = (ms - b.t0) / b.len;
    if (k < 1) { b.x = lerp(b.x0, ex, k); b.z = lerp(b.z0, ez, k); b.y = Math.max(lerp(b.y0, ey, k) + Math.sin(k * Math.PI) * 3, groundY(b.x, b.z) + .4); continue; }
    shots.splice(i, 1); spray.puff(ex, ey - .3, ez, 0, 2, 0, 40, 2.2); if (b.man >= 0) { menGone.set(b.man, now + 25); sfx.bump(); }
    if (b.to === net.S.slot && b.by !== undefined && on) { if (P.air) toast('跳起来躲开了！'); else if (knock(P)) toast(`被${nameOf(b.by)}的雪球砸中了！`); }
  }
  const S = net.S; props.aura(S.role ? S.slot : 0, on, P.x, P.y, P.z, P.yaw, (P.boost ? 1 : 0) | (P.shield ? 2 : 0), now); for (let i = 0; i < MAX; i++) { if (i === (S.role ? S.slot : 0)) continue; const s = S.others.get(i)?.v?.s; props.aura(i, on && !!s && s[11] === 1, s?.[0], s?.[1], s?.[2], s?.[3], s ? s[28] : 0, now); }
  props.draw(on, now, camera.position, taken, menGone, drops, shots, many());
}
function heard(o, ms) { // 朋友用了道具
  const c = o.cur?.s, s = o.v?.s; if (!c || !s) return; const fresh = o.actN !== undefined && c[23] !== o.actN; o.actN = c[23]; if (!fresh || !propsOn()) return;
  if (c[24] === 1) { throwBall(s[0], s[1], s[2], s[3], c[27] | 0, ms); shots[shots.length - 1].by = o.slot; if (c[27] === net.S.slot) { toast('雪球来了，快跳！', 1200); sfx.tick(); } }
  if (c[24] === 2) drops.push({ x: c[25], z: c[26], arm: ms, end: ms + 45000 }); if (c[24] === 3) { const i = drops.findIndex(p => Math.hypot(p.x - c[25], p.z - c[26]) < .5); if (i >= 0) drops.splice(i, 1); }
}
const icons = {}, icon = k => icons[k] ||= shoot(null, k); let heldSig = '';
function itemHud() { const on = propsOn(); $('ki').hidden = !on; const sig = on + (held || ''); if (sig === heldSig) return; heldSig = sig; $('ki').classList.toggle('full', !!held); $('ki').replaceChildren(); if (held) { const i = new Image(); i.src = icon(held); i.alt = ''; $('ki').append(i, KINDS[held].name); } else $('ki').textContent = '道具'; }

/* 和朋友相撞。先发现的一方把“撞了谁、推多少”夹在位置里一起发出去，对方没发现时照着做，两边就不会一个撞飞一个没事 */
let hitOut = [-1, 0, 0, 0, 0], hitN = Math.random() * 9e4 | 0; const solid = () => mode === 'ski' && !freeze && !editing && !P.safe && !P.crash;
function bump(o, ms) {
  const c = o.cur?.s, s = o.v?.s; if (!c || !s) return; const fresh = o.hitN !== undefined && c[18] !== o.hitN; o.hitN = c[18]; if (!solid() || net.lost(o)) return; let h = null;
  if (fresh && c[17] === net.S.slot && ms - (o.hitAt || 0) > 1200) h = { dx: clamp(c[19], -20, 20), dz: clamp(c[20], -20, 20), fall: !!c[21] };
  else if (s[22] && s[11] === 1) { const t = touch(P, { x: s[0], y: s[1], z: s[2], vx: s[14], vz: s[16], air: s[6] }, net.S.slot < o.slot ? 1 : -1); if (t?.hit && ms - (o.hitAt || 0) > 400) { h = t; const f = v => Math.round(v * 100) / 100; hitOut = [o.slot, hitN = (hitN + 1) % 9e4, f(-t.dx), f(-t.dz), t.fall ? 1 : 0]; sent = 0; } }
  if (!h) return; o.hitAt = ms; shove(P, h.dx, h.dz, h.fall); window.__hits?.push([ms, o.slot, !!h.hit, h.dx, h.dz, !!h.fall]); if (h.fall) toast(`和${nameOf(o.slot)}撞翻了！`); else { sfx.bump(); spray.puff((P.x + s[0]) / 2, P.y + .4, (P.z + s[2]) / 2, P.vx * .5, 1.6, P.vz * .5, 16, 1.2); if (ms - (o.said || -1e9) > 4000) { o.said = ms; toast(`和${nameOf(o.slot)}撞了一下！`); } }
}
function drawFriend(o, dt, clock) {
  const v = o.v; if (!v) return; const s = v.s = net.sample(o, dt), R = v.rider, fn = v.n; const on = !!s && !(mode === 'menu' && s[11] === 0) && s[11] !== 0; R.root.visible = v.tag.visible = on; if (!on) return; let [x, y, z, yaw, lean, crouch, air, spin, flip, crash, speed, m, cab] = s; const sit = m === 2; if (sit && cab >= 0 && cab < LIFT.n) { const c = cabinPos(cab | 0, clock); const e = SEATS[o.slot]; x = c.x + e[0]; y = c.y + .42; z = c.z + e[1]; yaw = e[2]; }
  if (air) fn.lerp(UP, dt * 1.5).normalize(); else fn.copy(sit ? UP : normal(x, y, z)); R.pose({ x, y, z, yaw, lean, crouch, air: !!air, spin, flip, crash, sit, speed, snap: v.snap }, fn, dt); v.snap = false; v.tag.position.set(x, y + 2.1, z); v.tag.visible = !(sit && mode === 'lift' && cab === cabin) && camera.position.distanceTo(v.tag.position) > 4; trails[o.slot].tick({ x, z, yaw }, R.look.gear === 'board', !sit && !air && !crash); if (!air && !sit && speed > 6 && Math.random() < Math.abs(lean) + (s[13] ? .8 : 0)) spray.puff(x, y, z, 0, 1, speed * .3, 2, .7);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) { releaseAll(); if (view === 'play' && mode === 'ski' && !net.S.role) $('bpause').click(); } last = performance.now(); });
$('view').addEventListener('webglcontextlost', e => { e.preventDefault(); $('load').hidden = false; $('load').lastElementChild.textContent = '画面断了，正在重新打开…'; setTimeout(() => location.reload(), 800); });

thumbs(); home(); const byLink = () => { const code = location.hash.slice(1); if (!/^\d{4}$/.test(code)) return; history.replaceState(null, '', location.pathname + location.search); if (net.S.role) net.leave(); home(); $('incode').value = code; netUI(); show('net'); joinRoom(code); }; byLink(); addEventListener('hashchange', byLink);
if (new URLSearchParams(location.search).has('debug')) window.__ski = { P, net, G, RUNS, goRun, goTop, callLift, useItem, give: k => { held = k; }, items: () => ({ held, on: propsOn(), drops: drops.length, dropAt: drops[0], shots: shots.length, boost: P.boost, shield: P.shield, slide: P.slide, magnet: magnetT > performance.now() / 1000, taken: taken.size, men: menGone.size }), step: () => ({ mode, view, run: run?.id, timer: timer && performance.now() - timer.t, race, dpr, others: [...net.S.others.values()].map(o => [o.slot, o.v?.label, o.v?.s?.slice(0, 3)]) }), info: () => renderer.info.render };
$('load').hidden = true; requestAnimationFrame(t => { last = t; frame(t); });
