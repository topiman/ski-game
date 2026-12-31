// 雪山的形状：滑道、地形高度、小坡、树、星星。不依赖 three.js，方便单独测试。
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export function rng(seed) { return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// 坐标：z 往下坡方向增大，x 向东；山顶在 z≈0，山脚平地从 z≈1930 开始。
export const TOP_Z = 12, FINISH_Z = 1840, BASE_Z = FINISH_Z + 102, FOOT_Z = FINISH_Z + 25; // 过了 FOOT_Z 就算山脚
const F = FINISH_Z;
export const RUNS = [
  { id: 'mini', name: '练习小坡', level: '入门', color: '#35b56a', lane: -470, half: 21, start: F - 540, finish: FINISH_Z, amp: 0, wl: 300, wall: 1.5, drag: 1.7, note: '最短的一条，先学转弯和起跳' },
  { id: 'easy', name: '彩虹大道', level: '简单', color: '#35b56a', lane: -345, half: 19, start: 80, finish: FINISH_Z, amp: 13, wl: 440, wall: 1.5, drag: 1.3, note: '又宽又平缓' },
  { id: 'forest', name: '森林小径', level: '中等', color: '#2b7fe0', lane: -215, half: 9.5, start: 80, finish: FINISH_Z, amp: 20, wl: 330, wall: 1.8, drag: 1.1, note: '在松树中间穿行' },
  { id: 'snake', name: 'S 弯大道', level: '中等', color: '#2b7fe0', lane: -92, half: 13, start: 80, finish: FINISH_Z, amp: 37, wl: 232, wall: 3.6, drag: 1, note: '连续大 S 弯，弯道外侧有雪墙' },
  { id: 'park', name: '飞跃公园', level: '中等', color: '#2b7fe0', lane: 92, half: 17, start: 80, finish: FINISH_Z, amp: 7, wl: 500, wall: 1.5, drag: 1, note: '一路都是起跳小坡' },
  { id: 'canyon', name: '冰谷蛇道', level: '困难', color: '#e0453a', lane: 220, half: 10.5, start: 80, finish: FINISH_Z, amp: 29, wl: 156, wall: 8, drag: .95, note: '高高雪墙里的急 S 弯' },
  { id: 'black', name: '黑钻陡坡', level: '高手', color: '#20262e', lane: 352, half: 15, start: 80, finish: FINISH_Z, amp: 10, wl: 380, wall: 1.5, drag: .8, note: '最陡最快，还有雪包' }
];
export const runById = id => RUNS.find(r => r.id === id);

const fan = z => lerp(.6, 1, smooth(30, 300, z));
const bend = (r, z) => smooth(r.start + 15, r.start + 120, z) * (1 - smooth(r.finish - 110, r.finish - 5, z));
export const centerX = (r, z) => r.lane * fan(z) + r.amp * bend(r, z) * Math.sin((z - r.start) * Math.PI * 2 / r.wl);
export const slopeX = (r, z) => (centerX(r, z + 1) - centerX(r, z - 1)) / 2;
// 离滑道中心线的横向距离（带正负）
export function lateral(r, x, z) { const s = slopeX(r, z); return (x - centerX(r, z)) / Math.sqrt(1 + s * s); }
export const trackYaw = (r, z) => Math.atan(slopeX(r, z));
export function runAt(x, z, margin = 0) {
  let best = null, d = 1e9;
  for (const r of RUNS) { if (z < r.start - 40 || z > r.finish + 40) continue; const u = Math.abs(lateral(r, x, z)); if (u < r.half + margin && u < d) { d = u; best = r; } }
  return best;
}

/* 噪声 */
const hash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
export function noise(x, y) { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v); }

/* 整座山的坡面 */
const BASE = (() => { const a = new Float32Array(F + 540); let y = 0; for (let i = F + 539; i >= 0; i--) { const z = i - 100; a[i] = y; y += .3 * smooth(28, 85, z) * (1 - smooth(F + 30, F + 90, z)); } return a; })();
export const baseY = z => { const f = clamp(z + 100, 0, F + 538.99), i = f | 0; return lerp(BASE[i], BASE[i + 1], f - i); };
export const TOP_Y = baseY(0);

