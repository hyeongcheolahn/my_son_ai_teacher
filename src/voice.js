// 읽어 주는 목소리: 앱이 하는 모든 말은 여기를 거친다.
//   say(글, 언어, 이름 뺀 글)  글은 speakable(teach.js)을 거친 것. 문장마다 미리 만들어 둔 사람 같은 목소리(voice/)를 찾아 이어 들려준다.
//   없는 문장이 끼어 있으면 ① 휴대폰이 그 자리에서 만드는 같은 목소리(voicebox.js, 부모가 받아 두었을 때) ② 이름을 뺀 글로 다시 찾기 ③ NAS의 목소리 ④ 휴대폰 기본 목소리 차례로 읽는다.
//   한 번에 하는 말에 서로 다른 목소리를 섞지 않는다. 미리 만들어 둔 목소리는 AI가 만든 것이다(voice/README.md)
import { aloud, tagOf } from './aloud.js';
import { voiceLine, playUrl, stopUrl } from './audio.js';
import { canPhone, phoneSay, phoneHush } from './tts.js';
import * as storage from './storage.js';

const HOME = new URL('../', import.meta.url).href, BOOK = 'voice/i-728d2bea.bin', KEEP = 40, FIRST = 2600, NEXT = 6000, wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const within = (p, ms) => Promise.race([Promise.resolve(p).catch(() => null), wait(ms).then(() => null)]);
const get = (path) => fetch(HOME + path, { cache: 'force-cache' }).then((r) => { if (!r.ok) throw new Error(`${path} ${r.status}`); return r.arrayBuffer(); });      // 이름에 내용이 들어 있어 한 번 받은 것은 다시 묻지 않는다

// 부모가 고른 목소리: 사람 같은 목소리(보통) / 휴대폰 기본 목소리. 기기마다 따로 정한다
export const kind = () => { try { return localStorage.getItem('voice_kind') === 'phone' ? 'phone' : 'human'; } catch { return 'human'; } };
export const setKind = (v) => { hush(); try { localStorage.setItem('voice_kind', v === 'phone' ? 'phone' : 'human'); } catch { /* 저장할 수 없는 창 */ } if (v === 'phone') { if (maker) maker.rest(); } else { boxed = false; open(); } };
const human = () => kind() === 'human' && typeof window !== 'undefined' && typeof WebAssembly !== 'undefined' && !!(window.AudioContext || window.webkitAudioContext);
export const canSpeak = () => canPhone() || human();

// ---- 목록: 어떤 문장이 어느 묶음에 있는지 ---------------------------------------
let book = null, opening = null, rest = 0, boxed = false;
export function read(buf) {
  const v = new DataView(buf), n = v.getUint16(4, true), m = v.getUint32(6, true); if (v.getUint32(0) !== 0x5056310a || buf.byteLength !== 10 + (n + m) * 7) throw new Error('목소리 목록이 이상해요');
  const packs = [], at = new Map(), pk = new Uint16Array(m), of = new Uint32Array(m), ln = new Uint16Array(m); let c = 10 + n * 7, k = 0;
  for (let i = 0, p = 10; i < n; i++, p += 7) { let name = ''; for (let j = 0; j < 5; j++) name += v.getUint8(p + j).toString(16).padStart(2, '0'); packs.push(name); let o = 0; for (let j = v.getUint16(p + 5, true); j > 0; j--, k++, c += 7) { at.set(v.getUint32(c, true) + v.getUint8(c + 4) * 4294967296, k); pk[k] = i; of[k] = o; o += ln[k] = v.getUint16(c + 5, true); } }
  return { packs, at, pk, of, ln };
}
export function open() {
  if (human() && !boxed) { boxed = true; try { if (/"on":1/.test(localStorage.getItem('voice_box') || '')) import('./voicebox.js').then((m) => m.join()).catch(() => {}); } catch { /* 저장할 수 없는 창 */ } }      // 부모가 받아 둔 목소리가 있으면 깨운다
  if (book || !human() || Date.now() < rest) return Promise.resolve(book);
  return opening || (opening = get(BOOK).then((b) => { book = read(b); }).catch(() => { rest = Date.now() + 20000; }).then(() => { opening = null; return book; }));
}
const find = (runs) => { const k = book ? book.at.get(parseInt(tagOf(runs), 36) % 1099511627776) : undefined; return k === undefined ? -1 : k; };
const packs = new Map();      // 최근에 쓴 묶음들
function pack(i) {
  let p = packs.get(i); if (p) packs.delete(i); else { p = get(`voice/p/${book.packs[i]}.bin`).then((b) => new Uint8Array(b)); p.catch(() => packs.delete(i)); } packs.set(i, p); if (packs.size > KEEP) packs.delete(packs.keys().next().value); return p;
}
// ---- 풀기: 눌러 담은 소리(Opus) → 48kHz 소리 -------------------------------------
let tool = null, line = Promise.resolve();
const opener = () => tool || (tool = import('./vendor/opus-decoder.min.js').then(async () => { const d = new globalThis['opus-decoder'].OpusDecoder({ channels: 1, streamCount: 1, coupledStreamCount: 0, channelMappingTable: [0], preSkip: 312, sampleRate: 48000 }); await d.ready; return d; }).catch((e) => { tool = null; throw e; }));
function unpack(b) {
  const one = line.then(async () => { const d = await opener(), f = []; for (let i = 0; i < b.length;) { let n = b[i++]; if (n === 255) n += b[i++]; f.push(b.subarray(i, i + n)); i += n; } await d.reset(); const x = d.decodeFrames(f); if (x.errors.length || !x.samplesDecoded) throw new Error('목소리를 풀지 못했어요'); return Float32Array.from(x.channelData[0]); }); line = one.catch(() => {}); return one;
}
const clip = (k) => pack(book.pk[k]).then((b) => unpack(b.subarray(book.of[k], book.of[k] + book.ln[k])));

