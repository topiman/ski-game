// 滑雪的人：八套皮肤、双板和单板，全部用几何体拼出来。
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

const q = new T.Quaternion(), d = V(), kn = V(), ax = V();
function bone(m, a, b, r) { d.subVectors(b, a); const l = d.length() || .001; m.position.copy(a).addScaledVector(d, .5); m.quaternion.setFromUnitVectors(UP, d.divideScalar(l)); m.scale.set(r, l / 2.2, r); } // 胶囊本身高 3，留一点重叠
function twoBone(m1, m2, a, b, l, pole, r1, r2) { d.subVectors(b, a); let L = Math.min(d.length(), l * 1.98); d.normalize(); const h = Math.sqrt(Math.max(0, l * l - L * L / 4)); ax.copy(pole).addScaledVector(d, -pole.dot(d)).normalize(); kn.copy(a).addScaledVector(d, L / 2).addScaledVector(ax, h); const K = kn.clone(); bone(m1, a, K, r1); bone(m2, K, b, r2); }

export function makeRider(look) {
  const root = new T.Group(), flip = new T.Group(), pose = new T.Group(); root.add(flip); flip.position.y = .7; flip.add(pose); pose.position.y = -.7;
  const S = SKINS[look.skin] || SKINS[0], board = look.gear === 'board', deck = deckMat(look.deck % DECKS.length), dark = mat('#1c232c'), suit = mat(S.suit, S.kind === 'robot' ? { metalness: .55, roughness: .35 } : {}), pants = mat(S.limb || S.pants), limb = mat(S.limb || S.suit), hat = mat(S.hat, S.kind === 'robot' ? { metalness: .55, roughness: .35 } : {}), skin = mat(S.skin), white = mat('#ffffff'), glass = mat(S.kind === 'astro' ? '#f2a623' : '#3f7fd6', { roughness: .15, metalness: .25 });
  const planks = new T.Group(); pose.add(planks);
  if (board) { put(planks, BOARD, deck, 0, .02, 0, 1); for (const z of [.27, -.27]) put(planks, 'box', dark, 0, .06, z, .2, .05, .12); }
  else for (const x of [.14, -.14]) { put(planks, SKI, deck, x, .02, .06, 1); put(planks, 'box', dark, x, .05, 0, .08, .05, .26); }
  const body = new T.Group(); pose.add(body); const torso = new T.Group(); body.add(torso); const chest = put(torso, 'limb', suit, 0, .2, 0, .23, .185, .19); put(torso, 'cyl', dark, 0, .0, 0, .2, .05, .17);
  const head = new T.Group(); torso.add(head); head.position.y = .62; const k = S.kind;
  if (k === 'robot') { put(head, 'box', hat, 0, .02, 0, .46, .4, .4); put(head, 'box', glass, 0, .04, .2, .36, .16, .03); const eye = mat('#5df2ff', { emissive: '#35e0ff', emissiveIntensity: 1.4 }); put(head, 'ball', eye, .09, .04, .215, .04); put(head, 'ball', eye, -.09, .04, .215, .04); put(head, 'cyl', dark, 0, .28, 0, .015, .16, .015); put(head, 'ball', mat('#ff4d3d', { emissive: '#ff2a1a', emissiveIntensity: .8 }), 0, .38, 0, .045); put(torso, 'box', mat('#ffcf3a'), 0, .26, .18, .16, .1, .04); }
  else {
    put(head, 'ball', skin, 0, 0, 0, .245, .25, .24); put(head, 'dome', hat, 0, .02, -.02, .272, .275, .27, -.28);
    if (k === 'astro') { head.children[1].visible = false; put(head, 'ball', hat, 0, .01, -.03, .3); put(head, 'ball', glass, 0, .02, .08, .235, .2, .22); put(torso, 'box', mat('#c9d2db'), 0, .24, -.22, .32, .4, .16); put(torso, 'box', mat('#e5402f'), .07, .28, .19, .06, .05, .02); put(torso, 'box', mat('#2b7fe0'), -.05, .28, .19, .1, .05, .02); }
    else { put(head, 'limb', glass, 0, .035, .19, .075, .085, .06, 0, 0, Math.PI / 2); put(head, 'cyl', dark, 0, .035, -.005, .277, .05, .27); }
    if (k === 'kid') { put(head, 'ball', white, 0, .32, -.09, .075); put(torso, 'ring', mat('#ffd23e'), 0, .4, 0, .16, .16, .26, Math.PI / 2); put(torso, 'box', mat('#ffd23e'), .1, .27, -.2, .1, .3, .03, .3); put(head, 'ball', mat('#f7b58c'), 0, -.05, .24, .035); }
    if (k === 'panda') { for (const x of [.19, -.19]) put(head, 'ball', dark, x, .22, -.03, .09, .09, .06); put(head, 'ball', dark, 0, -.07, .235, .04, .03, .03); put(torso, 'ball', dark, 0, .36, 0, .25, .1, .205); }
    if (k === 'tiger') { for (const x of [.18, -.18]) { put(head, 'ball', hat, x, .23, -.03, .085, .085, .05); put(head, 'ball', white, x, .225, .01, .05, .05, .03); } put(head, 'ball', mat('#e5677a'), 0, -.06, .24, .04, .03, .03); for (const x of [-.09, 0, .09]) put(head, 'box', dark, x, .245, .08 - Math.abs(x) * .4, .025, .02, .13, .5); for (const y of [.12, .24, .36]) for (const s of [1, -1]) put(torso, 'box', dark, s * .19, y, 0, .06, .03, .2); tail(torso, '#f79430', '#1c232c'); }
    if (k === 'dino') { const sp = mat('#ffd23e'); for (let i = 0; i < 4; i++) put(head, 'cone', sp, 0, .27 - i * .12 - (i > 2 ? .02 : 0), -.1 - Math.min(i, 2) * .1, .05, .13, .07, -.5 - i * .45); for (let i = 0; i < 3; i++) put(torso, 'cone', sp, 0, .36 - i * .14, -.21, .05, .12, .07, -1.5); put(torso, 'cone', suit, 0, -.02, -.32, .13, .5, .11, -1.9); put(torso, 'ball', mat('#d9f2a5'), 0, .16, .1, .16, .2, .12); for (const x of [.1, -.1]) put(head, 'ball', white, x, .24, .1, .05); for (const x of [.1, -.1]) put(head, 'ball', dark, x, .25, .14, .025); }
    if (k === 'penguin') { put(head, 'cone', mat('#ff9d2e'), 0, -.06, .28, .06, .15, .05, Math.PI / 2); put(torso, 'ball', white, 0, .18, .08, .17, .25, .14); put(torso, 'ring', mat('#e5402f'), 0, .4, 0, .16, .16, .24, Math.PI / 2); }
    if (k === 'unicorn') { put(head, 'cone', mat('#ffd23e', { metalness: .4, roughness: .3 }), 0, .36, .1, .05, .26, .05, .3); for (const x of [.16, -.16]) put(head, 'cone', hat, x, .27, -.02, .05, .14, .04, 0, 0, -x); ['#ff6b8b', '#ffb03a', '#ffe14d', '#5fd68a', '#58b3ff', '#a57bff'].forEach((c, i) => put(head, 'ball', mat(c), 0, .27 - i * .09, -.16 - Math.sin(i / 5 * 2.6) * .13, .075, .075, .09)); }
  }
  function tail(p, a, b) { for (let i = 0; i < 6; i++) put(p, 'ball', mat(i % 2 ? b : a), 0, .02 + i * i * .014, -.22 - i * .055, .05); }
  const bones = [], leg = [], arm = [], boots = [], gloves = [], poles = [];
  const nb = m => { const o = new T.Mesh(geo.limb, m); o.castShadow = true; pose.add(o); bones.push(o); return o; };
  for (let i = 0; i < 2; i++) { leg.push([nb(pants), nb(pants)]); arm.push([nb(limb), nb(limb)]); boots.push(put(pose, 'box', dark, 0, 0, 0, .12, .14, .24)); gloves.push(put(pose, 'ball', k === 'panda' ? dark : mat(k === 'kid' ? '#ffd23e' : '#2a323c'), 0, 0, 0, .07)); const p = put(pose, 'cyl', mat('#c8d2da', { metalness: .6, roughness: .3 }), 0, 0, 0, .012, 1.05, .012); p.visible = !board; poles.push(p); }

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
        twoBone(arm[i][0], arm[i][1], sho[i], hand[i], .27, tmp.set(c * .5, -1, -.4).applyQuaternion(tq), .07, .062);
        if (!board) { const p = poles[i]; p.visible = !sit; p.position.copy(hand[i]).add(tmp.set(c * .05, -.22, -.42)); p.rotation.set(.98 + cr * .3, 0, 0); if (still) { p.position.copy(hand[i]).add(tmp.set(c * .03, -.38, .02)); p.rotation.set(-.05, 0, 0); } }
      }
    }
  };
}