function shape(x, z) {
  const flat = Math.max(1 - smooth(20, 70, z), smooth(F + 40, F + 90, z)), lift = 1 - smooth(9, 26, Math.abs(x));
  let open = Math.max(flat, lift), y = 0, keep = 1; const us = [];
  for (const r of RUNS) {
    const u = lateral(r, x, z), a = Math.abs(u); if (a > r.half + 60) continue;
    const m = (1 - smooth(r.half, r.half + 13, a)) * smooth(r.start - 45, r.start - 12, z); us.push([r, a, m, u]); keep *= 1 - m; open = Math.max(open, m);
  }
  for (const [r, a, m, u] of us) {
    const e = smooth(r.start, r.start + 70, z) * (1 - smooth(r.finish - 70, r.finish, z));
    if (r.id === 'black') y += m * e * (6 * Math.sin((z - r.start) * Math.PI * 2 / 190) + .32 * smooth(.35, .6, Math.sin(z / 60)) * Math.sin(z * .62) * Math.cos(u * .62));
    if (r.id === 'park') y += m * e * 1.1 * Math.sin((z - r.start) * Math.PI * 2 / 110);
    if (r.id === 'easy') y += m * e * .7 * Math.sin((z - r.start) * Math.PI * 2 / 140);
    const others = m >= 1 ? 1 : keep / (1 - m);
    y += r.wall * e * others * smooth(r.half * .72, r.half + 8, a) * (1 - smooth(r.half + 11, r.half + 32, a));
  }
  y += (1 - open) * (2 + 9 * noise(x / 55, z / 55) + 1.6 * noise(x / 15 + 9, z / 15));
  return [baseY(z) + y, (1 - keep) * (1 - smooth(F + 50, F + 110, z))];
}

/* 高度网格：画面和物理用同一份 */
export const X0 = -546, Z0 = -60, CELL = 3, NX = 365, NZ = Math.ceil((F + 240 + 60) / 3) + 1;
export const H = new Float32Array(NX * NZ), PISTE = new Float32Array(NX * NZ);
for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const [h, p] = shape(X0 + i * CELL, Z0 + j * CELL); H[j * NX + i] = h; PISTE[j * NX + i] = p; }
export function groundY(x, z) { // 和画面用同样的三角形插值
  const fx = clamp((x - X0) / CELL, 0, NX - 1.001), fz = clamp((z - Z0) / CELL, 0, NZ - 1.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * NX + i;
  const a = H[k], b = H[k + 1], c = H[k + NX], d = H[k + NX + 1];
  return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
}
export function grad(x, z, e = 1.5) { return [(groundY(x + e, z) - groundY(x - e, z)) / (2 * e), (groundY(x, z + e) - groundY(x, z - e)) / (2 * e)]; }

/* 起跳小坡 */
export const RAMPS = [];
const ramp = (id, z, u, w, len, h) => { const r = runById(id), s = slopeX(r, z), c = Math.sqrt(1 + s * s); RAMPS.push({ run: id, x: centerX(r, z) + u * c, z, yaw: Math.atan(s), w, len, h }); };
[[70, -7, .7], [145, 7, .9], [215, -5, 1], [300, 6, .9], [385, -7, 1], [455, 4, 1.1]].forEach(([d, u, h]) => ramp('mini', F - 540 + d, u, 7, 6, h));
for (const d of [0, 880]) { ramp('easy', d + 250, 7, 7, 6, .8); ramp('easy', d + 470, -7, 7, 6, .9); ramp('easy', d + 700, 5, 8, 6.5, 1.1); }
for (const z of [372, 700, 1032, 1360, 1692]) ramp('forest', z, 0, 7, 6, .95);
for (let z = 312; z < F - 100; z += 232) ramp('snake', z, 0, 6, 6, .95);
[[170, -8, 1], [170, 8, 1.4], [265, 0, 1.5], [360, -8, 1.8], [360, 8, 1.2], [455, 0, 1.8], [555, -8, 1.3], [555, 8, 2], [655, 0, 2], [750, -8, 2.2], [750, 8, 1.4], [850, 0, 2.2]].forEach(([z, u, h]) => { ramp('park', z, u, 8, 5 + h * 2, h); ramp('park', z + 880, -u, 8, 5 + h * 2, h); }); ramp('park', 950, 0, 8, 8, 1.5);
for (let z = 392; z < F - 100; z += 312) ramp('canyon', z, 0, 6, 5.5, .85);
for (const d of [0, 760]) { ramp('black', d + 330, -6, 8, 8, 1.6); ramp('black', d + 520, 6, 8, 8, 1.6); ramp('black', d + 850, 0, 9, 8.5, 1.9); }
for (const r of RAMPS) { r.s = Math.sin(r.yaw); r.c = Math.cos(r.yaw); }
export const rampCurve = t => Math.pow(t, 1.45);
export function rampLocal(r, x, z) { const dx = x - r.x, dz = z - r.z; return [dx * r.s + dz * r.c, dx * r.c - dz * r.s]; } // 沿坡、横向
export function rampY(x, z) {
  let h = 0; for (const r of RAMPS) { if (Math.abs(z - r.z) > 14 || Math.abs(x - r.x) > 14) continue; const [a, b] = rampLocal(r, x, z); if (a >= 0 && a <= r.len && Math.abs(b) <= r.w / 2) h = Math.max(h, r.h * rampCurve(a / r.len)); } return h;
}

/* 树 */
export const TREES = [];
{
  const R = rng(20270101);
  for (let z = -40; z < F + 215; z += 8.5) for (let x = -535; x < 536; x += 8.5) {
    const px = x + (R() - .5) * 6.5, pz = z + (R() - .5) * 6.5, s = .75 + R() * .75, pick = R();
    if (Math.abs(px) < 17) continue;
    if (pz < 78 && pz > -22 || pz > F + 25 && pz < F + 190) continue;
    let near = 1e9, id = ''; for (const r of RUNS) { if (pz < r.start - 40) continue; const d = Math.abs(lateral(r, px, pz)) - r.half; if (d < near) { near = d; id = r.id; } }
    const wall = id === 'canyon' ? 9 : 4; if (near < wall) continue;
    let p = .1 + .32 * smooth(.35, .7, noise(px / 70 + 40, pz / 70)); if (id === 'forest' && near < 30) p = .62; if (Math.abs(px) > 500) p = .5; if (id === 'mini' && near < 22) p *= .4;
    if (pick < p) TREES.push({ x: px, z: pz, y: groundY(px, pz), s, r: R() * 6.28, k: R() });
  }
}
const BUCKET = 12, buckets = new Map(), bk = (x, z) => Math.floor(x / BUCKET) * 4096 + Math.floor(z / BUCKET);
for (const t of TREES) { const k = bk(t.x, t.z); buckets.has(k) ? buckets.get(k).push(t) : buckets.set(k, [t]); }
export function treeHit(x, y, z, rad = .75) {
  for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const t of buckets.get(bk(x + i * BUCKET, z + j * BUCKET)) || []) { const dx = x - t.x, dz = z - t.z; if (dx * dx + dz * dz < rad * rad && y < t.y + 7 * t.s) return t; } return null;
}

