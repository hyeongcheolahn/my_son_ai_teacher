// 휴대폰이 그 자리에서 만드는 사람 같은 목소리: 미리 만들어 두지 못한 말(이름이 든 말, 그때그때 새로 나오는 문제, AI 선생님의 말)도 같은 목소리로 읽는다.
//   부모가 설정에서 파일을 한 번 받아 두었을 때만 쓴다(voicestore.js). 만드는 일은 일꾼(voicebox-worker.js)이 하고, 말과 소리는 휴대폰 밖으로 나가지 않는다.
//   힘에 부치는 휴대폰에서 앱이 꺼지는 일이 없게: ① 시험해 보고 되는 기기에서만 켠다 ② 앱이 뒤로 가면 곧 놓아 준다 ③ 만들다가 앱이 꺼진 일이 두 번 있으면 스스로 끈다
import { useMaker } from './voice.js';
import { aloud, tagOf } from './aloud.js';
import * as store from './voicestore.js';

const BOX = 'voice_box', LIVE = 'voice_live', REST = 20000, KEEP = 48000 * 150, wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
export const HELLO = '안녕! 이제부터 어떤 문제든 이 목소리로 읽어 줄게.';      // 시험 삼아 만들어 보는 말
export const limit = { start: 0.75, keep: 0.6, light: 0.95 };      // 1초에 몇 초어치를 만들어야 쓰는지: 처음 시험할 때, 쓰는 동안, 이보다 느리면 조금 덜 다듬는다(5번 → 4번)
const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* 저장할 수 없는 창 */ } };
// 기기마다의 기록. ok: 받아서 시험까지 마침, on: 쓰는 중, rate: 1초에 몇 초어치를 만드는지, bad: 만들다 앱이 꺼진 횟수, why: 스스로 끈 까닭('slow' 느려서, 'weak' 자꾸 꺼져서)
export const note = () => { try { return { ok: 0, on: 0, rate: 0, bad: 0, why: '', ...JSON.parse(get(BOX)) }; } catch { return { ok: 0, on: 0, rate: 0, bad: 0, why: '' }; } }; const jot = (o) => set(BOX, JSON.stringify({ ...note(), ...o }));
export const can = () => typeof Worker !== 'undefined' && typeof WebAssembly !== 'undefined' && typeof indexedDB !== 'undefined' && !!(globalThis.crypto && crypto.subtle) && typeof BigInt64Array !== 'undefined' && typeof ReadableStream !== 'undefined';

