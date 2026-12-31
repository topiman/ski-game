// 声音全部现场合成，不用下载文件
let ac = null, out, wind, windF, edge, edgeF; export let muted = false;
export function setMuted(v) { muted = v; if (out) out.gain.setTargetAtTime(v ? 0 : .8, ac.currentTime, .05); }
export function unlock() {
  if (ac) { if (ac.state !== 'running') ac.resume().catch(() => { }); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return; ac = new C(); out = ac.createGain(); out.gain.value = muted ? 0 : .8; out.connect(ac.destination);
  const b = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const loop = (type, f, q) => { const s = ac.createBufferSource(); s.buffer = b; s.loop = true; const F = ac.createBiquadFilter(); F.type = type; F.frequency.value = f; F.Q.value = q; const g = ac.createGain(); g.gain.value = 0; s.connect(F).connect(g).connect(out); s.start(); return [g, F]; };
  [wind, windF] = loop('lowpass', 400, .6);[edge, edgeF] = loop('bandpass', 2400, .8);
}
export function ride(speed, slip, air) { if (!ac) return; const t = ac.currentTime; wind.gain.setTargetAtTime(Math.min(.3, speed * .011), t, .1); windF.frequency.setTargetAtTime(250 + speed * 45, t, .1); edge.gain.setTargetAtTime(air ? 0 : Math.min(.2, speed * .0022 + slip * .02), t, .06); edgeF.frequency.setTargetAtTime(1500 + slip * 180, t, .06); }
function tone(f, t0, len, v = .2, type = 'sine', to = f) { if (!ac) return; const t = ac.currentTime + t0, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g).connect(out); o.start(t); o.stop(t + len + .02); }
export const sfx = {
  star(n = 0) { const f = 880 * Math.pow(1.0595, Math.min(12, n) * 2); tone(f, 0, .12, .12, 'triangle'); tone(f * 1.5, .06, .16, .1, 'triangle'); }, jump() { tone(260, 0, .22, .14, 'sine', 620); }, land() { tone(150, 0, .16, .3, 'sine', 55); },
  pick() { [660, 990].forEach((f, i) => tone(f, i * .07, .14, .14, 'triangle')); }, boost() { tone(180, 0, .55, .2, 'sawtooth', 900); }, block() { tone(520, 0, .3, .2, 'sine', 1040); tone(780, .05, .3, .12, 'sine', 1560); }, slip() { tone(900, 0, .5, .16, 'sine', 160); },
  bump() { tone(190, 0, .13, .32, 'triangle', 80); tone(420, 0, .06, .12, 'square', 200); },
  crash() { tone(200, 0, .4, .25, 'sawtooth', 50); }, trick() { [660, 880, 1100, 1320].forEach((f, i) => tone(f, i * .06, .16, .11, 'triangle')); }, tick() { tone(520, 0, .16, .2, 'square'); }, go() { tone(1040, 0, .5, .2, 'square'); }, win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * .13, .3, .17, 'triangle')); }, tap() { tone(700, 0, .05, .06); }
};
