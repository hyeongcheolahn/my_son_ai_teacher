// 공부방의 계산: 하루 배틀, 공부 보상, 오늘의 공부 짜기, 도장, 환상의 포켓몬이 찾아오는 날, 진단 시험. 화면은 study.js가 한다.
//   무슨 요일에 무슨 과목을 할지는 table.js가 정한다(set.table, set.dates, did, from도 거기에)
//   state.study = { day, sig: 무엇을 보고 짰는지(sign), plan: [{ k: 'review'|'learn'|'practice'|'fix'|'gate'|'wrong', s: 과목('wrong'은 null), u: 수업, f: 도움말(advice.js) }], stamps: { 날: 1 }, min: { 날: 분 }, lessons: { 수업: { n: 끝낸 횟수, s: 별, d: 마지막 날, p: 읽던 쪽 } }, place: { 과목: { d, to } }, quiz: 풀 수 있는 포켓몬 퀴즈 판 수, set: { on, amount, max, voice, table, dates },
//     open: { 날: 공부해서 연 배틀 수 }, used: { 날: 그날 한 배틀 수 }, boss: { 단원: 우두머리의 레벨(alpha.js) }, box: 아직 안 연 선물 상자 [[아이템, 개수]], rare: { w, id, shiny, on, miss } 환상의 포켓몬(invite), gift: 한 주 선물을 받은 주, tickets: 예전 앱의 도전권(settle이 배틀과 사탕으로 바꾼다) }
import { COURSE, lessonOf, levelOf } from './course.js';
import { dayNo, FIRST_QUIZ, FIRST_SET, FIRST_TICKETS } from './mastery.js';
import * as T from './table.js';
import { nextRare, RARE_DEFS } from './data/rare.js';
import { dayKey } from './analytics.js';
import { tipsOf } from './advice.js';

export const QUIZ = { start: FIRST_QUIZ, max: 3 };      // 포켓몬 퀴즈는 공부를 하나 마칠 때마다 한 판씩 열린다
export const AMOUNT = { 3: '적게', 4: '보통', 6: '많이' };
export const FIGHTS = [[3, '3번'], [5, '5번'], [8, '8번'], [0, '제한 없음']], FREE = 2;      // 하루 배틀 수(어른이 고른다), 쉬는 날에 그냥 할 수 있는 배틀 수
export function room(state) {
  const s = state.study && typeof state.study === 'object' ? state.study : (state.study = {}); if (!Number.isFinite(s.tickets)) s.tickets = FIRST_TICKETS; if (!Number.isFinite(s.quiz)) s.quiz = QUIZ.start; for (const k of ['stamps', 'min', 'lessons', 'place', 'open', 'used', 'boss']) if (!s[k] || typeof s[k] !== 'object') s[k] = {};
  s.set = { ...FIRST_SET, ...(s.set || {}) }; return s;
}

