// WebAudio 기반 초경량 효과음. 외부 파일 없이 합성한다.
let ctx = null;
let muted = false;
try { muted = localStorage.getItem('sfx_muted') === '1'; } catch {}
function ac() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch {} }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

// iOS 우회: 아이폰/아이패드는 옆면 '무음 스위치(벨소리 OFF)'가 켜져 있으면
// WebAudio 효과음이 통째로 막힌다. 무음 오디오 태그를 루프로 재생해 두면
// WebView 가 '미디어 재생' 모드로 바뀌어, 무음 스위치와 상관없이(볼륨 버튼만 따름)
// 효과음이 나오게 된다. (첫 사용자 터치 때 한 번 켜 둔다.)
const SILENT_WAV = 'data:audio/wav;base64,UklGRkQDAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YSADAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==';
let silentEl = null;
let unlocked = false;

// 읽어주기(mp3) 재생용 엘리먼트 — 첫 제스처에 미리 깨워 두면 iOS에서도 이후 자동재생 가능
let ttsEl = null;
function ensureTtsEl() {
  if (!ttsEl) { ttsEl = new Audio(); ttsEl.setAttribute('playsinline', ''); }
  return ttsEl;
}
export function playUrl(url) {
  const el = ensureTtsEl();
  try { el.pause(); el.src = url; el.currentTime = 0; const p = el.play(); if (p && p.catch) p.catch(() => {}); } catch {}
}
export function stopUrl() { try { if (ttsEl) ttsEl.pause(); } catch {} }

function unlockAudio() {
  const a = ac();
  if (a && a.state === 'suspended') a.resume();
  if (!silentEl) {
    silentEl = new Audio(SILENT_WAV);
    silentEl.loop = true;
    silentEl.volume = 0.02;
    silentEl.setAttribute('playsinline', '');
  }
  silentEl.play().catch(() => {});
  // mp3 재생 엘리먼트도 한 번 깨워 둔다(iOS 자동재생 제한 우회)
  try { const t = ensureTtsEl(); const pr = t.play(); if (pr && pr.then) pr.then(() => t.pause()).catch(() => {}); } catch {}
  unlocked = true;
}

// 첫 사용자 제스처(터치/클릭/키)에 자동으로 오디오 잠금을 푼다.
if (typeof window !== 'undefined') {
  const onFirst = () => { unlockAudio(); };
  ['touchend', 'pointerdown', 'mousedown', 'keydown'].forEach((ev) =>
    window.addEventListener(ev, onFirst, { capture: true, passive: true }));
}

function tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null) {
  if (muted) return;
  const a = ac(); if (!a) return;
  const osc = a.createOscillator();
  const gain = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, a.currentTime);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, a.currentTime + dur);
  gain.gain.setValueAtTime(vol, a.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, a.currentTime + dur);
  osc.connect(gain).connect(a.destination);
  osc.start(); osc.stop(a.currentTime + dur);
}

// ---- 전투 효과음 -----------------------------------------------------------
// 잡음(쉭·콰광)과 음(삐융·지잉)을 겹쳐, 타입마다 다른 '기 모으는 소리'와 '맞는 소리'를 만든다.
let bus = null, hiss = null;
function battleBus() {
  if (muted) return null;
  const a = ac(); if (!a) return null;
  if (!bus) {                                                    // 여러 소리가 겹쳐도 찢어지지 않게 압축기를 거친다
    const c = a.createDynamicsCompressor(); c.threshold.value = -16; c.knee.value = 10; c.ratio.value = 10; c.attack.value = 0.002; c.release.value = 0.15;
    bus = a.createGain(); bus.gain.value = 0.62; bus.connect(c); c.connect(a.destination);
    hiss = a.createBuffer(1, a.sampleRate, a.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return a;
}
const env = (g, t, dur, vol, rise) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(rise, dur * 0.85)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); };
// 바람·불·물 같은 잡음: 필터 주파수를 f0→f1로 움직인다
function air(a, t, dur, { f0, f1 = f0, q = 0.8, type = 'bandpass', vol = 0.3, rise = 0.01 }) {
  const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); s.buffer = hiss; s.loop = true; f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); env(g, t, dur, vol, rise); s.connect(f).connect(g).connect(bus); s.start(t, Math.random() * 0.6); s.stop(t + dur + 0.03);
}
// 음 하나: f0→f1로 미끄러지고, vib(Hz)만큼 떨린다
function note(a, t, dur, { f0, f1 = f0, type = 'sine', vol = 0.18, rise = 0.006, vib = 0, rate = 8 }) {
  const o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  if (vib) { const l = a.createOscillator(), k = a.createGain(); l.frequency.value = rate; k.gain.value = vib; l.connect(k).connect(o.frequency); l.start(t); l.stop(t + dur + 0.03); }
  env(g, t, dur, vol, rise); o.connect(g).connect(bus); o.start(t); o.stop(t + dur + 0.03);
}
const many = (n, fn) => { for (let i = 0; i < n; i++) fn(i, i / Math.max(1, n - 1)); };
const jit = (v, k = 0.3) => v * (1 + (Math.random() - 0.5) * k);

