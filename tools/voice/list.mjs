// 사람 같은 목소리로 미리 만들어 둘 문장 고르기 → tools/voice/out/list.json
//   node tools/voice/list.mjs [문제 몇 시간어치(14)] [한 단원에서 뽑아 볼 문제 수(3000)]
// 한 줄: [이름표, 묶음 이름, [[언어, 글]…], 다듬는 횟수].  앞에 있을수록 자주 듣는 말이라, 중간에 멈춰도 값진 것부터 남는다.
// 아이 이름이 들어가는 문장은 미리 만들 수 없어서 뺀다(그런 말은 휴대폰이 그 자리에서 만들거나 휴대폰 목소리로 읽는다).
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
const HERE = new URL('.', import.meta.url), SRC = new URL('../../src/', HERE), HOURS = +(process.argv[2] || 14), COUNT = +(process.argv[3] || 3000);
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 }; globalThis.window = { addEventListener() {}, speechSynthesis: { getVoices: () => [] } }; globalThis.document = { addEventListener() {}, hidden: false, getElementById: () => null, querySelector: () => null };
const load = (f) => import(new URL(f, SRC)), text = (f) => readFileSync(new URL(f, SRC), 'utf8');
const { aloud, tagOf } = await load('aloud.js'), { kit } = await load('unitkit.js'), E = await load('engine.js'), C = await load('course.js'), T = await load('teach.js'), X = await load('creatures.js'), { Alpha } = await load('alpha.js');
const MV = await load('data/moves.js'), MS = await load('data/missions.js'), BS = await load('data/boss.js'), LG = await load('data/league.js'), Q = await load('pokequiz.js'), { SAMPLE } = await load('voiceview.js');

let seed = 0; const rng = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; Math.random = rng;
const EARLY = new Set(['예비초', '1학년', '첫걸음', '8급']), NAME = '하람', NUM = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'], { josa, typeLabel } = X, tail = (w, a, b) => josa(w, a, b).slice(w.length), 을 = (w) => `*${w}*${tail(w, '을', '를')}`, isKo = (t) => /[가-힣]/.test(t);
const mine = (r) => r.some((x) => x[1].includes(NAME)), secs = (r) => 0.45 + r.map((x) => x[1]).join('').replace(/[^가-힣A-Za-z]/g, '').length / (r.some((x) => x[0] === 'en') ? 7 : 5.2), engine = (s) => E.makeEngine(s, { current: 0, skills: {} }, NAME), heard = (t) => String(t).match(/'([A-Za-z][A-Za-z .'-]*)'/);
const have = new Map();                                        // 이름표 → [이름표, 묶음들, 토막들]
const put = (pack, t, lang) => { if (t) for (const r of aloud(lang === 'en-US' ? t : T.speakable(t), lang)) add(pack, r); }, add = (pack, r) => { if (mine(r)) return; const k = tagOf(r), o = have.get(k); if (o) o[1].add(pack); else have.set(k, [k, new Set([pack]), r]); };

