// 滑雪的人：八套皮肤，头盔、眼镜、手套、衣服，双板和单板，全部用几何体拼出来。
const T = THREE, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), UP = V(0, 1, 0);
export const SKINS = [
  { name: '小红帽', suit: '#e5402f', pants: '#26364d', hat: '#e5402f', skin: '#ffd2ab', kind: 'kid' },
  { name: '熊猫', suit: '#f7f7f4', pants: '#23262b', hat: '#f7f7f4', skin: '#f7f7f4', limb: '#23262b', kind: 'panda' },
  { name: '小恐龙', suit: '#4fbf5b', pants: '#3fa84c', hat: '#4fbf5b', skin: '#ffd2ab', kind: 'dino' },
  { name: '企鹅', suit: '#26324a', pants: '#26324a', hat: '#26324a', skin: '#fdfdfb', kind: 'penguin' },
  { name: '宇航员', suit: '#eef1f5', pants: '#dfe4ea', hat: '#f4f6f8', skin: '#f2a623', kind: 'astro' },
  { name: '独角兽', suit: '#ff9ccb', pants: '#b78cf0', hat: '#fff4fa', skin: '#fff4fa', kind: 'unicorn' },
  { name: '机器人', suit: '#8fa3b5', pants: '#5b6e80', hat: '#a9bccb', skin: '#1d2a36', kind: 'robot' },
  { name: '小老虎', suit: '#f79430', pants: '#f79430', hat: '#f79430', skin: '#fff1dc', kind: 'tiger' }
];
export const DECKS = [
  { name: '火焰', a: '#ff5a1f', b: '#ffd23e' }, { name: '冰川', a: '#1c7fe0', b: '#bdeeff' }, { name: '彩虹', a: '#ff4d6d', b: '#5b6bff', rainbow: true },
  { name: '星空', a: '#2a2350', b: '#ffe27a', dots: true }, { name: '青柠', a: '#7fd13b', b: '#1f5c3a' }, { name: '糖果', a: '#ff8ac2', b: '#ffffff', stripes: true }
];
// 每类第 0 款是皮肤自带的样子。款数变了要同时改 net.js 里的 cleanLook
export const WEAR = {
  helmet: ['自带', '小火箭', '猫耳', '鲨鱼', '莫西干', '皇冠'], goggle: ['自带', '彩虹镜', '火焰镜', '墨镜', '星星镜', '爱心镜'],
  glove: ['自带', '红手套', '荧光', '熊掌', '彩虹', '拳击'], coat: ['自带', '羽绒服', '星空服', '条纹衫', '彩虹服', '反光服']
};
export function deckCanvas(d, w = 64, h = 256) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), f = g.createLinearGradient(0, 0, 0, h);
  if (d.rainbow) ['#ff4d4d', '#ff9f2e', '#ffe14d', '#4fd36b', '#38a8ff', '#8a5bff'].forEach((k, i) => f.addColorStop(i / 5, k)); else { f.addColorStop(0, d.a); f.addColorStop(1, d.dots || d.stripes ? d.a : d.b); }
  g.fillStyle = f; g.fillRect(0, 0, w, h); g.fillStyle = d.b;
  if (d.stripes) for (let y = -w; y < h; y += h / 6) { g.beginPath(); g.moveTo(0, y + w); g.lineTo(w, y); g.lineTo(w, y + h / 14); g.lineTo(0, y + w + h / 14); g.fill(); }
  else if (d.dots) for (let i = 0; i < 16; i++) { g.beginPath(); g.arc((i * 37 % 100) / 100 * w, (i * 61 % 100) / 100 * h, w * (.03 + i % 3 * .025), 0, 7); g.fill(); }
  else if (!d.rainbow) { g.beginPath(); g.moveTo(0, h * .62); g.lineTo(w * .3, h * .36); g.lineTo(w * .5, h * .56); g.lineTo(w * .75, h * .28); g.lineTo(w, h * .6); g.lineTo(w, h * .7); g.lineTo(w * .74, h * .42); g.lineTo(w * .5, h * .7); g.lineTo(w * .3, h * .5); g.lineTo(0, h * .74); g.fill(); }
  return c;
}
const mats = new Map(), mat = (color, o = {}) => { const k = color + JSON.stringify(o); if (!mats.has(k)) mats.set(k, new T.MeshStandardMaterial({ color, roughness: .72, ...o })); return mats.get(k); };
const geo = {
  ball: new T.SphereGeometry(1, 20, 14), box: new T.BoxGeometry(1, 1, 1), cone: new T.ConeGeometry(1, 1, 14), limb: (() => { const g = new T.CapsuleGeometry(1, 1, 4, 10); return g; })(), cyl: new T.CylinderGeometry(1, 1, 1, 12), dome: new T.SphereGeometry(1, 20, 10, 0, 6.2832, 0, 1.75), ring: new T.TorusGeometry(1, .22, 8, 20)
};
function put(parent, g, m, x, y, z, sx, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) { const o = new T.Mesh(geo[g] || g, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.set(rx, ry, rz); o.castShadow = true; parent.add(o); return o; }
function plank(len, wid, thick) { // 两头翘起的板
  const g = new T.BoxGeometry(wid, thick, len, 2, 1, 16), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const z = p.getZ(i), t = Math.abs(z) / (len / 2), k = Math.max(0, (t - .74) / .26); p.setY(i, p.getY(i) + k * k * .13 * (z > 0 ? 1 : .55)); p.setX(i, p.getX(i) * (1 - .1 * (1 - t * t)) * Math.sqrt(1 - Math.min(.8, k * k * .8))); uv.setXY(i, p.getX(i) / wid + .5, .5 - z / len); }
  g.computeVertexNormals(); return g;
}
const SKI = plank(1.55, .13, .025), BOARD = plank(1.5, .32, .03), deckTex = new Map();
const deckMat = i => { if (!deckTex.has(i)) { const t = new T.CanvasTexture(deckCanvas(DECKS[i])); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; deckTex.set(i, new T.MeshStandardMaterial({ map: t, roughness: .35 })); } return deckTex.get(i); };

