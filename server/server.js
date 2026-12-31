// 수학 포켓 배틀 — NAS용 학습 서버 (의존성 0, Node 18+ 내장 기능만 사용). 이 파일 하나만 있으면 된다.
// 하는 일: (1) 아이디·비밀번호 로그인 (2) 계정마다 아이들의 기록 보관 → 어느 기기에서 열어도 이어서 하기
//          (3) Claude로 약한 유형의 새 문제·오늘의 조언·문제 설명·학습 리포트 (4) 자연스러운 음성
//
// 실행:  node server.js
// 처음 켜면 DATA_DIR 안에 signup-code.txt(가입 코드 8자리)를 만든다. 앱에서 계정을 만들 때 한 번 적는 숫자다.
// 설정(모두 선택). 환경변수나 server.js 옆의 keys.json 에 적는다:
//   PORT               (기본 8787)
//   DATA_DIR           (기본 ./data, 저장 파일 위치)
//   ANTHROPIC_API_KEY  (AI 선생님용 Claude API 키)
//   MODEL              (기본 claude-opus-4-8; 저렴하게 하려면 claude-haiku-5-5)
//   AI_DAY             (한 계정이 하루에 쓸 수 있는 AI 점수, 기본 100. 문제 만들기 8, 조언·리포트 3, 설명 1)
//   APP_TOKEN          (예전 방식: 로그인 없이 공용 토큰으로 연결한 기기용)
//   ALLOW_ORIGIN       (기본 *  — 특정 사이트만 허용하려면 https://...github.io)
//   APP_URL            (게임 주소. 서버 주소를 브라우저로 열었을 때 보이는 '게임 열기'가 가리키는 곳)

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');

const V = 2;                       // 앱이 '로그인할 수 있는 서버인지' 알아보는 번호

// 키 설정은 두 가지 방법 중 아무거나:
//  (1) 컨테이너 환경변수, 또는
//  (2) server.js 옆에 keys.json 파일을 두기(컨테이너 재생성 없이 쉽게 추가 가능)
//      예) keys.json:
//      { "ELEVENLABS_API_KEY": "...", "ELEVENLABS_VOICE_ID": "...", "ANTHROPIC_API_KEY": "sk-ant-..." }
function loadKeys() {
  for (const f of [path.join(__dirname, 'keys.json'), path.join(__dirname, 'data', 'keys.json')]) {
    try { const o = JSON.parse(fs.readFileSync(f, 'utf8')); if (o && typeof o === 'object') return o; } catch {}
  }
  return {};
}
const KEYS = loadKeys();
const cfg = (k, d) => process.env[k] || KEYS[k] || d; // 환경변수 우선, 없으면 keys.json

const PORT = cfg('PORT', 8787);
const DATA_DIR = cfg('DATA_DIR', path.join(__dirname, 'data'));
const APP_TOKEN = cfg('APP_TOKEN', '');
const API_KEY = cfg('ANTHROPIC_API_KEY', '');
const MODEL = cfg('MODEL', 'claude-opus-4-8');
const AI_DAY = Math.max(0, parseInt(cfg('AI_DAY', '100'), 10) || 0);
const ALLOW_ORIGIN = cfg('ALLOW_ORIGIN', '*');
const APP_URL = cfg('APP_URL', 'https://hyeongcheolahn.github.io/my_son_ai_teacher/');
// ElevenLabs 음성(자연스러운 읽어주기) — 키가 있을 때만 작동
const TTS_KEY = cfg('ELEVENLABS_API_KEY', '');
const TTS_VOICE = cfg('ELEVENLABS_VOICE_ID', '21m00Tcm4TlvDq8ikWAM'); // 기본 Rachel(원하는 한국어 음성 ID로 바꾸세요)
const TTS_MODEL = cfg('ELEVENLABS_MODEL', 'eleven_multilingual_v2');
// 주간 리포트 자동 발송 — Claude로 한 주를 요약해 웹훅(디스코드/슬랙/커스텀)으로 보낸다.
//   WEEKLY_WEBHOOK : 받을 주소(디스코드/슬랙 Incoming Webhook URL 등). 비우면 발송 없이 서버에 저장만.
//   WEEKLY_DAYS    : 분석/발송 주기(일, 기본 7)
const WEEKLY_WEBHOOK = cfg('WEEKLY_WEBHOOK', '');
const WEEKLY_DAYS = Math.max(1, parseInt(cfg('WEEKLY_DAYS', '7'), 10) || 7);
const WEEKLY_MS = WEEKLY_DAYS * 864e5;
const SUB_LABEL = { math: '수학', korean: '국어', english: '영어', hanja: '한자', science: '과학', coding: '코딩', random: '랜덤' };

// 단원 이름표(앱의 src/course.js에서 뽑은 것). 없는 단원은 이름표 그대로 쓴다
const UNITS = Object.fromEntries(Object.entries({
  math: 'add1=한 자리 덧셈|add2=덧셈 (합 10까지)|add3=덧셈 (합 20까지)|sub1=한 자리 뺄셈|sub2=뺄셈 (20까지)|addc=두 자리 덧셈|subb=두 자리 뺄셈|mul1=곱셈 (2~5단)|mul2=곱셈 (구구단)|div1=나눗셈|num3=세 자리·네 자리 수|time=시간 계산|add3d=세 자리 수 덧셈·뺄셈|mul3=두·세 자리 수 곱셈|div2=나머지가 있는 나눗셈|frac1=분수|dec1=소수|unit1=길이·들이·무게|big=큰 수와 어림|angle=각도와 도형|graph=그래프와 규칙|fracadd1=분수의 덧셈·뺄셈|decadd=소수의 덧셈·뺄셈|mixed=혼합 계산|factor=약수와 배수|fracadd2=통분과 분수 계산|area=둘레와 넓이|fracmul=분수의 곱셈|decmul=소수의 곱셈|avg=평균과 가능성|fracdiv=분수·소수의 나눗셈|ratio=비율과 백분율|volume=부피와 겉넓이|prop=비례식|circle=원의 둘레와 넓이|neg=음수|algebra=문자와 식|equation=방정식',
  korean: 'k1=자음과 모음|k2=글자 합치기|k3=낱말 읽기|k4=반대말·비슷한말|k5=문장과 짧은 글|ksound=소리와 글자|kspell=헷갈리는 낱말|kspace=띄어쓰기와 문장 부호|khonor=높임말|ksent=문장의 짜임|kidiom=속담과 관용어|kword=낱말의 여러 뜻|kread=글 읽고 알기|kopin=사실과 의견|kinfer=추론하며 읽기',
  english: 'level1=알파벳 대문자|level2=알파벳 소문자|level3=파닉스와 낱말|level4=자주 보는 낱말|eword=생활 낱말|ehello=인사와 소개|ebe=am, are, is|eask=묻고 답하기|etense=하는 중·지난 일|eprep=위치와 비교|eread=짧은 글 읽기|egram=문장 만들기',
  hanja: 'level1=숫자 한자|level2=크기와 사람 한자|level3=자연 한자|level4=요일 한자|level5=8급 한자|h7a=7급 한자 ① 자연·생활|h7b=7급 한자 ② 사람·움직임|hrad=부수와 글자의 짜임|hword=한자어 뜻 풀기|hsaja=사자성어',
  science: 'lvl1=계절과 다섯 감각|lvl2=동물과 물건의 성질|lvl3=식물과 물질|lvl4=생물과 우리 몸|lvl5=지구와 우주|lvl6=생활 속 과학|slife=동물과 식물의 한살이|sstate=물질의 상태|smag=자석·소리·빛|searth=지층과 화산|swater=물의 여행과 날씨|seco=생태계|selec=전기와 용액|sspace=태양계와 달|sbody=우리 몸의 속|sforce=힘과 에너지',
  coding: 'cseq=차례대로 명령하기|cdir=방향 돌기|cloop=반복하기|cbug=버그 잡기|cif=만약에|cnest=겹친 반복과 무늬|cvar=변수|cfn=묶음(함수)|cbit=0과 1|clogic=논리|calgo=알고리즘|cpy1=파이썬 ① 출력과 변수|cpy2=파이썬 ② 조건과 반복',
}).map(([k, v]) => [k, Object.fromEntries(v.split('|').map((x) => x.split('=')))]));

const MIN = 60e3, HOUR = 3600e3, DAY = 864e5;
const dayOf = (t) => new Date(t + 9 * HOUR).toISOString().slice(0, 10);      // 한국 날짜(컨테이너는 보통 세계 표준시다)

