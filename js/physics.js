// 滑行：单板双板的手感、起跳、翻转、撞树、和朋友相撞。不依赖 three.js。
import { clamp, groundY, grad, rampY, treeHit, runAt, trackYaw, lateral, centerX, smooth, FINISH_Z, FOOT_Z } from './world.js?v=7';
export const GEAR = {
  ski: { name: '双板', turn: 1.75, grip: 5.2, cd: .0058, tuck: .0036, jump: 4.6, spin: 4.6 },
  board: { name: '单板', turn: 2.1, grip: 3.6, cd: .0066, tuck: .0044, jump: 5.5, spin: 6.2 }
};
const G = 9.8, PULL = 13.2, TAU = Math.PI * 2;
export const wrap = a => { a = (a + Math.PI) % TAU; return a < 0 ? a + Math.PI : a - Math.PI; };
export function makePlayer(gear = 'ski') { return { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vy: 0, vz: 0, gear, air: false, airT: 0, spin: 0, flip: 0, flipping: 0, lean: 0, crouch: 0, crash: 0, safe: 0, bump: 0, boost: 0, shield: 0, slide: 0, speed: 0, slip: 0, brake: 0, run: null, ev: [] }; }
export function place(p, x, z, yaw = 0) { Object.assign(p, { x, z, y: groundY(x, z) + rampY(x, z), yaw, vx: 0, vy: 0, vz: 0, air: false, airT: 0, spin: 0, flip: 0, flipping: 0, lean: 0, crash: 0, safe: 1.5, bump: 0, boost: 0, shield: 0, slide: 0, speed: 0, slip: 0 }); }
const surface = (x, z, y) => { const g = groundY(x, z), r = rampY(x, z); return r > 0 && r <= y - g + .55 ? g + r : g; };

