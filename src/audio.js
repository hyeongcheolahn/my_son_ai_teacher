// WebAudio 기반 초경량 효과음. 외부 파일 없이 합성한다.
import * as Y from './synth.js';
import { Ambience } from './ambience.js';

let ctx = null;
let muted = false, ambOff = false;
try { muted = localStorage.getItem('sfx_muted') === '1'; ambOff = localStorage.getItem('amb_off') === '1'; } catch {}
const hidden = () => typeof document !== 'undefined' && document.hidden;
// 전화가 오거나 다른 앱에 다녀오면 'interrupted'로 멈춰 있으므로, 돌고 있지 않으면 늘 다시 깨운다
const wake = () => { if (ctx && ctx.state !== 'running' && ctx.state !== 'closed') { try { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch {} } };
function ac() {
  if (hidden()) return null;
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch {} }
  wake();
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

// 사람 목소리 한 줄: 준비된 토막(48kHz 소리)부터 차례로 이어 들려준다. push(소리, 뒤에 쉴 초) · close(다 읽었을 때 할 일) · stop()
// 소리 장치가 잠들어 있으면 잠깐 깨워 보고, 안 되면 null(다른 목소리로 읽는다. 나중에 깨어나 지난 말을 읽는 일이 없게)
let line = null;
export async function voiceLine() {
  const a = ac(); if (!a) return null; if (a.state !== 'running') await Promise.race([Promise.resolve(a.resume()).catch(() => {}), new Promise((ok) => setTimeout(ok, 500))]); if (a.state !== 'running') return null;
  if (line) line.stop(); const out = a.createGain(), on = new Set(); out.connect(a.destination); let at = 0, then = null, over = false;
  const end = () => { if (over || !then || on.size) return; over = true; if (line === me) line = null; out.disconnect(); then(); };
  const me = {
    push(pcm, gap = 0) {
      if (over || !pcm.length) return; const b = a.createBuffer(1, pcm.length, 48000), s = a.createBufferSource(); b.getChannelData(0).set(pcm); s.buffer = b; s.connect(out);
      const t = Math.max(a.currentTime + 0.03, at); at = t + b.duration + gap; on.add(s); s.onended = () => { on.delete(s); end(); }; s.start(t);
    },
    close(fn) { then = fn || (() => {}); end(); },
    stop() { if (over) return; over = true; if (line === me) line = null; const t = a.currentTime; out.gain.setValueAtTime(1, t); out.gain.linearRampToValueAtTime(0, t + 0.03); for (const s of on) { s.onended = null; try { s.stop(t + 0.04); } catch { /* 이미 끝난 토막 */ } } on.clear(); setTimeout(() => out.disconnect(), 200); },
  };
  return (line = me);
}

function unlockAudio() {
  try { const w = navigator.audioSession; if (w && w.type !== 'playback') w.type = 'playback'; } catch { /* 새 아이폰(16.4부터)에 있는 정식 방법: 무음 스위치가 켜져 있어도 목소리가 들리게 */ }
  ac();
  if (!silentEl) {
    silentEl = new Audio(SILENT_WAV);
    silentEl.loop = true;
    silentEl.volume = 0.02;
    silentEl.setAttribute('playsinline', '');
  }
  silentEl.play().catch(() => {});
  // mp3 재생 엘리먼트도 깨워 둔다(iOS 자동재생 제한 우회). 이미 읽어 준 적이 있으면 건드리지 않는다(읽던 목소리가 끊긴다).
  try { const t = ensureTtsEl(); if (!t.src) { const pr = t.play(); if (pr && pr.catch) pr.catch(() => {}); } } catch {}
  unlocked = true;
}

// 첫 사용자 제스처(터치/클릭/키)에 자동으로 오디오 잠금을 푼다.
if (typeof window !== 'undefined') {
  const onFirst = () => { unlockAudio(); };
  ['touchend', 'pointerdown', 'mousedown', 'keydown'].forEach((ev) =>
    window.addEventListener(ev, onFirst, { capture: true, passive: true }));
  // 화면을 끄거나 다른 앱으로 가면 조용히, 돌아오면 다시
  document.addEventListener('visibilitychange', () => {
    if (hidden()) { try { if (ctx && ctx.state === 'running') ctx.suspend(); } catch {} if (silentEl) silentEl.pause(); }
    else { wake(); if (silentEl) silentEl.play().catch(() => {}); }
  });
}

// 짧은 음 하나. at초 뒤에 시작하도록 소리 시계에 예약한다(화면이 바빠도 멜로디 박자가 뭉치거나 늘어지지 않는다)
function tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, at = 0) {
  if (muted) return;
  const a = ac(); if (!a) return;
  const osc = a.createOscillator(), gain = a.createGain(), t = a.currentTime + at;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain).connect(a.destination);
  osc.start(t); osc.stop(t + dur);
}