fs.mkdirSync(DATA_DIR, { recursive: true });
const TTS_DIR = path.join(DATA_DIR, 'tts');
try { fs.mkdirSync(TTS_DIR, { recursive: true }); } catch {}

// ---- 파일 -------------------------------------------------------------------
const safeId = (s) => String(s || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
const fileFor = (name) => path.join(DATA_DIR, name);
let tmpN = 0;
// 쓰는 도중에 전기가 나가도 옛 파일이나 새 파일 가운데 하나는 온전하게: 옆에 다 쓴 다음 이름을 바꾼다
function writeFile(file, data, mode = 0o644) {
  const tmp = `${file}.${++tmpN}.tmp`, fd = fs.openSync(tmp, 'w', mode);
  try { fs.writeFileSync(fd, data); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  fs.renameSync(tmp, file);
}
const writeJson = (file, obj, mode) => writeFile(file, JSON.stringify(obj), mode);
// 파일이 없으면 fallback. 있는데 읽지 못하면 오류를 던진다 → '없다'고 여기고 새로 써서 지워 버리는 일이 없게
function needJson(file, fallback) {
  let t; try { t = fs.readFileSync(file, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return fallback; throw e; }
  return JSON.parse(t);
}
function readJson(file, fallback) { try { return needJson(file, fallback); } catch { return fallback; } }      // 없어도 그만인 파일

// ---- 주고받기 ----------------------------------------------------------------
class Fail extends Error { constructor(code, msg, more) { super(msg); this.code = code; this.more = more || {}; } }
function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', ALLOW_ORIGIN);
  res.setHeader('Access-Control-Allow-Methods', 'GET, PUT, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'content-type, x-app-token');
  res.setHeader('Access-Control-Max-Age', '86400');
  if (res.req.headers['access-control-request-private-network']) res.setHeader('Access-Control-Allow-Private-Network', 'true');
  res.setHeader('X-Content-Type-Options', 'nosniff');
}
function send(res, code, obj) {
  cors(res); let buf = Buffer.from(JSON.stringify(obj)); const h = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', vary: 'accept-encoding' };
  if (buf.length > 1400 && /\bgzip\b/.test(res.req.headers['accept-encoding'] || '')) { buf = zlib.gzipSync(buf); h['content-encoding'] = 'gzip'; }
  h['content-length'] = buf.length; res.writeHead(code, h); res.end(buf);
}
const LIMIT = 12e6;                // 기록 하나의 최대 크기(압축을 풀었을 때)
function body(req, limit = LIMIT) {
  return new Promise((ok, no) => {
    const list = []; let n = 0, done = false;
    req.on('data', (c) => { n += c.length; if (n <= limit) list.push(c); else if (!done) { done = true; no(new Fail(413, '보낸 내용이 너무 커요.')); } });
    req.on('close', () => { if (!done) { done = true; no(new Fail(400, '보내다가 끊겼어요.')); } });
    req.on('end', () => {
      if (done) return; done = true;
      try {
        let b = Buffer.concat(list); if (b[0] === 0x1f && b[1] === 0x8b) b = zlib.gunzipSync(b, { maxOutputLength: limit });
        const o = b.length ? JSON.parse(b.toString('utf8')) : {}; ok(o && typeof o === 'object' ? o : {});
      } catch { no(new Fail(400, '보낸 내용을 읽을 수 없어요.')); }
    });
  });
}
const HOME = /^(::1$|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|f[cd]|fe80:)/i;
// 누가 보냈는지(비밀번호를 마구 넣어 보는 것을 막을 때만 쓴다). 역방향 프록시를 거쳤으면 프록시가 적어 준 주소
function ipOf(req) {
  const ip = String(req.socket.remoteAddress || '').replace(/^::ffff:/, ''); if (!HOME.test(ip)) return ip;
  return String(req.headers['cf-connecting-ip'] || String(req.headers['x-forwarded-for'] || '').split(',').pop() || ip).trim().slice(0, 60) || ip;
}

// ---- 마구 넣어 보기 막기 -------------------------------------------------------
// 열쇠말마다 틀린 때를 적어 두고, 정한 시간 안에 너무 많이 틀리면 잠깐 막는다. 규칙: [열쇠말, 허용 횟수, 시간]
const misses = new Map();
function attempt(rules) {
  const now = Date.now(), old = (k, span) => (misses.get(k) || []).filter((t) => now - t < span); let wait = 0;
  for (const [k, max, span] of rules) { const l = old(k, span); if (l.length >= max) wait = Math.max(wait, l[l.length - max] + span - now); }
  if (wait > 0) throw new Fail(429, `너무 여러 번 틀렸어요. ${Math.ceil(wait / MIN)}분 뒤에 다시 해 주세요.`, { why: 'wait', wait });
  if (misses.size > 4000) for (const [k, l] of misses) if (now - l[l.length - 1] > HOUR) misses.delete(k);
  for (const [k, max, span] of rules) misses.set(k, [...old(k, span), now].slice(-max));        // 먼저 틀린 것으로 적는다 → 한꺼번에 여러 개를 보내도 막힌다
  return () => { for (const [k] of rules) { const l = misses.get(k), i = l ? l.indexOf(now) : -1; if (i >= 0) l.splice(i, 1); if (l && !l.length) misses.delete(k); } };       // 맞았으면 부른다
}

// ---- 계정 -------------------------------------------------------------------
// accounts.json = { list: [{ uid 폴더 이름, id 아이디, name 적은 그대로, salt, hash, made, keys: [{ h 로그인 열쇠의 해시, dev, at, seen }] }] }
// 비밀번호와 로그인 열쇠는 그대로 적지 않고 되돌릴 수 없는 값만 적는다.
const BOOK = fileFor('accounts.json'), CODE = fileFor('signup-code.txt');
let book = null;
function accounts() {
  if (!book) { const b = needJson(BOOK, { list: [] }); if (!b || !Array.isArray(b.list)) throw new Error('accounts.json을 읽을 수 없어요'); book = b; }
  return book.list;
}
const saveBook = () => writeJson(BOOK, book, 0o600);
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const sameText = (a, b) => crypto.timingSafeEqual(Buffer.from(sha(a)), Buffer.from(sha(b)));
const digits = (s) => String(s || '').replace(/\D/g, '');
// 가입 코드: NAS에 들어갈 수 있는 사람만 아는 숫자. 계정을 만들 때와 비밀번호를 잊었을 때 쓴다. 파일을 고치면 바로 바뀐다
function signupCode() {
  let t = ''; try { t = digits(fs.readFileSync(CODE, 'utf8')); } catch {}
  if (t.length >= 6) return t;
  t = String(crypto.randomInt(0, 1e8)).padStart(8, '0'); writeFile(CODE, `${t.slice(0, 4)}-${t.slice(4)}\n`); return t;
}
const normId = (s) => String(s || '').normalize('NFC').trim().toLowerCase();
const goodId = (s) => { const id = normId(s); if (!/^[\p{L}\p{N}_.-]{2,20}$/u.test(id)) throw new Fail(400, '아이디는 2~20자의 글자와 숫자로 정해 주세요.', { why: 'id' }); return id; };
const plainPw = (s) => String(s == null ? '' : s).normalize('NFC').slice(0, 200);
const goodPw = (s) => { const p = plainPw(s); if (p.length < 6) throw new Fail(400, '비밀번호는 여섯 글자 이상으로 정해 주세요.', { why: 'pw' }); return p; };
// 비밀번호 해시는 일부러 오래 걸리는 계산이다. NAS가 느려지지 않게 한 번에 둘까지만 한다
let hashing = 0; const line = [];
function hashPw(pw, salt) {
  return new Promise((ok, no) => {
    const run = () => { hashing++; crypto.scrypt(pw, salt, 32, { N: 16384, r: 8, p: 1 }, (e, k) => { hashing--; if (line.length) line.shift()(); if (e) no(e); else ok(k.toString('base64')); }); };
    if (hashing < 2) run(); else if (line.length < 20) line.push(run); else no(new Fail(429, '지금 바빠요. 잠시 뒤에 다시 해 주세요.', { why: 'wait' }));
  });
}
function giveKey(a, dev) {
  const token = crypto.randomBytes(32).toString('base64url'), now = Date.now();
  a.keys = [...a.keys.filter((k) => now - k.seen < 400 * DAY).slice(-29), { h: sha(token), dev: String(dev || '').slice(0, 40), at: now, seen: now }]; return token;
}
function who(req) {
  const t = req.headers['x-app-token']; if (!t || String(t).length < 40) return null; const h = sha(t);
  for (const a of accounts()) { const k = a.keys.find((x) => x.h === h); if (k) { if (Date.now() - k.seen > DAY) { k.seen = Date.now(); saveBook(); } return { a, k }; } } return null;
}
const codeRules = (req) => [['코드|' + ipOf(req), 8, 10 * MIN], ['코드', 40, HOUR]];
function checkCode(req, b) { const ok = attempt(codeRules(req)); if (!sameText(digits(b.code), signupCode())) throw new Fail(403, '가입 코드가 달라요.', { why: 'code' }); ok(); }
async function signup(req, b) {
  checkCode(req, b); const id = goodId(b.id), pw = goodPw(b.pw), taken = () => { if (accounts().some((x) => x.id === id)) throw new Fail(409, '이미 있는 아이디예요. 로그인해 주세요.', { why: 'taken' }); };
  taken(); const salt = crypto.randomBytes(16).toString('hex'), hash = await hashPw(pw, salt); taken();
  const first = !accounts().length, a = { uid: 'a' + crypto.randomBytes(6).toString('hex'), id, name: String(b.id).normalize('NFC').trim(), salt, hash, made: Date.now(), keys: [] };
  const found = first ? adopt(a.uid) : []; accounts().push(a); const token = giveKey(a, b.dev); saveBook();
  console.log(`[계정] 새 계정: ${a.name}${found.length ? ` · 예전 기록 ${found.length}개를 옮겨 담음` : ''}`); return { token, uid: a.uid, id: a.name, found };
}
async function login(req, b) {
  const id = normId(b.id).slice(0, 40), ip = ipOf(req), ok = attempt([[`${ip}|${id}`, 8, 10 * MIN], ['id|' + id, 40, HOUR], ['ip|' + ip, 40, HOUR]]);
  const a = accounts().find((x) => x.id === id), h = await hashPw(plainPw(b.pw), a ? a.salt : 'nobody');
  if (!a || !sameText(h, a.hash)) throw new Fail(401, '아이디나 비밀번호가 달라요.', { why: 'pw' });
  ok(); const token = giveKey(a, b.dev); saveBook(); console.log(`[로그인] ${a.name} · ${String(b.dev || '').slice(0, 40)}`); return { token, uid: a.uid, id: a.name };
}
// 비밀번호를 잊었거나 바꿀 때: 가입 코드로 새로 정한다. 다른 기기의 로그인은 모두 풀린다
async function newPw(req, b) {
  checkCode(req, b); const id = goodId(b.id), pw = goodPw(b.pw), a = accounts().find((x) => x.id === id); if (!a) throw new Fail(404, '그런 아이디가 없어요.', { why: 'id' });
  const salt = crypto.randomBytes(16).toString('hex'), hash = await hashPw(pw, salt); Object.assign(a, { salt, hash, keys: [] }); const token = giveKey(a, b.dev); saveBook(); return { token, uid: a.uid, id: a.name };
}

// ---- 기록 보관 ----------------------------------------------------------------
// u/<uid>/profiles.json        = { list: [{ id, name, avatar, at }], gone: { 지운 프로필: 때 } }
//   지운 프로필 = { at, name, avatar }
// u/<uid>/save-<프로필>.json   = { rev, at, dev, tags, cut, data }   rev는 저장한 시각(저장할 때마다 반드시 커진다. NAS를 예전 백업으로 되돌려도 전에 쓴 번호가 다시 나오지 않는다)
//   앱은 자기가 마지막으로 본 rev를 함께 보낸다. 그 사이 다른 기기가 저장했으면 받지 않고(409) 지금 기록을 돌려준다 → 앱이 합쳐서 다시 보낸다.
//   그래서 오래 열어 둔 기기가 다른 기기의 새 기록을 덮어쓸 수 없다.
//   tags: [[표, rev] …] 기기마다 마지막으로 받은 저장의 표('기기.무작위'). 저장은 됐는데 '됐다'는 답을 앱이 못 받았을 때(휴대폰이 잠기는 등), 앱이 자기 표를 찾아보고 같은 것을 두 번 더하지 않는다.
//         기기마다 하나씩이라, 그 사이 다른 기기가 아무리 많이 저장해도 밀려나지 않는다.
//   cut: 일부러 줄인 기록(진도 초기화, 예전 기록으로 되돌리기)이 마지막으로 들어온 rev. 앱은 그런 일이 없었는데 기록이 줄어 있으면 NAS가 예전 백업으로 되돌아간 것으로 보고, 줄어든 기록을 따르지 않고 합친다.
// u/<uid>/old/                 = 예전 기록(한 시간에 하나, 그날의 마지막은 두 달)
const okPid = (s) => /^[A-Za-z0-9_-]{1,40}$/.test(String(s || ''));
const needPid = (s) => { if (!okPid(s)) throw new Fail(400, '프로필을 알 수 없어요.'); return String(s); };
const dirOf = (uid) => path.join(DATA_DIR, 'u', uid), saveOf = (uid, pid) => path.join(dirOf(uid), `save-${pid}.json`), listOf = (uid) => path.join(dirOf(uid), 'profiles.json');
const sum = (d) => ({ right: d.totalCorrect || 0, mons: (d.owned || []).length, lv: (d.owned || []).reduce((m, o) => Math.max(m, (o && o.lv) || 1), 0) });
const fell = (a, b) => { const has = new Set(b.owned.map((o) => o && o.uid)); return (b.totalCorrect || 0) < (a.totalCorrect || 0) || (b.totalWrong || 0) < (a.totalWrong || 0) || a.owned.some((o) => o && !has.has(o.uid)); };      // b에서 푼 문제가 줄었거나 포켓몬이 없어졌다
const goodData = (d) => !!d && typeof d === 'object' && !Array.isArray(d) && Array.isArray(d.owned);
const TAGS = 24;
const heads = new Map();           // 기록의 요약(파일을 매번 읽지 않게)
function getSave(uid, pid) {
  const f = saveOf(uid, pid); let s;
  try { s = needJson(f, null); if (s && !(goodData(s.data) && s.rev > 0)) throw new Error('모양이 이상함'); }
  catch (e) { const to = `${f}.broken-${Date.now()}`; console.log(`[기록] ${pid} 파일을 읽을 수 없어 옆으로 치움: ${to} (${e.message})`); fs.renameSync(f, to); s = null; }
  heads.set(uid + '/' + pid, s ? { rev: s.rev, at: s.at, dev: s.dev || '', tags: s.tags || [], cut: s.cut || 0, ...sum(s.data) } : null); return s;
}
const headOf = (uid, pid) => { const k = uid + '/' + pid; if (!heads.has(k)) getSave(uid, pid); return heads.get(k); };
// 앱이 답을 못 받은 저장의 표 no를 물으면: 이미 받은 것이면 tags에 있고, 아직 안 왔으면 나중에 오더라도 받지 않는다(느린 인터넷에서 늦게 도착한 저장이 다시 보낸 저장과 두 번 더해지지 않게)
const voided = new Set();
function ask(uid, pid, no) { const h = headOf(uid, pid) || { rev: 0 }; if (no && !(h.tags || []).some((x) => x[0] === no)) { voided.add(uid + '/' + no); if (voided.size > 500) voided.delete(voided.values().next().value); } return h; }
function getList(uid) { const p = needJson(listOf(uid), null) || {}; return { list: Array.isArray(p.list) ? p.list : [], gone: p.gone && typeof p.gone === 'object' ? p.gone : {} }; }
function setList(uid, p) { fs.mkdirSync(dirOf(uid), { recursive: true }); writeJson(listOf(uid), p); }
const card = (x, at) => ({ id: x.id, name: String(x.name || '친구').slice(0, 12), avatar: String(x.avatar || '🦊').slice(0, 8), at });

// 덮어쓰기 전의 기록을 예전 기록으로 남긴다. why: 따로 표시할 까닭(merge 합치기 전, mine 합치기 전 그 기기의 것, back 되돌리기 전, less 진도가 줄어들기 전, gone 지운 친구)
function keepOld(uid, pid, s, why, now = Date.now()) {
  const dir = path.join(dirOf(uid), 'old'), ix = path.join(dir, pid + '.json'), list = readJson(ix, []), last = list[list.length - 1];
  if (!why && last && dayOf(s.at) === dayOf(now) && s.at - last.at < HOUR) return;
  const n = `${pid}-${s.at.toString(36)}-${s.rev}${why ? '-' + why : ''}.gz`; if (list.some((x) => x.n === n)) return;
  fs.mkdirSync(dir, { recursive: true }); writeFile(path.join(dir, n), zlib.gzipSync(JSON.stringify(s.data)));
  list.push({ n, at: s.at, rev: s.rev, dev: s.dev || '', ...(why ? { why } : {}), ...sum(s.data) });
  // 사흘 안의 것은 모두, 두 달 안의 것은 하루에 하나(그날의 마지막)와 따로 표시한 것, 마지막 다섯 개는 언제나
  const stay = list.filter((x, i) => { const age = now - x.at; return i >= list.length - 5 || age < 3 * DAY || (age < 60 * DAY && (x.why || !list.slice(i + 1).some((y) => dayOf(y.at) === dayOf(x.at)))); }).slice(-200);
  writeJson(ix, stay); for (const x of list) if (!stay.includes(x)) { try { fs.unlinkSync(path.join(dir, x.n)); } catch {} }
}
const oldList = (uid, pid) => readJson(path.join(dirOf(uid), 'old', pid + '.json'), []);
function getOld(uid, pid, n) {
  const x = oldList(uid, pid).find((y) => y.n === n); if (!x) throw new Fail(404, '그 기록을 찾을 수 없어요.');
  return { ...x, data: JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(dirOf(uid), 'old', x.n)), { maxOutputLength: LIMIT }).toString('utf8')) };
}
function putSave(uid, pid, b, dev) {
  if (!goodData(b.data)) throw new Fail(400, '기록이 이상해서 저장하지 않았어요.');
  const cur = getSave(uid, pid), rev = cur ? cur.rev : 0, now = Date.now(); if ((Number(b.base) || 0) !== rev || (b.tag && voided.has(uid + '/' + String(b.tag).slice(0, 40)))) throw new Fail(409, '다른 기기가 먼저 저장했어요.', cur || { rev: 0, data: null });
  if (cur) { const was = sum(cur.data), is = sum(b.data); keepOld(uid, pid, cur, b.mark === 'merge' || b.mark === 'back' ? b.mark : is.right < was.right || is.mons < was.mons ? 'less' : '', now); }
  if (b.mark === 'merge' && goodData(b.mine)) keepOld(uid, pid, { rev, at: now, dev, data: b.mine }, 'mine', now);
  const next = Math.max(rev + 1, now), tag = String(b.tag || '').slice(0, 40), from = (t) => String(t).split('.')[0], head = { rev: next, at: now, dev, tags: [...((cur && cur.tags) || []).filter((x) => from(x[0]) !== from(tag)), ...(tag ? [[tag, next]] : [])].slice(-TAGS), cut: cur && fell(cur.data, b.data) ? next : (cur && cur.cut) || 0 };
  fs.mkdirSync(dirOf(uid), { recursive: true }); writeJson(saveOf(uid, pid), { ...head, data: b.data }); heads.set(uid + '/' + pid, { ...head, ...sum(b.data) });
  const p = getList(uid); if (!p.list.some((x) => x.id === pid)) { delete p.gone[pid]; p.list.push(card({ ...b.who, id: pid }, now)); setList(uid, p); }      // 다른 기기에서 지웠어도 여기서 계속 놀고 있으면 되살린다
  return { rev: next, at: now };
}
function putList(uid, b) {
  const p = getList(uid), now = Date.now(), time = (t) => Math.max(0, Math.min(Number(t) || 0, now));
  for (const [id, t] of Object.entries(b.gone && typeof b.gone === 'object' ? b.gone : {})) {
    const x = okPid(id) && p.list.find((y) => y.id === id); if (!x || x.at > time(t)) continue;
    const s = getSave(uid, id); if (s) { keepOld(uid, id, s, 'gone'); fs.unlinkSync(saveOf(uid, id)); heads.delete(uid + '/' + id); }      // 지운 친구의 기록도 두 달은 남는다
    p.list = p.list.filter((y) => y !== x); p.gone[id] = { at: time(t), name: x.name, avatar: x.avatar };
  }
  for (const x of Array.isArray(b.list) ? b.list.slice(0, 50) : []) {
    if (!x || !okPid(x.id)) continue; const y = p.list.find((z) => z.id === x.id), v = card(x, time(x.at)); if (y ? v.at > y.at : !(p.gone[x.id] && p.gone[x.id].at >= v.at)) { if (y) Object.assign(y, v); else { p.list.push(v); delete p.gone[x.id]; } }
  }
  setList(uid, p); return p;
}
function overview({ a }) { const p = getList(a.uid); return { now: Date.now(), uid: a.uid, id: a.name, ...p, saves: Object.fromEntries(p.list.map((x) => [x.id, headOf(a.uid, x.id)])) }; }