// input：steer -1（左）到 1（右），go、brake 为按住，jump 为这一刻按下
export function step(p, input, dt) {
  const n = Math.max(1, Math.ceil(dt * 120)); let jump = input.jump; for (let i = 0; i < n; i++) { sub(p, input, jump, dt / n); jump = false; }
}
function sub(p, inp, jump, dt) {
  const g = GEAR[p.gear]; p.safe = Math.max(0, p.safe - dt); for (const k of ['bump', 'boost', 'shield', 'slide']) p[k] = Math.max(0, p[k] - dt);
  if (p.crash > 0) {
    p.crash -= dt; const k = Math.exp(-2.4 * dt); p.vx *= k; p.vz *= k; p.x += p.vx * dt; p.z += p.vz * dt; p.y = groundY(p.x, p.z); p.speed = Math.hypot(p.vx, p.vz);
    if (p.crash <= 0) { p.crash = 0; p.safe = 1.6; p.vx = p.vz = 0; const r = runAt(p.x, p.z, 25); p.yaw = r ? trackYaw(r, p.z) : 0; if (r) { const u = lateral(r, p.x, p.z); if (Math.abs(u) > r.half - 1) p.x = centerX(r, p.z) + Math.sign(u) * (r.half - 2); } p.y = groundY(p.x, p.z); p.ev.push(['up']); }
    return;
  }
  const steer = p.slide ? 0 : clamp(inp.steer, -1, 1); p.lean += (steer - p.lean) * Math.min(1, dt * 9);
  const sp = Math.hypot(p.vx, p.vz); p.brake = inp.brake && !p.air ? 1 : 0;
  p.crouch += ((p.air ? .55 : inp.go ? 1 : inp.brake ? .5 : .15) - p.crouch) * Math.min(1, dt * 8);
  if (!p.air) {
    p.run = runAt(p.x, p.z, 0);
    // 转向：速度快时转得慢一点；松手时自动顺着滑道摆正
    let rate = g.turn * (1 - .32 * smooth(8, 28, sp)); p.yaw -= p.lean * rate * dt;
    const want = p.run ? trackYaw(p.run, p.z + sp * .25) : 0, off = wrap(want - p.yaw);
    if (Math.abs(steer) < .12 && p.z < FINISH_Z + 50 && p.z > 30) p.yaw += clamp(off * 1.5, -.75, .75) * dt;
    p.yaw = wrap(p.yaw);
    const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), [gx, gz] = grad(p.x, p.z), q = 1 + gx * gx + gz * gz, ax = -PULL * gx / q, az = -PULL * gz / q;
    let vf = p.vx * fx + p.vz * fz, vl = p.vx * fz - p.vz * fx; const old = vl;
    vf += (ax * fx + az * fz) * dt; vl += (ax * fz - az * fx) * .25 * dt; vl *= Math.exp(-(p.bump ? 1.2 : g.grip) * dt);
    vf = Math.sign(vf || 1) * Math.sqrt(vf * vf + .8 * Math.max(0, old * old - vl * vl)); // 走刃转弯，速度大多保留
    const powder = p.run || p.z > FOOT_Z || p.z < 60 ? 0 : 1, rd = p.run ? p.run.drag : 1;
    let drag = .42 + (inp.go ? g.tuck : g.cd) * rd * vf * vf + powder * (.9 + .012 * vf * vf) + (inp.brake ? 8 : 0) + (p.slide ? 5 : 0) + Math.abs(p.lean) * .5;
    vf = vf > 0 ? Math.max(0, vf - drag * dt) : Math.min(0, vf + (drag + 6) * dt);
    if (p.boost && vf < BOOST) vf = Math.min(BOOST, vf + 20 * dt);
    if (inp.go && vf < 7) vf += 5 * dt; // 平地上蹬一蹬
    else if (!inp.brake && vf < 2.2 && p.z > 45 && p.z < FINISH_Z + 40) vf += (powder ? 6 : 2.6) * dt; // 坡上和野雪里都不会卡住
    p.vx = vf * fx + vl * fz; p.vz = vf * fz - vl * fx; p.slip = Math.abs(old) + (inp.brake ? Math.abs(vf) * .5 : 0);
    const hasRamp = rampY(p.x, p.z) > 0; p.x += p.vx * dt; p.z += p.vz * dt; bounds(p);
    const h = surface(p.x, p.z, p.y), drop = p.y + p.vy * dt - 12 * dt * dt - h;
    if (jump) { p.vy = Math.max(p.vy, 0) * .6 + Math.min(p.vy, 0) + g.jump; takeoff(p, 'jump'); p.y += p.vy * dt; }
    else if (hasRamp && h < p.y - .25) { p.vy += .9; takeoff(p, 'ramp'); p.y += p.vy * dt; }
    else if (drop > .05 && p.y - h > .3) { takeoff(p, 'drop'); p.y += p.vy * dt; }
    else { const vy = clamp((h - p.y) / dt, -30, 12); p.vy += (vy - p.vy) * Math.min(1, dt * 22); p.y = h; }
  } else {
    p.airT += dt; p.vy -= G * dt; p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.vy * dt; bounds(p);
    if (p.airT > .12) { const d = -steer * g.spin * dt; p.spin += d; }
    if (Math.abs(steer) < .15) { const whole = Math.round(p.spin / TAU) * TAU; p.spin += (whole - p.spin) * Math.min(1, dt * 5); } // 松手帮忙转正
    if (jump && !p.flipping && p.airT > .08) p.flipping = 1e-4;
    if (p.flipping) { p.flipping = Math.min(1, p.flipping + dt / .82); p.flip = p.flipping * p.flipping * (3 - 2 * p.flipping) * TAU; }
    const h = surface(p.x, p.z, p.y); if (p.y <= h) land(p, h);
  }
  p.speed = Math.hypot(p.vx, p.vz);
  if (!p.safe) { const t = treeHit(p.x, p.y, p.z); if (t) { if (p.speed > 6 && !block(p)) crash(p, 'tree'); const dx = p.x - t.x, dz = p.z - t.z, d = Math.hypot(dx, dz) || 1; p.x = t.x + dx / d * .8; p.z = t.z + dz / d * .8; if (!p.crash) { p.vx *= .6; p.vz *= .6; } else { p.vx = dx / d * 3; p.vz = dz / d * 3; } } }
}
function takeoff(p, how) { p.air = true; p.airT = 0; p.spin = 0; p.flip = 0; p.flipping = 0; p.ev.push(['air', how]); }
function land(p, h) {
  p.y = h; p.air = false; const t = p.airT, turns = Math.round(Math.abs(p.spin) / TAU), rest = Math.abs(p.spin - Math.round(p.spin / TAU) * TAU), flipped = p.flipping >= .86, badFlip = p.flipping && !flipped;
  const [gx, gz] = grad(p.x, p.z); p.vy = gx * p.vx + gz * p.vz; p.spin = 0; p.flip = 0; p.flipping = 0; p.airT = 0;
  if (badFlip && t > .2) { crash(p, 'flip'); return; }
  if (rest > 1.75) { p.vx *= .5; p.vz *= .5; p.ev.push(['wobble']); return; }
  p.ev.push(['land', { t, turns, flip: flipped }]);
}
function crash(p, why) { p.crash = 1.5; p.boost = p.slide = 0; p.air = false; p.airT = 0; p.spin = 0; p.flip = 0; p.flipping = 0; p.y = groundY(p.x, p.z); p.ev.push(['crash', why]); }
/* 和朋友相撞：每台设备只推自己的人。o 是朋友此刻的位置和速度，side（1 或 -1）决定完全重叠时往哪边让。
   返回 null（没碰到），或 { hit, fall, dx, dz }；hit 表示正在靠近，dx、dz 是自己该改变的速度，朋友那边正好相反。 */
