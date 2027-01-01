// 시간표: 요일마다(월~일), 그리고 날짜마다 무슨 과목을 할지. 계산만 한다(어른의 화면은 tableview.js, 아이의 이번 주 줄은 study.js).
//   state.study.set.table  [월, 화, 수, 목, 금, 토, 일] 저마다 과목들. 어른이 고친 적이 없으면 없다 → 추천 시간표를 그때그때 만든다(auto)
//   state.study.set.dates  { 날: 과목들 } 그날만 바꾼 것. 시간표보다 먼저 본다
//   state.study.did        { 날: { 과목: 마친 공부 수 } } 그날 한 것. 하기로 했는데 안 한 과목은 0
//   state.study.from       지금 시간표를 쓰기 시작한 날(그 앞의 날은 '못 한 공부'로 치지 않는다)
// 과목들이 비어 있으면 쉬는 날. 'rv'는 과목이 아니라 복습(배운 것 되짚기, 틀린 문제 다시 풀기, 그 주에 못 한 공부)
import { COURSE, COURSE_SUBJECTS } from './course.js';

export const RV = 'rv', WEEK = ['월', '화', '수', '목', '금', '토', '일'], STAMPS = 5;      // STAMPS: 환상의 포켓몬이 찾아오는 한 주의 도장 수(공부하는 날이 적으면 그만큼만, goal)
const ALL = [...COURSE_SUBJECTS, RV], KEEP = 70, obj = (o) => (o && typeof o === 'object' ? o : {}), setOf = (state) => obj(obj(state.study).set), didOn = (state, d) => obj(obj(obj(state.study).did)[d]), stamped = (state, d) => !!obj(obj(state.study).stamps)[d];
export const tidy = (l) => ALL.filter((s) => Array.isArray(l) && l.includes(s));      // 모르는 과목과 겹친 것을 버리고 늘 같은 차례로

// ---- 날짜('2026-12-31') --------------------------------------------------------
const noon = (key) => Date.parse(`${key}T12:00:00Z`);
export const numOf = (key) => Math.floor(noon(key) / 864e5);      // mastery.js의 날 번호(dayNo)
export const wd = (key) => (new Date(noon(key)).getUTCDay() + 6) % 7;      // 월요일이 0
export const shift = (key, n) => new Date(noon(key) + n * 864e5).toISOString().slice(0, 10);
export const weekOf = (key) => Array.from({ length: 7 }, (_, i) => shift(key, i - wd(key)));      // 그 주의 월요일부터 일요일까지

// ---- 추천 시간표 ----------------------------------------------------------------
const tried = (state, s) => { const x = state.subjects && state.subjects[s]; return x && x.skills ? Object.values(x.skills).reduce((n, k) => n + (k.attempts || 0), 0) : 0; };
// 지금 하는 과목들 [날마다 할 과목, 나머지…]. 예전 설정에서 고른 것이 없으면 해 본 과목들로(셋이 안 되면 수학·코딩·국어로 채운다). 날마다 할 과목은 수학, 수학은 거의 안 하고 다른 과목만 하는 아이면 그 과목
export function mine(state) {
  const { main, subs } = setOf(state), n = Object.fromEntries(COURSE_SUBJECTS.map((s) => [s, tried(state, s)])), on = COURSE_SUBJECTS.filter((s) => n[s] >= 6), top = Math.max(0, ...on.map((s) => n[s])), first = COURSE[main] ? main : n.math >= top * 0.4 ? 'math' : on.find((s) => n[s] === top);      // 여섯 문제는 풀어 봐야 '하는 과목'이다
  const rest = (Array.isArray(subs) ? subs.filter((s) => COURSE[s]) : on).filter((s) => s !== first); if (!Array.isArray(subs)) for (const s of ['math', 'coding', 'korean']) if (rest.length < 2 && s !== first && !rest.includes(s)) rest.push(s); return [first, ...tidy(rest)];
}
// 월~금은 날마다 할 과목에 나머지를 하루에 하나씩(per가 2면 둘씩) 고르게 돌리고, 토요일은 복습하는 날, 일요일은 쉬는 날
export function fill([first, ...rest], per = 1) { const k = rest.length, n = Math.min(per, k); return WEEK.map((_, d) => (d === 6 ? [] : d === 5 ? [RV] : tidy([first, ...Array.from({ length: n }, (x, i) => rest[(d * n + i) % k])]))); }
// 추천으로 채운 시간표. all: 여섯 과목을 모두 넣는다
export function auto(state, all = false) { const l = mine(state); return fill(all ? [l[0], ...COURSE_SUBJECTS.filter((s) => s !== l[0])] : l, setOf(state).amount >= 6 ? 2 : 1); }