// ---- 하루 배틀 ------------------------------------------------------------------
// 하루에 할 배틀 수는 정해져 있다(set.max). '공부하고 싸우기'가 켜져 있으면 공부를 하나 마칠 때마다 하나씩 열리고, 오늘의 공부를 다 하면 모두 열린다(마지막 하나는 다 해야 열린다). 쉬는 날에는 두 번이 처음부터 열려 있다
//   { max 오늘의 배틀 수, open 열린 배틀, used 한 배틀, left 지금 할 수 있는 배틀 }. 제한이 없으면 max가 Infinity
export function fights(state, key = dayKey()) { const r = room(state), max = r.set.max || Infinity, used = r.used[key] || 0, open = Math.max(used, !r.set.on || r.stamps[key] ? max : Math.min(max - 1, (r.open[key] || 0) + (T.isRest(state, key) ? FREE : 0))); return { max, open, used, left: open - used }; }
// 새 배틀 하나를 시작한다. 할 수 있는 배틀이 없으면 false
export function fight(state, key = dayKey()) { const r = room(state); if (!fights(state, key).left) return false; r.used[key] = (r.used[key] || 0) + 1; const all = Object.keys(r.used).sort(); while (all.length > 8) delete r.used[all.shift()]; return true; }
// 어른이 단원을 바꿔서 싸우던 배틀이 없어졌다 → 한 번을 돌려준다
export function refund(state, key = dayKey()) { const r = room(state); if (r.used[key]) r.used[key]--; }
// 공부 하나를 제대로 마쳤다
export function unlock(state, key = dayKey()) { const r = room(state); r.open[key] = (r.open[key] || 0) + 1; }
// 날이 바뀌면 남은 배틀은 경험사탕이 된다. 예전 앱에서 모은 도전권은 오늘의 배틀과 경험사탕으로 → { left, old } 사탕으로 바꿀 개수(가방에 넣는 것은 부른 쪽에서)
export function settle(state, key = dayKey()) {
  const r = room(state), max = r.set.max || Infinity, out = { left: 0, old: 0 };
  for (const d of Object.keys(r.open)) if (d < key) { if (r.set.on) out.left += Math.max(0, (r.stamps[d] && r.set.max ? max : Math.min(max - 1, r.open[d] || 0)) - (r.used[d] || 0)); delete r.open[d]; }
  if (r.set.on && r.tickets > 0) { const n = Math.min(r.tickets, Math.max(0, max - 1 - (r.open[key] || 0)), 9); r.open[key] = (r.open[key] || 0) + n; out.old = r.tickets - n; r.tickets = 0; } return out;
}
// 시간표에 있는 과목 모두(오늘 할 과목부터)
export function subjectsOf(state, key = dayKey()) { room(state); const l = T.weekly(state), now = T.dayOf(state, key); return [...l.filter((s) => now.includes(s)), ...l.filter((s) => !now.includes(s))]; }
// 이 단계에서 아직 듣지 않은 수업
export const newLesson = (state, l) => l.lessons.find((k) => !(room(state).lessons[k] || {}).n) || null;