export const BODY = 1, FALL = 9;
export function touch(p, o, side = 1) {
  if (Math.abs(p.y - o.y) > 1.6) return null; let nx = p.x - o.x, nz = p.z - o.z, d = Math.hypot(nx, nz); if (d >= BODY) return null; if (d < .05) { nx = side; nz = 0; d = 1; } const gap = BODY - Math.hypot(p.x - o.x, p.z - o.z); nx /= d; nz /= d;
  p.x += nx * gap / 2; p.z += nz * gap / 2; bounds(p); if (!p.air) p.y = surface(p.x, p.z, p.y);
  const vn = (p.vx - o.vx) * nx + (p.vz - o.vz) * nz; if (vn > -.4) return { hit: false }; const k = Math.max(2, -vn * .8);
  return { hit: true, fall: -vn > FALL && p.z < FINISH_Z + 40 && !p.air && !o.air, dx: nx * k, dz: nz * k };
}
export function shove(p, dx, dz, fall) { p.vx += dx; p.vz += dz; p.bump = .4; p.speed = Math.hypot(p.vx, p.vz); if (fall && !p.air && !block(p)) crash(p, 'bump'); }
/* 道具的效果 */
export const BOOST = 31;
function block(p) { if (!p.shield) return false; p.shield = 0; p.safe = Math.max(p.safe, .8); p.ev.push(['block']); return true; } // 护盾挡一次
export function spring(p) { if (p.air || p.crash) return false; p.vy = Math.max(p.vy, 0) * .5 + 10; takeoff(p, 'spring'); p.y += .1; return true; }
export function slip(p) { if (p.safe || p.crash || p.air || block(p)) return false; p.slide = 1.1; p.vx *= .6; p.vz *= .6; p.boost = 0; return true; } // 踩到香蕉皮
export function knock(p) { if (p.safe || p.crash || p.air || block(p)) return false; p.vx *= .5; p.vz *= .5; crash(p, 'ball'); return true; } // 被雪球打中
export function smash(p) { if (p.safe || p.crash || block(p)) return false; p.vx *= .45; p.vz *= .45; p.boost = 0; p.safe = .5; return true; } // 撞上雪人
function bounds(p) { if (p.x < -522) { p.x = -522; p.vx = Math.max(0, p.vx); } if (p.x > 522) { p.x = 522; p.vx = Math.min(0, p.vx); } if (p.z < -20) { p.z = -20; p.vz = Math.max(0, p.vz); } if (p.z > FINISH_Z + 180) { p.z = FINISH_Z + 180; p.vz = Math.min(0, p.vz); } }

// 自动驾驶：测试和主菜单背景用
export function pilot(p, run, u = 0) {
  const ahead = 7 + p.speed * .75, z = p.z + ahead * Math.cos(trackYaw(run, p.z)), s = trackYaw(run, z), x = centerX(run, z) + u / Math.cos(s), want = Math.atan2(x - p.x, z - p.z);
  return { steer: clamp(-wrap(want - p.yaw) * 3.2, -1, 1), go: p.speed < 14, brake: false, jump: false };
}
