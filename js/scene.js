// 画面：雪地、树、滑道标志、小坡、缆车、天空、雪粒和滑痕
import { RUNS, RAMPS, TREES, STARS, H, PISTE, X0, Z0, CELL, NX, NZ, TOWERS, LIFT, TOP_Y, BASE_Z, FINISH_Z, baseY, centerX, slopeX, trackYaw, groundY, lateral, cabinPos, cableY, clamp, lerp, smooth, noise, rng, rampCurve } from './world.js?v=7';
const near = []; // 近处用细的，远处换成简单的
const T = THREE, col = c => new T.Color(c), HAZE = '#cfe4f5';

// 把很多简单几何体并成一个，颜色写在顶点上
export function merge(list) {
  const P = [], N = [], C = [], I = []; let base = 0; const c = new T.Color();
  for (const [g, color, m] of list) { const k = m ? g.clone().applyMatrix4(m) : g, p = k.attributes.position, n = k.attributes.normal; c.set(color); for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); C.push(c.r, c.g, c.b); } if (k.index) for (const i of k.index.array) I.push(i + base); else for (let i = 0; i < p.count; i++) I.push(i + base); base += p.count; }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
}
export const at = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), typeof s === 'number' ? new T.Vector3(s, s, s) : new T.Vector3(...s));
export const box = (w, h, d) => new T.BoxGeometry(w, h, d), painted = new T.MeshLambertMaterial({ vertexColors: true });

