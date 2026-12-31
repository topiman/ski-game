// 道具模式的画面：道具泡泡、加速带、雪人、香蕉皮、雪球、护盾和火焰
import { ITEMS, PADS, MEN, KINDS, kindOf } from './items.js?v=7';
import { groundY } from './world.js?v=7';
import { merge, at, box, painted } from './scene.js?v=7';
const T = THREE, ball = new T.SphereGeometry(1, 16, 12), cyl = (a, b, h, n = 14) => new T.CylinderGeometry(a, b, h, n), PI = Math.PI;
function shieldGeo() { const s = new T.Shape(); s.moveTo(0, .55); s.quadraticCurveTo(.25, .42, .46, .42); s.quadraticCurveTo(.5, -.2, 0, -.55); s.quadraticCurveTo(-.5, -.2, -.46, .42); s.quadraticCurveTo(-.25, .42, 0, .55); return new T.ExtrudeGeometry(s, { depth: .12, bevelEnabled: false, curveSegments: 8 }); }
const peel = () => { const l = [[new T.TorusGeometry(.42, .13, 8, 14, 2.5), '#ffd62e', at(0, -.22, 0, 0, 0, .32)]]; for (const [a, c] of [[.32, '#7a5a1c'], [2.82, '#7a5a1c']]) l.push([ball, c, at(Math.cos(a) * .42, -.22 + Math.sin(a) * .42, 0, 0, 0, 0, .1)]); return l; };
const MODEL = {
  rocket: () => { const l = [[cyl(.2, .24, .7), '#f4f7fa', at(0, 0, 0)], [new T.ConeGeometry(.2, .36, 14), '#e5402f', at(0, .53, 0)], [cyl(.17, .12, .14), '#33475b', at(0, -.41, 0)], [new T.ConeGeometry(.13, .4, 10), '#ff9d2e', at(0, -.66, 0, PI)], [ball, '#2b7fe0', at(0, .12, .17, 0, 0, 0, .1)]]; for (let i = 0; i < 3; i++) { const a = i * PI * 2 / 3; l.push([box(.05, .34, .26), '#e5402f', at(Math.sin(a) * .28, -.26, Math.cos(a) * .28, 0, a)]); } return l; },
  snowball: () => [[ball, '#ffffff', at(-.2, -.18, 0, 0, 0, 0, .3)], [ball, '#eaf4ff', at(.24, -.2, .04, 0, 0, 0, .27)], [ball, '#ffffff', at(.02, .22, .02, 0, 0, 0, .29)]],
  shield: () => [[shieldGeo(), '#2b7fe0', at(0, 0, -.06)], [shieldGeo(), '#ffffff', at(0, 0, -.075, 0, 0, 0, [.8, .8, 1.25])], [shieldGeo(), '#38a8ff', at(0, 0, -.09, 0, 0, 0, [.62, .62, 1.5])]],
  banana: peel,
  magnet: () => [[new T.TorusGeometry(.3, .13, 8, 16, PI), '#e5402f', at(0, .08, 0)], ...[-.3, .3].flatMap(x => [[cyl(.13, .13, .3), '#e5402f', at(x, -.07, 0)], [cyl(.135, .135, .18), '#f4f7fa', at(x, -.3, 0)]])],
  spring: () => [[cyl(.36, .36, .09), '#35b56a', at(0, -.42, 0)], [cyl(.36, .36, .09), '#35b56a', at(0, .42, 0)], ...[0, 1, 2, 3, 4].map(i => [new T.TorusGeometry(.24, .055, 6, 16), i % 2 ? '#8fa3b5' : '#c8d2da', at(0, -.3 + i * .15, 0, PI / 2 + (i % 2 ? .22 : -.22))])]
};
const man = () => { const l = [[ball, '#ffffff', at(0, .5, 0, 0, 0, 0, .72)], [ball, '#ffffff', at(0, 1.45, 0, 0, 0, 0, .5)], [ball, '#ffffff', at(0, 2.15, 0, 0, 0, 0, .36)], [new T.ConeGeometry(.08, .45, 8), '#ff8a2b', at(0, 2.15, -.5, -PI / 2)], [cyl(.27, .29, .38), '#8e44c9', at(0, 2.58, 0)], [cyl(.43, .43, .06), '#8e44c9', at(0, 2.42, 0)], [new T.TorusGeometry(.36, .09, 6, 14), '#ffb52e', at(0, 1.83, 0, PI / 2)]]; for (const s of [1, -1]) l.push([ball, '#1c232c', at(s * .13, 2.24, -.32, 0, 0, 0, .05)], [cyl(.03, .03, .7, 5), '#6a4a35', at(s * .7, 1.6, 0, 0, 0, s * -1.1)]); return l; };
const pad = () => { const l = [[box(5, .06, 5.4), '#2b3a6b', at(0, 0, 0)]]; for (let k = 0; k < 3; k++) for (const s of [1, -1]) l.push([box(2.1, .08, .55), k === 1 ? '#ffffff' : '#ffd23e', at(s * .82, .03, -1.5 + k * 1.6, 0, s * .6)]); return l; };
const geos = {}; export const model = k => new T.Mesh(geos[k] ||= merge(MODEL[k]()), painted);
export function makeProps(scene) {
  const CAP = 160, M = new T.Matrix4(), inst = (g, m, n) => { const o = new T.InstancedMesh(g, m, n); o.frustumCulled = false; o.count = 0; scene.add(o); return o; }, root = new T.Group(); scene.add(root);
  const items = Object.fromEntries(Object.keys(KINDS).map(k => [k, inst(model(k).geometry, painted, CAP)])), bubble = inst(ball, new T.MeshLambertMaterial({ color: '#8fe0ff', emissive: '#2f9fe0', emissiveIntensity: .35, transparent: true, opacity: .26, depthWrite: false }), CAP), men = inst(merge(man()), painted, MEN.length), peels = inst(merge(peel()), painted, 40), balls = inst(ball, new T.MeshLambertMaterial({ color: '#ffffff' }), 12); men.castShadow = true;
  const pads = inst(merge(pad()), painted, PADS.length), up = new T.Vector3(), fw = new T.Vector3(), rt = new T.Vector3(); PADS.forEach((p, i) => { up.set(-p.g[0], 1, -p.g[1]).normalize(); fw.set(Math.sin(p.yaw), 0, Math.cos(p.yaw)); fw.addScaledVector(up, -fw.dot(up)).normalize(); rt.crossVectors(up, fw); M.makeBasis(rt, up, fw).setPosition(p.x, p.y + .1, p.z); pads.setMatrixAt(i, M); });
  const guards = Array.from({ length: 6 }, () => { const s = new T.Mesh(ball, new T.MeshLambertMaterial({ color: '#7cc8ff', emissive: '#2b7fe0', emissiveIntensity: .5, transparent: true, opacity: .3, depthWrite: false })), f = new T.Mesh(new T.ConeGeometry(.24, 1.3, 10).rotateX(-PI / 2).translate(0, 0, -.65), new T.MeshBasicMaterial({ color: '#ff9d2e', transparent: true, opacity: .85 })); s.scale.setScalar(1.25); s.visible = f.visible = false; root.add(s, f); return [s, f]; });
  return {
    // 每个人身上的护盾和火焰。flags：1 冲刺，2 护盾
    aura(slot, on, x, y, z, yaw, flags, t) { const [s, f] = guards[slot]; s.visible = on && !!(flags & 2); f.visible = on && !!(flags & 1); if (s.visible) { s.position.set(x, y + .8, z); s.scale.setScalar(1.25 + Math.sin(t * 5) * .03); } if (f.visible) { f.position.set(x - Math.sin(yaw) * .25, y + .55, z - Math.cos(yaw) * .25); f.rotation.y = yaw; f.scale.set(1, 1, .8 + Math.random() * .5); } },
    draw(on, t, cam, taken, menGone, drops, shots, many) {
      const n = Object.fromEntries(Object.keys(items).map(k => [k, 0])); let b = 0, m = 0, d = 0, q = 0; pads.count = on ? PADS.length : 0;
      const close = p => Math.abs(p.z - cam.z) < 340 && Math.abs(p.x - cam.x) < 260;
      if (on) {
        ITEMS.forEach((p, i) => { if (!close(p) || taken.get(i) > t) return; const k = kindOf(p, many); if (b >= CAP) return; const y = p.y + 1.15 + Math.sin(t * 2 + i) * .1; M.makeRotationY(t * 1.6 + i); M.setPosition(p.x, y, p.z); items[k].setMatrixAt(n[k]++, M); M.makeScale(.92, .92, .92); M.setPosition(p.x, y, p.z); bubble.setMatrixAt(b++, M); });
        MEN.forEach((p, i) => { if (!close(p) || menGone.get(i) > t) return; M.makeTranslation(p.x, p.y, p.z); men.setMatrixAt(m++, M); });
        for (const p of drops) { if (d >= 40) break; M.makeRotationY(p.x * 7); M.setPosition(p.x, groundY(p.x, p.z) + .35, p.z); peels.setMatrixAt(d++, M); }
        for (const p of shots) { if (q >= 12) break; M.makeScale(.38, .38, .38); M.setPosition(p.x, p.y, p.z); balls.setMatrixAt(q++, M); }
      }
      for (const k in items) { items[k].count = n[k]; items[k].instanceMatrix.needsUpdate = true; } bubble.count = b; men.count = m; peels.count = d; balls.count = q; for (const o of [bubble, men, peels, balls]) o.instanceMatrix.needsUpdate = true;
    }
  };
}
