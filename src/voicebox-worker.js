// 휴대폰이 그 자리에서 목소리를 만드는 일꾼. voicebox.js가 부린다. 받아 둔 파일(voicestore.js)만으로 만들고, 말과 소리는 이 기기 밖으로 나가지 않는다
//   받는 말  { k: 'open' } · { k: 'say', id, runs: [[언어, 글] …], hot: 급한지, steps } · { k: 'hot', id } · { k: 'drop', ids }
//   하는 말  { k: 'open', ms } · { k: 'made', id, pcm: 48kHz 소리, ms: 걸린 시간 } · { k: 'fail', id, why }
//   계산 차례와 소리 다듬기는 미리 만들어 둔 목소리(voice/)를 만들 때와 같다 → 섞여도 한 사람이 읽는 것처럼 들린다
// 주의: 맨 바깥에서 await를 쓰지 않는다(사파리는 그동안 온 첫 말을 잃어버린다)
import { load } from './voicestore.js';

// 사파리는 메모리를 4GB까지 늘릴 수 있게 잡아 달라고 하면 거절할 때가 있다 → 1GB까지만
const WM = WebAssembly.Memory, TOP = 16384; WebAssembly.Memory = function Memory(o) { return new WM({ ...o, maximum: Math.min(o.maximum || TOP, TOP) }); }; WebAssembly.Memory.prototype = WM.prototype;
const VOICE = 1, SPEED = { ko: 0.84, en: 0.86 }, SR = 44100, HOP = 3072, DIM = 144, OPT = { executionProviders: ['wasm'], graphOptimizationLevel: 'all', enableMemPattern: false, logSeverityLevel: 3 };
let ort = null, net = null, opening = null; const T = (type, data, dims) => new ort.Tensor(type, data, dims), first = (r) => Object.values(r)[0];

