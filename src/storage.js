// localStorage 진행도 저장 (오프라인, 가족 사적 이용)
// 프로필(다수 사용자) 지원: 사람마다 별도 세이브를 둔다.
const PROFILES_KEY = 'pocket-math-profiles-v1';
const SAVE_PREFIX = 'pocket-math-save-v2::'; // + profileId
const LEGACY_SAVE = 'pocket-math-save-v2';   // 프로필 도입 전 단일 세이브

const DEFAULT = () => ({
  currentSubject: null,        // 'math' | 'english' | 'hanja' | 'science'
  subjects: {},                // { subject: { current, skills } } — 과목별 적응형 진도
  owned: [],                   // [{ uid, subject, speciesId }] — 보유 개체
  activeUid: null,             // 출전 중인 개체 uid
  leadUid: null,               // 배틀 중에 교체했을 때, 배틀이 끝나면 돌아올 개체 uid
  battle: {},                  // { subject: 싸우던 배틀 } — 다시 열면 이어서 한다(keep.js)
  uidSeq: 1,                   // 예전 방식의 포켓몬 번호(1, 2, 3 …). 지금은 merge.js의 newUid가 겹치지 않는 번호를 만든다
  dexSeen: {},                 // { speciesId: true }
  dexCaught: {},               // { speciesId: count }
  graduated: {},               // { subject: true } — 졸업(전설 격파) 여부
  trainerLevel: 1,
  totalCorrect: 0,
  totalWrong: 0,
  review: [],                  // [{ key, text, answer, choices, skillId, subject }] — 오답 복습 목록
  log: [],                     // [{ t, subject, skillId, correct, ms, kind }] — 문제별 기록(분석용)
  achievements: {},            // { achId: 달성시각(ms) } — 업적(배지)
  stickers: {},                // { stickerId: 개수 } — 스티커 앨범
  // items / itemsFound / bagSeen(가방)은 여기 두지 않는다 → 없으면 '처음 받은 가방'으로 보고 시작 선물을 준다(data/items.js)
  // study(공부방: 도전권·오늘의 공부·도장)도 여기 두지 않는다 → 없으면 study.js가 처음 도전권을 준다
  // egg / eggRest / hatched(포켓몬 알)도 여기 두지 않는다 → hatched가 없으면 '아직 알을 받은 적이 없다'(egg.js)
  streak: 0,                   // 연속 학습 일수
  lastPlayDay: null,           // 마지막으로 논 날(YYYY-MM-DD)
});