// ---- 전투 효과음 -----------------------------------------------------------
// 잡음(쉭·콰광)과 음(삐융·지잉)을 겹쳐, 타입마다 다른 '기 모으는 소리'와 '맞는 소리'를 만든다.
let bus = null, punch = null;
function battleBus() {
  if (muted) return null;
  const a = ac(); if (!a) return null;
  if (!bus) {                                                    // 여러 소리가 겹쳐도 찢어지지 않게 압축기를 거친다
    const c = a.createDynamicsCompressor(); c.threshold.value = -16; c.knee.value = 10; c.ratio.value = 10; c.attack.value = 0.004; c.release.value = 0.16;
    const last = a.createGain(); last.gain.value = 0.76; bus = a.createGain(); bus.gain.value = 0.62; bus.connect(c); c.connect(last).connect(a.destination);   // 묵직하되 목소리보다 지나치게 크지 않게
    const rv = a.createConvolver(), wet = a.createGain(); rv.buffer = Y.room(a); wet.gain.value = 0.2; bus.connect(rv); rv.connect(wet).connect(c);       // 넓은 무대에서 울리는 느낌
    // 몸통 소리를 살짝 찌그러뜨려 배음을 만든다 → 아주 낮은 소리를 못 내는 폰 스피커에서도 '쿵'이 들린다
    const sh = a.createWaveShaper(), n = 1024, k = new Float32Array(n); for (let i = 0; i < n; i++) k[i] = Math.tanh((i / (n - 1) * 2 - 1) * 3.2) / Math.tanh(3.2); sh.curve = k; punch = a.createGain(); punch.connect(sh).connect(bus);
  }
  return a;
}
const { many, jit, rnd } = Y;
let dest = null;                                                 // 잠깐 다른 곳으로 보낼 때만 쓴다(보통은 bus)
const air = (a, t, dur, o) => Y.air(a, dest || bus, t, dur, o), note = (a, t, dur, o) => Y.note(a, dest || bus, t, dur, o);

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
// 쾅! 하는 몸통 소리: 딱(시작) + 쿵(몸통) + 콰앙(폭발) + 후두둑(파편)
function boom(a, t, k) {
  air(a, t, 0.04, { type: 'highpass', f0: 2600, f1: 1100, vol: 0.55 * k, rise: 0.001 }); note(a, t, 0.1, { f0: 760, f1: 130, type: 'triangle', vol: 0.4 * k, rise: 0.001 });
  Y.note(a, punch, t, 0.34 + k * 0.26, { f0: 270, f1: 46, fall: 0.12, vol: 0.62 * k, rise: 0.002 });
  air(a, t, 0.26 + k * 0.36, { type: 'lowpass', f0: 2800, f1: 110, vol: 0.55 * k, rise: 0.004 });
  if (k >= 0.95) many(Math.round(k * 6), () => air(a, t + rnd(0.09, 0.55), rnd(0.02, 0.06), { f0: rnd(500, 2200), q: 2, vol: rnd(0.05, 0.17) * k, rise: 0.002 }));
}

// 타입마다 다른 맞는 소리. '쿵'에 묻히지 않게 타입끼리 크기를 맞춘다(재 본 값으로 정함).
const LOUD = { normal: 2.4, fire: 1.05, water: 1.3, grass: 2, electric: 1.3, ice: 1.15, psychic: 1, dragon: 1, bug: 2.3, rock: 1.75, ground: 1.2, flying: 2.8, poison: 1.6, fighting: 2.8, ghost: 0.9, dark: 1.3, steel: 0.9, fairy: 1.5 };
function colorHit(a, t, type) { const k = HIT[type] ? type : 'normal', g = a.createGain(); g.gain.value = LOUD[k]; g.connect(bus); dest = g; try { HIT[k](a, t); } finally { dest = null; } }

