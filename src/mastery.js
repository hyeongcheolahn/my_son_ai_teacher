// 능숙도 판단(계산만 한다). 단계마다 0~100점으로 '얼마나 잘 아는지'를 짐작하고, 넘어갈 때와 되짚을 때를 정한다.
//   m 지금 능숙도 · top 가장 높았던 때 · r1 단번에 맞힌 수 · r3 단번에 맞힌 어려운 문제 수 · f 유형마다 [맞음, 틀림](오래된 것은 흐려진다) · rv { n: 되짚은 횟수, due: 다음에 되짚을 날 }
// 맞히면 문제의 어려움만큼까지 오르고(쉬운 문제만 맞혀서는 70점을 넘지 못한다), 틀리면 내려간다. 틀린 문제를 다시 맞힌 것은 조금만 쳐준다.
export const READY = 85, RIGHTS = 12, HARD = 3, SLOW = 40;       // 넘어갈 때: 85점 + 단번에 12문제 + 어려운 문제 3개. 느리게 가는 아이는 40문제를 단번에 맞히고 70점이면 된다
export const NEED_PER_LEVEL = 18;                              // 예전 진도 칸(18칸). 능숙도에 맞춰 함께 채운다
export const FIRST_TICKETS = 2;                              // 공부방을 처음 열 때 받는 배틀(예전 앱의 도전권. plan.js의 settle이 그날의 배틀로 바꾼다). 두 기기의 기록을 합칠 때도 여기서부터 센다(merge.js)
export const FIRST_QUIZ = 1;                                 // 처음부터 풀 수 있는 포켓몬 퀴즈 판 수
export const FIRST_SET = { on: 1, amount: 4, max: 5, main: null, subs: null, voice: 1 };      // 공부 설정의 처음 값(plan.js의 room, 두 기기의 설정을 합칠 때)
const RATE = 0.16, AIM = [0, 70, 90, 105], FLOOR = [0, 0, 15, 35], WINDOW = 12, KINDS = 14;
const GAPS = [1, 3, 7, 16, 35, 70];                            // 되짚는 간격(날)

export const dayNo = (t = Date.now()) => Math.floor((t - new Date(t).getTimezoneOffset() * 6e4) / 864e5);      // 이 기기의 날짜로 센 날 번호
export const blank = () => ({ attempts: 0, correct: 0, recent: [], totalTime: 0, levelCorrect: 0, mastered: false });
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x)), r1 = (x) => Math.round(x * 10) / 10;

// 예전 기록에 능숙도 칸을 채운다(i: 몇 번째 단계인지. 되짚을 날을 흩어 놓는다). 새 기록에 예전 앱으로 더 푼 것이 있으면 그만큼도 쳐준다
export function upgrade(st, i = 0, today = dayNo()) {
  if (st.levelCorrect == null) st.levelCorrect = 0; if (!st.recent) st.recent = []; const n = st.levelCorrect, done = { m: 90, top: 90, r1: Math.max(n, RIGHTS), r3: HARD, rv: { n: 1, due: today + (i % 5) } }, now = { m: Math.round((n / NEED_PER_LEVEL) * READY), r1: n, r3: n >= 10 ? 2 : 0 };
  if (st.m == null) Object.assign(st, st.mastered ? done : st.examPending ? { m: 88, r1: Math.max(n, RIGHTS), r3: HARD } : now);
  else if (st.mastered && !st.rv) Object.assign(st, done); else if (!st.mastered && !st.examPending && n > NEED_PER_LEVEL * bar(st) + 1) Object.assign(st, { m: Math.max(st.m, now.m), r1: Math.max(st.r1 || 0, now.r1), r3: Math.max(st.r3 || 0, now.r3) });
  if (!(st.top >= st.m)) st.top = st.m; if (!st.f) st.f = {}; for (const k of ['r1', 'r3']) if (st[k] == null) st[k] = 0; return st;
}
export const ready = (st) => (st.m >= READY && st.r1 >= RIGHTS && st.r3 >= HARD) || (st.r1 >= SLOW && st.m >= 70);
// 아이에게 보이는 진도 0~1: 가장 높았던 때를 따라가서, 틀려도 뒤로 가지 않는다
export const bar = (st) => (st.mastered || st.examPending ? 1 : clamp(Math.min((st.top || 0) / READY, 0.5 + 0.5 * Math.min(1, ((st.r1 || 0) / RIGHTS + (st.r3 || 0) / HARD) / 2)), 0, 0.96));
// 낼 문제의 어려움 1~3. 요즘 많이 틀리면 한 칸 쉽게
export function tier(st) { const t = st.m >= 70 ? 3 : st.m >= 35 ? 2 : 1, r = st.recent.slice(-6); return r.length >= 5 && r.reduce((a, c) => a + c, 0) < r.length * 0.6 ? Math.max(1, t - 1) : t; }
// 아이에게 보이는 자람: 0 아직 1 배우는 중 2 익히는 중 3 거의 다 4 통과
export const grow = (st) => (!st ? 0 : st.mastered ? 4 : st.m >= 70 ? 3 : st.m >= 35 ? 2 : st.m > 0 || st.attempts ? 1 : 0);
export const GROW = [['🌰', '아직'], ['🌱', '배우는 중'], ['🌿', '익히는 중'], ['🌳', '거의 다!'], ['⭐', '통과!']];