// ---- 프로필 관리 ----------------------------------------------------------
function readProfiles() {
  try {
    const raw = localStorage.getItem(PROFILES_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return { profiles: [], activeId: null };
}
function writeProfiles(p) {
  try { localStorage.setItem(PROFILES_KEY, JSON.stringify(p)); setLocalU(PROFILES_KEY, Date.now()); } catch {}
  if (legacy()) pushProfiles();
}

// NAS 계정(로그인)과 기록 맞추기는 cloud.js가 한다. 여기서는 누가 로그인했는지만 보고, 저장할 때마다 알려 준다.
//   프로필에는 { acct: 어느 계정의 것, at: 만들거나 고친 때 }가 함께 붙는다. acct가 없으면 아직 어느 계정에도 올리지 않은 프로필이다.
export function account() { try { const a = JSON.parse(localStorage.getItem('cloud_me')); return a && a.uid ? a : null; } catch { return null; } }
const noop = () => {};
let _link = { saved: noop, made: noop, gone: noop };
export function link(fns) { _link = { ..._link, ...fns }; }
// 다른 계정의 프로필은 보이지 않는다(지우지는 않는다)
export function listProfiles() { const me = account(); return readProfiles().profiles.filter((p) => !me || !p.acct || p.acct === me.uid); }
export function allProfiles() { return readProfiles().profiles; }
export function editProfiles(fn) { const p = readProfiles(), l = fn(p.profiles); if (l) p.profiles = l; if (!p.profiles.some((x) => x.id === p.activeId)) p.activeId = p.profiles[0] ? p.profiles[0].id : null; writeProfiles(p); }
// 이 창이 열고 있는 프로필. 게임을 시작할 때 정해지고 바뀌지 않는다
// (다른 창에서 다른 아이를 골라도, 이 창의 기록이 그 아이 자리에 저장되지 않게).
let _id = null;
export function activeProfileId() { return _id || readProfiles().activeId; }
export function getActiveProfile() {
  const id = activeProfileId();
  return readProfiles().profiles.find((x) => x.id === id) || null;
}

export function createProfile(name, avatar) {
  const p = readProfiles();
  const id = 'p' + Date.now().toString(36) + Math.floor(Math.random() * 1000);
  const me = account(), profile = { id, name: (name || '친구').slice(0, 12), avatar: avatar || '🦊', at: Date.now(), ...(me ? { acct: me.uid } : {}) };
  p.profiles.push(profile);
  p.activeId = id;
  writeProfiles(p); _link.made(id);
  return profile;
}

export function updateProfile(id, patch) {
  const p = readProfiles();
  const prof = p.profiles.find((x) => x.id === id);
  if (prof) { Object.assign(prof, patch, { at: Date.now() }); writeProfiles(p); _link.made(id); }
}

export function setActiveProfile(id) {
  const p = readProfiles();
  if (p.profiles.some((x) => x.id === id)) { p.activeId = id; writeProfiles(p); }
}

export function deleteProfile(id) {
  const p = readProfiles();
  p.profiles = p.profiles.filter((x) => x.id !== id);
  try { localStorage.removeItem(SAVE_PREFIX + id); localStorage.removeItem(SAVE_PREFIX + id + '::u'); } catch {}
  if (p.activeId === id) p.activeId = p.profiles[0] ? p.profiles[0].id : null;
  writeProfiles(p); _link.gone(id);
}

// 프로필 도입 전 단일 세이브가 있으면 기본 프로필로 옮긴다(최초 1회).
export function migrateLegacy() {
  const p = readProfiles();
  if (p.profiles.length > 0) return;
  let legacy = null;
  try { legacy = localStorage.getItem(LEGACY_SAVE); } catch {}
  if (legacy) {
    const profile = createProfile('친구', '🦊');
    try { localStorage.setItem(SAVE_PREFIX + profile.id, legacy); localStorage.removeItem(LEGACY_SAVE); } catch {}
  }
}

// ---- 세이브(활성 프로필 기준) --------------------------------------------
function saveKey() {
  const id = activeProfileId();
  return id ? SAVE_PREFIX + id : LEGACY_SAVE;
}

let _seen = 0;                 // 이 창이 마지막으로 읽거나 쓴 저장의 시각
let _shut = false;             // 초기화한 뒤 다시 열릴 때까지 저장하지 않는다(지운 기록이 되살아나지 않게)
// 게임을 시작할 때 한 번: 지금 고른 프로필의 저장을 연다
export function load() {
  _id = readProfiles().activeId; _seen = localU(saveKey()); _shut = false;
  return read();
}
function read() {
  try {
    const raw = localStorage.getItem(saveKey());
    if (!raw) return DEFAULT();
    return { ...DEFAULT(), ...JSON.parse(raw) };
  } catch {
    return DEFAULT();
  }
}

// 프로필 하나의 저장을 통째로 읽고 쓰기(cloud.js가 기록을 맞출 때 쓴다)
export function readSave(id) { try { const raw = localStorage.getItem(SAVE_PREFIX + id); return raw ? { data: JSON.parse(raw), u: localU(SAVE_PREFIX + id) } : null; } catch { return null; } }
export function writeSave(id, data) { if (!put(SAVE_PREFIX + id, JSON.stringify(data))) return false; stamp(SAVE_PREFIX + id); return true; }
export function saveAt(id) { return localU(SAVE_PREFIX + id); }
// 저장 공간이 모자라면 기록 맞추기에 쓰는 사본부터 비우고 다시 쓴다(진도가 먼저다)
function put(key, text) {
  try { localStorage.setItem(key, text); return true; } catch { /* 가득 참 */ }
  try { for (const k of Object.keys(localStorage)) if (k.startsWith('cloud-base::')) localStorage.removeItem(k); localStorage.setItem(key, text); return true; } catch { return false; }
}

let _pushT = null;
// 이 창은 이제 저장하지 않는다(곧 다시 열린다)
export function shut() { _shut = true; clearTimeout(_pushT); }
// 서버에서 한 번이라도 성공적으로 받아왔는지 — true가 되기 전에는 서버로 올리지 않는다.
let _pullOk = false;
export function pullOk() { return _pullOk; }

// 저장하기 직전에 할 일(싸우던 배틀 적기). 여기서 오류가 나도 저장은 그대로 한다.
let _before = null;
export function beforeSave(fn) { _before = fn; }

// 이 기기에만 저장(서버로 올리지 않음).
// 게임을 '열기만' 한 단계에서 서버를 건드리지 않게 하려고 쓴다 —
// 서버 데이터를 이 기기의 (오래된) 데이터로 덮어쓰는 사고를 막는다.
export function saveLocal(state) {
  if (_shut) return;
  if (outdated()) { shut(); location.reload(); return; }      // 다른 창이 더 나중에 저장했다 → 덮어쓰지 않고 새 기록으로 다시 연다
  try { if (_before) _before(); } catch (e) { console.error('배틀 적기 오류(무시):', e); }
  try { if (put(saveKey(), JSON.stringify(state))) stamp(saveKey()); } catch {}
  _seen = localU(saveKey()); if (_id) _link.saved(_id, false);
}

// 나가기 전에: 바로 저장하고(서버에도 곧바로), 정말 저장됐는지 다시 읽어 확인한다.
export function saveNow(state) {
  save(state, 0);
  try { return localStorage.getItem(saveKey()) === JSON.stringify(state); } catch { return false; }
}

// 이 창이 읽은 뒤에 다른 창이나 복구 도구가 저장했으면 true. 이 창의 기록은 옛것이라, 이대로 저장하면 새 기록을 덮어쓴다.
export function outdated() { const u = localU(saveKey()); return !!_id && u > 0 && u !== _seen; }

export function save(state, wait = 1200) {
  if (_shut) return;
  saveLocal(state); if (_shut) return; if (_id) _link.saved(_id, true);
  // 여기부터는 예전 방식(공용 토큰)으로 연결한 기기만.
  // ⚠️ 서버에서 한 번이라도 '성공적으로 받아온 뒤'에만 올린다.
  // (받아오기가 실패한 상태에서 올리면, 다른 기기의 최신 진도를 날릴 수 있다)
  if (legacy() && _pullOk) {
    clearTimeout(_pushT);
    const id = activeProfileId();
    _pushT = setTimeout(() => pushSaveId(id, state, localU(SAVE_PREFIX + id)), wait);
  }
}

// 학습 진도만 초기화. 보유 포켓몬·레벨·도감·가방은 그대로 유지한다.
export function reset() {
  const cur = read(); shut();
  const fresh = DEFAULT();
  fresh.owned = cur.owned || [];          // 잡은 포켓몬 + 레벨/경험치 유지
  fresh.activeUid = cur.leadUid || cur.activeUid || null;
  fresh.uidSeq = cur.uidSeq || 1;
  fresh.dexSeen = cur.dexSeen || {};       // 도감 기록 유지
  fresh.dexCaught = cur.dexCaught || {};
  for (const k of ['items', 'itemsFound', 'bagSeen', 'dexShiny', 'shinyWait', 'egg', 'eggRest', 'hatched', 'pq']) if (cur[k] != null) fresh[k] = cur[k];   // 가방, 색이 다른 포켓몬 기록, 포켓몬 알, 포켓몬 퀴즈 기록 유지
  if (cur.study && cur.study.set) fresh.study = { set: cur.study.set };      // 공부 설정(어른이 고른 것)은 유지, 도장과 수업 기록은 새로
  for (const [k, b] of Object.entries(cur.battle || {})) if (b && b.caught) fresh.battle[k] = { ...b, graduation: false };   // 볼에 들어갔는데 아직 데려오지 않은 포켓몬도 유지
  try { localStorage.setItem(saveKey(), JSON.stringify(fresh)); stamp(saveKey()); } catch {}
  const id = activeProfileId(); if (id) _link.saved(id, true);
  if (legacy() && id) pushSaveId(id, fresh, Date.now());
  return fresh;
}

// ---- NAS 서버 (선택) ------------------------------------------------------
// 주소(sync_url)와 열쇠(sync_token). 로그인했으면 로그인 열쇠, 예전 방식이면 공용 토큰이다. AI 리포트·설명·음성은 둘 다 이 두 값으로 부른다.
const URL_KEY = 'sync_url', TOK_KEY = 'sync_token';
export function syncUrl() { try { return localStorage.getItem(URL_KEY) || ''; } catch { return ''; } }
export function syncToken() { try { return localStorage.getItem(TOK_KEY) || ''; } catch { return ''; } }
export function syncOn() { return !!syncUrl(); }
// 로그인 없이 공용 토큰으로 연결해 둔 기기: 아래 pushProfiles·pushSaveId·pullAll은 이 기기에서만 일한다
export function legacy() { return syncOn() && !account(); }
export function setSync(url, token) {
  try {
    if (url) localStorage.setItem(URL_KEY, String(url).trim().replace(/\/+$/, ''));
    else localStorage.removeItem(URL_KEY);
    localStorage.setItem(TOK_KEY, token || '');
  } catch {}
}
function localU(key) { try { return +localStorage.getItem(key + '::u') || 0; } catch { return 0; } }
function setLocalU(key, v) { try { localStorage.setItem(key + '::u', String(v || Date.now())); } catch {} }
function stamp(key) { setLocalU(key, Math.max(Date.now(), localU(key) + 1)); }      // 저장한 시각. 저장할 때마다 반드시 커진다(cloud.js가 '그 뒤로 바뀌었는지'를 이것으로 안다)

function api(method, pathname, bodyObj, wait = 8000) {
  const base = syncUrl(); if (!base) return Promise.reject('no-url');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), wait);
  return fetch(base + pathname, {
    method, signal: ctrl.signal,
    headers: { 'content-type': 'application/json', 'x-app-token': syncToken() },
    body: bodyObj ? JSON.stringify(bodyObj) : undefined,
  }).then((r) => (r.ok ? r.json() : Promise.reject(r.status))).finally(() => clearTimeout(timer));
}