// 부족한 곳 메우기: 막혔으면 앞 단원이나 수업부터, 자꾸 틀리는 유형이 있으면 하루걸러 그 유형만(많이 틀리면 날마다)
function fixOf(state, e, s, today) { const t = tipsOf(state, e, s, today).find((x) => x.k === 'base' || x.k === 'again' || (x.k === 'drill' && (x.w >= 74 || today % 2 === 0))); if (!t) return null; const { w, p, ...f } = t; return f; }
// 과목 하나에서 오늘 할 일(두 개까지): 우두머리가 기다리면 도전, 듣지 않은 수업이 있으면 배우고 바로 익히기, 아니면 부족한 곳 메우기나 익히기 한 번
function steps(state, e, s, today) { if (e.gates().length) return [{ k: 'gate', s }]; const L = newLesson(state, e.here), f = !L && fixOf(state, e, s, today); return [...(L ? [{ k: 'learn', s, u: L }] : []), f ? { k: 'fix', s, f } : { k: 'practice', s }]; }
const drill = (x) => x.k === 'fix' && x.f.k === 'drill', idOf = (x) => [x.k, x.s, x.u].join('|');
// 복습하는 날에 할 것(급한 것부터): 되짚을 때가 된 과목, 틀린 문제 다시 풀기, 이번 주에 못 한 과목, 자꾸 틀리는 유형 하나, 나머지 과목 되짚기
function backs(state, engine, key, day) {
  const all = T.weekly(state), n = Object.fromEntries(all.map((s) => [s, engine(s).dues(day).length])), due = all.filter((s) => n[s]).sort((a, b) => n[b] - n[a]), past = all.filter((s) => !n[s] && engine(s).known(0)).slice(0, 2), late = T.missed(state, key).map(({ s }) => steps(state, engine(s), s, day)[0]);
  const bad = all.flatMap((s) => tipsOf(state, engine(s), s, day).filter((x) => x.k === 'drill')).sort((a, b) => b.w - a.w)[0], back = (s) => s && { k: 'review', s }; let fix = null; if (bad) { const { w, p, ...f } = bad; fix = { k: 'fix', s: f.s, f }; }
  return [back(due[0]), (state.review || []).length >= 3 && { k: 'wrong', s: null }, late[0], back(due[1]), late[1], fix, back(due[2]), ...past.map(back)].filter(Boolean);
}
// 오늘의 공부. 그날 시간표에 있는 과목마다 적어도 하나씩 하고, 자리가 남으면 되짚기(때가 된 것이 있으면) → 배운 것 익히기 → 적게 한 과목을 한 번씩 더. 쉬는 날이면 []
//   engine(과목) → 엔진. list: 시간표 대신 이 과목들로, had: 오늘 이미 한 것(그만큼 덜 짠다)
export function makePlan(state, engine, key = dayKey(), { list = T.dayOf(state, key), had = [] } = {}) {
  if (!list.length) return []; const day = T.numOf(key), rv = list.includes(T.RV), subs = T.order(state, list), all = subs.length ? subs : T.weekly(state), been = had.map(idOf), fresh = (x) => { const k = been.indexOf(idOf(x)); if (k >= 0) been.splice(k, 1); return k < 0; };
  const left = subs.filter((s) => !had.some((x) => x.s === s)), n = Math.max(1, left.length + (rv && left.length ? 1 : 0), Math.max(room(state).set.amount, list.length) - had.length), todo = Object.fromEntries(subs.map((s) => [s, steps(state, engine(s), s, day).filter(fresh)])), out = left.map((s) => todo[s].shift() || { k: 'practice', s }), tail = [], full = () => out.length + tail.length >= n;
  if (rv) for (const x of backs(state, engine, key, day)) if (!full() && fresh(x) && ![...out, ...tail].some((y) => idOf(y) === idOf(x))) tail.push(x);
  const late = rv ? null : subs.map((s) => ({ k: 'review', s, n: engine(s).dues(day).length })).filter((x) => x.n && !had.some((y) => y.k === 'review' && y.s === x.s)).sort((a, b) => b.n - a.n)[0]; if (late) { const x = { k: 'review', s: late.s }, i = out.findIndex((y) => y.s === x.s && (y.k === 'practice' || y.k === 'fix')); if (!full()) out.push(x); else if (i >= 0) out[i] = x; }      // 자리가 없으면 그 과목의 익히기 대신
  for (const s of subs) if (!full() && todo[s].length) out.push(todo[s].shift()); const many = (s) => [...had, ...out, ...tail].filter((x) => x.s === s).length; while (!full()) { const s = all.reduce((a, b) => (many(b) < many(a) ? b : a)); todo[s] = todo[s] || steps(state, engine(s), s, day).filter((x) => fresh(x) && !tail.some((y) => idOf(y) === idOf(x))); out.push(todo[s].shift() || { k: 'practice', s }); }      // 남은 자리는 적게 하는 과목부터. 아직 안 들은 수업이 있으면 수업 먼저
  const at = (x) => (x.k === 'review' ? -1 : all.indexOf(x.s)), kind = (x) => ['review', 'wrong', 'fix'].indexOf(x.k) + 1 || 9; out.sort((a, b) => at(a) - at(b)); tail.sort((a, b) => kind(a) - kind(b));      // 되짚기부터, 같은 과목끼리 모아서
  let one = had.some(drill) ? 1 : 0; return (subs.length ? [...out, ...tail] : [...tail, ...out]).map((x) => (drill(x) && one++ ? { k: 'practice', s: x.s } : x));      // 유형만 모아 푸는 것은 하루에 하나
}
const valid = (p) => p.k === 'wrong' || (COURSE[p.s] && (!p.u || lessonOf(p.u)) && (p.k !== 'fix' || (p.f && levelOf(p.s, p.f.id)))), promise = (state, key, plan) => T.expect(state, key, plan.map((p) => p.s || T.RV));
// 그 과목에서 지금 할 것 하나
export const nextOf = (state, engine, s, key = dayKey()) => steps(state, engine(s), s, T.numOf(key))[0];
// 오늘의 공부를 짤 때 본 것: 추천 시간표인지, 오늘 과목들, 공부 양. 짠 뒤에 달라졌으면(어른이 바꿨다, 다른 기기에서 바꿨다) 다시 짠다. 추천 시간표는 아이가 새 과목을 해 보면 저절로 조금씩 달라지므로 과목은 다음 날부터 따른다
const sign = (state, key) => [T.custom(state) || T.changed(state, key) ? '' : 'auto', T.dayOf(state, key).join(), state.study.set.amount].join('|');
const stale = (was, now) => { const [a, l, n] = was.split('|'), [b, m, k] = now.split('|'); return n !== k || (l !== m && !(a && b)); };
const build = (state, engine, key, had, opt = {}) => { const r = state.study; r.day = key; r.sig = sign(state, key); r.plan = [...had, ...makePlan(state, engine, key, { ...opt, had })]; return r.plan; };
// 오늘 것이 없으면 새로 짠다 → 오늘의 공부(쉬는 날이면 []). 시간표가 달라졌으면 이미 한 것은 두고 나머지만 다시 짠다. 오늘의 공부를 벌써 다 했으면 다음 날부터
export function today(state, engine, key = dayKey()) {
  const r = room(state), mine = r.day === key && Array.isArray(r.plan) && r.plan.every(valid) && (r.plan.length > 0 || T.isRest(state, key)); if (!r.from) r.from = key;
  if (!mine) promise(state, key, build(state, engine, key, [])); else if (!r.sig) { r.sig = sign(state, key); if (!(r.did || {})[key]) for (const p of r.plan) if (p.ok) T.mark(state, p.s || T.RV, key); promise(state, key, r.plan); }      // 앱이 새로워진 날: 짜 둔 것을 그대로 한다
  else if (!r.stamps[key] && stale(r.sig, sign(state, key))) promise(state, key, build(state, engine, key, r.plan.filter((x) => x.ok)));
  if (!(state.review || []).length) r.plan = r.plan.map((p) => (p.k === 'wrong' && !p.ok ? { k: 'practice', s: T.weekly(state)[0] } : p)); return r.plan;      // 틀린 문제를 그사이에 다 풀었다
}
// 쉬는 날인데 공부하고 싶다: 이번 주에 못 한 과목부터, 없으면 자주 하는 과목과 가장 오래 안 한 과목으로
export function extra(state, engine, key = dayKey()) {
  const r = room(state), [top, ...rest] = T.weekly(state), last = (s) => Object.keys(r.did || {}).filter((d) => r.did[d][s]).sort().pop() || '', old = rest.sort((a, b) => (last(a) < last(b) ? -1 : 1))[0], list = [...new Set([...T.missed(state, key).map((x) => x.s), top, old])].filter(Boolean).slice(0, 2); return build(state, engine, key, r.day === key && Array.isArray(r.plan) ? r.plan.filter((x) => x.ok) : [], { list });
}
// 어른이 시간표나 공부 양을 바꾼다(fn) → 오늘 할 것이 달라졌으면 바로 다시 짠다
export function change(state, engine, fn, key = dayKey()) { room(state); today(state, engine, key); fn(); return today(state, engine, key); }
// 어른이 단원을 바꿨다: 그 과목의 아직 안 한 칸만 고친다
export function replan(state, engine, s) { const r = room(state); if (!Array.isArray(r.plan)) return; const next = steps(state, engine(s), s, dayNo()); r.plan = r.plan.map((x) => (x.s !== s || x.ok || x.k === 'review' ? x : next.shift() || { k: 'practice', s })); }
// 공부 하나를 마쳤다(u 수업, id 단원): 오늘의 공부에 있으면 ✅. 오늘 것을 모두 마쳤으면 'all'(하루에 한 번)
export function tick(state, k, s, u, id) {
  const r = room(state); T.mark(state, s || T.RV, r.day || dayKey()); const left = (r.plan || []).filter((x) => !x.ok && x.s === s), p = left.find((x) => x.k === 'fix' && x.f.id === id && (x.f.k === 'again' ? k === 'learn' : k === 'practice')) || left.find((x) => x.k === k && (!x.u || x.u === u)); if (!p) return null; p.ok = 1; if (r.plan.every((x) => x.ok) && !r.stamps[r.day]) { r.stamps[r.day] = 1; return 'all'; } return 'one';
}
// 공부하고 받는 경험사탕. 수업: 처음 2개, 다른 날 다시 들으면 1개
export const lessonCandy = (L, key) => (!L || !L.n ? 2 : L.d !== key ? 1 : 0);
// 문제: 아무거나 누르면(반도 못 맞히면) 받지 못한다. 8문제 중 7개 넘게 맞히면 2개
export const solveCandy = (right, total) => (right < total * 0.5 ? 0 : right >= total * 0.85 && total >= 7 ? 2 : 1);

