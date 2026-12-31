// 공부방의 계산: 도전권, 오늘의 공부 짜기, 도장, 진단 시험. 화면은 study.js가 한다.
//   state.study = { tickets, day, plan: [{ k: 'review'|'learn'|'practice'|'fix'|'gate', s: 과목, u: 수업, f: 도움말(advice.js) }], stamps: { 날: 1 }, min: { 날: 분 }, lessons: { 수업: { n: 끝낸 횟수, s: 별, d: 마지막 날, p: 읽던 쪽 } }, place: { 과목: { d, to } }, quiz: 풀 수 있는 포켓몬 퀴즈 판 수, set: { on, amount, main, subs, voice } }
import { COURSE, COURSE_SUBJECTS, lessonOf, levelOf } from './course.js';
import { dayNo, FIRST_QUIZ, FIRST_TICKETS } from './mastery.js';
import { tipsOf } from './advice.js';

export const TICKET = { start: FIRST_TICKETS, max: 9, plan: 2 }, QUIZ = { start: FIRST_QUIZ, max: 3 };      // 포켓몬 퀴즈는 공부를 하나 마칠 때마다 한 판씩 열린다
export const AMOUNT = { 3: '적게', 4: '보통', 6: '많이' };
export function room(state) {
  const s = state.study && typeof state.study === 'object' ? state.study : (state.study = {}); if (!Number.isFinite(s.tickets)) s.tickets = TICKET.start; if (!Number.isFinite(s.quiz)) s.quiz = QUIZ.start; for (const k of ['stamps', 'min', 'lessons', 'place']) if (!s[k] || typeof s[k] !== 'object') s[k] = {};
  s.set = { on: 1, amount: 4, main: null, subs: null, voice: 1, ...(s.set || {}) }; return s;
}
const tried = (state, s) => { const x = state.subjects && state.subjects[s]; return x && x.skills ? Object.values(x.skills).reduce((n, k) => n + (k.attempts || 0), 0) : 0; };
// 매일 하는 과목 하나와 돌아가며 하는 과목들. 어른이 고르지 않았으면 많이 한 과목부터, 셋이 안 되면 수학·코딩·한글로 채운다
export function subjectsOf(state) {
  const { main, subs } = room(state).set, order = COURSE_SUBJECTS.filter((s) => tried(state, s)).sort((a, b) => tried(state, b) - tried(state, a)), first = COURSE[main] ? main : order[0] || 'math';
  const rest = Array.isArray(subs) ? subs.filter((s) => COURSE[s] && s !== first) : order.filter((s) => s !== first); if (!Array.isArray(subs)) for (const s of ['math', 'coding', 'korean']) if (rest.length < 2 && s !== first && !rest.includes(s)) rest.push(s); return [first, ...rest];
}
// 이 단계에서 아직 듣지 않은 수업
export const newLesson = (state, l) => l.lessons.find((k) => !(room(state).lessons[k] || {}).n) || null;