// ---- 일꾼 부리기 ---------------------------------------------------------------
let man = null, up = null, awake = false, rate = 0, trouble = 0, count = 0, beat = 0, nap = 0, away = false, sum = 0; const jobs = new Map(), made = new Map();      // jobs: 만드는 중(번호 → 일), made: 만든 소리(이름표 → 일)
// 살아 있다는 표시를 3초마다 새로 적는다. 다음에 열었을 때 표시가 남아 있고 더는 바뀌지 않으면, 만들다가 앱이 꺼진 것이다
const pulse = (on) => { clearInterval(beat); beat = 0; if (!on) { set(LIVE, null); return; } const t = () => set(LIVE, String(Date.now())); t(); beat = setInterval(t, 3000); };
async function fell() { const a = get(LIVE); if (!a) return false; if (Date.now() - +a < 7000) { await wait(7000); if (get(LIVE) !== a) return false; } set(LIVE, null); const n = note().bad + 1; jot(n > 1 ? { bad: n, on: 0, why: 'weak' } : { bad: n }); return true; }
const lose = (j, why) => { jobs.delete(j.n); if (made.get(j.tag) === j) made.delete(j.tag); if (j.pcm) sum -= j.pcm.length; j.no(new Error(why)); };
export function stop() { clearTimeout(nap); pulse(false); const m = man; man = null; up = null; awake = false; if (m) m.terminate(); for (const j of [...jobs.values()]) lose(j, '멈춤'); }
/** 일꾼을 깨운다(4초쯤 걸린다). 시험(force)이 아니면 켜 두었을 때만 */
export function start(force = false) {
  if (up) return up; if (!can() || (!force && !(note().ok && note().on))) return Promise.reject(new Error('쓰지 않음'));
  const mine = up = (force ? Promise.resolve() : fell().then(() => { if (!note().on) throw new Error('쓰지 않음'); })).then(() => new Promise((ok, no) => {
    if (up !== mine) { no(new Error('멈춤')); return; } const m = man = new Worker(new URL('./voicebox-worker.js', import.meta.url), { type: 'module' }), late = setTimeout(() => no(new Error('깨우는 데 너무 오래 걸려요')), 90000); pulse(!document.hidden); rate = note().rate || 0;
    m.onerror = (e) => { clearTimeout(late); no(new Error(e.message || '일꾼을 부르지 못했어요')); if (man === m && awake) stop(); }; m.onmessage = (e) => {
      const d = e.data, j = jobs.get(d.id); if (d.k === 'open') { clearTimeout(late); awake = true; ok(); return; } if (d.k === 'fail' && !d.id) { clearTimeout(late); no(new Error(d.why)); return; } if (!j) return; if (d.k === 'fail') { lose(j, d.why); if (d.why !== 'gone' && ++trouble > 3) stop(); return; }
      trouble = 0; jobs.delete(d.id); const r = d.pcm.length / 48 / Math.max(1, d.ms); if (d.pcm.length > 48000) { rate = rate ? rate * 0.7 + r * 0.3 : r; if (Math.abs(rate - note().rate) > 0.15) jot({ rate: +rate.toFixed(2) }); } j.pcm = d.pcm; sum += d.pcm.length; for (const [t, x] of made) { if (sum <= KEEP) break; if (x.pcm && x !== j) { made.delete(t); sum -= x.pcm.length; } } j.ok(d.pcm);
    }; m.postMessage({ k: 'open' });
  })).catch((e) => { if (up === mine) stop(); throw e; }); mine.catch(() => {}); return mine;
}
// → 48kHz 소리. hot: 지금 들려줄 말(먼저 만든다)
function make(runs, hot = false) {
  const tag = tagOf(runs), old = made.get(tag); if (old) { made.delete(tag); made.set(tag, old); old.old = false; if (hot && !old.hot) { old.hot = true; if (man && !old.pcm) man.postMessage({ k: 'hot', id: old.n }); } return old.p; } if (!man) return Promise.reject(new Error('쉬는 중'));
  const j = { n: ++count, tag, hot, old: false, pcm: null }; j.p = new Promise((ok, no) => { j.ok = ok; j.no = no; }); j.p.catch(() => {}); jobs.set(j.n, j); made.set(tag, j); man.postMessage({ k: 'say', id: j.n, runs, hot, steps: rate && rate < limit.light ? 4 : 5 }); return j.p;
}
const cut = (l) => { if (l.length && man) man.postMessage({ k: 'drop', ids: l.map((j) => j.n) }); for (const j of l) lose(j, 'gone'); };
const maker = {
  ready: () => awake && !away && (!rate || rate >= limit.keep), got: (runs) => { const j = made.get(tagOf(runs)); return !!(j && j.pcm); }, make: (runs) => make(runs, true),
  // 하던 말을 그만둔다. 곧바로 같은 말을 다시 청하면(🔊를 또 누르면) 만들던 것을 이어 쓴다
  drop() { const l = [...jobs.values()].filter((j) => j.hot); for (const j of l) j.old = true; if (l.length) setTimeout(() => cut(l.filter((j) => j.old && jobs.has(j.n))), 60); },
  // 곧 할 말을 미리 만들어 둔다. 앞서 부탁한 미리 만들기 가운데 이제 쓸모없는 것은 그만둔다
  warm(list) { if (!awake || away) return; const keep = new Set(list.map(tagOf)); cut([...jobs.values()].filter((j) => !j.hot && !keep.has(j.tag))); for (const r of list) make(r, false).catch(() => {}); },
  rest: () => stop(),
};
// 앱이 뒤로 가면 곧 놓아 주고(메모리를 많이 쓴다), 돌아오면 다시 깨운다
function shown() { clearTimeout(nap); if (document.hidden) { pulse(false); if (man) nap = setTimeout(() => { away = true; stop(); }, REST); } else if (man) pulse(true); else if (away) { away = false; start().catch(() => {}); } }
if (typeof document !== 'undefined') { document.addEventListener('visibilitychange', shown); window.addEventListener('pagehide', () => { pulse(false); }); window.addEventListener('pageshow', (e) => { if (e.persisted && man) pulse(true); }); }
/** 앱을 켤 때 한 번: 받아 둔 목소리가 있으면 깨워서 voice.js에 이어 준다 */
export function join() { useMaker(maker); if (!note().ok || !note().on) return Promise.resolve(false); return start().then(() => { if (note().bad) setTimeout(() => { if (man) jot({ bad: 0 }); }, 15 * 60000); return true; }, () => false); }

// ---- 설정 화면에서 --------------------------------------------------------------
export const BYTES = store.BYTES; export const held = () => store.held().catch(() => 0);
/** 받아서, 깨우고, 한마디 만들어 본다. on(단계 'get' | 'test', 0~1) → { rate, pcm }. 다시 부르면 이어서 받는다 */
export async function setUp(signal, on = () => {}) {
  let lock = null; try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); if (navigator.wakeLock) lock = await navigator.wakeLock.request('screen').catch(() => null); } catch { /* 없는 기기 */ }
  try { await store.gather(signal, (n, all) => on('get', n / all)); } finally { if (lock) lock.release().catch(() => {}); }
  if (signal && signal.aborted) throw new DOMException('멈춤', 'AbortError'); on('test', 1); stop(); away = false; useMaker(maker); jot({ ok: 0, on: 0, why: '' }); await start(true); await make([['ko', '준비 다 됐어요!']], true); rate = 0; let pcm = null; for (const r of aloud(HELLO)) pcm = await make(r, true); const good = rate >= limit.start; jot({ ok: 1, on: good ? 1 : 0, why: good ? '' : 'slow', rate: +rate.toFixed(2), bad: 0 }); if (!good) setTimeout(() => { if (!note().on) stop(); }, 4000); return { rate, pcm, good };
}
export async function turn(on) { jot({ on: on ? 1 : 0, why: '', ...(on ? { bad: 0 } : {}) }); if (on) { away = false; useMaker(maker); await start(); } else stop(); }
export async function remove() { stop(); set(BOX, null); made.clear(); sum = 0; await store.clear(); }
export const looks = () => ({ awake, rate, jobs: jobs.size, made: made.size, away });      // 시험용