// 예전 방식(공용 토큰)으로 NAS에 저장해 둔 기록을 첫 계정에 옮겨 담는다. 예전 파일은 그대로 둔다
function adopt(uid) {
  const names = readJson(fileFor('profiles.json'), {}).profiles, out = [], p = getList(uid);
  for (const f of fs.readdirSync(DATA_DIR)) {
    const m = /^save-([A-Za-z0-9_-]{1,40})\.json$/.exec(f), s = m && readJson(fileFor(f), null); if (!s || !goodData(s.data) || (!s.data.owned.length && !s.data.totalCorrect)) continue;
    const x = card({ ...((Array.isArray(names) && names.find((y) => y && y.id === m[1])) || { name: '예전 기록', avatar: '📦' }), id: m[1] }, 1);
    fs.mkdirSync(dirOf(uid), { recursive: true }); writeJson(saveOf(uid, m[1]), { rev: Date.now(), at: Number(s.updatedAt) || Date.now(), dev: '예전 NAS 기록', data: s.data }); p.list.push(x); out.push({ name: x.name, avatar: x.avatar, ...sum(s.data) });
  }
  if (out.length) setList(uid, p); return out;
}

// 예전 방식으로 연결한 기기인지. 토큰을 정하지 않은 서버는, 계정을 만든 다음부터 로그인한 사람만 쓸 수 있다
const legacy = (req) => (APP_TOKEN ? sameText(req.headers['x-app-token'] || '', APP_TOKEN) : !accounts().length);