export function pushProfiles() {
  if (!legacy()) return Promise.resolve();
  const p = readProfiles();
  return api('PUT', '/api/profiles', { profiles: p.profiles, activeId: p.activeId, updatedAt: localU(PROFILES_KEY) }).catch(() => {});
}
function pushSaveId(id, data, u) {
  if (!legacy() || !id) return Promise.resolve();
  return api('PUT', '/api/save?id=' + encodeURIComponent(id), { data, updatedAt: u || Date.now() }).catch(() => {});
}

// 시작 시 1회: 서버가 더 최신이면 받아오고, 서버가 비어 있으면 올린다.
export async function pullAll() {
  if (!legacy()) return;
  try {
    const sp = await api('GET', '/api/profiles');
    _pullOk = true; // 서버와 통신 성공 → 이제부터 올리기 허용
    if (sp && sp.profiles && sp.profiles.length && (sp.updatedAt || 0) > localU(PROFILES_KEY)) {
      localStorage.setItem(PROFILES_KEY, JSON.stringify({ profiles: sp.profiles, activeId: sp.activeId }));
      setLocalU(PROFILES_KEY, sp.updatedAt);
    } else if (sp && (!sp.profiles || !sp.profiles.length) && readProfiles().profiles.length) {
      await pushProfiles();
    }
  } catch {}
  const ids = readProfiles().profiles.map((p) => p.id);
  for (const id of ids) {
    const key = SAVE_PREFIX + id;
    try {
      const ss = await api('GET', '/api/save?id=' + encodeURIComponent(id));
      if (ss && ss.data && (ss.updatedAt || 0) > localU(key)) {
        localStorage.setItem(key, JSON.stringify(ss.data));
        setLocalU(key, ss.updatedAt);
      } else if (ss && !ss.data) {
        const local = localStorage.getItem(key);
        if (local) await pushSaveId(id, JSON.parse(local), localU(key));
      }
    } catch {}
  }
}

