// 장소마다 깔리는 자연의 소리: 바람·물·불·새·벌레… 전부 합성이라 파일이 없다.
// 문제를 푸는 동안에는 작게, 목소리로 읽어 주는 동안에는 거의 안 들리게 줄어든다.
import { air, note, bed, hum, many, jit, rnd, pick } from './synth.js';

// ---- 가끔 들리는 소리 (a 컨텍스트, o 보낼 곳, t 시각) -----------------------------
const sparrow = (a, o, t) => many(2 + Math.floor(rnd(0, 4)), (i) => note(a, o, t + i * jit(0.13), 0.07, { f0: jit(3200, 0.15), f1: jit(4400, 0.15), vol: 0.07, rise: 0.014 }));
const warbler = (a, o, t) => { note(a, o, t, 0.5, { f0: 1720, f1: 1800, vol: 0.06, rise: 0.34 }); many(4, (i) => note(a, o, t + 0.52 + i * 0.09, 0.08, { f0: jit(2500, 0.2), f1: jit(3200, 0.2), vol: 0.06, rise: 0.014 })); };
const cuckoo = (a, o, t) => many(2, (i) => { note(a, o, t + i * 1.15, 0.24, { f0: 790, f1: 770, type: 'triangle', vol: 0.06, rise: 0.05 }); note(a, o, t + i * 1.15 + 0.36, 0.36, { f0: 630, f1: 612, type: 'triangle', vol: 0.06, rise: 0.05 }); });
const cricket = (a, o, t) => many(2 + Math.floor(rnd(0, 2)), (r) => many(7, (i) => note(a, o, t + r * 0.42 + i * 0.034, 0.026, { f0: 4350, vol: 0.05, rise: 0.008 })));
const bee = (a, o, t) => note(a, o, t, 1.7, { f0: 215, f1: 190, type: 'sawtooth', vol: 0.028, vib: 12, rate: 21, rise: 0.8 });
const gull = (a, o, t) => many(3, (i) => { const s = t + i * 0.42; note(a, o, s, 0.14, { f0: 1150, f1: 1700, type: 'triangle', vol: 0.05, rise: 0.04 }); note(a, o, s + 0.12, 0.27, { f0: 1700, f1: 940, type: 'triangle', vol: 0.05, rise: 0.03 }); });
const swash = (a, o, t) => air(a, o, t, 3.4, { type: 'lowpass', f0: 420, mid: 2600, f1: 600, vol: 0.3, rise: 1.4, soft: true });
const crackle = (a, o, t) => many(2 + Math.floor(rnd(0, 5)), () => air(a, o, t + rnd(0, 0.5), rnd(0.012, 0.045), { f0: rnd(1400, 4200), q: 1.4, vol: rnd(0.08, 0.34), rise: 0.002 }));
const blub = (a, o, t) => many(1 + Math.floor(rnd(0, 3)), (i) => note(a, o, t + i * jit(0.17), 0.12, { f0: rnd(130, 210), f1: rnd(420, 760), vol: 0.26, rise: 0.02 }));
const frog = (a, o, t) => many(2 + Math.floor(rnd(0, 2)), (i) => note(a, o, t + i * 0.27, 0.18, { f0: 142, f1: 118, type: 'sawtooth', vol: 0.07, vib: 55, rate: 38, rise: 0.03 }));
const drip = (a, o, t) => { note(a, o, t, 0.07, { f0: 1050, f1: 1900, vol: 0.12, rise: 0.004 }); note(a, o, t + 0.17, 0.07, { f0: 1050, f1: 1900, vol: 0.04, rise: 0.004 }); };
const tink = (a, o, t) => many(2 + Math.floor(rnd(0, 3)), (i) => note(a, o, t + i * jit(0.14), 0.6, { f0: pick([2093, 2637, 3136, 3520, 4186]), type: 'triangle', vol: 0.035, rise: 0.003 }));
const chimeAt = (k) => (a, o, t) => many(2 + Math.floor(rnd(0, 3)), (i) => { const f = pick([1047, 1175, 1397, 1568, 2093]) * k, s = t + i * jit(0.24, 0.6); note(a, o, s, 1.8, { f0: f, vol: 0.05, rise: 0.004 }); note(a, o, s, 0.5, { f0: f * 2.76, vol: 0.014, rise: 0.003 }); });
const chime = chimeAt(1), lowChime = chimeAt(0.5);
const owl = (a, o, t) => { note(a, o, t, 0.22, { f0: 400, f1: 385, vol: 0.12, rise: 0.06 }); note(a, o, t + 0.36, 0.65, { f0: 385, f1: 362, vol: 0.13, vib: 5, rate: 6, rise: 0.09 }); };
const zap = (a, o, t) => { air(a, o, t, 0.04, { type: 'highpass', f0: 3200, f1: 2400, vol: 0.14, rise: 0.002 }); many(2, (i) => note(a, o, t + i * 0.05, 0.05, { f0: jit(1700), f1: 190, type: 'square', vol: 0.03, rise: 0.002 })); };
const thunder = (a, o, t) => { air(a, o, t, 3, { type: 'lowpass', f0: 1000, f1: 90, vol: 0.55, rise: 0.12, soft: true }); many(4, () => air(a, o, t + rnd(0.3, 1.7), 0.7, { type: 'lowpass', f0: 420, f1: 110, vol: 0.4, rise: 0.12, soft: true })); };
const steam = (a, o, t) => air(a, o, t, 1.3, { type: 'highpass', f0: 2200, f1: 3900, vol: 0.07, rise: 0.25 });
const clank = (a, o, t) => many(3, (i) => note(a, o, t, 0.8 - i * 0.15, { f0: [587, 1433, 2590][i], type: 'triangle', vol: 0.05 / (i + 1), rise: 0.002 }));
const bell = (a, o, t) => many(5, (i) => note(a, o, t, 3.6 - i * 0.5, { f0: 220 * [1, 2, 2.41, 3.01, 4.52][i], vol: 0.09 / (i + 1), rise: 0.004 }));
const wood = (a, o, t) => many(2 + Math.floor(rnd(0, 2)), (i) => note(a, o, t + i * 0.24, 0.08, { f0: 980, f1: 850, type: 'triangle', vol: 0.09, rise: 0.002 }));
const pebble = (a, o, t) => { let s = t; many(4 + Math.floor(rnd(0, 4)), () => { const f = rnd(700, 1700); note(a, o, s, 0.035, { f0: f, f1: f * 0.75, type: 'triangle', vol: 0.09, rise: 0.002 }); s += rnd(0.05, 0.16); }); };
const hawk = (a, o, t) => note(a, o, t, 0.85, { f0: 2700, f1: 1850, vol: 0.045, vib: 55, rate: 13, rise: 0.07 });
const growl = (a, o, t) => air(a, o, t, 2.6, { type: 'lowpass', f0: 160, mid: 340, f1: 90, vol: 0.5, rise: 1, soft: true });