// ---- 서버 주소를 브라우저로 열었을 때 --------------------------------------------
function page(res) {
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; frame-ancestors 'none'" });
  res.end(`<!DOCTYPE html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>학습 서버</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:linear-gradient(160deg,#1b2a4a,#0d1530);font-family:system-ui,-apple-system,"Apple SD Gothic Neo",sans-serif;color:#1b2a4a}
div{background:#fff;border-radius:20px;padding:30px 26px;width:min(86vw,380px);text-align:center;line-height:1.6;box-sizing:border-box}h1{font-size:21px;margin:0 0 8px}p{margin:8px 0;font-size:15px;color:#556}a{display:block;margin-top:18px;padding:15px;border-radius:14px;background:#3b6cff;color:#fff;font-weight:800;text-decoration:none;font-size:17px}b{color:#c0263e}</style>
<div><h1>✅ 학습 서버가 켜져 있어요</h1><p id="t">아래 단추를 누르면 이 NAS 주소가 게임에 저절로 들어가요. 아이디와 비밀번호만 넣으면 돼요.</p><a id="go" href="#">🎮 게임 열기</a></div>
<script>var s=location.protocol==='https:';document.getElementById('go').href=${JSON.stringify(APP_URL).replace(/</g, '\\u003c')}+(s?'#nas='+encodeURIComponent(location.origin):'');if(!s)document.getElementById('t').innerHTML='서버는 잘 켜져 있어요. 그런데 <b>https</b>로 시작하는 주소가 아니라서 게임이 연결할 수 없어요. 설치 안내서의 https 부분을 봐 주세요.'</script></html>`);
}