// 결과 하나를 적는다. r: { ok, lv: 어려움 1~3, again: 틀린 뒤 다시 푼 것, kind: 유형 이름, ms, fight: 배틀 } → { ready: 이번에 넘어갈 자격이 생겼는지 }
export function learn(st, { ok, lv = 1, again = false, kind = '', ms = 0 }, today = dayNo()) {
  upgrade(st); const L = clamp(Math.round(lv) || 1, 1, 3), was = !!st.examPending; st.attempts++; if (ok) st.correct++; st.totalTime += ms; st.recent.push(ok ? 1 : 0); if (st.recent.length > WINDOW) st.recent.splice(0, st.recent.length - WINDOW);
  if (ok) st.m += (again ? RATE * 0.35 : RATE) * Math.max(0, (again ? 60 : AIM[L]) - st.m); else if (!again) st.m += RATE * Math.min(0, FLOOR[L] - st.m);      // 같은 문제를 또 틀린 것은 두 번 깎지 않는다
  st.m = r1(clamp(st.m, 0, 100)); if (st.m > st.top) st.top = st.m; if (ok && !again) { st.r1++; if (L === 3) st.r3++; }
  if (kind && !again) { const f = st.f || (st.f = {}), [a, b] = f[kind] || [0, 0]; delete f[kind]; f[kind] = [r1(a * 0.9 + (ok ? 1 : 0)), r1(b * 0.9 + (ok ? 0 : 1))]; const k = Object.keys(f); if (k.length > KINDS) delete f[k[0]]; }
  if (!st.mastered && !st.examPending && ready(st)) st.examPending = true; st.levelCorrect = st.mastered ? Math.max(st.levelCorrect || 0, NEED_PER_LEVEL) : Math.floor(NEED_PER_LEVEL * bar(st)); if (today && st.last !== today) st.last = today;
  return { ready: !was && !!st.examPending };
}
// 단계를 통과했다 / 우두머리에게 졌다
export function pass(st, today = dayNo()) { upgrade(st); st.examPending = false; st.mastered = true; st.m = Math.max(st.m, READY); st.top = Math.max(st.top, st.m); st.levelCorrect = NEED_PER_LEVEL; st.rv = { n: 0, due: today + GAPS[0] }; }
export function fail(st) { upgrade(st); st.examPending = false; st.m = st.top = Math.min(st.m, 70); st.r3 = Math.min(st.r3, 1); st.r1 = Math.min(st.r1, SLOW - 6); st.levelCorrect = Math.floor(NEED_PER_LEVEL * bar(st)); }
// 되짚기를 마쳤다(right/total). 잘했으면 간격이 늘고, 못했으면 다시 짧아진다
export function reviewed(st, right, total, today = dayNo()) { upgrade(st); const n = st.rv ? st.rv.n : 0, k = right / Math.max(1, total); if (k >= 0.8) st.rv = { n: n + 1, due: today + GAPS[Math.min(n + 1, GAPS.length - 1)] }; else { st.rv = { n: Math.max(0, n - 1), due: today + (k >= 0.6 ? 2 : 1) }; if (k < 0.6) st.m = Math.max(50, st.m - 8); } }
export const due = (st, today = dayNo()) => !!(st && st.mastered && st.rv && st.rv.due <= today);
// 약한 유형: 3번 넘게 풀었는데 열에 여섯도 못 맞힌 것(약한 것부터) → [[이름, 맞힌 비율], …]
export const weak = (st, least = 3) => Object.entries((st && st.f) || {}).filter(([, [a, b]]) => a + b >= least * 0.9 && a / (a + b) < 0.6).sort((x, y) => x[1][0] / (x[1][0] + x[1][1]) - y[1][0] / (y[1][0] + y[1][1])).map(([k, [a, b]]) => [k, a / (a + b)]);