// ---- 한 주의 도장과 환상의 포켓몬 -----------------------------------------------------
export const weekStamps = (state, key = dayKey()) => { const r = room(state); return T.weekOf(key).filter((d) => r.stamps[d]).length; };
// 이번 주 도장을 다 모았는지. 모았으면 한 주에 한 번만 true(한 주 선물)
export function weekDone(state, key = dayKey()) { const r = room(state), week = T.weekOf(key)[0]; if (r.gift === week || weekStamps(state, key) < T.goal(state, key)) return false; r.gift = week; return true; }
// 지금 만날 환상의 포켓몬 { id, shiny, on: 찾아와서 기다린다, miss: 놓친 횟수 }. 없으면 null
export const rareNow = (state) => { const x = room(state).rare; return x && RARE_DEFS.has(x.id) ? x : null; };
// 오늘의 공부를 다 했을 때 부른다. 이번 주 도장을 다 모았으면(table.js의 goal) 찾아온다('new'). 놓친 포켓몬은 다음에 오늘의 공부를 다 한 날 다시 온다('again')
export function invite(state, key = dayKey()) {
  const r = room(state), week = T.weekOf(key)[0], now = rareNow(state); if (now) { if (now.on) return null; now.on = 1; return 'again'; }
  if (weekStamps(state, key) < T.goal(state, key) || (r.rare && r.rare.w === week)) return null; r.rare = { w: week, ...nextRare(state), on: 1, miss: 0 }; return 'new';
}
// 만난 결과를 적는다. 만나는 순간에는 놓친 것으로 치고(도중에 그만둬도 다음에 다시 온다), 데려오면 지운다
export function met(state) { const x = rareNow(state); if (x && x.on) { x.on = 0; x.miss = (x.miss || 0) + 1; } }
export function caughtRare(state, id) { const r = room(state); if (r.rare && r.rare.id === id) r.rare = { w: r.rare.w }; }