let _caps = {};
export function caps() { return _caps; }
export function testSync() { return api('GET', '/api/health').then((h) => { if (h) _caps = h; return h; }); }
// AI가 생각하는 데는 한참 걸린다(서버가 기다리는 동안 빈칸을 보내 끊기지 않는다)
export function aiReport(name, analysis) { return api('POST', '/api/report', { name, analysis }, 180e3); }
export function aiExplain(payload) { return api('POST', '/api/explain', payload, 90e3); }
export function aiPractice(payload) { return api('POST', '/api/practice', payload, 300e3); }
export function aiCoach(payload) { return api('POST', '/api/coach', payload, 180e3); }
// 주간 리포트 지금 보내기(서버가 Claude로 분석 후 설정된 웹훅으로 발송)
export function weeklyRun() { return api('POST', '/api/weekly/run', {}, 400e3); }

// 자연스러운 음성(mp3) 받아오기 → 재생용 Object URL 반환(없으면 null → 브라우저 음성으로 대체)
export async function ttsAudioUrl(text) {
  const base = syncUrl(); if (!base || !text) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const r = await fetch(base + '/api/tts', {
      method: 'POST', signal: ctrl.signal,
      headers: { 'content-type': 'application/json', 'x-app-token': syncToken() },
      body: JSON.stringify({ text }),
    });
    clearTimeout(timer);
    if (!r.ok) return null;
    const blob = await r.blob();
    return URL.createObjectURL(blob);
  } catch { clearTimeout(timer); return null; }
}