/* 衣服的布料画在小画布上，竖着是从上到下 */
const RAIN = ['#ff4d4d', '#ff9f2e', '#ffe14d', '#4fd36b', '#38a8ff', '#8a5bff'], texMats = new Map();
function drawn(key, w, h, paint, o = {}) { if (!texMats.has(key)) { const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; texMats.set(key, new T.MeshStandardMaterial({ map: t, roughness: .75, ...o })); } return texMats.get(key); }
const bands = (g, w, h, list, n) => { for (let i = 0; i < n; i++) { g.fillStyle = list[i % list.length]; g.fillRect(0, Math.floor(i * h / n), w, Math.ceil(h / n) + 1); } };
const COATS = [null,
  { pants: '#2b3a55', fat: 1.13, paint(g, w, h) { for (let i = 0; i < 7; i++) { const y = i * h / 7, f = g.createLinearGradient(0, y, 0, y + h / 7); f.addColorStop(0, '#c9560d'); f.addColorStop(.3, '#ff8f2b'); f.addColorStop(.75, '#ff7a14'); f.addColorStop(1, '#b84a08'); g.fillStyle = f; g.fillRect(0, y, w, h / 7 + 1); } } },
  { pants: '#1d1a3d', paint(g, w, h) { const f = g.createLinearGradient(0, 0, 0, h); f.addColorStop(0, '#1b2a6b'); f.addColorStop(1, '#5b2a86'); g.fillStyle = f; g.fillRect(0, 0, w, h); g.fillStyle = '#ffe27a'; for (let i = 0; i < 70; i++) { const x = (i * 37 + 9 + (i / 10 | 0) * 7) % 100 / 100 * w, y = (i * 61 + 13) % 100 / 100 * h, r = 2.5 + i % 3 * 1.6; g.beginPath(); for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5, q = k % 2 ? r * .45 : r; g.lineTo(x + Math.sin(a) * q, y - Math.cos(a) * q); } g.fill(); } } },
  { pants: '#24427a', paint(g, w, h) { bands(g, w, h, ['#e23b3b', '#ffffff'], 11); } },
  { pants: '#ffffff', paint(g, w, h) { bands(g, w, h, RAIN, 14); } },
  { pants: '#23282f', glow: '#3a5200', paint(g, w, h) { g.fillStyle = '#c8f51e'; g.fillRect(0, 0, w, h); for (const y of [.37, .53]) { g.fillStyle = '#ff7a14'; g.fillRect(0, h * (y - .025), w, h * .13); g.fillStyle = '#f2f6f8'; g.fillRect(0, h * y, w, h * .08); } } }
];
const coatMat = i => drawn('coat' + i, 128, 128, COATS[i].paint, COATS[i].glow ? { emissive: COATS[i].glow, emissiveIntensity: .8 } : {});
/* 头顶的一道拱、星星和爱心镜框 */
const arch = (() => { const a = 2.5, g = new T.TorusGeometry(1, .13, 6, 20, a); g.rotateZ((Math.PI - a) / 2); g.rotateY(Math.PI / 2); return g; })();
const plate = (pts, r) => { const s = new T.Shape(); pts(s, r); const g = new T.ExtrudeGeometry(s, { depth: .02, bevelEnabled: false, curveSegments: 8 }); return g; };
const starOf = (s, r) => { for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5, q = k % 2 ? r * .52 : r; s[k ? 'lineTo' : 'moveTo'](Math.sin(a) * q, Math.cos(a) * q); } s.closePath(); };
const heartOf = (s, r) => { s.moveTo(0, -r); s.bezierCurveTo(-r * 1.7, r * .1, -r * .9, r * 1.35, 0, r * .45); s.bezierCurveTo(r * .9, r * 1.35, r * 1.7, r * .1, 0, -r); };
const roundOf = (s, r) => { s.absarc(0, 0, r, 0, Math.PI * 2); };
const CROWN = new T.CylinderGeometry(1, .92, 1, 20, 1, true);
const FRAMES = { star: [plate(starOf, .125), plate(starOf, .085)], heart: [plate(heartOf, .1), plate(heartOf, .07)], round: [plate(roundOf, .092), plate(roundOf, .074)] };

