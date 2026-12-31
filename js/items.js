// 道具模式：道具、加速带、雪人放在哪里，每种道具是什么。不依赖 three.js；位置固定，每台设备算出来一样。
import { RUNS, RAMPS, rampLocal, centerX, slopeX, trackYaw, groundY, grad, rng } from './world.js?v=7';
export const KINDS = {
  rocket: { name: '火箭', note: '猛冲一段' }, snowball: { name: '雪球', note: '砸前面的人，跳起来能躲' }, shield: { name: '护盾', note: '10 秒内挡一次' },
  banana: { name: '香蕉皮', note: '丢在身后，踩到打滑' }, magnet: { name: '磁铁', note: '10 秒内吸来星星' }, spring: { name: '弹簧', note: '高高跳起来' }
};
export const ITEMS = [], PADS = [], MEN = [];
{
  const R = rng(4242), names = Object.keys(KINDS);
  const spot = (r, z, u) => { const s = slopeX(r, z), x = centerX(r, z) + u * Math.sqrt(1 + s * s); return { run: r.id, x, z, y: groundY(x, z) }; };
  const free = (p, before, after, side) => !RAMPS.some(q => { const [a, b] = rampLocal(q, p.x, p.z); return a > -before && a < q.len + after && Math.abs(b) < q.w / 2 + side; });
  for (const r of RUNS) {
    for (let z = r.start + 75, n = 0; z < r.finish - 60; z += 105, n++) { // 一排三个，种类不重复
      const bag = names.slice(); for (const u of [-.55, 0, .55]) { const kind = bag.splice(R() * bag.length | 0, 1)[0], p = spot(r, z, u * r.half); if (free(p, 2, 24, 1)) ITEMS.push({ ...p, kind }); }
      const zz = z + 52; if (zz > r.finish - 60) break; // 两排中间：加速带和雪人轮流
      if (n % 2 === 0) { const p = spot(r, zz, (R() - .5) * r.half); if (free(p, 6, 26, 3)) PADS.push({ ...p, yaw: trackYaw(r, zz), g: grad(p.x, p.z, 2) }); }
      else { const k = r.half > 12 ? 3 : 2, off = R() - .5; for (let i = 0; i < k; i++) { const p = spot(r, zz + (R() - .5) * 14, ((i + .5) / k * 2 - 1) * r.half * .75 + off * 2); if (free(p, 12, 30, 2)) MEN.push(p); } }
    }
  }
}
// 一个人滑的时候没有别人可绊，香蕉皮换成磁铁
export const kindOf = (item, many) => item.kind === 'banana' && !many ? 'magnet' : item.kind;