// ---- 1. 정해진 말: 칭찬, 손 도구, 공부방, 단원 이름 ----
function lines() {
  for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') for (const e of [',', '!', '.', '']) add('W:abc', [['en', c + e]]);      // 알파벳을 이은 말은 글자마다 따로 읽는다(aloud.js의 spell)
  const say = (t) => put('line', t);
  ['맞아! 잘했어!', '바로 그거야!', '와, 정말 잘하는데?', '딱 맞혔어!', '좋아, 완벽해!', '맞았어!', '괜찮아, 다시 해 보자!', '아깝다! 한 번 더!', '천천히 다시 볼까?', '맞았어! 이제 알겠지?', '맞았어! 멋지다!', '정답! 최고야!', '좋아, 바로 그거야!', '와, 대단한데?', '천천히 다시 생각해 보자!', '정답을 같이 볼까?', '손으로 해 보자!', '보기는', '좋아! 하나 더 해 보자!', '잘 봐! 이렇게 하는 거야.', '다 배웠어! 오늘 배운 것을 공책에 적어 둘게.'].forEach(say);
  for (const r of aloud('둘 중 하나야: 가 아니면 나')) if (!/^[가나]\.$/.test(r[0][1])) add('line', r); add('line', aloud('무엇일까요? 보기는‖가‖나')[1]);
  for (const f of ['hands.js', 'code.js']) for (const m of text(f).matchAll(/(?:bad\(|\|\| |return |: |\? )'([가-힣][^'\n]*[가-힣][^'\n]*[!?.])'/g)) if (/\s/.test(m[1])) say(m[1]);
  const SH = C.COURSE_SUBJECTS.map((s) => X.SUBJECTS.find((x) => x.key === s).short), some = (n, l = SH) => (n ? l.flatMap((x, i) => some(n - 1, l.slice(i + 1)).map((y) => [x, ...y])) : [[]]), one2 = [...some(1), ...some(2)], join = (l) => (l.length === 2 ? `${josa(l[0], '과', '와')} ${l[1]}` : l.join(', ')), withJ = (l) => `*${join(l)}*${tail(l[l.length - 1], '을', '를')}`, DO = ['할 거야!', '했어!', '하고 *도장*을 받았어!'];
  for (const d of [...'월화수목금토일'].map((x) => `${x}요일`)) { say(`오늘은 *${d}*!`); say(`*${d}*!`); say(`*${d}*은 *쉬는 날*이었어.`); say(`*${d}*에는 아직 시간표가 없었어.`); }
  say('*복습하는 날*이야! 배운 것을 다시 보자! *쉬는 날*이야! 푹 쉬자! 푹 쉬면서 포켓몬이랑 놀자.'); for (const l of [...one2, ...some(3)]) say(`*${join(l)}* 하는 날이야!`);
  for (const l of one2) { for (const e of DO) say(`${withJ(l)} 공부${e}`); say(`${withJ(l)} 못 했어.`); for (const e of DO.slice(0, 2)) say(`*${l.join(', ')}* 공부와 *복습*을 ${e}`); } for (const e of DO) say(`*복습*을 ${e}`); for (const x of SH) { say(`*${x}*${tail(x, '은', '는')} 시간 날 때 해 보자.`); say(`${x} 공부를 시작해 볼까?`); }
  say('하루 공부를 다 하고 *도장*을 받았어! 괜찮아, 시간 날 때 해 보자! 오늘의 공부는 벌써 *다 했어!* 최고야! 안녕! 여기는 우리 *공부방*이야. 같이 배우고, 익히고, 그 힘으로 강한 포켓몬에게 도전하자! 공부를 하나 마칠 때마다 *배틀이 한 번* 열리고 *경험사탕*도 받아! 사탕을 먹이면 포켓몬이 쑥쑥 자라.');
  say('공부를 하나 마칠 때마다 *경험사탕*을 받아! *시간표*가 생겼어! 요일마다 배우는 과목이 달라. 오늘 공부를 모두 끝냈어! *최고야!* 이제 포켓몬을 만나러 가자! 내일은 무슨 날일까? 또 만나자! 내일은 *쉬는 날*이야. 푹 쉬자! 푹 쉬고 또 만나자! 잘하고 있어! 다음은 이거야!');
  say('전에 배운 것, 아직 기억나? 한번 *되짚어 보자!* 전에 틀린 문제를 *다시* 풀어 보자! 이제는 맞힐 수 있을걸? *우두머리*가 기다리고 있어! 배운 힘을 보여 주자! 요즘 조금 어려웠지? *수업*을 한 번 더 들어 보자! 자꾸 헷갈리는 문제가 있었지? *그것만 모아서* 풀어 보자!');
  for (let i = 5; i <= 100; i += 5) say(`벌써 *${i}일째* 만나는구나!`);
  for (let i = 1; i <= 10; i++) { say(`지난번에 남은 배틀은 *경험사탕 ${NUM[i]} 개*로 바꿔 뒀어!`); say(`모아 둔 도전권은 *경험사탕 ${NUM[i]} 개*로 바꿔 뒀어!`); say(`환상의 포켓몬 *${NUM[i]} 마리*와 친구가 됐어!`); if (i < 8) say(`한 주에 도장을 *${NUM[i]} 개* 모으면 환상의 포켓몬이 한 마리씩 찾아와!`); if (i < 9) say(`${i}개를 맞혔어!`); if (i < 4) say(`포켓몬이 강해져서 기회가 *${NUM[i]} 번* 늘었어!`); if (i > 1) say(`다 됐어! 너만을 위한 문제 *${i}개*야.`); }
  say('0개를 맞혔어! 틀린 것만 다시 배우면 금방 통과할 거야. 다음에는 누가 찾아올까? 자신 있게 도전하자! 포켓몬을 키우면 틀려도 되는 *기회*가 늘어나. 포켓몬을 키우면 *기회*도 늘어나! 오늘의 공부를 *모두* 해낸 선물이야! 상자를 눌러 봐. 선물이 가득해! 그리고 *환상의 포켓몬*이 다시 왔어! 그리고 *환상의 포켓몬*이 찾아왔어! 와, 선물이 가득해! 내일도 다 하면 또 받을 수 있어.');
  say('이미 아는 것이 많으면 *실력 알아보기*를 눌러 봐! 지금은 여기야! 준비됐어? 벌써 *통과한* 단원이야! 이제 우두머리에게 도전해서 친구로 만들어 보자. *다 배운* 단원이야! 다시 보고 싶으면 언제든지 골라 봐. 아직 조금 어려울 수 있어. 아직 *배우기*를 안 했네! 배우고 나면 훨씬 쉬워져. *배우기*부터 해 보자! 거의 다 됐어! 조금만 더 연습하면 우두머리에게 도전할 수 있어. 연습할수록 나무가 쑥쑥 자라! 다 자라면 우두머리에게 도전하자.');
  say('AI 선생님이 *새 문제*를 만들고 있어! 기다리는 동안 공책을 다시 볼까? 조금만 기다려 줘. 이번에는 잘 안 됐어. 내가 가진 문제로 연습하자! 나무가 다 자랐어! 오늘의 공부를 *모두* 끝냈어! 도장을 찍어 줄게. 정말 자랑스러워! 이제 배운 것을 연습해 보면 진짜 내 것이 돼! 틀렸던 문제를 모두 맞혔어! 이제 확실히 알겠지? 남은 문제는 다음에 또 풀어 보자! 조금 어려웠지? *배우기*를 한 번 더 보고 오면 훨씬 쉬워질 거야. 조금만 더 연습하면 완벽해! 틀린 것은 내일 한 번 더 보자. 나머지는 잘 기억하고 있어! 차근차근 잘하고 있어. 이대로 계속 가 보자!');
  say('우와! 벌써 다 알고 있었구나! 다음 단원으로 가자! 몇 문제만 풀어 보면 어디부터 배우면 좋을지 알 수 있어! 모르는 문제는 *모르겠어요*를 누르면 돼. 틀려도 괜찮아. 알아냈어! 앞의 단원은 이미 잘 알고 있네! 앞에서 배운 것도 같이 되짚으면 더 쉬워져. 네 실력을 인정한 거야! 아깝다! 조금만 더 연습하면 꼭 이길 수 있어! 조금 더 연습하면 이길 수 있어!');
  say('좋아! 쉬는 날에도 배우고 싶다니 정말 *멋져!* 하고 싶은 만큼만 하자. 틀린 문제가 하나도 없어! 정말 잘하고 있어. 좋아! 하나 더 찾아봐.'); for (let i = 1; i < 6; i++) say(`좋아! ${i}개 더 찾아봐.`);
  for (let i = 0; i <= 20; i++) for (const e of ['더 놓아 볼까?', '조금 빼 볼까?']) say(`지금은 ${i}개야. ${e}`); for (let i = 0; i <= 12; i++) for (const e of ['더 칠해', '조금 지워']) say(`지금은 ${i}칸이야. ${e} 볼까?`);
  for (const g of new Set(C.COURSE_SUBJECTS.flatMap((s) => C.COURSE[s].map((l) => l.grade)))) { const w = g.endsWith('급') ? `${g} 한자` : g === '도전' ? '도전 단계' : `${g === '중1' ? '중학교 1학년' : g} 공부`; say(`드디어 *${w}*를 시작해!`); }
  for (const s of C.COURSE_SUBJECTS) engine(s).levels.forEach((l) => { const n = l.label; for (const e of ['배워 보자!', '연습할 차례야!', '먼저 배우면 훨씬 쉬워져!']) say(`${을(n)} ${e}`); say(`*${n}*의 우두머리가 기다려!`); say(`*${n}*, 처음이지?`); say(`이제 *${n}*의 *우두머리*에게 도전할 수 있어!`); for (const k of l.lessons || []) say(`${을(C.lessonOf(k).title)} 배워 보자!`); });
  const al = new Alpha({ state: { currentSubject: 'math' } }), up = new Set(); for (const s of C.COURSE_SUBJECTS) C.COURSE[s].forEach((_, i) => { const d = al.defOf(s, i); if (d) say(`*${d.name}*${tail(d.name, '이', '가')} 우리 친구가 됐어!`); try { for (const l of al.steps(al.level(s, i))) up.add(l); } catch { /* 우두머리가 없는 단원 */ } });
  for (const l of up) for (const more of ['한 번 더 ', '한 번 ']) say(`*레벨 ${l}*${tail(`Lv.${l}`, '이', '가')} 되면 기회가 ${more}늘어나!`);
}
// ---- 2. 수업에 나오는 모든 말, 듣기 문제의 영어 ----
function lessons() {
  const walk = (pack, v) => { if (Array.isArray(v)) { if (typeof v[1] === 'number' && typeof v[2] === 'string' && isKo(v[2])) put(pack, v[2]); v.forEach((z) => walk(pack, z)); } else if (v && typeof v === 'object') { if (typeof v.say === 'string') put(pack, v.say, isKo(v.say) ? 'ko-KR' : 'en-US'); Object.values(v).forEach((z) => { if (Array.isArray(z)) walk(pack, z); }); } };
  for (const s of Object.keys(C.COURSE)) for (const l of engine(s).levels) {
    for (const k of l.lessons || []) { const L = C.lessonOf(k), pack = `L:${k}`;
      for (const st of L.steps) for (const y of typeof st === 'function' ? Array.from({ length: 12 }, () => { try { return st(rng); } catch { return null; } }) : [st]) if (y) { put(pack, y.ask || y.say || ''); for (const z of [y.h, y.ok, y.x]) put(pack, z); if (y.ask) put(pack, `정답은 *${y.a}*. ${y.x || ''}`); for (const d of y.do ? (Array.isArray(y.do[0]) ? y.do : [y.do]) : []) walk(pack, d); }
      put(pack, `오늘 배운 것! ${L.note.join('\n')}`); }
    for (let i = 0; i < COUNT * 0.3; i++) { const q = l.make(rng, NAME, 1 + i % 3, 1); if (!q) continue; const m = !q.say && heard(q.text), sp = q.say || (q.kind === 'trace' ? { text: q.glyph, lang: /[A-Za-z]/.test(q.glyph) ? 'en-US' : 'ko-KR' } : m ? { text: m[1], lang: 'en-US' } : null); if (sp) put(`${sp.lang === 'en-US' ? 'W' : 'E'}:${l.key || l.id}`, sp.text, sp.lang); }
  }
}
// 저절로 읽어 주는 단원의 활동(손으로 해 보기)에서 되풀이되는 말
function acts() {
  for (const s of Object.keys(C.COURSE)) for (const l of engine(s).levels) if (EARLY.has(l.grade)) { const n = new Map(); for (const f of l.acts || []) for (let i = 0; i < 400; i++) { let a; try { a = f(kit(rng, NAME)); } catch { a = null; } if (a) for (const t of [a.say, a.ok, a.h]) if (t) for (const r of aloud(T.speakable(t))) { const k = tagOf(r), o = n.get(k); if (o) o[0]++; else n.set(k, [1, r]); } }
    for (const [w, r] of n.values()) if (w > 2) add(`A:${l.key || l.id}`, r); }
}
// ---- 3. 배틀·미션·리그·포켓몬 퀴즈 ----
function battles() {
  const types = Object.keys(X.TYPE_META); put('X:0', SAMPLE);
  put('X:1', '우두머리가 나타났어! 어려운 문제 여섯 개를 맞히면 이길 수 있어. 어느 포켓몬과 도전할지 골라 보자! 저장했어! 이제 꺼도 돼. 다음에 또 만나! 어려운 문제에 도전! 맞히면 힘이 두 배가 돼! 누구를 내보낼까? 누구로 바꿀까? 챔피언은 여러 타입을 써. 여러 타입을 써. 정답을 맞히면 별이 모이고, 별 세 개가 모이면 합동 공격이 나가! 커다란 보스가 나타났어! 포켓몬 세 마리가 힘을 합쳐 싸우자! 보스가 다시 나타났어! 이번엔 이길 수 있어!');
  for (const t of types) { const L = typeLabel(t); put('X:1', `상대는 ${L} 타입이야. ${L} 타입에는 ${LG.strongTypes(t).map(typeLabel).join(', ')} 타입이 강해.`); } for (const d of BS.BOSSES) { const n = josa(d.name, '이', '가'); put('X:1', `커다란 ${n} 나타났어! ${n} 다시 나타났어!`); }
  const names = new Set(), walk = (v) => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') { if (typeof v.name === 'string') names.add(v.name); Object.values(v).forEach((x) => { if (typeof x === 'object') walk(x); }); } }; walk(MV.ALL); walk(MV.EXTRA); [...Object.values(MV.MAX), ...Object.values(MV.Z)].forEach((x) => names.add(x)); for (const n of names) put('X:2', `새 기술 ${josa(n, '을', '를')} 배웠어요!`);
  for (let l = 5; l <= 100; l++) put('X:3', `레벨 ${l}${tail(`Lv.${l}`, '이', '가')} 됐어요!`); put('X:3', '축하해요! 포켓몬이 진화했어요! 이제 진화할 수 있어요! 메가진화를 할 수 있어요! 거다이맥스를 할 수 있어요! 다이맥스를 할 수 있어요!');
  const mission = (k, needs, more = {}) => { for (const need of needs) put('X:4', `${MS.textOf({ k, need, ...more }).replace(/📝 /g, '')}.`); }; put('X:4', '오늘의 미션! 세 개를 모두 이루면 선물 상자를 열어요!'); mission('right', [10, 12, 15]); mission('combo', [3, 4, 5]); mission('review', [3]); for (const s of X.SUBJECTS) if (s.key !== 'random') mission('subject', [5], { s: s.key }); for (const t of types) mission('type', [1, 2], { t }); mission('catch', [1, 2, 3]); mission('new', [1, 2]); mission('power', [1, 2]); mission('super', [3]); mission('win', [2, 3, 4]); mission('care', [1]); mission('berry', [1]);
  put('X:1', text('bag.js').match(/'(오박사님의 선물이야![^']+)'/)[1]); for (const { key: s } of X.SUBJECTS) if (LG.hasLeague(s)) put('X:5', `${LG.regionOf(s)}${text('league.js').match(/`\$\{regionOf\(s\)\}(지방 졸업을 축하해![^`]+)`/)[1]}`);
  put('X:5', '축하해! 명예의 전당에 이름을 올렸어요! 배지 8개를 모두 모았어요! 이제 사천왕이에요! 사천왕을 모두 이겼어요! 이제 챔피언이에요!'); for (const { key: s } of X.SUBJECTS) if (LG.hasLeague(s)) { put('X:5', `${LG.regionOf(s)} 챔피언이 됐다!`); for (let i = 0; i < LG.STEPS; i++) { const o = LG.opponent(s, i); put('X:5', `${josa(o.name, '을', '를')} 또 이겼다!`); if (o.badge) put('X:5', `${josa(o.badge, '을', '를')} 얻었다!`); else if (i < LG.STEPS - 1) put('X:5', `사천왕 ${josa(o.name, '을', '를')} 이겼다!`); } } for (let i = 1; i < 8; i++) put('X:5', `배지를 ${i}개 모았어요!`); for (let i = 1; i < 4; i++) put('X:5', `사천왕을 ${i}명 이겼어요!`);
  for (const y of [...JSON.parse(text('pquiz.js').match(/YAY = (\[[^\]]+\])/)[1].replace(/'/g, '"')), '맞았어요! 이제 알겠지요?', '정답을 같이 볼까요?', '앗, 다시 생각해 볼까?', '모두 한 번에 맞혔어요!', '정말 잘 알아요!', '잘했어요!', '끝까지 풀었어요!']) put('X:6', y); for (let i = 0; i <= 5; i++) put('X:6', `5문제 중 ${i}개를 한 번에 맞혔어요.`); add('X:6', aloud('가‖보기는‖나')[1]);
  // 포켓몬 퀴즈는 여러 번 되풀이되는 문장과 포켓몬 이름만(나머지 문장은 거의 한 번씩만 나온다)
  const count = new Map(), see = (w, t) => { if (t) for (const r of new Map(aloud(t).map((x) => [tagOf(x), x])).values()) { const k = tagOf(r), c = count.get(k) || [0, r]; c[0] += w; count.set(k, c); } };
  for (const kind of Object.keys(Q.KINDS)) for (let i = 0; i < 200; i++) { const q = Q.makeQuiz({ kind, lv: 1 + i % 3, read: 1, rng }); if (!q) continue; const opts = q.ui === 'pick' && !q.ox && !['cho', 'count9'].includes(q.k) && q.cells.every((c) => c.t || c.ty) ? (q.cols === 1 ? q.cells.map((c, z) => `‖${z + 1}번‖${c.t}`).join('') : `‖보기는‖${q.cells.map((c) => c.t || typeLabel(c.ty)).join('‖')}`) : '';
    see(1, T.speakable([q.text, q.sub, ...(q.list || []), opts].filter(Boolean).join(' ').replace('⭕', '동그라미').replace('❌', '엑스'))); if (q.pre) see(1, T.speakable(q.pre.text)); if (typeof q.why === 'string') see(0.7, T.speakable(q.why)); const bad = q.cells.map((_, z) => z).filter((z) => !(q.ans || []).includes(z)); try { see(0.3, T.speakable(q.hint(bad.length ? bad[Math.floor(rng() * bad.length)] : 0, { k: 0, found: [] }))); see(0.2, T.speakable(q.hint(null, { k: 0, found: [] }))); } catch { /* 힌트가 없는 문제 */ } }
  for (const [w, r] of [...count.values()].sort((a, b) => b[0] / secs(b[1]) - a[0] / secs(a[1]))) if (w >= 1.5) add('Q:1', r); for (const p of Q.F.values()) put('Q:2', p.name);
}
// ---- 4. 문제·힌트·풀이: 단원마다 많이 뽑아 보고, 같은 시간을 들여 가장 자주 통째로 나오게 되는 것부터 ----
//   저절로 읽어 주는 단원(EARLY)이 먼저. 나머지 단원은 🔊를 누를 때와 틀린 뒤에만 읽으므로 값을 낮춘다
const WITH = new Set(['math', 'science', 'coding']);
function questions(s) {
  const all = []; for (const l of engine(s).levels) { const early = EARLY.has(l.grade), MANY = Math.round(COUNT / (early ? 1 : 3)), low = early ? 1 : 0.12;
    const U = new Map(), see = (w0, t) => { const w = w0 * low; if (!t) return; const a = aloud(t); if (!a.length || a.some(mine)) return; const id = a.map(tagOf).join(), u = U.get(id); if (u) u.w += w; else U.set(id, { w, r: a.map((r) => [tagOf(r), r, secs(r)]) }); };
    for (let i = 0; i < MANY; i++) { const q = l.make(rng, NAME, 1 + i % 3, 1); if (!q) continue; if (!q.say && q.kind !== 'trace' && !heard(q.text)) { const words = early && WITH.has(s) && (q.choices || []).some((c) => /[가-힣]{2}/.test(c) && !/\d/.test(c)) ? ` 보기는‖${q.choices.map((c) => T.speakable(c)).join('‖')}` : ''; see(early ? 1 : 0.5, T.speakable(q.text) + words); if (words) see(0.5, T.speakable(q.text)); }
      const wrong = (q.choices || []).filter((c) => String(c) !== String(q.answer)), v = wrong.length ? wrong[Math.floor(rng() * wrong.length)] : null; try { for (const [k, w] of [[1, 0.25], [2, 0.12]]) { const h = T.hintQuestion(q, k, v); if (h) see(w, h.speak); } } catch { /* 힌트가 없는 문제 */ } const x = T.explainQuestion(q); if (x) see(0.25, x.speak); }
    for (const f of l.acts || []) for (let i = 0; i < 200; i++) { let a; try { a = f(kit(rng, NAME)); } catch { a = null; } if (a) for (const t of [a.say, a.ok]) if (t) see(MANY / 1000 / l.acts.length, T.speakable(t)); }
    const got = new Set(have.keys()), gain = (u) => { const n = new Map(u.r.filter((x) => !got.has(x[0])).map((x) => [x[0], x[2]])), t = [...n.values()].reduce((a, b) => a + b, 0); return t ? u.w / MANY / t : Infinity; }, heap = [...U.values()].map((u) => [gain(u), u]).sort((a, b) => a[0] - b[0]);
    while (heap.length) { const [, u] = heap.pop(), n = gain(u), top = heap.length ? heap[heap.length - 1][0] : 0; if (n < 1e-5 && n >= top) break; if (n < top - 1e-12) { let lo = 0, hi = heap.length; while (lo < hi) { const m = (lo + hi) >> 1; if (heap[m][0] < n) lo = m + 1; else hi = m; } heap.splice(lo, 0, [n, u]); continue; } for (const [k, r] of u.r) if (!got.has(k)) { got.add(k); all.push([k, `E:${l.key || l.id}`, r, n]); } } }
  return all;
}

const part = (f, ...a) => { seed = 23; const n = have.size; const r = f(...a); if (have.size > n) console.log(`${f.name}: 문장 ${have.size - n}개`); return r; };
part(lines); part(lessons); part(acts); const packOf = (p) => (p.has('line') ? 'line' : p.size === 1 ? [...p][0] : 'both'), rank = { l: 0, L: 1, W: 2, E: 3, A: 4 }, first = [...have.values()].sort((a, b) => rank[[...a[1]][0][0]] - rank[[...b[1]][0][0]]), n1 = first.length; part(battles);
const list = [...first, ...[...have.values()].slice(n1)].map(([k, p, r]) => [k, packOf(p), r, [...p][0][0] === 'Q' ? 6 : 8]), more = Object.keys(C.COURSE).flatMap((s) => part(questions, s)).sort((a, b) => b[3] - a[3]), seen = new Set(have.keys()); let t = 0;
for (const [k, p, r] of more) { if (seen.has(k)) continue; if (t > HOURS * 3600) break; seen.add(k); t += secs(r); list.push([k, p, r, r.length === 1 && r[0][1].replace(/[^가-힣A-Za-z]/g, '').length < 3 ? 8 : 6]); }
mkdirSync(new URL('out/', HERE), { recursive: true }); writeFileSync(new URL('out/list.json', HERE), JSON.stringify(list)); console.log(`모두 ${list.length}문장, 어림 ${(list.reduce((a, x) => a + secs(x[2]), 0) / 3600).toFixed(1)}시간`);
