// 휴대폰이 목소리를 만들 때 쓰는 파일들(약 160MB)을 받아 이 기기에만 보관한다(IndexedDB). voicebox.js와 일꾼(voicebox-worker.js)이 함께 쓴다.
//   조각마다 받아서 지문(sha256)이 맞는 것만 넣는다 → 가운데 끊겨도 받은 데부터 이어서 받는다
import { FILES, SOURCES } from './data/voiceparts.js';

export const PARTS = Object.values(FILES).flat(), BYTES = PARTS.reduce((n, p) => n + p[1], 0);
const key = (p) => `${p[0]}#${p[2].slice(0, 12)}`, wait = (ms) => new Promise((ok) => setTimeout(ok, ms)); let db = null;
const open = () => db || (db = new Promise((ok, no) => {
  const r = indexedDB.open('poke-voice', 1); r.onupgradeneeded = () => r.result.createObjectStore('parts'); r.onerror = () => no(r.error);
  r.onsuccess = () => { const d = r.result; d.onclose = () => { db = null; }; d.onversionchange = () => { d.close(); db = null; }; ok(d); };      // 다른 쪽에서 지우려 하면 놓아 준다
}).catch((e) => { db = null; throw e; }));
const ask = (mode, fn) => open().then((d) => new Promise((ok, no) => { const t = d.transaction('parts', mode), q = fn(t.objectStore('parts')); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error || new Error('이 기기에 보관하지 못했어요')); }));

// 지금 가지고 있는 조각들의 크기(바이트). 다 있으면 BYTES와 같다
const names = async () => new Set(await ask('readonly', (s) => s.getAllKeys()));
export async function held() { const h = await names(); return PARTS.reduce((n, p) => n + (h.has(key(p)) ? p[1] : 0), 0); }
export async function clear() { const d = await db; if (d) d.close(); db = null; await new Promise((ok, no) => { const r = indexedDB.deleteDatabase('poke-voice'); r.onsuccess = ok; r.onerror = () => no(r.error); r.onblocked = () => setTimeout(ok, 1500); }); }
// 파일 하나를 통째로(일꾼이 쓴다)
export async function load(name) {
  const l = FILES[name], out = new Uint8Array(l.reduce((n, p) => n + p[1], 0)); let at = 0; for (const p of l) { const v = await ask('readonly', (s) => s.get(key(p))); if (!v || v.byteLength !== p[1]) throw new Error('빠진 조각이 있어요'); out.set(new Uint8Array(v), at); at += p[1]; } return out;
}

// ---- 받기 --------------------------------------------------------------------
const A = new Uint8Array(256); [...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'].forEach((c, i) => { A[c.charCodeAt(0)] = i; });
// export default "글자로 바꿔 담은 파일" → 파일. 맞게 풀었는지는 지문으로 확인한다
function decode(b, n) { const out = new Uint8Array(n); for (let i = b.indexOf(34) + 1, o = 0; o < n; i += 4) { const x = (A[b[i]] << 18) | (A[b[i + 1]] << 12) | (A[b[i + 2]] << 6) | A[b[i + 3]]; out[o++] = x >> 16; if (o < n) out[o++] = x >> 8; if (o < n) out[o++] = x; } return out; }
const print = async (v) => { const h = new Uint8Array(await crypto.subtle.digest('SHA-256', v)); let s = ''; for (const c of h) s += String.fromCharCode(c); return btoa(s); };
async function pull(url, p, signal, on) {
  const stop = new AbortController(), quit = () => stop.abort(), js = /\.js$/.test(p[0]), size = js ? Math.ceil(p[1] / 3) * 4 + 18 : p[1]; let t = 0; const alive = () => { clearTimeout(t); t = setTimeout(quit, 30000); }; signal.addEventListener('abort', quit); alive();      // 30초 동안 아무것도 오지 않으면 다시 건다
  try {
    const r = await fetch(url, { signal: stop.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' }); if (!r.ok) throw new Error(`받지 못했어요 (${r.status})`); let raw;
    if (r.body && r.body.getReader) { raw = new Uint8Array(size + 64); const rd = r.body.getReader(); let n = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; alive(); if (n + value.length > raw.length) throw new Error('받은 조각이 너무 커요'); raw.set(value, n); n += value.length; on(Math.min(1, n / size)); } raw = raw.subarray(0, n); } else raw = new Uint8Array(await r.arrayBuffer());
    const v = js ? decode(raw, p[1]) : raw.slice(); if (v.length !== p[1] || (await print(v)) !== p[2]) throw new Error('받은 조각이 원래와 달라요'); return v;
  } finally { clearTimeout(t); signal.removeEventListener('abort', quit); }
}
/** 빠진 조각을 모두 받는다. signal로 멈출 수 있고, 다시 부르면 이어서 받는다. on(받은 바이트, 모두) */
export async function gather(signal, on = () => {}) {
  const h = await names(), left = PARTS.filter((p) => !h.has(key(p))), live = new Map(), both = new AbortController(), quit = () => both.abort(); let done = BYTES - left.reduce((n, p) => n + p[1], 0); const tell = () => { let n = done; for (const x of live.values()) n += x; on(Math.min(BYTES, Math.round(n)), BYTES); }; tell();
  const odd = [...h].filter((k) => !PARTS.some((p) => key(p) === k)); if (odd.length) await ask('readwrite', (s) => { odd.forEach((k) => s.delete(k)); }); if (signal) { if (signal.aborted) throw new DOMException('멈춤', 'AbortError'); signal.addEventListener('abort', quit); }
  const one = async () => {
    for (let p = left.shift(); p; p = left.shift()) {
      let v = null; for (let k = 0; !v; k++) { try { v = await pull(SOURCES[k % SOURCES.length] + p[0], p, both.signal, (f) => { live.set(p, f * p[1]); tell(); }); } catch (e) { live.delete(p); if (both.signal.aborted || k > 4) throw e; await wait(600 * 2 ** k); } }
      await ask('readwrite', (s) => s.put(v.buffer, key(p))); live.delete(p); done += p[1]; tell();
    }
  };
  try { await Promise.all([one(), one()]); } catch (e) { quit(); throw signal && signal.aborted ? new DOMException('멈춤', 'AbortError') : e; } finally { if (signal) signal.removeEventListener('abort', quit); }
}