// 기 모으기 → 날아가기 (d: 맞을 때까지의 초)
const CAST = {
  normal: (a, t, d) => air(a, t, d, { f0: 380, f1: 2100, vol: 0.4, rise: d * 0.7 }),
  fighting: (a, t, d) => { air(a, t, d, { f0: 260, f1: 1700, vol: 0.45, rise: d * 0.75 }); note(a, t, d, { f0: 90, f1: 210, type: 'sawtooth', vol: 0.09, rise: d * 0.7 }); },
  fire: (a, t, d) => { air(a, t, d, { f0: 220, f1: 1300, q: 0.5, vol: 0.55, rise: d * 0.65 }); many(7, (i) => air(a, t + jit(d * (i + 0.5) / 8), 0.05, { f0: jit(2600), q: 3, vol: 0.2 })); },
  water: (a, t, d) => { air(a, t, d, { f0: 500, f1: 2400, q: 1.4, vol: 0.36, rise: d * 0.6 }); many(6, (i) => note(a, t + d * i / 7, 0.09, { f0: jit(420), f1: jit(1050), vol: 0.13 })); },
  grass: (a, t, d) => { many(5, (i) => air(a, t + d * i / 6, 0.12, { f0: jit(3600), f1: 1500, q: 2, vol: 0.2 })); note(a, t, d, { f0: 300, f1: 720, type: 'triangle', vol: 0.13, rise: d * 0.7 }); },
  electric: (a, t, d) => { many(9, (i) => note(a, t + d * i / 10, 0.07, { f0: jit(1500, 1.1), f1: jit(320, 0.8), type: 'square', vol: 0.09 })); note(a, t, d, { f0: 110, f1: 240, type: 'sawtooth', vol: 0.1, vib: 40, rate: 47, rise: d * 0.6 }); },
  ice: (a, t, d) => { many(7, (i) => note(a, t + d * i / 8, 0.2, { f0: 1500 + i * 260, type: 'triangle', vol: 0.09 })); air(a, t, d, { f0: 3200, f1: 6400, q: 3, vol: 0.12, rise: d * 0.7 }); },
  psychic: (a, t, d) => { note(a, t, d, { f0: 330, f1: 780, vol: 0.2, vib: 45, rate: 11, rise: d * 0.6 }); note(a, t, d, { f0: 495, f1: 1170, vol: 0.08, vib: 60, rate: 9, rise: d * 0.6 }); },
  dragon: (a, t, d) => { note(a, t, d, { f0: 66, f1: 190, type: 'sawtooth', vol: 0.2, vib: 14, rate: 19, rise: d * 0.6 }); air(a, t, d, { f0: 180, f1: 1100, vol: 0.38, rise: d * 0.7 }); },
  bug: (a, t, d) => { note(a, t, d, { f0: 190, f1: 330, type: 'square', vol: 0.08, vib: 60, rate: 32, rise: d * 0.5 }); air(a, t, d, { f0: 2400, f1: 4200, q: 3, vol: 0.12, rise: d * 0.6 }); },
  rock: (a, t, d) => { air(a, t, d, { type: 'lowpass', f0: 160, f1: 420, vol: 0.7, rise: d * 0.7 }); many(4, (i) => note(a, t + d * i / 5, 0.08, { f0: jit(240), f1: 90, type: 'triangle', vol: 0.18 })); },
  ground: (a, t, d) => { air(a, t, d, { type: 'lowpass', f0: 120, f1: 520, vol: 0.8, rise: d * 0.75 }); note(a, t, d, { f0: 70, f1: 120, type: 'triangle', vol: 0.2, vib: 14, rate: 17, rise: d * 0.7 }); },
  flying: (a, t, d) => { air(a, t, d, { f0: 700, f1: 3400, q: 1.6, vol: 0.42, rise: d * 0.6 }); air(a, t + d * 0.3, d * 0.7, { f0: 2600, f1: 900, q: 2, vol: 0.2 }); },
  poison: (a, t, d) => many(8, (i) => note(a, t + d * i / 9, 0.12, { f0: jit(170, 0.5), f1: jit(520, 0.5), vol: 0.17 })),
  ghost: (a, t, d) => { note(a, t, d, { f0: 620, f1: 210, vol: 0.17, vib: 34, rate: 6, rise: d * 0.5 }); note(a, t, d, { f0: 655, f1: 226, vol: 0.13, vib: 28, rate: 5, rise: d * 0.5 }); },
  dark: (a, t, d) => { note(a, t, d, { f0: 260, f1: 62, type: 'sawtooth', vol: 0.13, rise: d * 0.6 }); air(a, t, d, { type: 'lowpass', f0: 1400, f1: 240, vol: 0.45, rise: d * 0.6 }); },
  steel: (a, t, d) => { many(3, (i) => note(a, t + d * i / 4, 0.3, { f0: [523, 1409, 2217][i], type: 'triangle', vol: 0.11 })); air(a, t, d, { f0: 1800, f1: 4600, q: 4, vol: 0.18, rise: d * 0.7 }); },
  fairy: (a, t, d) => many(8, (i) => note(a, t + d * i / 9, 0.22, { f0: [1047, 1319, 1568, 2093, 1760, 2349, 2637, 3136][i], type: 'triangle', vol: 0.1 })),
};
// 맞는 순간에 얹는 타입별 소리
const HIT = {
  normal: (a, t) => air(a, t, 0.16, { f0: 1500, f1: 300, vol: 0.5 }),
  fighting: (a, t) => { air(a, t, 0.12, { f0: 1900, f1: 260, vol: 0.7 }); note(a, t, 0.16, { f0: 260, f1: 70, type: 'square', vol: 0.16 }); },
  fire: (a, t) => air(a, t, 0.7, { type: 'lowpass', f0: 2600, f1: 160, vol: 0.6 }),
  water: (a, t) => { air(a, t, 0.6, { f0: 2800, f1: 420, vol: 0.55 }); many(5, (i) => note(a, t + 0.08 + i * 0.05, 0.1, { f0: jit(700), f1: jit(1500), vol: 0.09 })); },
  grass: (a, t) => { air(a, t, 0.35, { f0: 3800, f1: 900, q: 1.5, vol: 0.45 }); note(a, t, 0.25, { f0: 720, f1: 240, type: 'triangle', vol: 0.16 }); },
  electric: (a, t) => { air(a, t, 0.3, { type: 'highpass', f0: 1800, f1: 900, vol: 0.5 }); many(6, (i) => note(a, t + i * 0.045, 0.06, { f0: jit(1900, 1.2), f1: jit(260), type: 'square', vol: 0.11 })); },
  ice: (a, t) => { many(9, (i) => note(a, t + i * 0.022, 0.32, { f0: jit(2900, 0.9), type: 'triangle', vol: 0.1 })); air(a, t, 0.25, { type: 'highpass', f0: 4200, f1: 2600, vol: 0.32 }); },
  psychic: (a, t) => { note(a, t, 0.6, { f0: 1250, f1: 170, vol: 0.24, vib: 90, rate: 15 }); note(a, t, 0.45, { f0: 880, f1: 1760, vol: 0.09 }); },
  dragon: (a, t) => { note(a, t, 0.6, { f0: 210, f1: 48, type: 'sawtooth', vol: 0.26, vib: 24, rate: 23 }); air(a, t, 0.6, { type: 'lowpass', f0: 2200, f1: 140, vol: 0.55 }); },
  bug: (a, t) => { many(3, (i) => air(a, t + i * 0.06, 0.09, { f0: jit(3400), f1: 1200, q: 2, vol: 0.42 })); note(a, t, 0.22, { f0: 420, f1: 170, type: 'square', vol: 0.1, vib: 70, rate: 40 }); },
  rock: (a, t) => { many(5, (i) => air(a, t + i * 0.055, 0.14, { type: 'lowpass', f0: jit(1300), f1: 160, vol: 0.55 })); },
  ground: (a, t) => { air(a, t, 0.9, { type: 'lowpass', f0: 700, f1: 70, vol: 0.95 }); note(a, t, 0.7, { f0: 88, f1: 40, type: 'triangle', vol: 0.4, vib: 12, rate: 15 }); },
  flying: (a, t) => { air(a, t, 0.22, { f0: 5200, f1: 1100, q: 1.4, vol: 0.55 }); air(a, t + 0.1, 0.4, { f0: 900, f1: 2600, q: 1.6, vol: 0.22, rise: 0.15 }); },
  poison: (a, t) => { air(a, t, 0.3, { type: 'lowpass', f0: 1100, f1: 220, vol: 0.5 }); many(7, (i) => note(a, t + 0.05 + i * 0.05, 0.11, { f0: jit(210, 0.7), f1: jit(620, 0.5), vol: 0.13 })); },
  ghost: (a, t) => { note(a, t, 0.75, { f0: 940, f1: 120, vol: 0.18, vib: 60, rate: 7 }); note(a, t, 0.75, { f0: 1000, f1: 132, vol: 0.14, vib: 50, rate: 6 }); },
  dark: (a, t) => { note(a, t, 0.6, { f0: 190, f1: 40, type: 'sawtooth', vol: 0.24 }); air(a, t, 0.5, { type: 'lowpass', f0: 1500, f1: 110, vol: 0.55 }); },
  steel: (a, t) => many(5, (i) => note(a, t, 0.7 - i * 0.09, { f0: [415, 1123, 1987, 2741, 3891][i], type: 'triangle', vol: 0.15 - i * 0.015 })),
  fairy: (a, t) => many(8, (i) => note(a, t + i * 0.035, 0.35, { f0: [1568, 2093, 2637, 3136, 2349, 3520, 2794, 4186][i], type: 'triangle', vol: 0.1 })),
};
// 쾅! 하는 몸통 소리. 아이폰 스피커는 아주 낮은 소리를 못 내므로 200Hz 위쪽도 함께 울린다.
function boom(a, t, k) {
  note(a, t, 0.3 + k * 0.22, { f0: 190, f1: 38, vol: 0.5 * k }); note(a, t, 0.16, { f0: 430, f1: 90, type: 'triangle', vol: 0.32 * k });
  air(a, t, 0.05, { type: 'highpass', f0: 1600, f1: 900, vol: 0.42 * k }); air(a, t, 0.24 + k * 0.3, { type: 'lowpass', f0: 2400, f1: 110, vol: 0.55 * k });
}