// ---- Claude 호출 공통 -------------------------------------------------------
// o: { max 가장 긴 길이(생각하는 데 쓰는 것까지), effort 얼마나 꼼꼼히: low|medium|high, think 답하기 전에 생각하기, schema 정해진 모양의 자료로 받기 } → { text } | { data } | { error }
const PLAIN = /haiku-4-5|sonnet-4-5|opus-4-[015]\b|claude-3/;      // '생각하기'와 '꼼꼼함' 설정을 받지 않는 옛 모델
const nap = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function callClaude(sys, user, { max = 4000, effort = 'low', think = false, schema = null } = {}) {
  const out = { ...(PLAIN.test(MODEL) ? {} : { effort }), ...(schema ? { format: { type: 'json_schema', schema } } : {}) };
  const ask = { model: MODEL, max_tokens: max, system: sys, messages: [{ role: 'user', content: user }], ...(think && !PLAIN.test(MODEL) ? { thinking: { type: 'adaptive' } } : {}), ...(Object.keys(out).length ? { output_config: out } : {}) };
  for (let n = 0; ; n++) {
    let r, j; try { r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', signal: AbortSignal.timeout(120e3), headers: { 'content-type': 'application/json', 'x-api-key': API_KEY, 'anthropic-version': '2023-06-01' }, body: JSON.stringify(ask) }); j = await r.json(); } catch (e) { if (n < 1 && e.name !== 'TimeoutError') { await nap(800); continue; } return { error: e.name === 'TimeoutError' ? 'AI 선생님이 너무 오래 생각하고 있어요. 조금 뒤에 다시 해 주세요.' : 'AI 선생님과 연결하지 못했어요. NAS의 인터넷 연결을 확인해 주세요.' }; }
    if (!r.ok) {      // 붐비거나 잠깐 아픈 것이면 조금 쉬었다가 두 번까지 다시
      if (n < 2 && (r.status === 429 || r.status >= 500)) { await nap(Math.min(8, Number(r.headers.get('retry-after')) || 1 + n * 2) * 1000); continue; } const m = j && j.error ? j.error.message : r.status; console.log('[Claude 오류]', r.status, m);
      return { error: r.status === 401 ? 'Claude API 키가 맞지 않아요. keys.json을 확인해 주세요.' : r.status === 429 || r.status >= 500 ? '지금 AI 선생님을 찾는 사람이 많아요. 조금 뒤에 다시 해 주세요.' : `Claude 오류: ${m}` };
    }
    const t = (j.content || []).filter((b) => b.type === 'text'), why = j.stop_reason; if (why === 'refusal') return { error: 'AI 선생님이 답하지 못하는 내용이에요.' };
    if (schema) { try { if (why !== 'end_turn') throw new Error(why); return { data: JSON.parse(t[t.length - 1].text) }; } catch (e) { if (n < 1) continue; console.log('[Claude 모양 오류]', e.message); return { error: 'AI 선생님의 답이 이상해요. 다시 한번 해 주세요.' }; } }
    const text = t.map((b) => b.text).join('\n').trim(); return text ? { text } : { error: 'AI 선생님이 아무 말도 하지 않았어요. 다시 한번 해 주세요.' };
  }
}
// 하루에 쓸 수 있는 양. 문제가 생겨 끝없이 부르더라도 요금이 불어나지 않게 막는다
const spent = new Map();
function spend(who, cost) { const day = dayOf(Date.now()), k = who || 'old', u = spent.get(k), now = u && u.day === day ? u.n : 0; if (AI_DAY && now + cost > AI_DAY) throw new Fail(429, 'AI 선생님도 오늘은 쉬어야 해요. 내일 다시 만나요!', { why: 'ai-day' }); spent.set(k, { day, n: now + cost }); }

// ---- 학부모용 분석 리포트 ---------------------------------------------------
async function makeReport(name, analysis) {
  if (!API_KEY) return { error: 'NAS 서버에 ANTHROPIC_API_KEY가 설정되지 않았어요.' };
  const sys = `당신은 다정하고 통찰력 있는 초등 저학년 담임 선생님입니다. 학부모에게 아이의 학습 데이터를 바탕으로 짧고 따뜻한 한국어 리포트를 씁니다.
'능숙도'는 0~100점으로, 85점을 넘고 우두머리 도전에 이기면 그 단원을 통과합니다. '약한유형'은 요즘 자주 틀리는 문제의 종류입니다.
규칙: 칭찬과 강점 먼저, 그다음 취약점 2~3가지를 구체적으로(어떤 단원/유형), 마지막에 집에서 해볼 실천 팁 2~3가지. 자료에 없는 것은 짐작해서 쓰지 않습니다. 과장·전문용어 금지, 부드러운 존댓말, 이모지 약간. 6~10문장. 제목이나 별표(**) 같은 서식 없이 글만 씁니다.`;
  const user = `아이 이름: ${name || '아이'}\n학습 데이터(JSON):\n${JSON.stringify(analysis)}\n\n이 데이터를 분석해 학부모용 리포트를 작성해줘.`;
  try {
    const out = await callClaude(sys, user, { max: 6000, effort: 'medium' });
    return out.error ? out : { report: out.text };
  } catch (e) { return { error: '리포트 생성 실패: ' + e.message }; }
}

// ---- AI 선생님: 아이에게 문제를 눈높이로 설명 -------------------------------
// hint: 답을 말하지 않고 실마리만. way: 'easy' 더 쉽게 | 'other' 다른 방법으로. given: 아이가 이미 읽은 설명
const WAY = { easy: '아이가 앞의 설명을 읽고도 어려워해. 더 작은 수나 더 익숙한 물건으로 바꾼 예를 먼저 하나 보여 주고, 그다음 이 문제로 돌아와.', other: '앞의 설명과는 다른 방법으로 설명해. (예: 그림을 떠올리기, 거꾸로 생각하기, 이야기로 바꾸기)' };
async function makeExplain(b) {
  if (!API_KEY) return { error: 'NAS 서버에 ANTHROPIC_API_KEY가 설정되지 않았어요.' };
  const cut = (x, n) => String(x == null ? '' : x).slice(0, n), sys = `너는 아주 다정하고 친근한 초등학교 선생님이야. ${b.hint ? "아이가 방금 틀린 문제를 '스스로' 풀 수 있게 도와줘." : '아이가 풀고 있는(또는 틀린) 문제를 쉽고 재미있게 설명해 줘.'}
규칙:
- 따뜻한 반말로, 아이에게 직접 말하듯이. 네 말은 소리로도 읽어 주니까 별표나 표 같은 서식, 어려운 기호 없이 글만 써.
${b.hint ? '- ⛔ 정답을 절대 말하지 마. 어느 보기인지 알 수 있는 말도 하지 마. 어떻게 생각하면 되는지 실마리만 줘.\n- 짧고 쉽게 2~3문장. 마지막에 응원 한마디. 이모지 1개.' : '- 답이 왜 그렇게 되는지 과정을 아주 작은 단계로 차근차근.\n- 아이가 틀린 답을 골랐으면, 왜 그렇게 생각하기 쉬운지 다정하게 짚어 줘.\n- 짧고 쉬운 문장으로 3~5문장. 마지막에 한 문장으로 응원. 이모지 1~2개.'}
- 이 단원을 배우는 아이가 아는 말만 써.${WAY[b.way] ? `\n- ${WAY[b.way]}` : ''}`;
  const parts = [b.name && `아이 이름: ${cut(b.name, 20)}`, b.subject && `과목: ${SUB_LABEL[b.subject] || cut(b.subject, 20)}`, b.unit && `단원: ${cut(b.unit, 60)}`, `문제: ${cut(b.question, 1200)}`, Array.isArray(b.choices) && b.choices.length && `보기: ${b.choices.slice(0, 8).map((x) => cut(x, 80)).join(' / ')}`, `정답: ${cut(b.correctAnswer, 200)}`, b.studentAnswer != null && String(b.studentAnswer) !== String(b.correctAnswer) && `아이가 고른 답(틀림): ${cut(b.studentAnswer, 200)}`, b.given && `아이가 이미 읽은 설명: ${cut(b.given, 800)}`];
  try { const out = await callClaude(sys, `${parts.filter(Boolean).join('\n')}\n\n이 문제를 아이가 이해할 수 있게 ${b.hint ? '실마리를 줘' : '설명해 줘'}.`, { max: 3000 }); return out.error ? out : { explain: out.text }; } catch (e) { return { error: '설명 생성 실패: ' + e.message }; }
}

// ---- AI 선생님: 약한 유형의 새 문제 -----------------------------------------
// b: { subject, unit 단원, grade 학년, kinds [{ k 유형, r 맞힌 비율 }], samples [{ q, c, a }], missed [{ q, a, w 아이가 고른 답 }], n }
// 만든 다음 답을 가리고 따로 다시 풀게 해서, 두 답이 같고 아이에게 알맞다고 한 문제만 보낸다.
const str = { type: 'string' }, int = { type: 'integer' }, obj = (p) => ({ type: 'object', properties: p, required: Object.keys(p), additionalProperties: false }), arr = (items) => ({ type: 'array', items });
const MAKE = obj({ questions: arr(obj({ kind: int, question: str, choices: arr(str), answer: str, hint: str, why: str })) }), SOLVE = obj({ results: arr(obj({ no: int, pick: int, good: { type: 'boolean' } })) });
const tidy = (x, n) => String(x == null ? '' : x).replace(/[<>]/g, '').replace(/\*\*/g, '').replace(/[ \t]+/g, ' ').trim().slice(0, n), same = (x) => String(x).replace(/\s+/g, '');
async function makePractice(b) {
  if (!API_KEY) return { error: 'NAS 서버에 ANTHROPIC_API_KEY가 설정되지 않았어요.' };
  const list = (x, n) => (Array.isArray(x) ? x.filter((y) => y != null).slice(0, n) : []), n = Math.max(3, Math.min(10, b.n | 0 || 8)), kinds = list(b.kinds, 12).map((x) => ({ k: tidy(x && x.k, 30), r: Number(x && x.r) })).filter((x) => x.k), unit = tidy(b.unit, 60), sub = SUB_LABEL[b.subject] || '공부', grade = tidy(b.grade, 20); if (!unit || !kinds.length) return { error: '단원 정보가 없어요.' };
  const sys = `너는 한국 초등학생이 쓰는 학습 앱의 문제를 만드는 선생님이야. 아이가 자주 틀리는 유형을 집중해서 연습할 수 있게, 네 개의 보기 가운데 하나를 고르는 문제를 만들어.
지킬 것:
- 맞는 보기는 딱 하나. 나머지 세 개는 아이가 정말로 하기 쉬운 실수에서 나온 그럴듯한 답으로. answer는 choices 가운데 하나를 글자 그대로 옮겨 적어.
- 그 단원과 그 앞에서 배운 것만으로 풀 수 있게. 예시 문제의 어려움에 맞추되, 묻는 방법은 문제마다 다르게(그대로 묻기, 이야기 속에서 묻기, 틀린 곳 찾기, 거꾸로 묻기, 까닭 묻기). 수나 이름만 바꾼 문제를 되풀이하지 마.
- 그림이나 소리 없이 글만으로 풀 수 있어야 해. 사실을 묻는 문제는 교과서에 나오는 확실한 사실만.
- 문제(question)와 풀이(why)는 '~해요' 말투, 힌트(hint)는 다정한 반말. 문제는 세 문장까지, 힌트는 한 문장, 풀이는 두 문장까지. 힌트에는 답을 말하지 마.
- 별표, 표, 수식 기호($) 같은 서식을 쓰지 마. 곱셈은 ×, 나눗셈은 ÷, 분수는 3/4처럼 써. 이야기에 사람이 나오면 '민준', '서연', '하준' 같은 흔한 이름으로.
- kind에는 아래 유형 목록의 번호를 적어.`;
  const one = (x) => `· ${tidy(x.q, 300).replace(/\n+/g, ' ')}${Array.isArray(x.c) ? ` [${x.c.slice(0, 5).map((y) => tidy(y, 40)).join(' / ')}]` : ''} → ${tidy(x.a, 60)}${x.w != null ? ` (아이가 고른 답: ${tidy(x.w, 60)})` : ''}`;
  const user = `과목: ${sub}\n단원: ${unit}${grade ? ` (${grade})` : ''}\n\n유형 목록(위에 있을수록 더 연습해야 해):\n${kinds.map((x, i) => `${i + 1}. ${x.k}${typeof x.r === 'number' ? ` — 아이가 요즘 열에 ${Math.round(x.r * 10)}번 맞힘` : ' — 아직 풀어 보지 않음'}`).join('\n')}\n\n이 단원의 예시 문제(이대로 베끼지 마):\n${list(b.samples, 8).map(one).join('\n')}${list(b.missed, 6).length ? `\n\n아이가 요즘 틀린 문제:\n${list(b.missed, 6).map(one).join('\n')}` : ''}\n\n새 문제 ${n + 2}개를 만들어 줘.`;
  const made = await callClaude(sys, user, { max: 12000, effort: 'medium', think: true, schema: MAKE }); if (made.error) return made;
  const seen = new Set(), ok = list(made.data.questions, 14).map((q) => ({ kind: (kinds[(q.kind | 0) - 1] || kinds[0]).k, text: tidy(q.question, 400), choices: list(q.choices, 6).map((c) => tidy(c, 80)), answer: tidy(q.answer, 80), hint: tidy(q.hint, 200), why: tidy(q.why, 300) }))
    .filter((q) => q.text.length > 3 && q.choices.length === 4 && q.choices.every(Boolean) && new Set(q.choices.map(same)).size === 4 && q.choices.includes(q.answer) && q.why && !seen.has(same(q.text)) && seen.add(same(q.text)) && !/\$|\\|그림에서|다음 그림|들려/.test(q.text)); if (!ok.length) return { error: 'AI 선생님이 알맞은 문제를 만들지 못했어요. 다시 한번 해 주세요.' };
  const sheet = ok.map((q) => { const k = q.choices.map((c) => [Math.random(), c]).sort((x, y) => x[0] - y[0]).map((x) => x[1]); return { ...q, choices: k }; });      // 보기를 섞어, 늘 같은 자리의 답을 고르는 것으로는 맞을 수 없게
  const done = await callClaude(`너는 초등학생용 문제집을 검토하는 선생님이야. 문제마다 처음부터 스스로 풀어서 pick에 맞는 보기의 번호(1~4)를 적어. 맞는 보기가 없거나 둘 이상이면 0. good에는 다음을 모두 지킨 문제면 true, 하나라도 어기면 false: 글만으로 풀 수 있다, 답이 하나로 정해진다, 사실이 정확하다, '${sub} · ${unit}'까지 배운 아이가 풀 수 있다, 한국어가 자연스럽다.`,
    sheet.map((q, i) => `[${i + 1}] ${q.text}\n${q.choices.map((c, k) => `  ${k + 1}) ${c}`).join('\n')}`).join('\n\n'), { max: 12000, effort: 'medium', think: true, schema: SOLVE }); if (done.error) return done;
  const good = new Map(list(done.data.results, 20).map((r) => [r.no, r])), out = sheet.filter((q, i) => { const r = good.get(i + 1); return r && r.good && q.choices[r.pick - 1] === q.answer; }).slice(0, n); console.log(`[AI 문제] ${sub} · ${unit}: ${ok.length}개 가운데 ${out.length}개`);
  return out.length >= 2 ? { list: out } : { error: 'AI 선생님이 알맞은 문제를 만들지 못했어요. 다시 한번 해 주세요.' };
}