// 부족한 곳 메우기: 막혔으면 앞 단원이나 수업부터, 자꾸 틀리는 유형이 있으면 하루걸러 그 유형만(많이 틀리면 날마다)
function fixOf(state, e, s, today) { const t = tipsOf(state, e, s, today).find((x) => x.k === 'base' || x.k === 'again' || (x.k === 'drill' && (x.w >= 74 || today % 2 === 0))); if (!t) return null; const { w, p, ...f } = t; return f; }
// 과목 하나에서 오늘 할 일(두 개까지): 우두머리가 기다리면 도전, 듣지 않은 수업이 있으면 배우고 바로 익히기, 아니면 부족한 곳 메우기나 익히기 한 번
function steps(state, e, s, today) { if (e.gates().length) return [{ k: 'gate', s }]; const L = newLesson(state, e.here), f = !L && fixOf(state, e, s, today); return [...(L ? [{ k: 'learn', s, u: L }] : []), f ? { k: 'fix', s, f } : { k: 'practice', s }]; }
// 오늘의 공부: 되짚기(때가 된 것이 있으면) → 매일 하는 과목 → 돌아가며 하는 과목. engine(과목) → 엔진
export function makePlan(state, engine, today = dayNo()) {
  const [main, ...subs] = subjectsOf(state), n = room(state).set.amount, late = [main, ...subs].map((s) => [s, engine(s).dues(today)]).filter((x) => x[1].length).sort((a, b) => (b[0] === main) - (a[0] === main) || b[1].length - a[1].length)[0], turn = subs.map((_, i) => subs[(today + i) % subs.length]);
  const out = late ? [{ k: 'review', s: late[0] }] : [], all = [main, ...turn];
  for (const s of all) if (out.length < n) out.push(...steps(state, engine(s), s, today)); for (let i = 0; out.length < n; i++) out.push({ k: 'practice', s: all[i % all.length] });      // 모자라면 매일 하는 과목부터 한 번씩 더
  let one = 0; return out.slice(0, n).map((x) => (x.k === 'fix' && x.f.k === 'drill' && one++ ? { k: 'practice', s: x.s } : x));      // 유형만 모아 푸는 것은 하루에 하나
}
// 오늘 것이 없으면 새로 짠다 → 오늘의 공부
export function today(state, engine, key) { const r = room(state); if (r.day !== key || !Array.isArray(r.plan) || !r.plan.length || r.plan.some((p) => !COURSE[p.s] || (p.u && !lessonOf(p.u)) || (p.k === 'fix' && !(p.f && levelOf(p.s, p.f.id))))) { r.day = key; r.plan = makePlan(state, engine); } return r.plan; }
// 어른이 설정을 바꿨다: 오늘 이미 한 것은 두고 나머지를 새로 짠다 / 단원을 바꿨다: 그 과목의 아직 안 한 칸만 고친다
export function again(state, engine) { const r = room(state); if (!Array.isArray(r.plan)) return; const id = (x) => [x.k, x.s, x.u].join('|'), done = r.plan.filter((x) => x.ok), left = [...done]; r.plan = [...done, ...makePlan(state, engine).filter((x) => { const k = left.findIndex((y) => id(y) === id(x)); if (k >= 0) left.splice(k, 1); return k < 0; })].slice(0, Math.max(r.set.amount, done.length + (r.stamps[r.day] ? 0 : 1))); }
export function replan(state, engine, s) { const r = room(state); if (!Array.isArray(r.plan)) return; const next = steps(state, engine(s), s, dayNo()); r.plan = r.plan.map((x) => (x.s !== s || x.ok || x.k === 'review' ? x : next.shift() || { k: 'practice', s })); }
// 공부 하나를 마쳤다(u 수업, id 단원): 오늘의 공부에 있으면 ✅. 오늘 것을 모두 마쳤으면 'all'(하루에 한 번)
export function tick(state, k, s, u, id) {
  const r = room(state), left = (r.plan || []).filter((x) => !x.ok && x.s === s), p = left.find((x) => x.k === 'fix' && x.f.id === id && (x.f.k === 'again' ? k === 'learn' : k === 'practice')) || left.find((x) => x.k === k && (!x.u || x.u === u)); if (!p) return null; p.ok = 1; if (r.plan.every((x) => x.ok) && !r.stamps[r.day]) { r.stamps[r.day] = 1; return 'all'; } return 'one';
}
// 수업을 마쳤을 때의 도전권: 처음 2장, 다른 날 다시 들으면 1장
export const lessonTickets = (L, key) => (!L || !L.n ? 2 : L.d !== key ? 1 : 0);
// 문제를 푼 뒤의 도전권: 아무거나 누르면(반도 못 맞히면) 받지 못한다. 8문제 중 7개 넘게 맞히면 2장
export const solveTickets = (right, total) => (right < total * 0.5 ? 0 : right >= total * 0.85 && total >= 7 ? 2 : 1);
export const gain = (state, n) => { const r = room(state), was = r.tickets; r.tickets = Math.max(was, Math.min(TICKET.max, was + n)); return r.tickets - was; };      // 두 기기의 기록을 합쳐 열 장이 넘었어도 빼앗지 않는다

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
