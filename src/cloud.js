// NAS 계정으로 로그인하고, 어느 기기에서 열어도 이어서 하도록 기록을 맞춘다. 서버는 server/server.js, 두 기록을 합치는 계산은 merge.js, 화면은 account.js.
//  - 이 기기의 기록(localStorage)이 먼저다: 저장은 언제나 이 기기에 하고 NAS에는 뒤따라 올린다. NAS가 꺼져 있어도 그대로 놀 수 있고, 다시 연결되면 저절로 올라간다.
//  - 프로필마다 cloud-meta::<id> = { acct 계정, rev 마지막으로 맞춘 서버 번호, u 그때 이 기기의 저장 시각, slot base가 든 자리(0·1), behind 이 기기가 아직 안 가져온 것이 서버에 있음, sent 답을 기다리는 저장 { tag, u, slot, behind } }
//    cloud-base::<id>::<0|1> = 서버와 똑같았을 때의 기록(log는 빼고). 올릴 것이 있는지, 합칠 때 어느 쪽이 무엇을 바꿨는지를 이것과 견주어 안다.
//  - 그 사이 다른 기기에서 놀았으면 서버는 받지 않고 지금 기록을 돌려준다(409) → 합쳐서 다시 올린다. 덮어쓰는 길은 없다.
//  - 노는 중에는 화면의 기록을 바꿔치기하지 않는다. 합친 것은 서버에만 올려 두고(behind), 다음에 열거나 알림을 누르면 합친 기록으로 연다.
import { eq, lean, merge } from './merge.js';
import { familyRoot } from './creatures.js';
import { NEED_PER_LEVEL } from './mastery.js';
import * as storage from './storage.js';

const SOON = 400, LATER = 1500;      // 문제에 답한 뒤 / 새 문제가 나온 뒤 올리기까지(ms). 그 사이에 또 저장하면 한 번에 올린다
const IDLE = 3 * 60e3;               // 이만큼 안 만지다가 누르면 다른 기기에서 놀았는지 먼저 본다
const META = 'cloud-meta::', BASE = 'cloud-base::', GONE = 'cloud_gone', OLD_URL = 'cloud_url', WAIT = 'cloud_wait';
const HOME_NAS = '';                 // 우리 집 NAS 주소를 적어 두면 어느 기기에서도 주소를 묻지 않는다. 이 파일은 누구나 볼 수 있으므로 비워 둔다