function snowMaterial() {
  const m = new T.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aSnow; varying vec2 vSnow; varying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSnow = aSnow; vW = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vSnow; varying vec3 vW;\nfloat h21(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }')
      .replace('#include <color_fragment>', `#include <color_fragment>
      float w = fwidth(vSnow.x) * 13.0; float line = sin(vSnow.x * 26.0) * smoothstep(1.4, 0.25, w) * smoothstep(0.75, 1.0, vSnow.y);
      diffuseColor.rgb *= 1.0 - 0.032 * line;
      vec2 cell = floor(vW.xz * 70.0); float near = smoothstep(14.0, 4.0, distance(cameraPosition, vW));
      float sp = step(0.9985, h21(cell + floor(dot(cameraPosition.xz, vec2(0.35)))));
      diffuseColor.rgb += vec3(0.55) * sp * near;`);
  }; return m;
}
function terrain(scene) {
  const mat = snowMaterial(), S = 28, groomed = col('#f6fbff'), wild = col('#dfeaf6'), low = col('#c9dbee'), c = new T.Color();
  const nx = (i, j) => { const l = H[j * NX + Math.max(0, i - 1)], r = H[j * NX + Math.min(NX - 1, i + 1)], u = H[Math.max(0, j - 1) * NX + i], d = H[Math.min(NZ - 1, j + 1) * NX + i]; const v = new T.Vector3((l - r) / (2 * CELL), 1, (u - d) / (2 * CELL)); return v.normalize(); };
  const U = new Float32Array(NX * NZ); for (let j = 0; j < NZ; j++) { const z = Z0 + j * CELL; for (let i = 0; i < NX; i++) { const x = X0 + i * CELL; let b = 1e9, u = 0; if (PISTE[j * NX + i] > .5) for (const r of RUNS) { const l = lateral(r, x, z); if (Math.abs(l) < Math.abs(b)) { b = l; u = l; } } U[j * NX + i] = u; } }
  for (let cj = 0; cj < NZ - 1; cj += S) for (let ci = 0; ci < NX - 1; ci += S) {
    const w = Math.min(S, NX - 1 - ci), h = Math.min(S, NZ - 1 - cj), P = [], N = [], C = [], A = [], I = [];
    for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) { const gi = ci + i, gj = cj + j, k = gj * NX + gi, n = nx(gi, gj), p = PISTE[k], x = X0 + gi * CELL, z = Z0 + gj * CELL; P.push(x, H[k], z); N.push(n.x, n.y, n.z); c.copy(low).lerp(wild, noise(x / 24, z / 24)).lerp(groomed, smooth(.2, .9, p)); C.push(c.r, c.g, c.b); A.push(U[k], p); }
    const far = []; for (const [st, L] of [[1, I], [4, far]]) for (let j = 0; j < h; j += st) for (let i = 0; i < w; i += st) { const a = j * (w + 1) + i, b = a + st, d = a + st * (w + 1), e = d + st; L.push(a, d, b, b, d, e); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.setAttribute('aSnow', new T.Float32BufferAttribute(A, 2)); g.setIndex(I);
    const m = new T.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m); const g2 = new T.BufferGeometry(); for (const k in g.attributes) g2.setAttribute(k, g.attributes[k]); g2.setIndex(far); const m2 = new T.Mesh(g2, mat); m2.matrixAutoUpdate = false; scene.add(m2); near.push({ x: X0 + (ci + w / 2) * CELL, z: Z0 + (cj + h / 2) * CELL, d: 210, hi: m, lo: m2 });
  }
  // 场地外面的大山坡，只看不滑
  const g = new T.PlaneGeometry(5200, 5200, 104, 104).rotateX(-Math.PI / 2).translate(0, 0, 940), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), inside = Math.max(Math.abs(x) - 520, -35 - z, z - FINISH_Z - 215), s = 1 - smooth(-120, -15, inside), edge = baseY(clamp(z, -60, FINISH_Z + 230)) * (1 - smooth(480, 1500, Math.abs(x))) * (1 - smooth(60, 900, -z)); p.setY(i, edge - 5 - 45 * s + smooth(0, 500, inside) * 60 * (noise(x / 170, z / 170) - .55) - smooth(900, 1700, inside) * 30); }
  g.computeVertexNormals(); const o = new T.Mesh(g, new T.MeshLambertMaterial({ color: '#d5e4f3' })); scene.add(o);
}
function sky(scene) {
  const m = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { sun: { value: SUN.clone().normalize() } }, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: `varying vec3 d; uniform vec3 sun; void main(){ vec3 n = normalize(d); float h = max(n.y, 0.0); vec3 c = mix(vec3(0.81, 0.895, 0.96), vec3(0.36, 0.64, 0.92), smoothstep(0.0, 0.28, h)); c = mix(c, vec3(0.12, 0.38, 0.78), smoothstep(0.2, 0.9, h)); float s = max(dot(n, sun), 0.0); c += vec3(1.0, 0.86, 0.62) * (pow(s, 900.0) * 1.4 + pow(s, 24.0) * 0.22); gl_FragColor = vec4(c, 1.0); }` });
  const dome = new T.Mesh(new T.SphereGeometry(4000, 32, 16), m); dome.renderOrder = -10; scene.add(dome);
  const R = rng(5), P = [], C = [], I = [], snow = col('#f4f9ff'), rock = col('#8fb0d0'), haze = col('#bfd8ee'), c = new T.Color(); // 远处一圈雪峰
  for (let ring = 0; ring < 2; ring++) for (let a = 0; a < 6.283; a += ring ? .13 : .19) {
    const rad = ring ? 3000 : 2550, x = Math.sin(a) * rad, z = 960 + Math.cos(a) * rad, h = (ring ? 560 : 330) + Math.pow(R(), 1.6) * (ring ? 560 : 330), w = 440 + R() * 280, b = P.length / 3, n = 7;
    P.push(x + (R() - .5) * 60, h, z + (R() - .5) * 60); c.copy(snow).lerp(haze, ring ? .35 : .1); C.push(c.r, c.g, c.b);
    for (let lv = 0; lv < 2; lv++) for (let i = 0; i < n; i++) { const t = i / n * 6.283 + R() * .4, r = w * (lv ? 1.7 : .55) * (.8 + R() * .5); P.push(x + Math.sin(t) * r, lv ? -120 : h * (.45 + R() * .22), z + Math.cos(t) * r); c.copy(lv ? haze : R() < .45 ? rock : snow).lerp(haze, ring ? .5 : .2); C.push(c.r, c.g, c.b); }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; I.push(b, b + 1 + i, b + 1 + j, b + 1 + i, b + 1 + n + i, b + 1 + j, b + 1 + j, b + 1 + n + i, b + 1 + n + j); }
  }
  let g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.setIndex(I); g = g.toNonIndexed(); g.computeVertexNormals(); scene.add(new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true, fog: false, flatShading: true })));
  return dome;
}
export const SUN = new T.Vector3(-.62, .6, -.28);