// ---- 장면 신호에 맞춘 소리(scene.onCue) --------------------------------------
const CUE = {
  rap: (a, t, n) => {                                                                                                   // 연타 한 대: 맞을수록 조금씩 높아지는 '탁!'
    const k = Math.pow(1.09, Math.min(10, n || 0)); air(a, t, 0.07, { type: 'highpass', f0: 2300 * k, f1: 1000, vol: 0.42, rise: 0.001 }); note(a, t, 0.1, { f0: 560 * k, f1: 200 * k, type: 'triangle', vol: 0.42, rise: 0.001 }); Y.note(a, punch, t, 0.13, { f0: 250 * k, f1: 88, fall: 0.06, vol: 0.36, rise: 0.001 });
  },
  slam: (a, t) => { boom(a, t, 1.05); air(a, t + 0.02, 0.6, { type: 'lowpass', f0: 620, f1: 80, vol: 0.55, rise: 0.02 }); many(5, () => air(a, t + rnd(0.08, 0.4), rnd(0.02, 0.05), { f0: rnd(600, 1900), q: 2, vol: rnd(0.05, 0.14), rise: 0.002 })); },     // 튕겨 올랐다가 땅에 쿵!
  whip: (a, t) => air(a, t, 0.42, { f0: 300, mid: 1500, f1: 520, q: 0.9, vol: 0.32, rise: 0.2 }),                         // 카메라가 휙 돈다
  dash: (a, t) => { Y.note(a, punch, t, 0.13, { f0: 190, f1: 70, fall: 0.05, vol: 0.2, rise: 0.002 }); air(a, t, 0.36, { f0: 420, mid: 2100, f1: 760, q: 0.9, vol: 0.44, rise: 0.14 }); Y.note(a, punch, t + 0.17, 0.11, { f0: 170, f1: 66, fall: 0.05, vol: 0.11, rise: 0.002 }); },      // 땅을 박차고 휙 달려 나간다
  jump: (a, t) => { air(a, t, 0.34, { f0: 420, f1: 2200, q: 0.9, vol: 0.62, rise: 0.09 }); note(a, t, 0.18, { f0: 240, f1: 600, type: 'triangle', vol: 0.26, rise: 0.008 }); },      // 훌쩍 뛰어오른다
  stomp: (a, t) => { boom(a, t, 0.62); air(a, t + 0.02, 0.4, { type: 'lowpass', f0: 700, f1: 90, vol: 0.4, rise: 0.02 }); },      // 높이 뛰었다가 땅을 쿵 찍는다
  land: (a, t, v) => {                                                                                                  // 발판에 쿵 내려선다
    if (v && v.big) { boom(a, t, 0.8); many(4, (i) => note(a, t, 2.2 - i * 0.3, { f0: [294, 440, 587, 880][i], type: 'triangle', vol: 0.09, rise: 0.004 })); return; }
    Y.note(a, punch, t, 0.24, { f0: 210, f1: 62, fall: 0.09, vol: 0.34, rise: 0.002 }); air(a, t, 0.2, { type: 'lowpass', f0: 1500, f1: 200, vol: 0.3 }); many(3, (i) => note(a, t + 0.03 + i * 0.05, 0.4, { f0: [880, 1175, 1568][i], type: 'triangle', vol: 0.06 }));
  },
  legend: (a, t) => {                                                                                                   // 전설: 땅울림이 커지다가 빛기둥이 꽂힌다
    air(a, t, 0.72, { type: 'lowpass', f0: 90, f1: 460, vol: 0.9, rise: 0.6 }); many(3, (i) => note(a, t, 0.74, { f0: [98, 147, 196][i], f1: [131, 196, 262][i], type: 'sawtooth', vol: 0.05, rise: 0.55, vib: 4, rate: 11 }));
    many(6, (i) => note(a, t + 0.12 + i * 0.075, 0.3, { f0: 700 * Math.pow(1.19, i), type: 'triangle', vol: 0.05 })); boom(a, t + 0.62, 1);
  },
  flee: (a, t) => { many(4, (i) => { air(a, t + 0.16 + i * 0.2, 0.07, { type: 'lowpass', f0: 900, f1: 240, vol: 0.34 - i * 0.06 }); note(a, t + 0.16 + i * 0.2, 0.07, { f0: 260, f1: 150, type: 'triangle', vol: 0.2 - i * 0.035 }); }); air(a, t + 0.5, 0.55, { f0: 500, f1: 2300, q: 1.1, vol: 0.2, rise: 0.25 }); },
  faint: (a, t) => { note(a, t, 0.7, { f0: 420, f1: 96, type: 'triangle', vol: 0.2, vib: 10, rate: 9 }); air(a, t + 0.4, 0.4, { type: 'lowpass', f0: 700, f1: 130, vol: 0.4 }); },
  save: (a, t) => { [784, 988, 1319].forEach((f, i) => note(a, t + i * 0.12, 0.45 + i * 0.15, { f0: f, type: 'triangle', vol: 0.17, rise: 0.006 })); note(a, t + 0.3, 0.9, { f0: 2637, vol: 0.035, rise: 0.02 }); },     // 저장했다
  evolve: (a, t, v) => { const d = Math.max(0.6, Math.min(4, v || 2)); air(a, t, d, { f0: 260, f1: 3800, q: 1.2, vol: 0.2, rise: d * 0.8 }); many(Math.round(d * 6), (i, p) => note(a, t + p * d * 0.94, 0.3, { f0: 330 * Math.pow(2, p * 2 + (i % 3) * 0.25), type: 'triangle', vol: 0.05 + p * 0.04 })); },
  learn: (a, t) => { [[0, 587], [0.1, 740], [0.2, 880], [0.36, 740], [0.46, 1175]].forEach(([at, f], i) => { note(a, t + at, i === 4 ? 0.9 : 0.2, { f0: f, type: 'triangle', vol: 0.22, rise: 0.005 }); note(a, t + at, i === 4 ? 0.7 : 0.14, { f0: f / 2, type: 'square', vol: 0.05, rise: 0.005 }); }); many(6, (i) => note(a, t + 0.5 + i * 0.05, 0.4, { f0: 2349 * Math.pow(1.12, i), type: 'triangle', vol: 0.04 })); },     // 새 기술을 배웠다
  charge: (a, t) => {                                                                                                   // 힘을 모은다: 낮은 떨림이 커지며 올라가다가(1.02초 뒤) 쿵!
    air(a, t, 1, { f0: 170, f1: 2400, q: 1.1, vol: 0.2, rise: 0.85 }); note(a, t, 1, { f0: 78, f1: 208, type: 'sawtooth', vol: 0.075, rise: 0.85, vib: 7, rate: 16 });
    many(10, (i, p) => note(a, t + p * 0.86, 0.22, { f0: 294 * Math.pow(2, p * 1.6), type: 'triangle', vol: 0.045 + p * 0.07 })); boom(a, t + 1.02, 0.7); many(3, (i) => note(a, t + 1.02, 0.8, { f0: [440, 660, 880][i], type: 'triangle', vol: 0.09 }));
  },
  fizzle: (a, t) => { note(a, t, 0.5, { f0: 520, f1: 130, type: 'triangle', vol: 0.17, vib: 18, rate: 9 }); air(a, t, 0.55, { type: 'lowpass', f0: 1500, f1: 200, vol: 0.3, rise: 0.05 }); many(3, (i) => note(a, t + 0.12 + i * 0.13, 0.1, { f0: 330 - i * 60, type: 'triangle', vol: 0.1 })); },   // 기운이 푸시시 빠진다
  roar: (a, t) => {                                                                                                     // 보스의 포효: 땅을 울리며 부풀었다가 잦아드는 울음(작은 스피커에서도 들리게 중간 높이의 소리를 섞는다)
    [[0, 118, 74, 0.2], [0.03, 178, 112, 0.17], [0.02, 266, 158, 0.13], [0.05, 398, 226, 0.07]].forEach(([at, f0, f1, vol]) => note(a, t + at, 1.7, { f0, f1, type: 'sawtooth', vol, rise: 0.42, vib: f0 * 0.09, rate: 28 }));
    air(a, t, 1.5, { f0: 420, f1: 980, q: 0.8, vol: 0.5, rise: 0.5 }); air(a, t + 0.35, 1.3, { f0: 1050, f1: 240, q: 0.8, vol: 0.5, rise: 0.12 }); air(a, t + 0.05, 1.6, { type: 'lowpass', f0: 240, f1: 70, vol: 0.8, rise: 0.3 });
  },
  star: (a, t, v = 1) => { note(a, t, 0.42, { f0: [880, 1109, 1319][v - 1] || 880, type: 'triangle', vol: 0.2, rise: 0.003 }); note(a, t + 0.05, 0.5, { f0: ([880, 1109, 1319][v - 1] || 880) * 2, vol: 0.07, rise: 0.004 }); if (v > 2) [1760, 2217, 2637].forEach((f, i) => note(a, t + 0.12 + i * 0.06, 0.5, { f0: f, type: 'triangle', vol: 0.12, rise: 0.003 })); },      // 별이 하나 찬다
  joint: (a, t) => {                                                                                                    // 합동 공격: 셋의 힘이 차오르다가(0.62초) 하늘에서 뭉쳐 떨어진다(1.72초에 쾅)
    many(3, (i) => note(a, t + i * 0.1, 1.3 - i * 0.1, { f0: [196, 247, 294][i], f1: [392, 494, 587][i], type: 'sawtooth', vol: 0.05, rise: 1 })); air(a, t, 1.4, { f0: 240, f1: 4200, q: 1.1, vol: 0.2, rise: 1.2 }); many(14, (i, p) => note(a, t + 0.1 + p * 1.2, 0.24, { f0: 523 * Math.pow(2, p * 2), type: 'triangle', vol: 0.04 + p * 0.05 }));
    air(a, t + 1.4, 0.34, { f0: 5200, f1: 260, q: 1.2, vol: 0.42, rise: 0.04 }); boom(a, t + 1.72, 1);
  },
  jointUp: (a, t, v = 0) => { note(a, t, 0.45, { f0: [523, 659, 784][v] || 523, f1: ([523, 659, 784][v] || 523) * 2, type: 'triangle', vol: 0.15, rise: 0.02 }); air(a, t, 0.42, { f0: 700, f1: 3600, q: 1.5, vol: 0.24, rise: 0.12 }); },
  crumble: (a, t) => { many(9, (i) => note(a, t + i * 0.035, 0.22, { f0: jit(2100 - i * 130, 0.2), f1: 700, type: 'triangle', vol: 0.09, rise: 0.001 })); air(a, t, 0.35, { type: 'highpass', f0: 3600, vol: 0.2, rise: 0.002 }); note(a, t + 0.1, 0.6, { f0: 150, f1: 78, type: 'sawtooth', vol: 0.1, vib: 12, rate: 20, rise: 0.05 }); },
  rise: (a, t) => { boom(a, t + 0.38, 0.55); air(a, t + 0.38, 1.3, { f0: 300, f1: 3900, q: 0.9, vol: 0.4, rise: 0.4 }); many(8, (i) => note(a, t + 0.5 + i * 0.1, 0.5, { f0: 440 * Math.pow(1.17, i), type: 'triangle', vol: 0.06, rise: 0.01 })); },
  shiny: (a, t) => { many(12, (i) => note(a, t + i * 0.045, 0.34, { f0: 1760 * Math.pow(2, [0, 4, 7, 12, 7, 12, 16, 19, 16, 19, 24, 28][i] / 12), type: 'triangle', vol: 0.075, rise: 0.003 })); [2637, 3322, 3951].forEach((f, i) => note(a, t + 0.56 + i * 0.03, 1.1, { f0: f, type: 'triangle', vol: 0.09, rise: 0.004 })); air(a, t + 0.5, 0.8, { type: 'highpass', f0: 6200, f1: 8600, vol: 0.06, rise: 0.1 }); },     // 색이 다른 포켓몬: 또르르 반짝
  pet: (a, t, v = 0) => { note(a, t, 0.1, { f0: 560 * Math.pow(2, v * 0.75), f1: 760 * Math.pow(2, v * 0.75), type: 'triangle', vol: 0.17, rise: 0.006 }); air(a, t, 0.12, { f0: 2300, f1: 3200, q: 1.2, vol: 0.05, rise: 0.03 }); },      // 쓰다듬을 때마다 조금씩 높은 소리
  happy: (a, t) => { [[0, 784], [0.09, 988], [0.18, 1175], [0.3, 988], [0.39, 1568]].forEach(([at, f], i) => { note(a, t + at, i === 4 ? 0.5 : 0.14, { f0: f, type: 'triangle', vol: 0.18, rise: 0.004 }); note(a, t + at, 0.1, { f0: f * 2, vol: 0.05, rise: 0.004 }); }); },
  eat: (a, t) => { note(a, t, 0.3, { f0: 420, f1: 880, vol: 0.12, rise: 0.05 }); [0.42, 0.7, 0.98].forEach((at) => { air(a, t + at, 0.09, { type: 'lowpass', f0: 1900, f1: 500, vol: 0.55, rise: 0.004 }); air(a, t + at + 0.07, 0.07, { f0: 2600, f1: 1200, q: 1.4, vol: 0.2, rise: 0.004 }); note(a, t + at, 0.09, { f0: 240, f1: 130, type: 'triangle', vol: 0.22, rise: 0.004 }); }); },      // 냠, 냠, 냠
  crack: (a, t, v = 1) => {                                                                                             // 알을 톡 두드려 금이 간다
    note(a, t, 0.08, { f0: 1180 + v * 170, f1: 480, type: 'triangle', vol: 0.42, rise: 0.001 }); note(a, t, 0.12, { f0: 250, f1: 120, type: 'triangle', vol: 0.32, rise: 0.001 });
    many(3 + v * 2, (i) => air(a, t + 0.03 + i * 0.026, 0.03, { type: 'highpass', f0: jit(3400, 0.5), vol: 0.2, rise: 0.001 }));
  },
  hatch: (a, t) => {                                                                                                    // 알에서 빛이 새어 나오다가(0.95초 뒤 burst) 아기가 삐약
    air(a, t, 0.95, { f0: 380, f1: 4200, q: 1.2, vol: 0.17, rise: 0.8 }); note(a, t, 0.95, { f0: 118, f1: 236, type: 'sawtooth', vol: 0.045, rise: 0.8, vib: 9, rate: 18 });
    many(11, (i, p) => note(a, t + p * 0.86, 0.26, { f0: 523 * Math.pow(2, p * 1.6 + (i % 3) * 0.25), type: 'triangle', vol: 0.05 + p * 0.05 })); [[1.62, 1250, 1900], [1.8, 1500, 2350]].forEach(([at, f, g]) => note(a, t + at, 0.14, { f0: f, f1: g, vol: 0.16, rise: 0.02 }));
  },
  burst: (a, t) => { boom(a, t, 0.75); many(6, (i) => note(a, t + i * 0.03, 0.9, { f0: [784, 988, 1175, 1568, 1976, 2349][i], type: 'triangle', vol: 0.07 })); },
  ball: (a, t, v) => ({
    hit: () => { note(a, t, 0.08, { f0: 900, f1: 420, type: 'triangle', vol: 0.3, rise: 0.002 }); air(a, t, 0.05, { type: 'highpass', f0: 2400, vol: 0.2, rise: 0.002 }); note(a, t + 0.16, 0.5, { f0: 1500, f1: 260, vol: 0.13, vib: 60, rate: 17, rise: 0.05 }); air(a, t + 0.16, 0.5, { f0: 2600, f1: 500, q: 1.5, vol: 0.2, rise: 0.06 }); },   // 딱! 하고 열려 빨아들인다
    shut: () => { note(a, t, 0.06, { f0: 1350, f1: 760, type: 'square', vol: 0.13, rise: 0.002 }); note(a, t, 0.13, { f0: 330, f1: 170, type: 'triangle', vol: 0.5, rise: 0.002 }); },
    bounce: () => { note(a, t, 0.14, { f0: 300, f1: 140, type: 'triangle', vol: 0.6, rise: 0.002 }); air(a, t, 0.05, { f0: 1200, q: 1, vol: 0.2, rise: 0.002 }); note(a, t + 0.2, 0.1, { f0: 320, f1: 160, type: 'triangle', vol: 0.26, rise: 0.002 }); },
    click: () => { many(2, (i) => note(a, t + i * 0.045, 0.05, { f0: 1700 - i * 500, f1: 900, type: 'square', vol: 0.08, rise: 0.001 })); many(3, (i) => note(a, t + 0.1 + i * 0.07, 0.6, { f0: [1319, 1760, 2637][i], type: 'triangle', vol: 0.1 })); },
    pop: () => boom(a, t, 0.7),
    back: () => { note(a, t, 0.46, { f0: 1700, f1: 300, vol: 0.15, vib: 55, rate: 18, rise: 0.04 }); air(a, t, 0.46, { f0: 2800, f1: 420, q: 1.5, vol: 0.22, rise: 0.05 }); },                                                       // 빛이 되어 볼로 돌아온다
    throw: () => air(a, t, 0.34, { f0: 420, mid: 1500, f1: 800, q: 1, vol: 0.44, rise: 0.12 }),                                                                                                                                              // 볼을 휙 던진다
    out: () => { note(a, t, 0.07, { f0: 760, f1: 1500, type: 'square', vol: 0.14, rise: 0.002 }); note(a, t, 0.4, { f0: 420, f1: 1680, vol: 0.16, vib: 40, rate: 16, rise: 0.03 }); air(a, t, 0.4, { f0: 700, f1: 3600, q: 1.3, vol: 0.3, rise: 0.05 }); },   // 볼이 열리며 튀어나온다
  }[v] || (() => {}))(),
  // 아이템을 찾았다. v: 0 흔함 ~ 3 전설(귀할수록 길고 화려하게)
  loot: (a, t, v = 0) => {
    const up = [[784, 1175], [784, 1047, 1397], [659, 880, 1109, 1319, 1760], [523, 659, 784, 1047, 1319, 1568, 2093]][v] || [784, 1175], step = [0.08, 0.08, 0.085, 0.1][v] || 0.08;
    up.forEach((f, i) => { note(a, t + i * step, 0.3 + v * 0.1, { f0: f, type: 'triangle', vol: 0.21, rise: 0.004 }); note(a, t + i * step, 0.2 + v * 0.08, { f0: f * 2, vol: 0.07, rise: 0.004 }); });
    if (v >= 2) { air(a, t, 0.9, { type: 'highpass', f0: 5200, f1: 8200, vol: 0.07, rise: 0.4 }); many(6, (i) => note(a, t + 0.45 + i * 0.07, 0.35, { f0: jit(3000, 0.5), type: 'triangle', vol: 0.035 })); }
    if (v >= 3) many(3, (i) => note(a, t + 0.72, 1.6 - i * 0.2, { f0: [523, 784, 1319][i], type: 'triangle', vol: 0.11, rise: 0.02 }));
  },
  // 아이템을 썼다
  item: (a, t, v) => ({
    heal: () => { [523, 659, 880, 1047, 1319].forEach((f, i) => note(a, t + i * 0.085, 0.5, { f0: f, type: 'triangle', vol: 0.13, rise: 0.01 })); air(a, t, 0.9, { f0: 1800, f1: 5200, q: 1.6, vol: 0.09, rise: 0.5 }); },
    power: () => { note(a, t, 0.7, { f0: 92, f1: 260, type: 'sawtooth', vol: 0.14, rise: 0.45, vib: 10, rate: 22 }); air(a, t, 0.7, { f0: 260, f1: 2400, vol: 0.34, rise: 0.5 }); [392, 587, 784].forEach((f, i) => note(a, t + 0.5 + i * 0.05, 0.4, { f0: f, type: 'square', vol: 0.06, rise: 0.005 })); },
    candy: () => { [659, 831, 988, 1319, 1661].forEach((f, i) => note(a, t + i * 0.07, 0.35, { f0: f, type: 'triangle', vol: 0.13, rise: 0.005 })); many(5, (i) => note(a, t + 0.35 + i * 0.06, 0.25, { f0: jit(2800, 0.5), type: 'triangle', vol: 0.05 })); },
    revive: () => { many(4, (i) => note(a, t, 1.3, { f0: [262, 392, 523, 659][i], type: 'triangle', vol: 0.09, rise: 0.35 })); [784, 1047, 1319, 1568].forEach((f, i) => note(a, t + 0.35 + i * 0.09, 0.5, { f0: f, type: 'triangle', vol: 0.11, rise: 0.005 })); air(a, t, 1.1, { f0: 900, f1: 4800, q: 1.2, vol: 0.14, rise: 0.5 }); },
    bond: () => { [0, 0.26].forEach((at) => note(a, t + at, 0.16, { f0: 150, f1: 74, type: 'triangle', vol: 0.5, rise: 0.004 })); [523, 659, 784, 1047, 1319].forEach((f, i) => note(a, t + 0.42 + i * 0.08, 0.8, { f0: f, type: 'triangle', vol: 0.12, rise: 0.012 })); many(3, (i) => note(a, t + 0.3, 1.3, { f0: [262, 330, 392][i], type: 'triangle', vol: 0.07, rise: 0.3 })); },      // 두근두근… 버텼다!
    love: () => { many(2, (i) => { note(a, t + i * 0.17, 0.16, { f0: 520 + i * 130, f1: 900 + i * 160, vol: 0.2, rise: 0.01 }); note(a, t + i * 0.17, 0.12, { f0: 1040 + i * 260, type: 'triangle', vol: 0.05, rise: 0.01 }); }); },
    calm: () => { [880, 740, 587, 494].forEach((f, i) => note(a, t + i * 0.2, 0.6, { f0: f, vol: 0.13, rise: 0.05, vib: 5, rate: 5 })); },
    lucky: () => { [1175, 1568, 1175, 1976].forEach((f, i) => note(a, t + i * 0.09, 0.3, { f0: f, type: 'triangle', vol: 0.12, rise: 0.003 })); },
  }[v] || (() => {}))(),
};