// ---- 시간표 보기 ----------------------------------------------------------------
export const custom = (state) => { const t = setOf(state).table; return Array.isArray(t) && t.length === 7; };      // 어른이 고친 시간표인지
export const tableOf = (state) => (custom(state) ? setOf(state).table.map(tidy) : auto(state));
export const changed = (state, d) => Array.isArray(obj(setOf(state).dates)[d]);      // 그날만 바꿨는지
const first = (state) => { const r = obj(state.study), l = Object.keys({ ...r.stamps, ...r.did, ...r.min, ...(r.from ? { [r.from]: 1 } : {}) }); return l.length ? l.reduce((a, b) => (a < b ? a : b)) : ''; };      // 공부방을 처음 쓴 날
// 그날 할 과목들. []이면 쉬는 날. 추천 시간표로 막 시작한 아이의 첫 주말은 월요일·화요일처럼 공부한다(되짚을 것도 쉴 까닭도 아직 없다)
export function dayOf(state, d) {
  if (changed(state, d)) return tidy(setOf(state).dates[d]); const l = tableOf(state), i = wd(d); if (custom(state) || i < 5) return l[i]; const f = first(state); return f && d >= f && numOf(d) - numOf(f) < 3 ? l[i - 5] : l[i];
}
export const isRest = (state, d) => !dayOf(state, d).length;
// 환상의 포켓몬이 찾아오는 도장 수: 그 주에 공부하는 날 수만큼. 다섯을 넘지 않고, 하루 이틀만 정해 둔 주에도 셋은 모아야 한다
export const goal = (state, key) => Math.max(3, Math.min(STAMPS, weekOf(key).filter((d) => !isRest(state, d)).length));
// 과목들을 한 주에 자주 하는 것부터 / 한 주 동안 하는 과목 모두
export function order(state, list) { const t = tableOf(state), n = (s) => t.filter((l) => l.includes(s)).length, [top] = mine(state); return tidy(list).filter((s) => s !== RV).sort((a, b) => n(b) - n(a) || (b === top) - (a === top)); }
export const weekly = (state) => { const l = order(state, tableOf(state).flat()); return l.length ? l : mine(state); };

// ---- 한 것과 못 한 것 -------------------------------------------------------------
function note(state, d) { const r = state.study, m = r.did && typeof r.did === 'object' ? r.did : (r.did = {}), x = m[d] || (m[d] = {}), all = Object.keys(m).sort(); while (all.length > KEEP) delete m[all.shift()]; return x; }
export function mark(state, s, d) { if (!ALL.includes(s)) return; const x = note(state, d); x[s] = (x[s] || 0) + 1; }
// 그날 하기로 한 과목들을 0으로 적어 둔다 → 나중에 시간표를 바꿔도 그날 무엇을 못 했는지 안다
export function expect(state, d, list) { const x = note(state, d); for (const s of Object.keys(x)) if (!x[s]) delete x[s]; for (const s of list) if (!x[s]) x[s] = 0; if (!Object.keys(x).length) delete state.study.did[d]; }
const began = (state, key) => obj(state.study).from || key, asked = (state, d) => { const x = Object.keys(didOn(state, d)); return x.length ? x : dayOf(state, d); };
// 그날의 모습 { ok 도장, rest 쉬는 날, list: [[과목, 마친 공부 수]] }. 지난날은 한 그대로(시간표를 쓰기 전이면 모른다), 앞으로는 시간표대로. key: 오늘
export function look(state, d, key) {
  const x = didOn(state, d), ok = stamped(state, d), had = Object.keys(x).length > 0, plan = dayOf(state, d), on = d >= began(state, key), l = d > key || !had ? (on ? plan : []) : d === key && plan.includes(RV) ? plan : Object.keys(x); return { ok, rest: on && !plan.length && !had && !ok, list: tidy(l).map((s) => [s, x[s] || 0]) };
}
// 이번 주에 하기로 한 날 못 하고, 그 뒤로도 아직 안 한 과목(오늘 것은 빼고) → [{ s, d: 못 한 날 }] 오래된 것부터. 앱을 열지 않은 날은 지금 시간표를 쓰기 시작한 뒤만 안다
export function missed(state, key) {
  const from = began(state, key), week = weekOf(key).filter((d) => d <= key && (d >= from || Object.keys(didOn(state, d)).length)); return COURSE_SUBJECTS.flatMap((s) => { const done = week.filter((d) => didOn(state, d)[s]).pop() || '', d = week.find((x) => x > done && x < key && !stamped(state, x) && asked(state, x).includes(s)); return d ? [{ s, d }] : []; }).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
}
// 못 한 과목을 그 주에 언제 했는지(안 했으면 '')
export const later = (state, s, d, key) => weekOf(d).find((x) => x > d && x <= key && didOn(state, x)[s]) || '';

// ---- 어른이 바꾸기(key: 오늘) -------------------------------------------------------
// 시간표를 통째로 바꾼다. null이면 추천대로
export function put(state, table, key) { const r = state.study; r.set.table = Array.isArray(table) ? table.map(tidy) : null; r.from = key; }
const flip = (l, s) => tidy(l.includes(s) ? l.filter((x) => x !== s) : [...l, s]);
// 표의 한 칸을 누른다(요일 i에 과목 s를 넣거나 뺀다)
export const toggle = (state, i, s, key) => put(state, tableOf(state).map((l, k) => (k === i ? flip(l, s) : l)), key);
// 그날만 바꾼다. null이거나 시간표와 같아지면 바꾼 표시를 지운다
export function putDate(state, d, list, key) { const r = state.study.set, { [d]: old, ...rest } = obj(r.dates); r.dates = Object.fromEntries(Object.entries(rest).filter(([k]) => k >= shift(key, -KEEP))); if (list && tidy(list).join() !== dayOf(state, d).join()) r.dates[d] = tidy(list); }
export const toggleDate = (state, d, s, key) => putDate(state, d, flip(dayOf(state, d), s), key);