function wearHelmet(head, i, big) { // big：机器人的方脑袋大一圈
  const h = new T.Group(); head.add(h); h.scale.setScalar(big); if (big > 1) h.position.y = .06; const shell = mat(['', '#e23b3b', '#ff8ac2', '#5f86a8', '#23282f', '#8a3fd1'][i], { roughness: .3 }), dark = mat('#1c232c'), white = mat('#ffffff');
  put(h, 'dome', shell, 0, .02, -.02, .296, .302, .296, -.3); for (const x of [.25, -.25]) put(h, 'ball', shell, x, -.05, -.02, .05, .1, .085);
  if (i === 1) { put(h, arch, white, 0, .035, -.025, .285, .285, .285); for (const x of [.2, -.2]) { put(h, 'cone', mat('#ffd23e'), x, .2, -.16, .05, .2, .05, -1.1, 0, 0); } }
  if (i === 2) for (const x of [.17, -.17]) { put(h, 'cone', shell, x, .31, -.02, .085, .17, .06, 0, 0, -x * 1.4); put(h, 'cone', mat('#fff0f6'), x, .3, .025, .05, .11, .04, 0, 0, -x * 1.4); }
  if (i === 3) { put(h, 'cone', shell, 0, .37, -.08, .035, .26, .13, -.45); for (const x of [.15, .09, .03, -.03, -.09, -.15]) put(h, 'cone', white, x, .145, .255 - Math.abs(x) * .45, .026, .055, .02, Math.PI - .1); for (const x of [.2, -.2]) { put(h, 'ball', white, x, .19, .11, .04); put(h, 'ball', dark, x * 1.08, .195, .135, .022); } }
  if (i === 4) for (let k = 0; k < 6; k++) { const a = .75 - k * .42; put(h, 'cone', mat(RAIN[k]), 0, .02 + Math.cos(a) * .37, -.02 + Math.sin(a) * .37, .035, .19, .075, a); }
  if (i === 5) { const gold = mat('#ffc928', { metalness: .55, roughness: .28 }); put(h, CROWN, mat('#ffc928', { metalness: .55, roughness: .28, side: T.DoubleSide }), 0, .27, -.03, .2, .1, .2); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3, x = Math.sin(a) * .195, z = -.03 + Math.cos(a) * .195; put(h, 'cone', gold, x, .365, z, .045, .11, .03, 0, a); put(h, 'ball', mat(k % 2 ? '#38a8ff' : '#ff4d6d', { roughness: .2 }), x, .43, z, .024); } }
}
function wearGoggle(head, i, fwd, strap) {
  const g = new T.Group(); head.add(g); g.position.z = fwd; const dark = mat('#1c232c');
  if (i < 3) { const lens = i === 1 ? drawn('lens1', 16, 96, (c, w, h) => { const f = c.createLinearGradient(0, 0, 0, h); RAIN.forEach((k, n) => f.addColorStop(n / 5, k)); c.fillStyle = f; c.fillRect(0, 0, w, h); }, { roughness: .12, metalness: .2 }) : drawn('lens2', 16, 96, (c, w, h) => { const f = c.createLinearGradient(0, 0, 0, h); f.addColorStop(0, '#ffd23e'); f.addColorStop(.5, '#ff3b1f'); f.addColorStop(1, '#ffd23e'); c.fillStyle = f; c.fillRect(0, 0, w, h); }, { roughness: .12, metalness: .2 }), frame = i === 1 ? mat('#ffffff') : dark;
    put(g, 'limb', frame, 0, .035, .185, .1, .092, .06, 0, 0, Math.PI / 2); put(g, 'limb', lens, 0, .035, .205, .076, .084, .06, 0, 0, Math.PI / 2); const band = i === 1 ? mat('#38a8ff') : mat('#e23b3b'); if (strap) put(head, 'cyl', band, 0, .035, -.005, strap, .055, strap - .007); else put(head, 'box', band, 0, .035, 0, .475, .055, .43); return; }
  const [f, l] = FRAMES[['round', 'star', 'heart'][i - 3]], frame = mat(['#1c232c', '#ffc928', '#ff4d8d'][i - 3], { roughness: .3 }), lens = mat(['#2a323c', '#5b3fd1', '#8f1240'][i - 3], { roughness: .08, metalness: .35 });
  for (const s of [1, -1]) { put(g, f, frame, s * .105, .035, .235, 1, 1, 1, 0, s * .22); put(g, l, lens, s * .109, .035, .248, 1, 1, 1, 0, s * .22); put(g, 'box', frame, s * .235, .05, .09, .016, .024, .28, 0, s * -.12); } put(g, 'box', frame, 0, .05, .245, .06, .02, .02);
}
function makeGlove(i, side) { // +y 是手指的方向
  const g = new T.Group(), m = i === 4 ? drawn('mitt', 16, 96, (c, w, h) => bands(c, w, h, RAIN, 6)) : mat(['', '#e23b3b', '#c8f51e', '#8a5a34', '', '#e01f2d'][i], i === 5 ? { roughness: .3 } : i === 2 ? { emissive: '#4a6200', emissiveIntensity: .8 } : {}), cuff = mat(['', '#ffffff', '#23282f', '#6b4325', '#38a8ff', '#ffffff'][i]), r = i === 5 ? .125 : i === 3 ? .112 : .092;
  put(g, 'ball', m, 0, .03, 0, r, r * 1.12, r * .92); put(g, 'ball', m, side * -r * .8, .015, r * .3, r * .42, r * .55, r * .42); put(g, 'cyl', cuff, 0, -.075, 0, r * .92, .07, r * .92);
  if (i === 3) for (const x of [-.055, 0, .055]) put(g, 'cone', mat('#fff3dc'), x, .15 - Math.abs(x) * .4, .02, .018, .07, .018);
  return g;
}