// 진단: 아는 단계가 몇 개인지(K)를 확률로 짐작한다. 반반으로 갈리는 단계를 물어 답할 때마다 고치고, 자리가 좁혀지면 끝낸다. 결과는 조금 낮게 잡는다(어려운 곳에서 시작하면 힘들다)
//   아는 단계면 열에 아홉, 모르는 단계면 찍어서 넷에 하나를 맞힌다고 본다. '모르겠어요'는 모르는 단계일 때 훨씬 많다
const KNOW = { yes: 0.9, no: 0.08, pass: 0.02 }, GUESS = { yes: 0.25, no: 0.4, pass: 0.35 };
export class Placement {
  constructor(engine) { const N = engine.levels.length, c = engine.state.current; this.e = engine; this.n = 0; this.asked = []; this.p = Array.from({ length: N + 1 }, (_, k) => 1 + 3 * Math.exp(-((k - c) ** 2) / 18)); this._norm(); }
  _norm() { const t = this.p.reduce((a, b) => a + b, 0); this.p = this.p.map((x) => x / t); }
  _at(q) { let s = 0; const i = this.p.findIndex((x) => (s += x) >= q); return i < 0 ? this.p.length - 1 : i; }
  get over() { return this.n >= 16 || (this.n >= 8 && this._at(0.88) - this._at(0.12) <= 1); }
  // 다음 문제(그 단계의 가운데 어려움). 끝났으면 null
  next() {
    if (this.over) return null; const last = this.e.levels.length - 1; let above = 0, best = 0, gap = 9; for (let i = last; i >= 0; i--) { above += this.p[i + 1]; const d = Math.abs(above - 0.5) + (this.asked.slice(-1)[0] === i ? 0.12 : 0) + this.asked.filter((x) => x === i).length * 0.04; if (d < gap) { gap = d; best = i; } } this.asked.push(best); return this.e.test(best, 1, 2, 2)[0];
  }
  // how: 'yes' 맞힘 'no' 틀림 'pass' 모르겠어요
  answer(how) { const i = this.asked[this.asked.length - 1]; this.n++; this.p = this.p.map((x, k) => x * (k > i ? KNOW : GUESS)[how]); this._norm(); }
  get result() { return Math.min(this._at(0.28), this.e.levels.length - 1); }
}