// ---- 장소 ------------------------------------------------------------------
// beds: 이어지는 바람·물, hums: 웅웅거림, cues: [소리, 최소 간격, 최대 간격(초)], gain: 장소끼리 크기를 맞추는 값
const PLACE = {
  normal: { gain: 1.25, beds: [{ f: 700, vol: 0.13 }], cues: [[sparrow, 2.5, 6], [cuckoo, 15, 28]] },
  grass: { gain: 1.55, beds: [{ f: 560, vol: 0.1 }, { type: 'bandpass', f: 1900, vol: 0.09, wave: 0.8, rate: 0.11 }], cues: [[warbler, 6, 12], [sparrow, 3, 7], [cuckoo, 17, 30]] },
  bug: { gain: 1.9, beds: [{ f: 620, vol: 0.09 }], cues: [[cricket, 1.3, 3.2], [bee, 7, 15], [cuckoo, 16, 28]] },
  fairy: { gain: 1.7, beds: [{ f: 800, vol: 0.09 }], cues: [[chime, 3.5, 7.5], [sparrow, 6, 13]] },
  fighting: { gain: 1.55, beds: [{ f: 620, vol: 0.11 }], cues: [[wood, 8, 15], [bell, 14, 26], [sparrow, 7, 15]] },
  fire: { gain: 1.15, beds: [{ f: 240, vol: 0.17, rate: 0.13 }, { type: 'bandpass', f: 640, vol: 0.12, rate: 0.31 }], cues: [[crackle, 0.3, 1.1], [blub, 2, 5]] },
  water: { gain: 1.25, beds: [{ f: 760, vol: 0.15, wave: 0.85, rate: 0.12, shift: 0.45 }, { type: 'bandpass', f: 2800, vol: 0.05, wave: 0.9, rate: 0.12 }], cues: [[swash, 5, 9], [gull, 10, 20]] },
  electric: { gain: 0.9, beds: [{ f: 420, vol: 0.12 }], hums: [{ f: 120, type: 'sawtooth', vol: 0.05, cut: 700 }], cues: [[zap, 1.6, 5], [thunder, 18, 32]] },
  ice: { gain: 1.75, beds: [{ type: 'bandpass', f: 760, q: 1.2, vol: 0.2, wave: 0.75, rate: 0.09, shift: 0.4 }, { type: 'bandpass', f: 2100, q: 4, vol: 0.07, wave: 0.9, rate: 0.07 }], cues: [[tink, 2.5, 6]] },
  psychic: { gain: 0.95, beds: [{ type: 'bandpass', f: 1000, q: 1.5, vol: 0.1 }], hums: [{ f: 196, vol: 0.014, rate: 0.07 }, { f: 294, vol: 0.011, rate: 0.11 }, { f: 440, vol: 0.007, rate: 0.09, cut: 900 }], cues: [[chime, 4, 9]] },
  dragon: { gain: 1, beds: [{ f: 420, vol: 0.2, wave: 0.7, rate: 0.07 }], hums: [{ f: 110, type: 'sawtooth', vol: 0.03, cut: 420 }], cues: [[growl, 9, 17], [lowChime, 11, 20]] },
  ground: { gain: 1.3, beds: [{ type: 'bandpass', f: 620, q: 0.8, vol: 0.2, wave: 0.85, rate: 0.07, shift: 0.45 }], cues: [[hawk, 12, 24], [pebble, 8, 16]] },
  rock: { gain: 1.4, beds: [{ f: 520, vol: 0.15, wave: 0.7 }], cues: [[pebble, 5, 11], [hawk, 15, 28], [drip, 6, 13]] },
  flying: { gain: 1.4, beds: [{ type: 'bandpass', f: 900, q: 0.6, vol: 0.18, wave: 0.65, rate: 0.12, shift: 0.45 }], cues: [[hawk, 10, 20], [sparrow, 7, 15]] },
  poison: { gain: 1.55, beds: [{ f: 420, vol: 0.13 }], cues: [[blub, 0.8, 2.6], [frog, 5, 11], [drip, 3, 7]] },
  ghost: { gain: 2.4, beds: [{ type: 'bandpass', f: 520, q: 5, vol: 0.2, wave: 0.85, rate: 0.06, shift: 0.4 }], cues: [[owl, 9, 18], [lowChime, 7, 15]] },
  dark: { gain: 1.25, beds: [{ f: 360, vol: 0.16 }], hums: [{ f: 98, type: 'sawtooth', vol: 0.03, cut: 360 }], cues: [[owl, 14, 26], [cricket, 4, 9]] },
  steel: { gain: 1.1, beds: [{ type: 'bandpass', f: 1000, vol: 0.09, wave: 0.3, rate: 0.05 }], hums: [{ f: 120, vol: 0.03 }, { f: 240, vol: 0.012, cut: 900 }], cues: [[clank, 6, 13], [steam, 7, 14]] },
};
// 날씨 연출(gfx/nature.js)과 짝을 맞춘 소리
const NATURE = {
  gust: (a, o, t) => { air(a, o, t, 3.6, { f0: 380, mid: 1000, f1: 360, q: 0.7, vol: 0.5, rise: 1.4, soft: true }); air(a, o, t + 0.3, 2.8, { f0: 1600, mid: 3000, f1: 1400, q: 1.2, vol: 0.1, rise: 1.2, soft: true }); },
  erupt: (a, o, t) => { air(a, o, t, 3, { type: 'lowpass', f0: 260, mid: 620, f1: 120, vol: 0.85, rise: 0.35, soft: true }); many(5, (i) => crackle(a, o, t + 0.2 + i * 0.35)); },
  strike: (a, o, t) => { air(a, o, t + 0.12, 0.16, { type: 'highpass', f0: 2600, f1: 900, vol: 0.2, rise: 0.004 }); thunder(a, o, t + 0.2); },
  star: (a, o, t) => many(7, (i) => note(a, o, t + i * 0.09, 0.5, { f0: [3136, 2637, 2349, 2093, 1760, 1568, 1319][i], type: 'triangle', vol: 0.035, rise: 0.004 })),
  steam: (a, o, t) => { steam(a, o, t); steam(a, o, t + 0.5); }, swell: swash, bubbles: (a, o, t) => many(4, (i) => blub(a, o, t + 1.1 + i * 0.45)), pebbles: (a, o, t) => pebble(a, o, t + 0.9),
};
const LEVEL = { battle: 1, quiz: 0.5 };