// ---- AI 선생님: 오늘의 조언 -------------------------------------------------
// b: { data 능숙도 요약, options [{ t 할 수 있는 공부 }] } → { kid 아이에게, parent 부모에게, next [{ i 고른 공부의 차례, why }] }
const COACH = obj({ kid: str, parent: str, next: arr(obj({ no: int, why: str })) });
async function makeCoach(b) {
  if (!API_KEY) return { error: 'NAS 서버에 ANTHROPIC_API_KEY가 설정되지 않았어요.' };
  const opts = (Array.isArray(b.options) ? b.options : []).slice(0, 14).map((x) => tidy(x && x.t, 100)).filter(Boolean); if (!opts.length) return { error: '고를 공부가 없어요.' };
  const sys = `너는 한 아이의 학습을 꾸준히 지켜보는 다정한 선생님이야. 학습 기록을 보고 오늘 무엇을 하면 좋을지 정해 줘.
기록 읽는 법: 능숙도는 0~100점(85점쯤이면 단원 통과에 도전), 약한유형은 요즘 자주 틀리는 문제의 종류, 되짚을단원은 잊어버리기 전에 다시 볼 때가 된 것.
고르는 법: 앞 단원이 흔들려서 지금 단원이 막히면 앞 단원부터. 약한 유형이 뚜렷하면 그것부터. 되짚을 것이 많으면 되짚기부터. 지금 단원을 아주 쉽게 풀고 있으면(능숙도가 높고 요즘 거의 다 맞힘) 학년에 얽매이지 말고 건너뛰기 시험이나 다음 단원으로.
- next: 할 수 있는 공부 목록에서 번호로 1~3개, 중요한 것부터. why는 그 까닭을 부모에게 존댓말 한 문장으로.
- kid: 아이에게 하는 말. 다정한 반말 두 문장. 요즘 잘한 것 하나를 콕 집어 칭찬하고, 오늘 할 것을 알려 줘. 점수나 퍼센트는 말하지 마.
- parent: 부모에게 하는 말. 부드러운 존댓말 3~4문장. 잘하는 것, 막힌 곳과 짐작되는 까닭, 집에서 5분 안에 도와줄 방법 하나.
기록에 없는 것은 쓰지 마. 별표나 제목 같은 서식 없이 글만 써.`;
  const out = await callClaude(sys, `학습 기록(JSON):\n${JSON.stringify(b.data || {}).slice(0, 12000)}\n\n할 수 있는 공부:\n${opts.map((t, i) => `${i + 1}. ${t}`).join('\n')}`, { max: 6000, effort: 'medium', think: true, schema: COACH }); if (out.error) return out;
  const d = out.data, used = new Set(); return { kid: tidy(d.kid, 300), parent: tidy(d.parent, 900), next: (d.next || []).filter((x) => x.no >= 1 && x.no <= opts.length && !used.has(x.no) && used.add(x.no)).slice(0, 3).map((x) => ({ i: x.no - 1, why: tidy(x.why, 200) })) };
}