/* 星星 */
export const STARS = [];
{
  const R = rng(77);
  for (const r of RUNS) for (let z = r.start + 45, side = 1; z < r.finish - 30; z += 62) {
    side = R() < .5 ? -1 : 1; const u0 = r.half * .5 * side * R();
    for (let i = 0; i < 4; i++) { const zz = z + i * 6, x = centerX(r, zz) + u0; if (RAMPS.some(p => { const [a, b] = rampLocal(p, x, zz); return a > -3 && a < 26 && Math.abs(b) < p.w / 2 + 1; })) continue; STARS.push({ x, z: zz, y: groundY(x, zz) + 1 }); }
  }
  for (const p of RAMPS) for (let i = 0; i < 3; i++) { const a = p.len + 5 + i * 4.5, x = p.x + p.s * a, z = p.z + p.c * a; STARS.push({ x, z, y: groundY(p.x + p.s * p.len, p.z + p.c * p.len) + p.h + 1.2 + [.5, .4, -.5][i] }); }
}

/* 缆车：位置只由时间决定，两台设备算出来一样 */
export const LIFT = { x: 5, z0: BASE_Z + 14, z1: TOP_Z - 14, n: 30, up: 64, hang: 4.5 }; LIFT.period = LIFT.up * 2;
export const TOWERS = [LIFT.z0, ...Array.from({ length: 16 }, (_, i) => F + 52 - i * (F - 24) / 15), LIFT.z1].map((z, i, a) => ({ z, y: groundY(0, z) + (i === 0 || i === a.length - 1 ? 5 : 14) }));
export function cableY(z) {
  const last = TOWERS.length - 1; for (let i = 0; i < last; i++) { const a = TOWERS[i], b = TOWERS[i + 1]; if (z <= a.z && z >= b.z) { const t = (a.z - z) / (a.z - b.z); return lerp(a.y, b.y, t) - (i === 0 || i === last - 1 ? .4 : 2) * 4 * t * (1 - t); } }
  return z > TOWERS[0].z ? TOWERS[0].y : TOWERS[last].y;
}
const EASE = .13, ease = u => { // 两头慢、中间快
  const lo = .16, v = 1 / (1 - EASE * (1 - lo)), part = t => v * (lo * t + (1 - lo) * t * t / (2 * EASE)); return u < EASE ? part(u) : u > 1 - EASE ? 1 - part(1 - u) : part(EASE) + v * (u - EASE);
};
export const cabinPhase = (i, t) => (((t / LIFT.period + i / LIFT.n) % 1) + 1) % 1; // 0–0.5 上山，0.5–1 下山
export function cabinPos(i, t) { const p = cabinPhase(i, t), up = p < .5, s = ease(up ? p * 2 : p * 2 - 1), z = up ? lerp(LIFT.z0, LIFT.z1, s) : lerp(LIFT.z1, LIFT.z0, s); return { x: up ? LIFT.x : -LIFT.x, y: cableY(z) - LIFT.hang, z, up, s }; }
export const nextCabin = t => { let best = 0, d = 9; for (let i = 0; i < LIFT.n; i++) { const w = (1 - cabinPhase(i, t)) % 1; if (w < d) { d = w; best = i; } } return { i: best, wait: d * LIFT.period }; };