export class Ambience {
  constructor() { this.key = null; this.mode = 'quiz'; this.now = null; this.out = null; this.a = null; this.lv = 0; }
  place(key) { this.key = PLACE[key] ? key : 'normal'; }
  mood(mode) { this.mode = mode === 'quiz' ? 'quiz' : 'battle'; }
  nature(kind) { if (this.now && NATURE[kind]) NATURE[kind](this.a, this._pan(kind === 'gust' || kind === 'swell' ? -0.3 : rnd(-0.5, 0.5)), this.a.currentTime + 0.02); }
  // 크게 맞는 순간 주변이 잠깐 조용해져 타격음이 더 묵직하게 들린다
  dip(a) { if (!this.now || a !== this.a) return; const g = this.out.gain, t = a.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(this.lv * 0.15, t, 0.012); g.setTargetAtTime(this.lv, t + 0.4, 0.45); }

  // 0.35초쯤마다 부른다. on: 배경 소리를 낼 수 있는지, voice: 지금 목소리로 읽어 주는 중인지
  tick(a, on, voice, t = a.currentTime) {
    if (!on || !this.key) { if (this.now) this.stop(0.25); return; }
    if (this.a !== a) { this.a = a; this.now = null; this.out = a.createGain(); this.out.gain.value = 0; this.lv = 0; this.out.connect(a.destination); }
    if (!this.now || this.now.key !== this.key) { if (this.now) this._drop(1.4, t); this.now = this._make(this.key, t); }
    const lv = voice ? 0.1 : LEVEL[this.mode]; if (lv !== this.lv) { this.lv = lv; this.out.gain.cancelScheduledValues(t); this.out.gain.setTargetAtTime(lv, t, lv > 0.5 ? 0.12 : 0.3); }
    const n = this.now; n.cues.forEach(([play, lo, hi], i) => { if (t + 0.5 < n.next[i]) return; if (!voice) play(a, this._pan(rnd(-0.75, 0.75)), Math.max(t + 0.02, n.next[i])); n.next[i] = Math.max(t, n.next[i]) + rnd(lo, hi); });
  }
  stop(sec = 0.25) { if (this.now) this._drop(sec, this.a.currentTime); this.now = null; }

  _pan(v) { const a = this.a; if (!a.createStereoPanner) return this.now.out; const p = a.createStereoPanner(); p.pan.value = v; p.connect(this.now.out); return p; }
  _make(key, t) {
    const a = this.a, P = PLACE[key], out = a.createGain(), src = []; out.gain.setValueAtTime(0.0001, t); out.gain.linearRampToValueAtTime(P.gain, t + 1.6); out.connect(this.out);
    for (const b of P.beds) src.push(...bed(a, out, b)); for (const h of P.hums || []) src.push(...hum(a, out, h));
    return { key, out, src, cues: P.cues, next: P.cues.map(([, lo, hi]) => t + rnd(lo * 0.4, hi * 0.6)) };
  }
  _drop(sec, t) { const n = this.now, g = n.out.gain; g.cancelScheduledValues(t); g.setValueAtTime(Math.max(0.0001, g.value), t); g.linearRampToValueAtTime(0.0001, t + sec); for (const s of n.src) { try { s.stop(t + sec + 0.05); } catch {} } setTimeout(() => n.out.disconnect(), sec * 1000 + 400); }
}