const open = () => opening || (opening = wake().catch((e) => { opening = null; throw e; }));
async function wake() {
  ort = await import('./vendor/ort.js'); const e = ort.env.wasm; e.numThreads = 1; e.proxy = false; e.wasmPaths = { mjs: new URL('./vendor/ort-wasm.js', import.meta.url).href }; e.wasmBinary = (await load('ort.wasm')).buffer;
  const s = {}; for (const [k, f] of [['dp', 'duration_predictor'], ['te', 'text_encoder'], ['ve', 'vector_estimator'], ['vo', 'vocoder']]) s[k] = await ort.InferenceSession.create(await load(`${f}.onnx`), OPT); e.wasmBinary = undefined;
  const f = new Float32Array((await load('voice.bin')).buffer, 48); s.ttl = f.slice(VOICE * 12800, VOICE * 12800 + 12800); s.sdp = f.slice(128000 + VOICE * 128, 128000 + VOICE * 128 + 128); s.ix = new Int32Array((await load('unicode_indexer.bin')).buffer); net = s;
}
// ---- 한 토막(한 언어) ----------------------------------------------------------
const letters = (t) => t.replace(/[^가-힣A-Za-z]/g, '').length;
const dice = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
async function piece(lang, text, steps, j) {
  let t = text.normalize('NFKD').replace(/[‑–—]/g, '-').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[_[\]|/#]/g, ' ').replace(/ ([,.!?;:'])/g, '$1').replace(/\s+/g, ' ').trim(); if (!/[.!?;:,'")\]}]$/.test(t)) t += '.'; t = `<${lang}>${t}</${lang}>`;
  const n = t.length, k = letters(text), ids = new BigInt64Array(n); let seed = 7; for (let i = 0; i < n; i++) { const c = t.charCodeAt(i); ids[i] = BigInt(net.ix[c]); seed = (Math.imul(seed, 31) + c) | 0; } const text_ids = T('int64', ids, [1, n]), text_mask = T('float32', new Float32Array(n).fill(1), [1, 1, n]), style_ttl = T('float32', net.ttl, [1, 50, 256]);
  const long = first(await net.dp.run({ text_ids, style_dp: T('float32', net.sdp, [1, 8, 16]), text_mask })).data[0] / (SPEED[lang] * (k <= 3 ? 0.9 : k <= 6 ? 0.95 : 1)), text_emb = first(await net.te.run({ text_ids, style_ttl, text_mask })); await rest(j);
  const size = Math.floor(long * SR), L = Math.max(1, Math.ceil(size / HOP)), r = dice(seed), x0 = new Float32Array(DIM * L); for (let i = 0; i < x0.length; i += 2) { const a = Math.sqrt(-2 * Math.log(1 - r())), b = 2 * Math.PI * r(); x0[i] = a * Math.cos(b); if (i + 1 < x0.length) x0[i + 1] = a * Math.sin(b); }
  let x = T('float32', x0, [1, DIM, L]); const latent_mask = T('float32', new Float32Array(L).fill(1), [1, 1, L]), total_step = T('float32', new Float32Array([steps]), [1]);
  for (let i = 0; i < steps; i++) { x = first(await net.ve.run({ noisy_latent: x, text_emb, style_ttl, text_mask, latent_mask, current_step: T('float32', new Float32Array([i]), [1]), total_step })); await rest(j); }
  return level(trim(first(await net.vo.run({ latent: x })).data.slice(0, size)));
}
// 앞뒤의 조용한 곳을 잘라 낸다
const rms = (w, h) => { const n = Math.floor(w.length / h), r = new Float32Array(n); for (let i = 0; i < n; i++) { let s = 0; for (let k = i * h; k < (i + 1) * h; k++) s += w[k] * w[k]; r[i] = Math.sqrt(s / h); } return r; };
function trim(w) {
  const h = 441, r = rms(w, h), n = r.length; if (n < 3) return w; let top = 1e-4; for (const v of r) if (v > top) top = v; const th = Math.max(0.0042, top * 0.03); let a = 0, b = n - 1; while (a < n && r[a] <= th) a++; if (a === n) return w; while (r[b] <= th) b--;
  const o = w.slice(Math.max(0, a - 3) * h, Math.min(n, b + 9) * h), f = 529, g = 2205; for (let i = 0; i < f && i < o.length; i++) o[i] *= i / f; for (let i = 0; i < g && i < o.length; i++) o[o.length - 1 - i] *= i / g; return o;
}
// 크기를 고르게. 튀어나온 곳만 부드럽게 누른다
function level(w) {
  let r = rms(w, 2205), top = 0, s = 0, n = 0; if (!r.length) r = rms(w, w.length || 1); for (const v of r) if (v > top) top = v; for (const v of r) if (v > top * 0.18) { s += v * v; n++; } const g = 0.115 / Math.max(1e-4, Math.sqrt(s / Math.max(1, n))); let p = 0; for (let i = 0; i < w.length; i++) { w[i] *= g; const a = Math.abs(w[i]); if (a > p) p = a; }
  if (p > 0.93) for (let i = 0; i < w.length; i++) { const a = Math.abs(w[i]); if (a > 0.7) w[i] = Math.sign(w[i]) * (0.7 + 0.23 * Math.tanh((a - 0.7) / 0.23)); } return w;
}
// 44.1kHz → 48kHz
const TAPS = 32, UP = 160, DOWN = 147; let bank = null;
function to48(w) {
  if (!bank) { bank = new Float32Array(UP * TAPS); const i0 = (v) => { let s = 1, t = 1; for (let k = 1; k < 25; k++) { t *= (v / (2 * k)) ** 2; s += t; } return s; }, top = i0(7); for (let p = 0; p < UP; p++) { let s = 0; for (let k = 0; k < TAPS; k++) { const d = k - TAPS / 2 + 1 - p / UP, y = d / (TAPS / 2), v = Math.abs(y) >= 1 ? 0 : ((d === 0 ? 0.94 : Math.sin(Math.PI * 0.94 * d) / (Math.PI * d)) * i0(7 * Math.sqrt(1 - y * y))) / top; bank[p * TAPS + k] = v; s += v; } for (let k = 0; k < TAPS; k++) bank[p * TAPS + k] /= s; } }
  const out = new Float32Array(Math.floor((w.length * UP) / DOWN)); for (let i = 0; i < out.length; i++) { const q = i * DOWN, at = Math.floor(q / UP) - TAPS / 2 + 1, b = (q % UP) * TAPS; let s = 0; for (let k = 0; k < TAPS; k++) { const v = w[at + k]; if (v !== undefined) s += v * bank[b + k]; } out[i] = s; } return out;
}
// ---- 차례 --------------------------------------------------------------------
const jobs = []; let busy = false; const GONE = new Error('그만둔 말');
// 계산 사이사이에 숨을 돌린다: 새로 온 말(그만하기, 급한 일)을 듣고, 급한 일이 있으면 먼저 한다
async function rest(j) { await new Promise((ok) => setTimeout(ok)); if (j.off) throw GONE; while (!j.hot) { const k = jobs.findIndex((x) => x.hot && !x.off); if (k < 0) break; const t = performance.now(); await one(jobs.splice(k, 1)[0]); j.lost += performance.now() - t; if (j.off) throw GONE; } }
async function one(j) {
  j.lost = 0; const t0 = performance.now();
  try {
    if (j.off) throw GONE; await open(); const out = []; let n = 0; for (let i = 0; i < j.runs.length; i++) { const [l, t] = j.runs[i]; if (i) { const gap = new Float32Array(Math.round(SR * (/,$/.test(j.runs[i - 1][1]) ? 0.16 : 0.05))); out.push(gap); n += gap.length; } const w = await piece(l, t, j.steps, j); out.push(w); n += w.length; }
    const all = new Float32Array(n); let at = 0; for (const w of out) { all.set(w, at); at += w.length; } const pcm = to48(all); if (j.off) throw GONE; postMessage({ k: 'made', id: j.id, pcm, ms: performance.now() - t0 - j.lost }, [pcm.buffer]);
  } catch (e) { postMessage({ k: 'fail', id: j.id, why: e === GONE ? 'gone' : String((e && e.message) || e).slice(0, 300) }); }
}
async function work() { if (busy) return; busy = true; while (jobs.length) { let k = jobs.findIndex((x) => x.hot); if (k < 0) k = 0; await one(jobs.splice(k, 1)[0]); } busy = false; }
let now = []; onmessage = (e) => {
  const m = e.data; if (m.k === 'open') { const t = performance.now(); open().then(() => postMessage({ k: 'open', ms: performance.now() - t }), (x) => postMessage({ k: 'fail', id: 0, why: String((x && x.message) || x).slice(0, 300) })); return; }
  now = now.filter((j) => !j.off); if (m.k === 'say') { const j = { id: m.id, runs: m.runs, hot: !!m.hot, steps: m.steps || 5, off: false, lost: 0 }; now.push(j); if (now.length > 200) now.shift(); jobs.push(j); work(); } else if (m.k === 'hot') { for (const j of now) if (j.id === m.id) j.hot = true; } else if (m.k === 'drop') for (const j of now) if (m.ids.includes(j.id)) j.off = true;
};