export const sfx = {
  // 공격 시작: sec초 뒤에 맞는다. ult: 필살기
  cast(type, sec = 0.5, ult = false) {
    const a = battleBus(); if (!a) return; const t = a.currentTime + 0.01, d = Math.max(0.2, Math.min(2, sec)); (CAST[type] || CAST.normal)(a, t, d);
    if (ult) { note(a, t, d, { f0: 70, f1: 340, type: 'sawtooth', vol: 0.12, rise: d * 0.85 }); note(a, t, d, { f0: 220, f1: 1320, vol: 0.12, rise: d * 0.85, vib: 20, rate: 18 }); air(a, t, d, { f0: 300, f1: 5200, q: 1.2, vol: 0.34, rise: d * 0.85 }); }
  },
  // 맞는 순간. power 1이 보통, ult면 뒤이어 연쇄 폭발
  hit(type, power = 1, ult = false) {
    const a = battleBus(); if (!a) return; const t = a.currentTime + 0.005, k = Math.max(0.65, Math.min(1.35, power)); boom(a, t, ult ? 1.35 : k); (HIT[type] || HIT.normal)(a, t);
    if (ult) for (const [dt, v] of [[0.16, 0.6], [0.3, 0.75], [0.46, 0.6], [0.66, 0.5]]) { boom(a, t + dt, v); if (dt === 0.3) (HIT[type] || HIT.normal)(a, t + dt); }
  },
  // 필살기 컷인: 챙! 하고 번뜩이는 소리
  cutin() {
    const a = battleBus(); if (!a) return; const t = a.currentTime + 0.005; air(a, t, 0.32, { f0: 700, f1: 5200, q: 1.3, vol: 0.5, rise: 0.2 });
    many(3, (i) => note(a, t + 0.13, 0.55 - i * 0.1, { f0: [1175, 1760, 2637][i], type: 'triangle', vol: 0.14 })); note(a, t + 0.13, 0.3, { f0: 160, f1: 60, vol: 0.4 });
  },
  unlock() { unlockAudio(); },
  isMuted() { return muted; },
  setMuted(b) { muted = !!b; try { localStorage.setItem('sfx_muted', b ? '1' : '0'); } catch {} },
  tap() { tone(440, 0.06, 'square', 0.12); },
  correct() { tone(660, 0.1, 'triangle', 0.2); setTimeout(() => tone(880, 0.14, 'triangle', 0.2), 90); },
  wrong() { tone(200, 0.25, 'sawtooth', 0.15, 110); },
  attack() { tone(520, 0.18, 'square', 0.18, 180); },
  impact() { tone(120, 0.22, 'sawtooth', 0.22, 60); },
  throw() { tone(380, 0.2, 'sine', 0.15, 700); },
  catch() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.18, 'triangle', 0.2), i * 110)); },
  escape() { tone(300, 0.3, 'sawtooth', 0.18, 120); },
  levelup() { [392, 523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.2, 'triangle', 0.22), i * 90)); },
};