// ---- 말하기 ------------------------------------------------------------------
let turn = 0, live = null, maker = null;      // maker: 휴대폰이 만드는 목소리(voicebox.js). ready() 지금 만들 수 있나, got(토막들) 만들어 둔 것이 있나, make(토막들) → 소리, warm(목록) 미리 만들기, drop() 하던 것 그만, rest() 놓아주기
export const useMaker = (m) => { maker = m; };
export function hush() { turn++; if (live) { live.stop(); live = null; } if (maker) maker.drop(); stopUrl(); phoneHush(); }
const flat = (list) => list.map((r) => r.map((x) => x[1]).join('').replace(/,,/g, ',')).join(' '), pause = (r) => { const t = r[r.length - 1][1]; return /십,$/.test(t) ? 0.42 : /,$/.test(t) ? 0.14 : 0.3; };      // 십 뒤에서는 더 쉰다: “십, 구”가 십구로 들리지 않게
// 문장마다 소리를 가져오는 방법. 하나라도 없으면 null
function ways(list) { const w = list.map((r) => { const k = find(r); return k >= 0 ? () => clip(k) : maker && (maker.got(r) || maker.ready()) ? () => maker.make(r) : null; }); return w.length && w.every(Boolean) ? w : null; }
// → 'no': 한마디도 못 했다
async function tell(list, w, lang, my) {
  const jobs = w.map((f) => { const p = f(); p.catch(() => {}); return p; }); let out = null;
  for (let i = 0; i < jobs.length; i++) {
    const pcm = await within(jobs[i], out ? NEXT : FIRST + (maker ? 3500 : 0)); if (my !== turn) return 'over';
    if (pcm && !out) { out = await voiceLine(); if (my !== turn) { if (out) out.stop(); return 'over'; } live = out; }
    if (!pcm || !out) { if (!out) return 'no'; out.close(() => { if (my === turn) phoneSay(flat(list.slice(i)), lang); }); return 'part'; }      // 읽던 가운데 끊기면 남은 말은 기본 목소리로
    out.push(pcm, pause(list[i]));
  }
  out.close(() => { if (live === out) live = null; }); return 'ok';
}
export let last = '';      // 마지막 말을 어느 목소리로 했는지(시험·설정 화면용): clip, alt, nas, phone
export async function say(text, lang = 'ko-KR', alt = '') {
  hush(); const my = turn, list = aloud(String(text || ''), lang); if (!list.length) return last;
  if (globalThis.__said) globalThis.__said(String(text), lang, String(alt || ''));      // 시험용: 앱이 한 말을 모은다
  if (human()) {
    if (!book) await within(open(), 1500); if (my !== turn) return last;
    for (const [l, name] of [[list, 'clip'], [alt ? aloud(String(alt), lang) : null, 'alt']]) { const w = l && ways(l); if (!w) continue; last = name; if (await tell(l, w, lang, my) !== 'no') return last; if (my !== turn) return last; break; }
  }
  const t = flat(list); if (!/^en/.test(lang) && storage.syncOn() && storage.caps().tts !== false) { const url = await storage.ttsAudioUrl(t).catch(() => null); if (my !== turn) return last; if (url) { last = 'nas'; playUrl(url); return last; } }
  last = 'phone'; phoneSay(t, lang); return last;
}
// 곧 읽을 말의 소리를 미리 받아 둔다. 휴대폰이 만드는 목소리를 쓰면, 만들어 두지 않은 말은 지금부터 만들어 둔다(make: 틀림없이 읽을 말일 때만). list: [글 또는 [글, 언어] …]
export async function warm(list, make = true) {
  if (!human() || !(await open())) return; const todo = []; for (const x of list) { const [t, lang] = Array.isArray(x) ? x : [x, 'ko-KR']; for (const r of t ? aloud(String(t), lang) : []) { const k = find(r); if (k >= 0) pack(book.pk[k]).catch(() => {}); else todo.push(r); } }
  if (maker && make) maker.warm(todo);
}
// 이 말을 사람 같은 목소리로 읽을 수 있는지(시험·설정 화면용)
export const has = (text, lang = 'ko-KR') => { const l = aloud(String(text), lang); return !!book && l.length > 0 && l.every((r) => find(r) >= 0); };