const q = new T.Quaternion(), d = V(), kn = V(), ax = V();
function bone(m, a, b, r) { d.subVectors(b, a); const l = d.length() || .001; m.position.copy(a).addScaledVector(d, .5); m.quaternion.setFromUnitVectors(UP, d.divideScalar(l)); m.scale.set(r, l / 2.2, r); } // 胶囊本身高 3，留一点重叠
function twoBone(m1, m2, a, b, l, pole, r1, r2) { d.subVectors(b, a); let L = Math.min(d.length(), l * 1.98); d.normalize(); const h = Math.sqrt(Math.max(0, l * l - L * L / 4)); ax.copy(pole).addScaledVector(d, -pole.dot(d)).normalize(); kn.copy(a).addScaledVector(d, L / 2).addScaledVector(ax, h); const K = kn.clone(); bone(m1, a, K, r1); bone(m2, K, b, r2); }

export function makeRider(look) {
  const root = new T.Group(), flip = new T.Group(), pose = new T.Group(); root.add(flip); flip.position.y = .7; flip.add(pose); pose.position.y = -.7;
  const S = SKINS[look.skin] || SKINS[0], board = look.gear === 'board', wear = k => (look[k] | 0) in WEAR[k] ? look[k] | 0 : 0, helmet = wear('helmet'), goggle = wear('goggle'), glove = wear('glove'), coat = COATS[wear('coat')], fat = coat?.fat || 1, deck = deckMat(look.deck % DECKS.length), dark = mat('#1c232c'), suit = coat ? coatMat(wear('coat')) : mat(S.suit, S.kind === 'robot' ? { metalness: .55, roughness: .35 } : {}), pants = mat(coat?.pants || S.limb || S.pants), limb = coat ? suit : mat(S.limb || S.suit), fur = mat(S.suit), hat = mat(S.hat, S.kind === 'robot' ? { metalness: .55, roughness: .35 } : {}), skin = mat(S.kind === 'astro' && helmet ? '#ffd2ab' : S.skin), white = mat('#ffffff'), glass = mat(S.kind === 'astro' && !helmet ? '#f2a623' : '#3f7fd6', { roughness: .15, metalness: .25 });
  const planks = new T.Group(); pose.add(planks);
  if (board) { put(planks, BOARD, deck, 0, .02, 0, 1); for (const z of [.27, -.27]) put(planks, 'box', dark, 0, .06, z, .2, .05, .12); }
  else for (const x of [.14, -.14]) { put(planks, SKI, deck, x, .02, .06, 1); put(planks, 'box', dark, x, .05, 0, .08, .05, .26); }
  const body = new T.Group(); pose.add(body); const torso = new T.Group(); body.add(torso); const chest = put(torso, 'limb', suit, 0, .2, 0, .23 * fat, .185, .19 * fat); put(torso, 'cyl', dark, 0, .0, 0, .2, .05, .17);
  const head = new T.Group(); torso.add(head); head.position.y = .62; const k = S.kind, tops = [], fronts = [], top = o => tops.push(o), front = o => fronts.push(o); // tops：戴头盔时收起来的帽子和耳朵；fronts：穿外套时盖住的花纹
  if (k === 'robot') { put(head, 'box', hat, 0, .02, 0, .46, .4, .4); put(head, 'box', glass, 0, .04, .2, .36, .16, .03); const eye = mat('#5df2ff', { emissive: '#35e0ff', emissiveIntensity: 1.4 }); put(head, 'ball', eye, .09, .04, .215, .04); put(head, 'ball', eye, -.09, .04, .215, .04); top(put(head, 'cyl', dark, 0, .28, 0, .015, .16, .015)); top(put(head, 'ball', mat('#ff4d3d', { emissive: '#ff2a1a', emissiveIntensity: .8 }), 0, .38, 0, .045)); front(put(torso, 'box', mat('#ffcf3a'), 0, .26, .18, .16, .1, .04)); }
  else {
    put(head, 'ball', skin, 0, 0, 0, .245, .25, .24); top(put(head, 'dome', hat, 0, .02, -.02, .272, .275, .27, -.28));
    if (k === 'astro') { head.children[1].visible = false; if (!helmet) { put(head, 'ball', hat, 0, .01, -.03, .3); put(head, 'ball', glass, 0, .02, .08, .235, .2, .22); } put(torso, 'box', mat('#c9d2db'), 0, .24, -.22, .32, .4, .16); front(put(torso, 'box', mat('#e5402f'), .07, .28, .19, .06, .05, .02)); front(put(torso, 'box', mat('#2b7fe0'), -.05, .28, .19, .1, .05, .02)); }
    if (!goggle && (k !== 'astro' || helmet)) { put(head, 'limb', glass, 0, .035, helmet ? .245 : .215, .075, .085, .06, 0, 0, Math.PI / 2); put(head, 'cyl', dark, 0, .035, -.005, helmet ? .302 : .277, .05, helmet ? .297 : .27); }
    if (k === 'kid') { top(put(head, 'ball', white, 0, .32, -.09, .075)); put(torso, 'ring', mat('#ffd23e'), 0, .4, 0, .16, .16, .26, Math.PI / 2); put(torso, 'box', mat('#ffd23e'), .1, .27, -.2, .1, .3, .03, .3); put(head, 'ball', mat('#f7b58c'), 0, -.05, .24, .035); }
    if (k === 'panda') { for (const x of [.19, -.19]) top(put(head, 'ball', dark, x, .22, -.03, .09, .09, .06)); put(head, 'ball', dark, 0, -.07, .235, .04, .03, .03); front(put(torso, 'ball', dark, 0, .36, 0, .25, .1, .205)); }
    if (k === 'tiger') { for (const x of [.18, -.18]) { top(put(head, 'ball', hat, x, .23, -.03, .085, .085, .05)); top(put(head, 'ball', white, x, .225, .01, .05, .05, .03)); } put(head, 'ball', mat('#e5677a'), 0, -.06, .24, .04, .03, .03); for (const x of [-.09, 0, .09]) top(put(head, 'box', dark, x, .245, .08 - Math.abs(x) * .4, .025, .02, .13, .5)); for (const y of [.12, .24, .36]) for (const s of [1, -1]) front(put(torso, 'box', dark, s * .19, y, 0, .06, .03, .2)); tail(torso, '#f79430', '#1c232c'); }
    if (k === 'dino') { const sp = mat('#ffd23e'); for (let i = 0; i < 4; i++) top(put(head, 'cone', sp, 0, .27 - i * .12 - (i > 2 ? .02 : 0), -.1 - Math.min(i, 2) * .1, .05, .13, .07, -.5 - i * .45)); for (let i = 0; i < 3; i++) put(torso, 'cone', sp, 0, .36 - i * .14, -.21, .05, .12, .07, -1.5); put(torso, 'cone', fur, 0, -.02, -.32, .13, .5, .11, -1.9); front(put(torso, 'ball', mat('#d9f2a5'), 0, .16, .1, .16, .2, .12)); for (const x of [.1, -.1]) top(put(head, 'ball', white, x, .24, .1, .05)); for (const x of [.1, -.1]) top(put(head, 'ball', dark, x, .25, .14, .025)); }
    if (k === 'penguin') { put(head, 'cone', mat('#ff9d2e'), 0, -.06, .28, .06, .15, .05, Math.PI / 2); front(put(torso, 'ball', white, 0, .18, .08, .17, .25, .14)); put(torso, 'ring', mat('#e5402f'), 0, .4, 0, .16, .16, .24, Math.PI / 2); }
    if (k === 'unicorn') { top(put(head, 'cone', mat('#ffd23e', { metalness: .4, roughness: .3 }), 0, .36, .1, .05, .26, .05, .3)); for (const x of [.16, -.16]) top(put(head, 'cone', hat, x, .27, -.02, .05, .14, .04, 0, 0, -x)); ['#ff6b8b', '#ffb03a', '#ffe14d', '#5fd68a', '#58b3ff', '#a57bff'].forEach((c, i) => { const o = put(head, 'ball', mat(c), 0, .27 - i * .09, -.16 - Math.sin(i / 5 * 2.6) * .13, .075, .075, .09); if (i < 3) top(o); }); }
  }
  if (helmet) { for (const o of tops) o.visible = false; wearHelmet(head, helmet, k === 'robot' ? 1.27 : 1); } if (coat) for (const o of fronts) o.visible = false;
  if (goggle) wearGoggle(head, goggle, k === 'robot' ? .045 : k === 'astro' && !helmet ? .085 : goggle > 2 ? helmet ? .03 : 0 : helmet ? .055 : .03, k === 'robot' ? 0 : k === 'astro' && !helmet ? .318 : helmet ? .302 : .277);
  function tail(p, a, b) { for (let i = 0; i < 6; i++) put(p, 'ball', mat(i % 2 ? b : a), 0, .02 + i * i * .014, -.22 - i * .055, .05); }
  const bones = [], leg = [], arm = [], boots = [], gloves = [], poles = [];
  const nb = m => { const o = new T.Mesh(geo.limb, m); o.castShadow = true; pose.add(o); bones.push(o); return o; };
  for (let i = 0; i < 2; i++) { leg.push([nb(pants), nb(pants)]); arm.push([nb(limb), nb(limb)]); boots.push(put(pose, 'box', dark, 0, 0, 0, .12, .14, .24)); if (glove) { const g = makeGlove(glove, i ? -1 : 1); pose.add(g); gloves.push(g); } else gloves.push(put(pose, 'ball', k === 'panda' ? dark : mat(k === 'kid' ? '#ffd23e' : '#2a323c'), 0, 0, 0, .07)); const p = put(pose, 'cyl', mat('#c8d2da', { metalness: .6, roughness: .3 }), 0, 0, 0, .012, 1.05, .012); p.visible = !board; poles.push(p); }

  const hip = [V(), V()], foot = [V(), V()], sho = [V(), V()], hand = [V(), V()], fw = V(), e = new T.Euler(), tq = new T.Quaternion(), tmp = V(), nn = V(), ff = V(), xx = V(), M = new T.Matrix4(); let breathe = Math.random() * 9;
  return {
    root, look: { ...look }, skin: S,
    // s：{x,y,z,yaw,lean,crouch,air,spin,flip,crash,sit,speed}，n：地面法线
    pose(s, n, dt) {
      breathe += dt; root.position.set(s.x, s.y, s.z); const yaw = s.yaw + s.spin; ff.set(Math.sin(yaw), 0, Math.cos(yaw)); nn.copy(n || UP).normalize(); ff.addScaledVector(nn, -ff.dot(nn)).normalize(); xx.crossVectors(nn, ff); M.makeBasis(xx, nn, ff); q.setFromRotationMatrix(M); if (s.snap) root.quaternion.copy(q); else if (s.spin) root.quaternion.copy(q); else root.quaternion.slerp(q, Math.min(1, dt * 16));
      let fl = -s.flip, side = 0; if (s.crash > 0) { const t = 1.5 - s.crash; fl = Math.min(1, t / .8) * 6.28 * 1.75; side = Math.min(1, t / .5) * 1.1; if (s.crash < .35) { fl *= s.crash / .35; side *= s.crash / .35; } } flip.rotation.set(fl, 0, side); flip.position.y = s.crash > 0 ? .4 : .7;
      const sit = s.sit ? 1 : 0, still = s.speed < 1 && !s.air && !sit, cr = sit ? .95 : s.crouch + (still ? Math.sin(breathe * 2) * .03 : 0), ln = s.lean; pose.rotation.z = sit ? 0 : ln * (.2 + .36 * Math.min(1, s.speed / 14)); planks.visible = !sit;
      const by = board && !sit ? -1.2 : 0, hy = sit ? .5 : .66 - cr * .24, back = sit ? -.05 : -.03 - cr * .1; body.rotation.y = by; body.position.set(0, hy, 0); torso.position.set(0, 0, back); torso.rotation.set(sit ? .05 : .2 + cr * .72, 0, 0); head.rotation.set(-(sit ? 0 : .1 + cr * .6), board && !sit ? .95 : 0, 0); if (sit) head.rotation.y = Math.sin(breathe * .6) * .5;
      e.set(0, by, 0); fw.set(0, 0, 1).applyEuler(e); tq.setFromEuler(e); const tr = q.setFromEuler(torso.rotation);
      for (let i = 0; i < 2; i++) {
        const c = i ? -1 : 1; hip[i].set(c * .1, 0, back).applyQuaternion(tq); hip[i].y += hy;
        if (sit) foot[i].set(c * .11, .1, .34); else if (board) foot[i].set(0, .13, c * .27); else foot[i].set(c * .14, .12, -.02 + (still ? 0 : c * ln * .06));
        boots[i].position.copy(foot[i]); boots[i].position.y -= .02; if (board && !sit) boots[i].rotation.y = -1.35; else boots[i].rotation.y = 0;
        sho[i].set(c * .22, .36, 0).applyQuaternion(tr); sho[i].z += back; sho[i].applyQuaternion(tq); sho[i].y += hy;
        const wide = s.air ? .55 : board ? .46 : .36, up = s.air ? .55 + Math.sin(breathe * 9 + i) * .04 : board ? .3 : .2, fwd = s.air ? .08 : board ? .02 : .36 - cr * .12; hand[i].set(c * (sit ? .16 : wide), sit ? .1 : up + c * ln * .12, sit ? .26 : fwd + back).applyQuaternion(tq); hand[i].y += hy; gloves[i].position.copy(hand[i]);
        twoBone(leg[i][0], leg[i][1], hip[i], foot[i], .33, sit ? fw : board ? tmp.copy(fw).add(V(0, 0, c * .5)) : fw, .085, .075);
        twoBone(arm[i][0], arm[i][1], sho[i], hand[i], .27, tmp.set(c * .5, -1, -.4).applyQuaternion(tq), .07 * fat, .062 * fat); if (glove) gloves[i].quaternion.copy(arm[i][1].quaternion);
        if (!board) { const p = poles[i]; p.visible = !sit; p.position.copy(hand[i]).add(tmp.set(c * .05, -.22, -.42)); p.rotation.set(.98 + cr * .3, 0, 0); if (still) { p.position.copy(hand[i]).add(tmp.set(c * .03, -.38, .02)); p.rotation.set(-.05, 0, 0); } }
      }
    }
  };
}