const amb = new Ambience();
// 지금 목소리로 읽어 주는 중인지. (브라우저가 '읽는 중' 표시를 끄지 않고 멈추는 일이 있어 1분이 넘으면 믿지 않는다)
let talkAt = 0;
const talking = () => {
  let v = !!line; try { v = v || !!(ttsEl && ttsEl.src && !ttsEl.paused && !ttsEl.ended) || !!(window.speechSynthesis && window.speechSynthesis.speaking); } catch {}
  if (!v) talkAt = 0; else if (!talkAt) talkAt = Date.now();
  return v && Date.now() - talkAt < 60000;
};
export const talkingNow = () => talking();
let ambTimer = 0;
const ambTick = () => { if (!ctx || ctx.state !== 'running' || hidden()) return; try { amb.tick(ctx, !muted && !ambOff, talking()); } catch (e) { clearInterval(ambTimer); console.error('배경 소리를 끕니다:', e); } };

export const sfx = {
  // 공격 시작: sec초 뒤에 맞는다. ult: 필살기
  cast(type, sec = 0.5, ult = false) {
    const a = battleBus(); if (!a) return; const t = a.currentTime + 0.01, d = Math.max(0.2, Math.min(2, sec)); (CAST[type] || CAST.normal)(a, t, d);
    if (ult) { note(a, t, d, { f0: 70, f1: 340, type: 'sawtooth', vol: 0.12, rise: d * 0.85 }); note(a, t, d, { f0: 220, f1: 1320, vol: 0.12, rise: d * 0.85, vib: 20, rate: 18 }); air(a, t, d, { f0: 300, f1: 5200, q: 1.2, vol: 0.34, rise: d * 0.85 }); }
  },
  // 맞는 순간. power 1이 보통, ult면 뒤이어 연쇄 폭발
  hit(type, power = 1, ult = false) {
    const a = battleBus(); if (!a) return; const t = a.currentTime + 0.005, k = Math.max(0.65, Math.min(1.35, power)); amb.dip(a); boom(a, t, ult ? 1.35 : k); colorHit(a, t, type);
    if (ult) for (const [dt, v] of [[0.16, 0.6], [0.3, 0.75], [0.46, 0.6], [0.66, 0.5]]) { boom(a, t + dt, v); if (dt === 0.3) colorHit(a, t + dt, type); }
    if (ult) { air(a, t + 0.1, 1.9, { type: 'lowpass', f0: 420, f1: 70, vol: 0.5, rise: 0.3 }); }                                                  // 땅이 우르르 울리는 여운
  },
  // 필살기 컷인: 챙! 하고 번뜩이는 소리
  cutin() {
    const a = battleBus(); if (!a) return; const t = a.currentTime + 0.005; air(a, t, 0.32, { f0: 700, f1: 5200, q: 1.3, vol: 0.5, rise: 0.2 });
    many(3, (i) => note(a, t + 0.13, 0.55 - i * 0.1, { f0: [1175, 1760, 2637][i], type: 'triangle', vol: 0.14 })); note(a, t + 0.13, 0.3, { f0: 160, f1: 60, vol: 0.4 });
  },
  // 장면에서 오는 신호: 장소가 바뀜 / 날씨 / 등장·도망·볼 등
  cue(kind, v) {
    if (kind === 'place') { amb.place(v); if (!ambTimer) ambTimer = setInterval(ambTick, 350); return; }
    if (kind === 'nature') { if (ctx && ctx.state === 'running' && !muted && !ambOff) amb.nature(v); return; }
    const f = CUE[kind], a = f && battleBus(); if (a) f(a, a.currentTime + 0.005, v);
  },
  // 'quiz' 문제 푸는 중(배경 소리를 작게) / 그 밖은 전투
  mood(mode) { amb.mood(mode); },
  // 볼이 흔들린다: 딸깍, 또르르
  wobble(n = 1) { const a = battleBus(); if (!a) return; const t = a.currentTime + 0.005; many(2, (i) => note(a, t + i * 0.17, 0.09, { f0: 460 + n * 45 - i * 90, f1: 250, type: 'triangle', vol: 0.46 - i * 0.16, rise: 0.002 })); air(a, t, 0.04, { f0: 1700, q: 1.4, vol: 0.16, rise: 0.002 }); },
  unlock() { unlockAudio(); },
  ambientOff() { return ambOff; },
  setAmbientOff(b) { ambOff = !!b; try { localStorage.setItem('amb_off', b ? '1' : '0'); } catch {} ambTick(); },
  isMuted() { return muted; },
  setMuted(b) { muted = !!b; try { localStorage.setItem('sfx_muted', b ? '1' : '0'); } catch {} ambTick(); },
  tap() { tone(440, 0.06, 'square', 0.12); },
  correct() { tone(660, 0.1, 'triangle', 0.2); tone(880, 0.14, 'triangle', 0.2, null, 0.09); },
  wrong() { tone(200, 0.25, 'sawtooth', 0.15, 110); },
  attack() { tone(520, 0.18, 'square', 0.18, 180); },
  impact() { tone(120, 0.22, 'sawtooth', 0.22, 60); },
  throw() { tone(380, 0.2, 'sine', 0.15, 700); },
  catch() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, 'triangle', 0.2, null, i * 0.11)); },
  escape() { tone(300, 0.3, 'sawtooth', 0.18, 120); },
  // 리그 승리: 트럼펫처럼 밝은 팡파르(직접 만든 가락)
  fanfare() {
    const a = battleBus(); if (!a) return; const t = a.currentTime + 0.01;
    for (const [at, f, d] of [[0, 523, 0.13], [0.14, 523, 0.13], [0.28, 523, 0.13], [0.42, 698, 0.3], [0.74, 587, 0.13], [0.88, 698, 0.13], [1.02, 880, 0.75]]) { note(a, t + at, d + 0.12, { f0: f, f1: f, type: 'triangle', vol: 0.34, rise: 0.012 }); note(a, t + at, d + 0.05, { f0: f * 0.75, f1: f * 0.75, type: 'square', vol: 0.05, rise: 0.02 }); }
    note(a, t, 0.4, { f0: 131, f1: 131, type: 'triangle', vol: 0.3 }); note(a, t + 0.42, 0.5, { f0: 175, f1: 175, type: 'triangle', vol: 0.3 }); note(a, t + 1.02, 0.9, { f0: 220, f1: 220, type: 'triangle', vol: 0.3 }); air(a, t + 1.02, 0.9, { type: 'highpass', f0: 5200, f1: 7000, vol: 0.12, rise: 0.02 });
  },
  levelup() { [392, 523, 659, 784, 1046].forEach((f, i) => tone(f, 0.2, 'triangle', 0.22, null, i * 0.09)); },
};
// 소리를 내다가 오류가 나도 전투가 멈추지 않게 감싼다
for (const k of Object.keys(sfx)) { const f = sfx[k]; sfx[k] = (...a) => { try { return f.apply(sfx, a); } catch (e) { console.error('소리 오류(무시):', e); } }; }
