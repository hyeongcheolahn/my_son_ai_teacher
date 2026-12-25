// 소리 합성 도구. 외부 파일 없이 잡음(air)과 음(note)만으로 모든 소리를 만든다.
//  a: 오디오 컨텍스트, to: 보낼 곳, t: 시작 시각(초), dur: 길이(초)
export const rnd = (a, b) => a + Math.random() * (b - a);
export const pick = (list) => list[Math.floor(Math.random() * list.length)];
export const many = (n, fn) => { for (let i = 0; i < n; i++) fn(i, i / Math.max(1, n - 1)); };
export const jit = (v, k = 0.3) => v * (1 + (Math.random() - 0.5) * k);

// 잡음 재료는 컨텍스트마다 한 번만 만들어 계속 쓴다
const store = new WeakMap();
const keep = (a, key, make) => { let m = store.get(a); if (!m) store.set(a, (m = {})); return m[key] || (m[key] = make()); };
const hiss = (a) => keep(a, 'hiss', () => { const b = a.createBuffer(1, a.sampleRate, a.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; });
// 바람·물용 부드러운 잡음 5초(낮은 소리가 더 많다). 되풀이되는 이음매가 들리지 않게 끝을 앞과 겹쳐 섞는다.
const breeze = (a) => keep(a, 'breeze', () => {
  const sr = a.sampleRate, n = sr * 5, f = Math.floor(sr * 0.3), x = new Float32Array(n + f), p = [0, 0, 0]; let e = 0;
  for (let i = 0; i < x.length; i++) { const w = Math.random() * 2 - 1; p[0] = 0.99765 * p[0] + w * 0.099; p[1] = 0.963 * p[1] + w * 0.2965; p[2] = 0.57 * p[2] + w * 1.0527; x[i] = p[0] + p[1] + p[2] + w * 0.1848; e += x[i] * x[i]; }
  const b = a.createBuffer(1, n, sr), d = b.getChannelData(0), g = 0.25 / Math.sqrt(e / x.length);
  for (let i = 0; i < n; i++) d[i] = g * (i < f ? x[i] * Math.sqrt(i / f) + x[n + i] * Math.sqrt(1 - i / f) : x[i]);
  return b;
});
// 넓은 곳에서 울리는 느낌(잔향)
export const room = (a) => keep(a, 'room', () => {
  const sr = a.sampleRate, b = a.createBuffer(2, Math.floor(sr * 1.1), sr);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let y = 0; for (let i = 0; i < d.length; i++) { const s = i / sr, k = 0.5 * Math.exp(-s * 3.2) + 0.05; y += ((Math.random() * 2 - 1) - y) * k; d[i] = y * Math.exp(-s * 5.2) * Math.min(1, s * 120); } }
  return b;
});

// 소리 크기: 0에서 rise초 만에 vol까지, 그 뒤 dur까지 사그라든다
const env = (g, t, dur, vol, rise) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(rise, dur * 0.85)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); };

// 바람·불·물 같은 잡음: 필터 주파수를 f0→f1로 움직인다(mid를 주면 f0→mid→f1). soft: 부드러운 잡음
export function air(a, to, t, dur, { f0, f1 = f0, mid = 0, q = 0.8, type = 'bandpass', vol = 0.3, rise = 0.01, soft = false }) {
  const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); s.buffer = soft ? breeze(a) : hiss(a); s.loop = true; f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t); if (mid) f.frequency.exponentialRampToValueAtTime(mid, t + dur * 0.45); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  env(g, t, dur, vol, rise); s.connect(f).connect(g).connect(to); s.start(t, Math.random() * 0.6); s.stop(t + dur + 0.03);
}
// 음 하나: f0→f1로 미끄러지고(fall초 만에, 기본은 끝까지), vib(Hz)만큼 떨린다
export function note(a, to, t, dur, { f0, f1 = f0, fall = 0, type = 'sine', vol = 0.18, rise = 0.006, vib = 0, rate = 8 }) {
  const o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + (fall || dur));
  if (vib) { const l = a.createOscillator(), k = a.createGain(); l.frequency.value = rate; k.gain.value = vib; l.connect(k).connect(o.frequency); l.start(t); l.stop(t + dur + 0.03); }
  env(g, t, dur, vol, rise); o.connect(g).connect(to); o.start(t); o.stop(t + dur + 0.03);
}

// ---- 계속 이어지는 소리 ------------------------------------------------------
// param 값을 천천히 출렁이게 한다
function sway(a, param, rate, depth) { const o = a.createOscillator(), g = a.createGain(); o.frequency.value = jit(rate, 0.35); g.gain.value = depth; o.connect(g).connect(param); o.start(); return o; }
// 바람·파도 한 겹. wave: 크기가 출렁이는 정도(0~1), rate: 출렁이는 빠르기(Hz), shift: 소리 높이가 움직이는 폭(0~1)
export function bed(a, to, { type = 'lowpass', f, q = 0.5, vol, wave = 0.5, rate = 0.08, shift = 0.3 }) {
  const s = a.createBufferSource(), fl = a.createBiquadFilter(), g = a.createGain(); s.buffer = breeze(a); s.loop = true; s.playbackRate.value = rnd(0.85, 1.12);
  fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = vol * (1 - wave * 0.45); s.connect(fl).connect(g).connect(to); s.start(0, Math.random() * 4);
  return [s, sway(a, g.gain, rate, vol * wave * 0.32), sway(a, g.gain, rate * 2.3, vol * wave * 0.13), sway(a, fl.frequency, rate * 0.8, f * shift * 0.7)];
}
// 낮게 깔리는 웅웅거림(살짝 어긋난 두 음)
export function hum(a, to, { f, type = 'sine', vol, cut = 400, rate = 0.1 }) {
  const lp = a.createBiquadFilter(), g = a.createGain(); lp.type = 'lowpass'; lp.frequency.value = cut; g.gain.value = vol * 0.75; lp.connect(g).connect(to);
  const osc = [[f, 1], [f + rnd(0.2, 0.5), 0.3]].map(([v, k]) => { const o = a.createOscillator(), m = a.createGain(); o.type = type; o.frequency.value = v; m.gain.value = k; o.connect(m).connect(lp); o.start(); return o; }); return [...osc, sway(a, g.gain, rate, vol * 0.25)];
}