const read = (k, d = null) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch { return d; } };
const write = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); return true; } catch { return false; } };
const rest = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- 서버와 말하기 -------------------------------------------------------------
export class Fail extends Error { constructor(code, msg, body) { super(msg || ''); this.code = code; this.body = body || {}; } }      // code 0: 닿지 않음, -1: 예전 서버, -2: 학습 서버가 아니라 다른 프로그램, -3: 이 기기에 저장할 수 없음, -4: 아직 계정이 하나도 없음
async function zip(text) { try { return await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer(); } catch { return null; } }      // 압축을 못 하는 기기는 그대로 보낸다
async function call(method, path, body, { url = storage.syncUrl(), token = storage.syncToken(), wait = 12000, last = false } = {}) {
  let data, type = 'application/json'; if (body !== undefined) { data = JSON.stringify(body); if (data.length > 3000) { const z = await zip(data); if (z) { data = z; type = 'application/gzip'; } } }
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), wait), size = data ? data.byteLength || data.length * 3 : 0;
  try {
    const r = await fetch(url + path, { method, body: data, signal: ctl.signal, cache: 'no-store', headers: { ...(data ? { 'content-type': type } : {}), ...(token ? { 'x-app-token': token } : {}) }, ...(last && size < 60000 ? { keepalive: true } : {}) });      // last: 창이 닫혀도 끝까지 보낸다
    const j = await r.json().catch(() => null); if (r.ok && j && typeof j === 'object') { if (typeof j.asks === 'number' && (j.asks !== now.asks || !now.own)) change({ own: true, asks: j.asks }); return j; } throw new Fail(r.ok ? -2 : r.status, j && j.error, j);      // asks: 관리자에게는 서버가 가입 신청 수를 함께 알려 준다
  } catch (e) { throw e instanceof Fail ? e : new Fail(0); } finally { clearTimeout(timer); }
}
// 사람이 적은 주소를 다듬는다: https:// 붙이기, 뒤의 /나 /api/... 떼기
export function cleanUrl(text) {
  let t = String(text || '').trim().replace(/\s+/g, ''); if (!t) return ''; if (!/^https?:\/\//i.test(t)) t = 'https://' + t.replace(/^\/+/, '');
  try { const u = new URL(t); return (u.origin + u.pathname).replace(/\/api(\/.*)?$/, '').replace(/\/(index\.html)?$/, '').replace(/\/+$/, ''); } catch { return ''; }
}
// 사람이 적은 것(주소 전체, mynas.synology.me, mynas처럼 이름만)으로 학습 서버가 있을 만한 주소들. 학습 서버는 보통 'study.'를 앞에 붙인 주소에 있다
export function places(text) {
  const url = cleanUrl(text); if (!url) return []; const u = new URL(url), h = u.hostname; if (u.port || u.pathname.length > 1 || /^study\./.test(h) || /^[\d.]+$|^\[|^localhost$/.test(h)) return [url];
  const full = h.includes('.') ? h : h + '.synology.me'; return [`https://study.${full}`, `https://${full}`, `https://${full}:8443`];
}
// 그 주소에 무엇이 있는지. n 3: 학습 서버, 2: 로그인을 모르는 예전 학습 서버, 1: 다른 프로그램(가계부 같은), 0: 닿지 않음
async function knock(url) {
  try { const h = await call('GET', '/api/health', undefined, { url, token: '', wait: 8000 }); return { url, h, n: h.v >= 2 ? 3 : h.ok ? 2 : 1 }; } catch (e) { if (e.code) return { url, n: 1 }; }
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 5000); try { await fetch(url + '/', { mode: 'no-cors', cache: 'no-store', credentials: 'omit', signal: ctl.signal }); return { url, n: 1 }; } catch { return { url, n: 0 }; } finally { clearTimeout(t); }      // 내용은 볼 수 없지만, 대답이 오는지는 알 수 있다
}
/** 학습 서버를 찾는다 → { url, h 서버가 알려 준 것 }. 못 찾으면 Fail(0 닿지 않음 / -1 예전 서버 / -2 다른 프로그램)에 url(가장 가까이 간 주소)과 tried(해 본 주소들)를 달아 던진다 */
export function find(text) {
  const l = places(text); return new Promise((ok, no) => { let left = l.length, best = { n: -1, url: l[0] }; if (!left) return no(new Fail(0)); for (const u of l) knock(u).then((r) => { if (r.n === 3) ok(r); if (r.n > best.n) best = r; if (!--left) no(Object.assign(new Fail(best.n === 2 ? -1 : best.n === 1 ? -2 : 0), { url: best.url, tried: l })); }); });
}
export function device() {
  const u = navigator.userAgent || ''; if (/iPad/.test(u) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return '아이패드'; if (/iPhone|iPod/.test(u)) return '아이폰';
  return /Android/.test(u) ? (/Mobile/.test(u) ? '안드로이드 폰' : '안드로이드 태블릿') : /Windows/.test(u) ? '윈도우 컴퓨터' : /Macintosh/.test(u) ? '맥' : '다른 기기';
}

// ---- 지금 상태(화면이 보여 준다) ---------------------------------------------------
const subs = new Set(); let tell = 0;
export const now = { ok: null, code: 0, at: 0, news: false, mixed: false, ready: false, own: false, asks: 0, joined: '', denied: '' };      // ok 마지막 연락이 됐는지, news 다른 기기에서 한 기록이 있다(누르면 연다), mixed 시작하면서 두 기록을 합쳤다, ready 시작할 때 맞추기가 끝났다, own 관리자인지, asks 승인을 기다리는 가입 신청 수, joined 방금 승인된 내 아이디, denied 방금 거절된 내 아이디
export function watchState(fn) { subs.add(fn); return () => subs.delete(fn); }
function change(p) { Object.assign(now, p); clearTimeout(tell); tell = setTimeout(() => subs.forEach((f) => { try { f(now); } catch (e) { console.error(e); } }), 0); }
export const me = () => storage.account();
export const live = () => { const a = me(); return !!a && !a.out && storage.syncOn(); };
export const lastUrl = () => storage.syncUrl() || localStorage.getItem(OLD_URL) || HOME_NAS;

let tries = 0, again = 0;
function good() { tries = 0; clearTimeout(again); change({ ok: true, code: 0, at: Date.now() }); }
// 안 됐다: 로그인이 풀렸으면 다시 로그인할 때까지 멈추고, 아니면 조금씩 띄워 가며 다시 해 본다
function failed(e) {
  if (!(e instanceof Fail)) console.error('기록 맞추기 오류(무시):', e); const code = e instanceof Fail ? e.code : -3; if (code === 401) { const a = me(); if (a) write('cloud_me', { ...a, out: true }); }
  change({ ok: false, code }); clearTimeout(again); if (code !== 401) again = setTimeout(() => { if (!document.hidden) resume(); }, Math.min(60000, 4000 * 2 ** tries++));
}
const resume = () => { if (live()) sync(); };

// ---- 프로필마다: 어디까지 맞췄는지 ---------------------------------------------------
const meta = (pid) => { const m = read(META + pid), a = me(); return m && a && m.acct === a.uid && m.rev >= 0 ? m : { acct: a && a.uid, rev: 0, u: 0, slot: null }; };
const setMeta = (pid, m) => write(META + pid, m);
const baseKey = (pid, slot) => `${BASE}${pid}::${slot}`;
const base = (pid, m) => (m.slot == null ? null : read(baseKey(pid, m.slot)));
// 서버의 rev에는 data가 들어 있다고 적는다
function keep(pid, data, rev, u, behind) { const m = meta(pid), slot = m.slot === 0 ? 1 : 0, ok = write(baseKey(pid, slot), lean(data)); write(baseKey(pid, 1 - slot), null); setMeta(pid, { acct: m.acct, rev, u, slot: ok ? slot : null, ...(behind ? { behind: 1 } : {}) }); }
function forget(pid) { for (const k of [META + pid, baseKey(pid, 0), baseKey(pid, 1)]) write(k, null); }
// 저장마다 붙이는 표: '이 기기의 이름표.무작위'. 서버는 기기마다 마지막 표 하나씩을 기억한다
const rnd = () => Math.random().toString(36).slice(2, 12).padEnd(10, '0');
function ticket() { let d = read('cloud_dev'); if (!d) write('cloud_dev', JSON.stringify(d = rnd())); return d + '.' + rnd() + Date.now().toString(36); }
// 서버의 번호가 내가 아는 것보다 작다 = NAS를 예전 백업으로 되돌렸다. 견줄 기록(base)이 맞지 않으므로 처음 만난 것처럼 합친다(많은 쪽 + 포켓몬은 모두)
const older = (pid, rev) => { if (rev >= meta(pid).rev) return false; forget(pid); return true; };
// 받은 기록 s가 내가 마지막으로 본 것에서 이어진 것이 아니다: 번호는 앞섰는데, 누가 일부러 줄인 것(cut)도 아니면서 푼 문제가 줄었거나 포켓몬이 없어졌다 = 되돌린 NAS에서 다른 기기가 이미 한참 놀았다 → 이때도 처음 만난 것처럼 합친다
function strange(pid, s) {
  if (older(pid, s.rev || 0)) return true; const m = meta(pid), b = base(pid, m); if (!b || !s.data || s.cut > m.rev) return false; const has = new Set((s.data.owned || []).map((o) => o.uid)), less = (k) => (s.data[k] || 0) < (b[k] || 0);
  if (!(!m.behind && (less('totalCorrect') || less('totalWrong'))) && !(b.owned || []).some((o) => !has.has(o.uid) && !(m.behind && o.uid < 1e12))) return false; forget(pid); return true;      // behind이면 b는 서버가 아니라 이 기기의 기록이다: 합칠 때 번호가 바뀌었을 수 있는 예전 포켓몬은 견주지 않는다
}
// 답을 못 받은 저장이 있었으면, 서버가 받은 표 가운데 내 것이 있는지 본다. 있으면 저장된 것이다(다시 더하지 않는다).
// 없으면 아직 오는 중일 수도 있다(느린 인터넷) → 늦게 오더라도 받지 말라고 서버에 일러 두고(no) 한 번 더 확인한다. 그래야 다시 보낸 것과 두 번 더해지지 않는다
async function settle(pid, m, head) {
  if (older(pid, head.rev)) return meta(pid); if (!m.sent) return m; const { sent, ...n } = m, find = (h) => (h.tags || []).find((x) => x[0] === sent.tag), hit = find(head) || find(await call('GET', '/api/my/head' + q(pid) + '&no=' + encodeURIComponent(sent.tag))); if (hit) return took(pid, hit[1], hit[0]); setMeta(pid, n); return n;
}
function took(pid, rev, tag) { const { sent, ...m } = meta(pid); if (!sent || sent.tag !== tag) return meta(pid); const n = { acct: m.acct, rev, u: sent.u, slot: sent.slot, ...(sent.behind ? { behind: 1 } : {}) }; if (m.slot != null && m.slot !== sent.slot) write(baseKey(pid, m.slot), null); setMeta(pid, n); return n; }
const dirty = (pid) => { const m = meta(pid), L = storage.readSave(pid); if (!L || (m.rev && m.u === L.u && !m.sent)) return false; const b = base(pid, m); return !(b && m.rev && !m.sent && eq(lean(L.data), b)); };
export const waiting = (pid = running) => !!pid && live() && dirty(pid);      // 아직 NAS에 못 올린 것이 있는지

// 노는 중에 알릴 만한 차이인지: 푼 문제, 포켓몬, 가방, 단계. 싸우던 배틀이나 고른 과목만 다르면 조용히 둔다(다음에 열 때 맞춰진다)
const gist = (s) => ({ n: [s.totalCorrect || 0, s.totalWrong || 0], own: Object.fromEntries((s.owned || []).map((o) => [o.uid, [o.speciesId, o.lv, o.xp]])), at: Object.fromEntries(Object.entries(s.subjects || {}).map(([k, v]) => [k, v && v.current])), more: [s.items, s.dexCaught, s.stickers, s.achievements, s.graduated] }), big = (a, b) => !eq(gist(a), gist(b));
let skew = 0;                        // 서버 시계 - 이 기기 시계
const mix = (b, L, s) => merge(b, L.data, s.data, { newer: L.u + skew >= s.at ? 'mine' : 'theirs', root: familyRoot, need: (lv) => 3 + lv, full: NEED_PER_LEVEL });
const q = (pid) => '?id=' + encodeURIComponent(pid), get = (pid) => call('GET', '/api/my/save' + q(pid)), headOf = (pid) => call('GET', '/api/my/head' + q(pid));
const card = (pid) => { const p = storage.listProfiles().find((x) => x.id === pid); return p ? { name: p.name, avatar: p.avatar } : {}; };

// 창을 두 개 열어 두었어도 한 번에 한 창만 맞춘다. 이 기능이 없는 브라우저이거나 잠든 창이 붙들고 있으면(5초) 그냥 한다
async function guard(pid, fn) {
  const L = navigator.locks; if (!L || !L.request) return fn(); let ran = false; const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 5000);
  try { return await L.request('cloud::' + pid, { signal: ctl.signal }, () => { ran = true; clearTimeout(t); return fn(); }); } catch (e) { if (ran) throw e; return fn(); } finally { clearTimeout(t); }
}
// 한 프로필의 일(올리기·가져오기·되돌리기)은 한 줄로 선다 → 서로 끼어들지 않는다
const lines = new Map();
function alone(pid, fn) { const p = (lines.get(pid) || Promise.resolve()).catch(() => {}).then(() => guard(pid, fn)); lines.set(pid, p); p.catch(() => {}).then(() => { if (lines.get(pid) === p) lines.delete(pid); }); return p; }

// ---- 올리기 -------------------------------------------------------------------
const jobs = new Map();
// 이 기기의 지금 기록을 올린다. 올리는 동안 또 저장했으면 이어서 한 번 더. 끝나면 true, 안 됐으면 false
export function up(pid, last = false) {
  const j = jobs.get(pid); if (j) { j.more = true; return j.p; } if (!live()) return Promise.resolve(false); const job = {}; jobs.set(pid, job);
  job.p = (async () => {
    let must = false; try { do { job.more = false; must = (await alone(pid, () => put(pid, last))) || must; } while (job.more); good(); } catch (e) { failed(e); return false; } finally { jobs.delete(pid); }
    if (must && pid === running) open().catch(failed); return true;
  })(); return job.p;
}
// 하나를 올린다(alone 안에서만). true면 합치면서 번호를 바꿨거나 처음 맞춘 기록이라, 게임이 옛 기록으로 계속 놀 수 없다 → 바로 새로 연다
async function put(pid, last = false) {
  let s = null;                      // 서버의 지금 기록(합쳐야 할 때만)
  for (let i = 0; i < 6; i++) {
    let m = meta(pid); const L = storage.readSave(pid); if (!L) return false; if (m.sent) m = await settle(pid, m, s || await headOf(pid));
    const b = base(pid, m); if (m.rev && (m.u === L.u || (b && eq(lean(L.data), b)))) { if (m.u !== L.u) setMeta(pid, { ...m, u: L.u }); return false; }      // 올릴 것이 없다
    if (m.behind && !s) s = await get(pid); if (s && !(s.rev > 0 && s.data)) { s = null; forget(pid); m = meta(pid); }      // 서버에서 사라졌다 → 처음처럼 올린다
    const r = s ? mix(m.rev ? b : null, L, s) : null, data = r ? r.data : L.data, behind = !!r && !eq(data, L.data), slot = m.slot === 0 ? 1 : 0, tag = ticket();
    setMeta(pid, { ...m, sent: { tag, u: L.u, slot: write(baseKey(pid, slot), lean(L.data)) ? slot : null, behind } });
    try {
      const a = await call('PUT', '/api/my/save' + q(pid), { base: s ? s.rev : m.rev, tag, data, who: card(pid), ...(s ? { mark: 'merge', mine: L.data } : {}) }, { last }); took(pid, a.rev, tag); if (!behind) return false;
      if (pid !== running) { if (storage.saveAt(pid) === L.u && storage.writeSave(pid, data)) keep(pid, data, a.rev, storage.saveAt(pid)); return false; } if (r.moved || !b) return true; if (big(data, L.data)) change({ news: true }); return false;
    } catch (e) { if (e.code !== 409) throw e; const { sent, ...n } = meta(pid); setMeta(pid, n); s = e.body; strange(pid, s); }      // 그 사이 다른 기기가 저장했다 → 받은 기록과 합쳐서 다시
  }
  throw new Fail(409);
}

// ---- 시작할 때 맞추기 ------------------------------------------------------------
let running = null, syncing = null;
// 프로필 목록과 기록을 맞춘다. 오래 걸리면 먼저 시작하고 나머지는 뒤에서 한다
export const start = (limit = 4000) => Promise.race([sync(), rest(limit)]);
function sync() { return syncing || (syncing = (async () => { try { if (!live()) return; const v = await names(await call('GET', '/api/my')); await Promise.all(v.list.map((p) => one(p.id, v.saves[p.id]))); good(); } catch (e) { failed(e); } finally { syncing = null; change({ ready: true }); } })()); }

const blank = (pid) => { const L = storage.readSave(pid); return !L || (!(L.data.totalCorrect > 0) && (L.data.owned || []).length < 2); };      // 아직 아무것도 안 한 프로필
// 프로필 목록: 이 기기에만 있는 것은 올리고, NAS에만 있는 것은 받고, 다른 기기에서 지운 것은 치운다(이 기기의 저장은 남겨 둔다)
async function names(v) {
  skew = v.now - Date.now(); const acct = v.uid, gone = read(GONE, {}), mine = storage.listProfiles().filter((p) => !p.acct || p.acct === acct), has = new Map(v.list.map((p) => [p.id, p])), out = [], drop = new Set();
  for (const p of mine) {
    const s = has.get(p.id); if (s) { if (p.acct && (p.at || 0) > s.at) out.push(p); continue; }
    if (p.id !== running && (p.acct ? v.gone[p.id] && !dirty(p.id) : v.list.length && blank(p.id))) drop.add(p.id); else out.push({ ...p, at: Date.now() + skew });      // 지운 것이어도 이 기기에 못 올린 기록이 있으면 되살린다. 방금 만든 빈 프로필은 올리지 않는다
  }
  if (out.length || Object.keys(gone).length) { v = await call('PUT', '/api/my/profiles', { list: out, gone }); const left = read(GONE, {}); for (const k of Object.keys(gone)) delete left[k]; write(GONE, Object.keys(left).length ? left : null); }
  const a = me(); if (!a || a.uid !== acct) return { list: [], saves: {} }; if (a.v !== v.v || !!a.own !== !!v.own) write('cloud_me', { ...a, v: v.v, own: !!v.own }); if (!v.own && now.own) change({ own: false, asks: 0 });
  storage.editProfiles((l) => { const old = new Map(l.map((p) => [p.id, p])), ids = new Set(v.list.map((p) => p.id)); return [...v.list.map((p) => ({ ...old.get(p.id), id: p.id, name: p.name, avatar: p.avatar, at: p.at, acct, far: v.saves[p.id] ? 1 : 0 })), ...l.filter((p) => !ids.has(p.id) && !drop.has(p.id))]; });
  for (const id of drop) forget(id); return v;
}
// 프로필 하나: 서버가 더 나아갔으면 가져오고(이 기기에서도 놀았으면 합치고), 이 기기 것이 남았으면 올린다
const one = (pid, head) => alone(pid, async () => {
  if (head && head.rev < meta(pid).rev) head = await headOf(pid);      // 줄을 서는 동안 이 기기가 더 올렸다 → 지금 것을 다시 묻는다
  const has = !!head && head.rev > 0, L = storage.readSave(pid); if (!has) { if (!L) return; if (meta(pid).rev) forget(pid); await put(pid); return; }
  if (pid !== running) { if (L) { const m = await settle(pid, meta(pid), head); if (m.rev === head.rev && !m.behind) { await put(pid); return; } } if (take(pid, await get(pid))) { await put(pid); return; } }
  await put(pid); if (head.rev > meta(pid).rev) change({ news: true });      // 게임이 이미 열려 있다 → 화면의 기록은 그대로 두고 알려 준다
});
// 서버의 기록 s를 이 기기로 가져온다. 이 기기에서도 놀았으면 합친다. 그 사이 게임이 열렸으면 그만두고 false
function take(pid, s) {
  if (pid === running) return false; if (!(s.rev > 0 && s.data)) return true; strange(pid, s); const L = storage.readSave(pid), m = meta(pid), b = m.rev ? base(pid, m) : null, clean = !L || (b && eq(lean(L.data), b)) || eq(L.data, s.data), data = clean ? s.data : mix(b, L, s).data;
  if (L && (data.totalCorrect || 0) < (L.data.totalCorrect || 0)) storage.writeSave(pid + '-bak', L.data);      // 진도가 줄어든다(다른 기기에서 초기화했거나 되돌렸다) → 이 기기의 기록은 복구 도구(recover.html)에서 찾을 수 있게 남긴다
  if (!storage.writeSave(pid, data)) throw new Fail(-3); const same = clean || eq(data, s.data);
  if (same || b) keep(pid, s.data, s.rev, same ? storage.saveAt(pid) : 0); else { forget(pid); setMeta(pid, { acct: m.acct, rev: s.rev, u: 0, slot: null }); }      // 어디서 갈라졌는지 모르는 채 합쳤으면, 올라간 것이 확인될 때까지 base를 정하지 않는다: 그 사이 다른 기기가 먼저 올렸어도 더하지 않고 큰 쪽을 남긴다(같은 기록을 둘이 다시 올리는 것일 수 있다)
  if (!clean) change({ mixed: true }); return true;
}
// 고른 친구로 시작해도 되는지: NAS에만 있고 아직 못 받은 기록이면 받을 때까지 기다린다. 못 받으면 false(빈 기록으로 시작하지 않게)
export async function ready(pid) {
  if (!live()) return true; if (syncing) await Promise.race([syncing, rest(storage.readSave(pid) ? 4000 : 15000)]);
  const p = storage.listProfiles().find((x) => x.id === pid); if (storage.readSave(pid) || !p || !p.far) return true; try { await one(pid, await headOf(pid)); good(); } catch (e) { failed(e); } return !!storage.readSave(pid);
}

// ---- 노는 동안 -----------------------------------------------------------------
let timer = 0, due = 0, busy = () => false, touched = Date.now();
function saved(pid, soon) { if (!live() || pid !== running) return; const t = Date.now() + (soon ? SOON : LATER); if (timer && due <= t) return; clearTimeout(timer); due = t; timer = setTimeout(() => { timer = 0; up(pid); }, t - Date.now()); }
// 이제 게임이 이 프로필을 연다(이때부터 이 기기의 기록을 뒤에서 바꾸지 않는다)
export function play(pid) { running = pid; touched = Date.now(); }
export function setBusy(fn) { busy = fn; }      // 공격이 날아가는 중처럼 지금 새로 열면 안 되는 때
// 바로 올린다(저장하고 나가기, 창이 숨을 때)
export function flush(last = false) { clearTimeout(timer); timer = 0; return running && live() ? up(running, last) : Promise.resolve(false); }
// 다시 보게 됐을 때: 그 사이 다른 기기에서 놀았으면 새 기록으로 연다
let looking = false;
export async function look() {
  if (looking || !running || !live() || !now.ready) return; looking = true;
  try { const pid = running, m = await alone(pid, async () => { const h = await headOf(pid), n = await settle(pid, meta(pid), h); return h.rev && (h.rev !== n.rev || n.behind); }); good(); if (m) await open(); else await up(pid); } catch (e) { failed(e); } finally { looking = false; }
}
// 이 기기 것을 마저 올린 다음, 합친 기록으로 다시 연다
export async function open() {
  const pid = running; if (!pid || !live()) return false; for (let i = 0; i < 40 && busy(); i++) await rest(250);
  return alone(pid, async () => {
    for (let i = 0; i < 4 && running === pid; i++) {
      await put(pid); const s = await get(pid), L = storage.readSave(pid), m = meta(pid), b = base(pid, m); if (!(s.rev > 0 && s.data) || !L) return false; if (strange(pid, s) || (m.u !== L.u && !(b && eq(lean(L.data), b)))) continue;      // 그 사이 또 풀었다
      storage.shut(); running = null; if (storage.writeSave(pid, s.data)) keep(pid, s.data, s.rev, storage.saveAt(pid)); try { sessionStorage.setItem('cloud_open', '1'); } catch { /* */ } location.reload(); return true;
    }
    return false;
  });
}

// ---- 예전 기록으로 되돌리기 ----------------------------------------------------------
export const history = async (pid) => (await call('GET', '/api/my/old' + q(pid))).list || [];
// 한 친구의 기록을 통째로 바꾼다. 바꾸는 것도 새 저장이다: 지금 기록은 서버가 따로 남겨 두므로 다시 돌아올 수 있다
async function swap(pid, make, mark, who) {
  await alone(pid, async () => {
    if (!who) await put(pid); const data = await make(), tag = ticket(); let rev = who ? 0 : meta(pid).rev;
    for (let i = 0; ; i++) { try { rev = (await call('PUT', '/api/my/save' + q(pid), { base: rev, tag, data, mark, who: who || card(pid) })).rev; break; } catch (e) { if (e.code !== 409 || i > 3) throw e; rev = e.body.rev || 0; } }
    if (pid === running) { storage.shut(); running = null; } if (!storage.writeSave(pid, data)) throw new Fail(-3); keep(pid, data, rev, storage.saveAt(pid));
  });
}
// 예전 기록 n으로 되돌린다. who를 주면 지운 친구를 되살리는 것
export async function back(pid, n, who = null) {
  await swap(pid, async () => (await call('GET', `/api/my/save${q(pid)}&old=${encodeURIComponent(n)}`)).data, 'back', who); if (who) { if (syncing) await syncing; await sync(); }
}
// 한 아이의 기록이 두 친구로 나뉘어 있을 때: from을 to에 합치고 from은 지운다(지운 친구도 NAS에 두 달 남는다)
export async function join(from, to) {
  await alone(from, () => put(from)); if (dirty(from)) throw new Fail(0);
  await swap(to, async () => { const F = storage.readSave(from), T = storage.readSave(to); if (!F || !T) throw new Fail(-3); return mix(null, T, { data: F.data, at: 0 }).data; }, 'merge'); if (running === from) { storage.shut(); running = null; } storage.deleteProfile(from); if (syncing) await syncing; await sync();
}
export const removed = async () => Object.entries((await call('GET', '/api/my')).gone || {}).map(([id, g]) => ({ id, ...g })).filter((g) => g.name).sort((a, b) => b.at - a.at);

// ---- 로그인·로그아웃 ---------------------------------------------------------------
/** kind: login 로그인 / signup 회원가입(code가 있으면 바로, 없으면 신청하고 승인 기다리기) / newpw 가입 코드로 비밀번호 새로 정하기. h: find가 알려 준 서버 상태(없으면 물어본다). 신청만 했으면 { wait: true } */
export async function enter(kind, url, { id, pw, code, note, h }) {
  if (!h) h = await call('GET', '/api/health', undefined, { url, token: '', wait: 10000 }); if (!(h.v >= 2)) throw new Fail(h.ok ? -1 : -2); if (h.first && kind !== 'signup') throw new Fail(-4);
  let r; try { r = await call('POST', '/api/' + kind, { id, pw, dev: device(), ...(code ? { code } : {}), ...(note ? { note } : {}) }, { url, token: '', wait: 20000 }); } catch (e) { if (!(e.body && e.body.why === 'ask' && e.body.ask)) throw e; r = e.body; }      // 아직 승인 전인 아이디로 로그인했다 → 이어서 기다린다
  if (r.ask) { if (!write(WAIT, { url, id: r.id, key: r.ask, at: Date.now() })) throw new Fail(-3); write(OLD_URL, url); ended = ''; watchWait(); change({ denied: '' }); return { wait: true, id: r.id }; }
  if (!r.token || !r.uid) throw new Fail(-2); become(url, r, h.v); if (h.first) claim(); return r;
}
// 이제부터 이 계정이다
function become(url, r, v) {
  if (!write('sync_url', url) || !write('sync_token', r.token) || !write('cloud_me', { id: r.id, uid: r.uid, own: !!r.own, v })) throw new Fail(-3); write(OLD_URL, url); write(WAIT, null); watchWait();
  change({ ok: true, code: 0, at: Date.now(), news: false, ready: false, own: !!r.own, asks: 0, denied: '' });
}

// ---- 가입 신청하고 승인 기다리기 --------------------------------------------------------
export const pending = () => { const w = read(WAIT); return w && w.url && w.key && !me() ? w : null; };
let asked = null, bell = 0, ended = '';      // ended: 마지막 신청이 어떻게 끝났는지(no·gone). 여러 화면이 물어보므로 먼저 물은 쪽만 알지 않게 적어 둔다
/** 승인됐는지 물어본다 → ok 승인됨(이 기기는 이제 로그인된 것이다) / wait 아직 / no 거절 / gone 신청이 없어짐 / '' 닿지 않음 */
export function checkWait() {
  const w = pending(); if (!w) return Promise.resolve(me() ? 'ok' : ended || 'gone'); return asked || (asked = (async () => {
    let r; try { r = await call('GET', '/api/wait', undefined, { url: w.url, token: w.key, wait: 8000 }); } catch { return ''; } if (!pending()) return me() ? 'ok' : ended || 'gone';
    if (r.state === 'ok') { become(w.url, { token: w.key, uid: r.uid, id: r.id, own: r.own }, 3); change({ joined: r.id }); } else if (r.state === 'no' || r.state === 'gone') { ended = r.state; write(WAIT, null); watchWait(); change(ended === 'no' ? { denied: w.id } : {}); } return r.state || '';
  })().finally(() => { asked = null; }));
}
// 신청을 취소한다. alone: NAS에 닿지 않아도 이 기기에서는 잊는다
export async function stopWait(alone = false) { const w = pending(); if (!w) return; try { await call('POST', '/api/wait/stop', {}, { url: w.url, token: w.key }); } catch (e) { if (!alone) throw e; } write(WAIT, null); watchWait(); change({}); }
// 기다리는 동안 가끔 물어본다. 놀고 있을 때 승인되면 그때부터 NAS에도 저장한다
function watchWait() { clearInterval(bell); bell = pending() ? setInterval(() => { if (!document.hidden) checkWait().then((s) => { if (s === 'ok') sync(); }); }, 20000) : 0; }

// ---- 내 계정, 관리자 -------------------------------------------------------------
export const old2 = () => { const a = me(); return !!a && !(a.v >= 3); };      // 2판 서버: 신청·승인, 기기 목록, 지금 비밀번호로 바꾸기가 없다
export const keys = (out) => (out ? call('POST', '/api/my/keys', { out }) : call('GET', '/api/my/keys'));
export const changePw = (old, pw) => call('POST', '/api/my/pw', { old, pw }, { wait: 20000 });
/** op: open { pw } → { pass, … } / list yes no pw out del update. 어느 것이든 지금의 목록 { asks, list, build, auto }가 돌아온다(update만 { state, build, why }) */
export const admin = async (op, b) => { const r = await call('POST', '/api/admin/' + op, b, { wait: op === 'update' ? 75000 : 20000 }); if (Array.isArray(r.asks)) change({ own: true, asks: r.asks.length }); return r; };

// 이 기기에 남아 있는, 다른 계정으로 놀던 친구들을 지금 계정으로 가져온다(다음에 맞출 때 올라간다). NAS의 자료가 사라져 계정을 처음부터 다시 만들었으면 저절로 한다
export const others = () => { const a = me(); return a ? storage.allProfiles().filter((p) => p.acct && p.acct !== a.uid && storage.readSave(p.id)) : []; };
export function claim() { const ids = new Set(others().map((p) => p.id)); if (ids.size) storage.editProfiles((l) => l.map((p) => (ids.has(p.id) ? { id: p.id, name: p.name, avatar: p.avatar } : p))); return ids.size; }
// erase: 이 기기에서 이 계정의 기록도 지운다(남의 기기에서 놀았을 때). 아직 못 올린 것이 있으면 지우지 않고 알린다
export async function logout(erase = false) {
  const a = me(); if (!a) return; const mine = storage.listProfiles().filter((p) => p.acct === a.uid); if (live()) await Promise.all(mine.map((p) => up(p.id))); if (erase && mine.some((p) => dirty(p.id))) throw new Fail(0);
  if (live()) try { await call('POST', '/api/logout', {}); } catch { /* 서버에 닿지 않아도 이 기기에서는 나간다 */ } storage.shut(); running = null; clearTimeout(again); const url = storage.syncUrl(); for (const k of ['cloud_me', 'sync_token', 'sync_url', GONE]) write(k, null); write(OLD_URL, url); change({ own: false, asks: 0 });
  if (erase) for (const p of mine) { storage.deleteProfile(p.id); forget(p.id); }
}

storage.link({
  saved, made: () => { if (live()) sync(); },
  gone: (id) => { const a = me(); if (!a) return; write(GONE, { ...read(GONE, {}), [id]: Date.now() + skew }); forget(id); if (live()) sync(); },
});
if (typeof document !== 'undefined') {
  watchWait();
  document.addEventListener('visibilitychange', () => { if (!live()) return; if (document.hidden) { if (running && dirty(running)) flush(true); } else { touched = Date.now(); if (running) look(); else if (now.ready) sync(); } });
  window.addEventListener('pagehide', () => { if (running && live() && dirty(running)) flush(true); });
  window.addEventListener('online', resume);
  document.addEventListener('pointerdown', () => { const t = Date.now(), long = t - touched > IDLE; touched = t; if (long && running) look(); }, true);
}