// ---- ElevenLabs 음성(읽어주기) — 같은 문장은 파일 캐시로 재사용 -------------
async function makeTts(text, voice) {
  if (!TTS_KEY) return { status: 501, error: 'NAS 서버에 ELEVENLABS_API_KEY가 설정되지 않았어요.' };
  const vid = (voice && /^[A-Za-z0-9]+$/.test(voice)) ? voice : TTS_VOICE;
  const hash = crypto.createHash('sha1').update(vid + '|' + TTS_MODEL + '|' + text).digest('hex');
  const cacheFile = path.join(TTS_DIR, hash + '.mp3');
  try { const buf = fs.readFileSync(cacheFile); if (buf && buf.length) return { status: 200, audio: buf }; } catch {}
  try {
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${vid}?output_format=mp3_44100_128`, {
      method: 'POST',
      headers: { 'xi-api-key': TTS_KEY, 'content-type': 'application/json', accept: 'audio/mpeg' },
      body: JSON.stringify({ text, model_id: TTS_MODEL, voice_settings: { stability: 0.45, similarity_boost: 0.8, style: 0.25, use_speaker_boost: true } }),
    });
    if (!r.ok) { const t = await r.text().catch(() => ''); return { status: 502, error: `TTS 오류 ${r.status}: ${t.slice(0, 200)}` }; }
    const buf = Buffer.from(await r.arrayBuffer());
    try { fs.writeFileSync(cacheFile, buf); } catch {}
    return { status: 200, audio: buf };
  } catch (e) { return { status: 502, error: '음성 생성 실패: ' + e.message }; }
}

// ---- 주간 리포트 ------------------------------------------------------------
// 저장된 세이브(state)의 문제 로그로 '이번 주' 학습을 분석한다(클라이언트 analytics와 별개의 가벼운 버전).
function serverAnalysis(state, days) {
  const now = Date.now();
  const since = now - days * 864e5;
  const log = Array.isArray(state.log) ? state.log.filter((e) => e && typeof e.t === 'number') : [];
  const week = log.filter((e) => e.t >= since);
  const prev = log.filter((e) => e.t >= since - days * 864e5 && e.t < since);
  const acc = (arr) => (arr.length ? Math.round((arr.filter((e) => e.correct).length / arr.length) * 100) : 0);

  const bySub = {};
  for (const e of week) { const s = e.subject || e.subjectTag || '기타'; (bySub[s] = bySub[s] || []).push(e); }
  const 과목별 = Object.entries(bySub).map(([s, arr]) => ({ 과목: SUB_LABEL[s] || s, 문제수: arr.length, 정답률: acc(arr) }));

  const bySkill = {};
  for (const e of week) { if (!e.skillId || e.skillId === 'rnd') continue; const s = e.subject || e.subjectTag, k = `${SUB_LABEL[s] || s || ''} · ${(UNITS[s] || {})[e.skillId] || e.skillId}`; (bySkill[k] = bySkill[k] || []).push(e); }
  const 취약단원 = Object.entries(bySkill)
    .filter(([, arr]) => arr.length >= 4 && acc(arr) < 70)
    .map(([id, arr]) => ({ 단원: id, 정답률: acc(arr), 문제수: arr.length }))
    .sort((a, b) => a.정답률 - b.정답률).slice(0, 5);

  const 공부한날 = new Set(week.map((e) => dayOf(e.t))).size, st = state.study && typeof state.study === 'object' ? state.study : {}, from = dayOf(since + DAY), late = (o) => Object.entries(o && typeof o === 'object' ? o : {}).filter(([k]) => k >= from);
  const 통과단원 = Object.entries(state.subjects || {}).map(([s, x]) => [SUB_LABEL[s] || s, Object.values((x && x.skills) || {}).filter((k) => k && k.mastered).length]).filter((x) => x[1]).map(([k, n]) => `${k} ${n}개`);
  return {
    이번주: { 문제수: week.length, 정답률: acc(week), 공부한날, 공부방시간분: Math.round(late(st.min).reduce((n, x) => n + (Number(x[1]) || 0), 0)), 오늘의공부를다한날: late(st.stamps).length, 배운수업: Object.values(st.lessons || {}).filter((x) => x && x.d >= from).length },
    지난주: { 문제수: prev.length, 정답률: acc(prev) },
    과목별, 취약단원, 통과단원,
    누적: { 정답: state.totalCorrect || 0, 오답: state.totalWrong || 0, 보유포켓몬: (state.owned || []).length, 연속학습일: state.streak || 0 },
  };
}

async function makeWeeklyReport(name, analysis) {
  if (!API_KEY) return { error: 'ANTHROPIC_API_KEY 미설정' };
  const sys = `당신은 다정한 초등 저학년 담임 선생님입니다. 학부모에게 '지난 한 주' 아이의 학습을 짧고 따뜻한 한국어로 요약해 주세요.
규칙: (1) 이번 주에 얼마나/꾸준히 했는지 칭찬 먼저 (2) 지난주 대비 좋아진 점이나 잘한 과목 (3) 더 연습하면 좋은 단원 1~2가지 (4) 집에서 해볼 짧은 팁 1~2가지. 부드러운 존댓말, 이모지 약간, 5~8문장. 데이터가 적으면 격려 위주로. 제목이나 별표(**) 같은 서식 없이 글만 씁니다.`;
  const user = `아이 이름: ${name || '아이'}\n분석 주기: 최근 ${WEEKLY_DAYS}일\n데이터(JSON):\n${JSON.stringify(analysis)}\n\n이 데이터를 바탕으로 주간 리포트를 작성해줘.`;
  try {
    const out = await callClaude(sys, user, { max: 6000, effort: 'medium' });
    return out.error ? out : { report: out.text };
  } catch (e) { return { error: '주간 리포트 생성 실패: ' + e.message }; }
}

async function postWebhook(text) {
  if (!WEEKLY_WEBHOOK) return false;
  try {
    // content: 디스코드 / text: 슬랙 — 둘 다 넣어 어느 쪽이든 동작하게.
    const r = await fetch(WEEKLY_WEBHOOK, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: '학습 리포트', content: String(text).slice(0, 1900), text: String(text).slice(0, 3500) }),
    });
    return r.ok;
  } catch { return false; }
}

// 모든 프로필(uid를 주면 그 계정의 프로필)을 분석→리포트→(웹훅 발송)+서버 저장. 이번 주 활동이 없는 프로필은 건너뜀.
async function runWeekly(uid) {
  const kids = [], old = readJson(fileFor('profiles.json'), {}).profiles;
  for (const a of accounts()) if (!uid || a.uid === uid) for (const p of getList(a.uid).list) kids.push({ p, save: getSave(a.uid, p.id), out: path.join(dirOf(a.uid), `weekly-${p.id}.json`) });
  if (!accounts().length && Array.isArray(old)) for (const p of old) kids.push({ p, save: readJson(fileFor(`save-${safeId(p.id)}.json`), null), out: fileFor(`weekly-${safeId(p.id)}.json`) });
  const reports = [];
  for (const { p, save, out: file } of kids) {
    const state = save && save.data;
    if (!state) continue;
    const analysis = serverAnalysis(state, WEEKLY_DAYS);
    if ((analysis.이번주.문제수 || 0) === 0) continue;
    const out = await makeWeeklyReport(p.name, analysis);
    const report = out.report || `(${out.error || '리포트 생성 실패'})`;
    const rec = { name: p.name, report, analysis, at: Date.now() };
    writeJson(file, rec);
    reports.push({ id: p.id, ...rec });
  }
  let delivered = false;
  if (reports.length && WEEKLY_WEBHOOK) {
    const body = reports.map((r) => `📅 ${r.name} · 주간 학습 리포트\n${r.report}`).join('\n\n────────\n\n');
    delivered = await postWebhook(body);
  }
  writeJson(fileFor('weekly-state.json'), { lastRun: Date.now() });
  return { count: reports.length, delivered };
}

// AI가 하는 일은 1분을 넘기기도 한다. 중간의 프록시(보통 60초)나 아이폰이 끊지 않게 빈칸을 조금씩 보내며 기다린다. 200으로 먼저 시작했으므로 잘못되면 내용의 error로 알린다
async function slow(res, work) {
  cors(res); res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' }); res.write(' '); const beat = setInterval(() => res.write(' '), 8000);
  let out; try { out = await work(); } catch (e) { console.log('[AI 오류]', e.message); out = { error: 'AI 선생님이 일을 마치지 못했어요. 조금 뒤에 다시 해 주세요.' }; } clearInterval(beat); res.end(JSON.stringify(out));
}

async function route(req, res) {
  const url = new URL(req.url, 'http://x'), p = url.pathname, m = req.method, q = (k) => url.searchParams.get(k) || '';
  if (p === '/' && m === 'GET') return page(res);
  if (p === '/api/health') { let first = false; try { first = !accounts().length; } catch { /* 계정 파일이 깨짐 */ } return send(res, 200, { ok: true, v: V, first, explain: !!API_KEY, ai: API_KEY ? 2 : 0, tts: !!TTS_KEY }); }

  // 계정
  if (p === '/api/signup' && m === 'POST') return send(res, 200, await signup(req, await body(req, 2e4)));
  if (p === '/api/login' && m === 'POST') return send(res, 200, await login(req, await body(req, 2e4)));
  if (p === '/api/newpw' && m === 'POST') return send(res, 200, await newPw(req, await body(req, 2e4)));

  // 내 기록(로그인한 사람만)
  const me = who(req);
  if (p === '/api/logout' && m === 'POST') { if (me) { me.a.keys = me.a.keys.filter((k) => k !== me.k); saveBook(); } return send(res, 200, { ok: true }); }
  if (p === '/api/my' || p.startsWith('/api/my/')) {
    if (!me) throw new Fail(401, '다시 로그인해 주세요.', { why: 'login' }); const uid = me.a.uid;
    if (p === '/api/my' && m === 'GET') return send(res, 200, overview(me));
    if (p === '/api/my/profiles' && m === 'PUT') { putList(uid, await body(req)); return send(res, 200, overview(me)); }
    const pid = needPid(q('id'));
    if (p === '/api/my/head' && m === 'GET') return send(res, 200, ask(uid, pid, q('no').slice(0, 40)));
    if (p === '/api/my/save' && m === 'GET') return send(res, 200, q('old') ? getOld(uid, pid, q('old')) : getSave(uid, pid) || { rev: 0, data: null });
    if (p === '/api/my/save' && m === 'PUT') { const b = await body(req); return send(res, 200, putSave(uid, pid, b, me.k.dev)); }
    if (p === '/api/my/old' && m === 'GET') return send(res, 200, { list: oldList(uid, pid) });
    throw new Fail(404, 'not found');
  }

  // 예전 방식(공용 토큰)의 진도 저장. 로그인한 사람도 남의 예전 기록은 볼 수 없다
  const old = legacy(req);
  if (p === '/api/profiles' || p === '/api/save') {
    if (!old) throw new Fail(401, '인증 실패(앱 토큰 불일치)'); const f = fileFor(p === '/api/save' ? `save-${safeId(q('id'))}.json` : 'profiles.json');
    if (m === 'GET') return send(res, 200, readJson(f, null) || (p === '/api/save' ? { data: null, updatedAt: 0 } : { profiles: [], activeId: null, updatedAt: 0 }));
    if (m === 'PUT') { const b = await body(req); b.updatedAt = b.updatedAt || Date.now(); writeJson(f, b); return send(res, 200, { ok: true }); }
  }
  if (!me && !old) throw new Fail(401, '먼저 로그인해 주세요.', { why: 'login' });

  // 분석 리포트
  const uid = me ? me.a.uid : '';
  if (p === '/api/report' && m === 'POST') {
    const b = await body(req); if (API_KEY) spend(uid, 3);
    return slow(res, () => makeReport(b.name, b.analysis || {}));
  }

  // AI 선생님: 문제 설명
  if (p === '/api/explain' && m === 'POST') {
    const b = await body(req);
    if (!b || !b.question) return send(res, 400, { error: '문제 정보가 없어요.' }); if (API_KEY) spend(uid, 1);
    return slow(res, () => makeExplain(b));
  }

  // AI 선생님: 약한 유형의 새 문제, 오늘의 조언
  if ((p === '/api/practice' || p === '/api/coach') && m === 'POST') { const b = (await body(req)) || {}, make = p === '/api/practice'; if (API_KEY) spend(uid, make ? 8 : 3); return slow(res, () => (make ? makePractice : makeCoach)(b)); }

  // 주간 리포트 지금 보내기(앱의 '지금 보내기' 버튼)
  if (p === '/api/weekly/run' && m === 'POST') {
    if (!API_KEY) return send(res, 502, { error: 'NAS 서버에 ANTHROPIC_API_KEY가 설정되지 않았어요.' });
    spend(uid, 3); return slow(res, async () => { const out = await runWeekly(me && me.a.uid); return { sent: true, count: out.count, delivered: out.delivered }; });
  }
  // 저장된 주간 리포트 조회(선택)
  if (p === '/api/weekly' && m === 'GET') {
    const id = safeId(q('id'));
    return send(res, 200, readJson(me ? path.join(dirOf(me.a.uid), `weekly-${id}.json`) : fileFor(`weekly-${id}.json`), null) || { report: null });
  }

  // 읽어주기(자연스러운 음성) — mp3 반환
  if (p === '/api/tts' && m === 'POST') {
    const b = await body(req);
    if (!b || !b.text) return send(res, 400, { error: 'text 없음' });
    const out = await makeTts(String(b.text).slice(0, 800), b.voice);
    if (out.status === 200) {
      cors(res);
      res.writeHead(200, { 'content-type': 'audio/mpeg', 'cache-control': 'public, max-age=86400' });
      return res.end(out.audio);
    }
    return send(res, out.status, { error: out.error || 'TTS 실패' });
  }

  throw new Fail(404, 'not found');
}
const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') { cors(res); res.writeHead(204); return res.end(); }
  try { await route(req, res); }
  catch (e) {
    const known = e instanceof Fail; if (!known) console.log('[오류]', req.method, String(req.url).split('?')[0], e.message);
    if (res.headersSent) { res.destroy(); return; } if (e.code === 413) { res.setHeader('connection', 'close'); res.on('finish', () => req.destroy()); }
    send(res, known ? e.code : 500, { error: known ? e.message : '서버에 문제가 생겼어요.', ...(known ? e.more : {}) });
  }
});

// 주간 리포트 자동 발송: 6시간마다 '마지막 발송 후 WEEKLY_DAYS일이 지났는지' 확인해 자동 실행.
function scheduleWeekly() {
  if (!API_KEY) return; // 분석엔 Claude 키 필요
  const tick = async () => {
    try {
      const st = readJson(fileFor('weekly-state.json'), { lastRun: 0 });
      if (Date.now() - (st.lastRun || 0) >= WEEKLY_MS) {
        const out = await runWeekly();
        console.log(`[주간리포트] 자동 실행 — ${out.count}명 분석, 발송 ${out.delivered ? 'OK' : '없음/실패'}`);
      }
    } catch (e) { console.log('[주간리포트] 오류:', e.message); }
  };
  setInterval(tick, 6 * 3600 * 1000);
  setTimeout(tick, 30 * 1000); // 시작 30초 뒤 1회 점검
}

server.listen(PORT, () => {
  console.log(`[학습서버] 버전 ${V}, 포트 ${PORT}, 데이터 ${DATA_DIR}, 모델 ${MODEL}`);
  console.log(`  AI 선생님: ${API_KEY ? 'ON' : 'OFF(키 없음)'} · 음성(ElevenLabs): ${TTS_KEY ? 'ON' : 'OFF(키 없음)'}`);
  console.log(`  주간 리포트: ${API_KEY ? `ON(${WEEKLY_DAYS}일 주기)` : 'OFF(키 없음)'} · 발송: ${WEEKLY_WEBHOOK ? '웹훅 설정됨' : '미설정(서버 저장만)'}`);
  let n = -1; try { n = accounts().length; } catch (e) { console.log('  ⚠️ 계정 파일(accounts.json)을 읽을 수 없어요:', e.message); }
  const c = signupCode(); console.log(`  계정 ${n < 0 ? '?' : n}개 · 가입 코드: ${c.slice(0, 4)}-${c.slice(4)} (${CODE})`);
  scheduleWeekly();
});