function trees(scene) {
  const green = ['#2f6b52', '#27604b', '#3a7a58'], parts = k => { const l = [[new T.CylinderGeometry(.16, .24, 1.6, 6).translate(0, .6, 0), '#6a4a35']]; [[1.75, 2.4, 2.1], [1.35, 2.1, 3.55], [.92, 1.9, 4.9]].forEach(([r, h, y], i) => { l.push([new T.ConeGeometry(r, h, 8).translate(0, y, 0), green[(i + k) % 3]]); l.push([new T.ConeGeometry(r * .7, h * .62, 8).translate(0, y + h * .215, 0), '#f3f9ff']); }); return merge(l); }, simple = merge([[new T.ConeGeometry(1.7, 3.2, 5, 1, true).translate(0, 2.4, 0), '#4f8574'], [new T.ConeGeometry(1.15, 3, 5, 1, true).translate(0, 4.5, 0), '#8db5ad']]);
  const G = [parts(0), parts(1)], cells = new Map(), M = new T.Matrix4(), c = new T.Color(); for (const t of TREES) { const k = Math.floor(t.x / 130) + ',' + Math.floor(t.z / 130) + ',' + (t.k < .5 ? 0 : 1); (cells.get(k) || cells.set(k, []).get(k)).push(t); }
  for (const [k, list] of cells) { const m = new T.InstancedMesh(G[+k.split(',')[2]], painted, list.length); list.forEach((t, i) => { m.setMatrixAt(i, at(t.x, t.y - .25, t.z, 0, t.r, 0, [t.s, t.s * (1 + t.k * .25), t.s])); m.setColorAt(i, c.setHSL(.4, .1, .82 + t.k * .18)); }); m.castShadow = true; m.computeBoundingSphere(); scene.add(m); const f = new T.InstancedMesh(simple, painted, list.length); f.instanceMatrix = m.instanceMatrix; f.instanceColor = m.instanceColor; f.boundingSphere = m.boundingSphere; scene.add(f); const [a, b] = k.split(',').map(Number); near.push({ x: (a + .5) * 130, z: (b + .5) * 130, d: 230, far: 1500, hi: m, lo: f }); }
}
export function textTexture(text, { color = '#fff', bg = null, w = 512, h = 128, size = 84, r = 0 } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); if (bg) { g.fillStyle = bg; g.beginPath(); if (r) { g.moveTo(r, 0); g.arcTo(w, 0, w, h, r); g.arcTo(w, h, 0, h, r); g.arcTo(0, h, 0, 0, r); g.arcTo(0, 0, w, 0, r); } else g.rect(0, 0, w, h); g.fill(); }
  g.font = `800 ${size}px "PingFang SC","Microsoft YaHei",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(text, w / 2, h / 2 + size * .04, w * .92); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}
function arch(scene, r, z, text, color) {
  const w = Math.min(r.half, 15), g = new T.Group(), x = centerX(r, z), yaw = trackYaw(r, z), y = groundY(x, z); g.position.set(x, y, z); g.rotation.y = yaw; const l = [];
  for (const s of [1, -1]) { const lx = s * w, drop = groundY(x + lx * Math.cos(yaw), z - lx * Math.sin(yaw)) - y; l.push([box(.7, 7 - drop, .7), color, at(lx, (6 + drop) / 2 - .5, 0)], [box(1.1, .5, 1.1), '#ffffff', at(lx, 6.2, 0)]); } l.push([box(w * 2 + 1.4, 2, .5), color, at(0, 5.2, 0)]);
  const m = new T.Mesh(merge(l), painted); m.castShadow = true; g.add(m); const tex = textTexture(text, { bg: color, w: 1024, h: 160, size: 112 }), pm = new T.MeshBasicMaterial({ map: tex }); for (const s of [1, -1]) { const p = new T.Mesh(new T.PlaneGeometry(11.5, 1.8), pm); p.position.set(0, 5.2, s * .27); if (s < 0) p.rotation.y = Math.PI; g.add(p); } scene.add(g);
}
function marks(scene) {
  const by = new Map(), pole = new T.CylinderGeometry(.06, .06, 1.7, 6).translate(0, .75, 0), M = new T.Matrix4(); for (const r of RUNS) {
    const color = r.id === 'black' ? '#20262e' : r.color; arch(scene, r, r.start, r.name, color); arch(scene, r, r.finish, '终点', '#ff6a2b');
    const list = by.get(color) || by.set(color, []).get(color); for (let z = r.start + 14; z < r.finish - 8; z += 16) for (const s of [1, -1]) { const sl = slopeX(r, z), x = centerX(r, z) + s * (r.half + .6) * Math.sqrt(1 + sl * sl); list.push([x, groundY(x, z), z]); }
  }
  for (const [c, list] of by) { const g = merge([[pole, c], [new T.SphereGeometry(.13, 8, 6).translate(0, 1.65, 0), '#ffd23e']]), m = new T.InstancedMesh(g, painted, list.length); list.forEach((p, i) => m.setMatrixAt(i, M.makeTranslation(...p))); m.computeBoundingSphere(); scene.add(m); }
  // S 弯的弯心插红蓝旗
  for (const id of ['snake', 'canyon']) { const r = RUNS.find(q => q.id === id); let last = 0, n = 0; for (let z = r.start + 40; z < r.finish - 40; z += 2) { const s = Math.sign(slopeX(r, z)); if (last && s && s !== last) { const side = last > 0 ? -1 : 1, x = centerX(r, z) + side * (r.half - 2.4), c = n++ % 2 ? '#2b7fe0' : '#e5402f', f = new T.Mesh(merge([[new T.CylinderGeometry(.07, .07, 2.6, 6), '#ffffff', at(0, 1.2, 0)], [box(.05, .95, 1.35), c, at(0, 2, -.7)]]), painted); f.position.set(x, groundY(x, z), z); f.castShadow = true; f.rotation.y = 1.2 * side; scene.add(f); } if (s) last = s; } }
}
function ramps(scene) {
  const P = [], C = [], I = [], top = col('#e8f3ff'), side = col('#a9c8e6'), lip = col('#ff6a2b'), n = 8; let b = 0; const v = (x, y, z, c) => { P.push(x, y, z); C.push(c.r, c.g, c.b); return b++; };
  for (const r of RAMPS) {
    const pt = (a, u) => { const x = r.x + r.s * a + r.c * u, z = r.z + r.c * a - r.s * u; return [x, groundY(x, z), z]; }, w = r.w / 2;
    for (let i = 0; i < n; i++) { const a0 = i / n, a1 = (i + 1) / n, h0 = r.h * rampCurve(a0) + .015, h1 = r.h * rampCurve(a1) + .015, c = i === n - 1 ? lip : top; for (let k = 0; k < 4; k++) { const u0 = -w + k * w / 2, u1 = u0 + w / 2, A = pt(a0 * r.len, u0), B = pt(a0 * r.len, u1), D = pt(a1 * r.len, u0), E = pt(a1 * r.len, u1), i0 = v(A[0], A[1] + h0, A[2], c), i1 = v(B[0], B[1] + h0, B[2], c), i2 = v(D[0], D[1] + h1, D[2], c), i3 = v(E[0], E[1] + h1, E[2], c); I.push(i0, i2, i1, i1, i2, i3); }
      for (const s of [1, -1]) { const A = pt(a0 * r.len, s * w), D = pt(a1 * r.len, s * w), i0 = v(A[0], A[1] + h0, A[2], side), i1 = v(D[0], D[1] + h1, D[2], side), i2 = v(A[0], A[1] - .3, A[2], side), i3 = v(D[0], D[1] - .3, D[2], side); s > 0 ? I.push(i0, i1, i2, i2, i1, i3) : I.push(i0, i2, i1, i1, i2, i3); } }
    const A = pt(r.len, -w), B = pt(r.len, w), i0 = v(A[0], A[1] + r.h, A[2], side), i1 = v(B[0], B[1] + r.h, B[2], side), i2 = v(A[0], A[1] - .4, A[2], side), i3 = v(B[0], B[1] - .4, B[2], side); I.push(i0, i2, i1, i1, i2, i3);
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); const m = new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })); m.castShadow = m.receiveShadow = true; scene.add(m);
}
const CAB = ['#e5402f', '#ffb52e', '#2b7fe0', '#35b56a', '#9b5de0'];
function lift(scene) {
  const l = [], steel = '#7d8fa1', dark = '#33475b'; for (const [i, t] of TOWERS.entries()) { if (i === 0 || i === TOWERS.length - 1) continue; const y = groundY(0, t.z), h = t.y - y; l.push([new T.CylinderGeometry(.35, .6, h + 1, 10), steel, at(0, y + h / 2 - .5, t.z)], [box(12, .45, .6), dark, at(0, t.y + .15, t.z)]); for (const s of [1, -1]) l.push([box(.5, .25, 3), '#ffb52e', at(s * LIFT.x, t.y + .02, t.z)]); }
  for (const [z, name] of [[LIFT.z0 + 3, '山脚站'], [LIFT.z1 - 3, '山顶站']]) {
    const y = groundY(0, z); for (const x of [-9, 0, 9]) for (const d of [-6, 6]) l.push([box(.5, 7, .5), '#8a5a3a', at(x, y + 3.2, z + d)]); l.push([box(22, .5, 9.4), '#c9402f', at(0, y + 7.6, z - 4, -.38)], [box(22, .5, 9.4), '#c9402f', at(0, y + 7.6, z + 4, .38)], [box(22.6, .4, 9.6), '#ffffff', at(0, y + 8, z - 4, -.38)], [box(22.6, .4, 9.6), '#ffffff', at(0, y + 8, z + 4, .38)], [new T.CylinderGeometry(LIFT.x, LIFT.x, .4, 28), dark, at(0, y + 5.1, z)], [box(20, .3, 13), '#a9b9c8', at(0, y + .02, z)]);
    const p = new T.Mesh(new T.PlaneGeometry(9, 1.7), new T.MeshBasicMaterial({ map: textTexture(name, { bg: '#17324d', w: 640, h: 120, size: 86 }), side: T.DoubleSide })), out = name === '山顶站' ? 1 : -1; p.position.set(0, y + 6.1, z + out * 6.6); p.rotation.y = out > 0 ? 0 : Math.PI; scene.add(p);
  }
  // 山脚的小木屋和雪人
  const R = rng(9); for (const [x, z, s, c] of [[-38, 30, 1.2, '#c9402f'], [42, 34, 1.35, '#2b7fe0'], [-72, 46, 1, '#35b56a'], [84, 50, 1.05, '#ffb52e'], [128, 38, .9, '#c9402f'], [-128, 38, .95, '#2b7fe0']].map(h => [h[0], h[1] + BASE_Z, h[2], h[3]])) { const y = groundY(x, z), m = (g, k, ...a) => l.push([g, k, new T.Matrix4().multiplyMatrices(at(x, y, z, 0, (R() - .5) * .1, 0, s), at(...a))]); m(box(11, 5, 8), '#a86f45', 0, 2, 0); m(box(12.6, .5, 6.6), c, 0, 5.8, -2.5, -.62); m(box(12.6, .5, 6.6), c, 0, 5.8, 2.5, .62); m(box(12.9, .55, 6.4), '#ffffff', 0, 6.25, -2.4, -.62); m(box(12.9, .55, 6.4), '#ffffff', 0, 6.25, 2.4, .62); m(box(1.8, 3, .3), '#5d3b26', 0, 1.2, -4.05); for (const u of [-3.4, 3.4]) m(box(1.9, 1.6, .3), '#ffe39a', u, 2.6, -4.05); m(box(1.1, 3, 1.1), '#6d5a50', 3.5, 7.6, 1.5); }
  for (const [x, z] of [[-14, BASE_Z - 10], [20, 46], [16, BASE_Z - 8]]) { const y = groundY(x, z), f = z > 500 ? -1 : 1, b = new T.SphereGeometry(1, 14, 10); l.push([b, '#ffffff', at(x, y + .7, z, 0, 0, 0, 1)], [b, '#ffffff', at(x, y + 2, z, 0, 0, 0, .7)], [b, '#ffffff', at(x, y + 2.95, z, 0, 0, 0, .48)], [new T.ConeGeometry(.1, .6, 8), '#ff8a2b', at(x, y + 2.95, z + f * .7, f * Math.PI / 2)], [new T.CylinderGeometry(.34, .36, .5, 12), '#26324a', at(x, y + 3.55, z)], [new T.CylinderGeometry(.55, .55, .07, 12), '#26324a', at(x, y + 3.32, z)], [new T.TorusGeometry(.5, .12, 6, 14), '#e5402f', at(x, y + 2.52, z, Math.PI / 2)]); for (const s of [1, -1]) l.push([b, '#1c232c', at(x + s * .17, y + 3.08, z + f * .43, 0, 0, 0, .06)]); }
  const m = new T.Mesh(merge(l), painted); m.castShadow = m.receiveShadow = true; scene.add(m);
  for (const s of [1, -1]) { const pts = []; for (let z = LIFT.z0; z >= LIFT.z1; z -= 6) pts.push(new T.Vector3(s * LIFT.x, cableY(z), z)); scene.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 480, .055, 4), new T.MeshBasicMaterial({ color: '#2b3846' }))); }
  // 吊厢，原点在厢底
  const body = [[box(2.5, .85, 2.7), '#ffffff', at(0, .42, 0)], [box(2.6, .22, 2.8), '#ffffff', at(0, 2.5, 0)], [box(1.9, .16, .5), '#d9b48a', at(0, .92, .95)], [box(1.9, .16, .5), '#d9b48a', at(0, .92, -.95)]]; for (const x of [-1.2, 1.2]) for (const z of [-1.3, 1.3]) body.push([box(.12, 1.7, .12), '#ffffff', at(x, 1.65, z)]);
  const frame = new T.InstancedMesh(merge(body), painted, LIFT.n), arm = new T.InstancedMesh(merge([[box(.14, 2, .14), steel, at(0, 3.5, 0)], [box(.3, .25, 1), dark, at(0, 4.45, 0)]]), painted, LIFT.n), win = new T.InstancedMesh(box(2.42, 1.6, 2.62).translate(0, 1.65, 0), new T.MeshLambertMaterial({ color: '#bfe6ff', transparent: true, opacity: .22, depthWrite: false }), LIFT.n);
  for (let i = 0; i < LIFT.n; i++) frame.setColorAt(i, col(CAB[i % CAB.length])); for (const o of [frame, arm, win]) { o.frustumCulled = false; scene.add(o); } frame.castShadow = true;
  const M = new T.Matrix4(); return t => { for (let i = 0; i < LIFT.n; i++) { const p = cabinPos(i, t); M.makeTranslation(p.x, p.y, p.z); frame.setMatrixAt(i, M); arm.setMatrixAt(i, M); win.setMatrixAt(i, M); } frame.instanceMatrix.needsUpdate = arm.instanceMatrix.needsUpdate = win.instanceMatrix.needsUpdate = true; };
}
function stars(scene) {
  const s = new T.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.2832 + Math.PI / 2, r = i % 2 ? .2 : .44; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  const g = new T.ExtrudeGeometry(s, { depth: .1, bevelEnabled: true, bevelSize: .05, bevelThickness: .05, bevelSegments: 1 }).translate(0, 0, -.05), m = new T.InstancedMesh(g, new T.MeshStandardMaterial({ color: '#ffc41f', emissive: '#ff9d00', emissiveIntensity: .45, roughness: .35 }), STARS.length); m.frustumCulled = false; scene.add(m); const M = new T.Matrix4();
  return (t, cam, gone, now) => { STARS.forEach((p, i) => { const far = Math.abs(p.z - cam.z) > 330 || Math.abs(p.x - cam.x) > 260, k = far || gone.get(i) > now ? 0 : 1; if (k) { M.makeRotationY(t * 2.4 + i); M.setPosition(p.x, p.y + Math.sin(t * 2 + i) * .1, p.z); } else M.makeScale(0, 0, 0); m.setMatrixAt(i, M); }); m.instanceMatrix.needsUpdate = true; };
}
// 雪粒：滑雪扬起的雪雾，加上天上飘的雪
// 直接写像素：iPad 的 Safari 会往画布的半透明处掺噪点，雪沫会变成彩色的
function dotTex() { const n = 32, d = new Uint8Array(n * n * 4).fill(255); for (let i = 0; i < n * n; i++) { const r = Math.hypot(i % n + .5 - n / 2, (i / n | 0) + .5 - n / 2) / (n / 2); d[i * 4 + 3] = 255 * (r < .5 ? 1 - r * .8 : Math.max(0, 1.2 - r * 1.2)); } const t = new T.DataTexture(d, n, n); t.magFilter = t.minFilter = T.LinearFilter; t.needsUpdate = true; return t; }
export function makeSpray(scene) {
  const N = 420, p = new Float32Array(N * 3).fill(-999), v = new Float32Array(N * 3), life = new Float32Array(N); let k = 0; const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); const m = new T.Points(g, new T.PointsMaterial({ map: dotTex(), size: .42, transparent: true, opacity: .85, depthWrite: false })); m.frustumCulled = false; scene.add(m);
  return { puff(x, y, z, vx, vy, vz, n, s = 1) { for (let i = 0; i < n; i++) { const o = k * 3; p[o] = x + (Math.random() - .5) * .4 * s; p[o + 1] = y + .05; p[o + 2] = z + (Math.random() - .5) * .4 * s; v[o] = vx + (Math.random() - .5) * 2.4 * s; v[o + 1] = vy + Math.random() * 2 * s; v[o + 2] = vz + (Math.random() - .5) * 2.4 * s; life[k] = .4 + Math.random() * .45; k = (k + 1) % N; } }, tick(dt) { for (let i = 0; i < N; i++) { if (life[i] <= 0) continue; life[i] -= dt; const o = i * 3; if (life[i] <= 0) { p[o + 1] = -999; continue; } v[o + 1] -= 7 * dt; p[o] += v[o] * dt; p[o + 1] += v[o + 1] * dt; p[o + 2] += v[o + 2] * dt; } g.attributes.position.needsUpdate = true; } };
}
function snowfall(scene) { const N = 500, S = 44, p = new Float32Array(N * 3); for (let i = 0; i < N * 3; i++) p[i] = Math.random() * S; const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); const m = new T.Points(g, new T.PointsMaterial({ map: dotTex(), size: .14, transparent: true, opacity: .8, depthWrite: false })); m.frustumCulled = false; scene.add(m); const w = (v, c) => c - S / 2 + (((v - c + S / 2) % S) + S) % S; return (cam, dt) => { for (let i = 0; i < N; i++) { const o = i * 3; p[o] = w(p[o] + Math.sin(i) * .5 * dt, cam.x); p[o + 1] = w(p[o + 1] - (1 + i % 5 * .15) * dt, cam.y); p[o + 2] = w(p[o + 2], cam.z); } g.attributes.position.needsUpdate = true; }; }
export function makeTrail(scene) { // 雪地上的滑痕
  const N = 420, P = new Float32Array(N * 24).fill(-999), I = []; for (let i = 0; i < N; i++) for (const o of [0, 4]) { const b = i * 8 + o; I.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setIndex(I); const m = new T.Mesh(g, new T.MeshBasicMaterial({ color: '#8fb2d6', transparent: true, opacity: .55, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.frustumCulled = false; scene.add(m); let k = 0, last = null;
  return { clear() { P.fill(-999); last = null; g.attributes.position.needsUpdate = true; }, tick(p, board, on) { if (!on) { last = null; return; } if (last && Math.hypot(p.x - last.x, p.z - last.z) < .55) return; const c = Math.cos(p.yaw), s = Math.sin(p.yaw), half = board ? .13 : .06, mid = board ? 0 : .14, pts = []; for (const side of [1, -1]) for (const e of [1, -1]) { const u = side * mid + e * half, x = p.x + c * u, z = p.z - s * u; pts.push(x, groundY(x, z) + .025, z); }
    if (last && Math.hypot(p.x - last.x, p.z - last.z) < 4) { const o = k * 24; for (let q = 0; q < 2; q++) { P.set(last.pts.slice(q * 6, q * 6 + 6), o + q * 12); P.set(pts.slice(q * 6, q * 6 + 6), o + q * 12 + 6); } k = (k + 1) % N; g.attributes.position.needsUpdate = true; } last = { x: p.x, z: p.z, pts }; } };
}
export function build(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene(); scene.fog = new T.Fog(HAZE, 180, 1900); const camera = new T.PerspectiveCamera(60, 1, .15, 4600);
  const hemi = new T.HemisphereLight('#cfe6ff', '#b9cfe6', 1.75), sun = new T.DirectionalLight('#fff0d8', 2.1); scene.add(hemi, sun, sun.target); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const sc = sun.shadow.camera; sc.left = sc.bottom = -42; sc.right = sc.top = 42; sc.near = 1; sc.far = 260; sun.shadow.bias = -.0006; sun.shadow.normalBias = .06;
  terrain(scene); const dome = sky(scene); trees(scene); marks(scene); ramps(scene); const cabins = lift(scene), twinkle = stars(scene), flakes = snowfall(scene), dir = SUN.clone().normalize();
  return { renderer, scene, camera, frame(t, dt, focus, gone, now) { for (const n of near) { const q = Math.hypot(n.x - camera.position.x, n.z - camera.position.z), c = q < n.d; n.hi.visible = c; n.lo.visible = !c && q < (n.far || 1e9); } dome.position.copy(camera.position); cabins(t); twinkle(now, focus, gone, now); flakes(camera.position, dt); const x = Math.round(focus.x / 2) * 2, y = focus.y, z = Math.round((focus.z + 12) / 2) * 2; sun.target.position.set(x, y, z); sun.position.set(x, y, z).addScaledVector(dir, 130); renderer.render(scene, camera); } };
}
