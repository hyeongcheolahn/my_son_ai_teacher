// 수학 문제 만들기 — 계산(여러 가지 묻는 방식)과 이야기(서술형).
// 글감은 data/stories.js, 힌트와 풀이는 teach.js. 랜덤 모드와 리그에서도 함께 쓴다.
//
// 문제 = { skillId, skillIdx, text, answer, choices, form, shape, meta }
//   form  : 묻는 방식(같은 방식이 이어지지 않게 고르는 데 쓴다)
//   shape : 상황 하나하나의 이름(같은 상황이 금방 다시 나오지 않게)
//   meta  : 힌트·풀이용. { kind:'arith'|'calc'|'story', k:종류, v:수, u:단위, ans, lab }
import { ROWS, FRIENDS, LEGS, LEGS_BACK, WHICH, TALES, WONDER, WONDER_MUL, RANK, TABLES } from './data/stories.js';

export const SKILLS = [
  { id: 'add1', label: '한 자리 덧셈', op: '+', gen: (r) => pair(r, 1, 5, 1, 5) },
  { id: 'add2', label: '덧셈 (합 10까지)', op: '+', gen: (r) => sumCap(r, 1, 9, 10) },
  { id: 'add3', label: '덧셈 (합 20까지)', op: '+', gen: (r) => sumCap(r, 1, 9, 18) },
  { id: 'sub1', label: '한 자리 뺄셈', op: '-', gen: (r) => sub(r, 2, 9) },
  { id: 'sub2', label: '뺄셈 (20까지)', op: '-', gen: (r) => sub(r, 5, 20) },
  { id: 'addc', label: '두 자리 덧셈', op: '+', gen: (r) => pair(r, 10, 40, 5, 40) },
  { id: 'subb', label: '두 자리 뺄셈', op: '-', gen: (r) => sub(r, 20, 60) },
  { id: 'mul1', label: '곱셈 (2~5단)', op: '×', gen: (r) => mul(r, 2, 5, 1, 9) },
  { id: 'mul2', label: '곱셈 (구구단)', op: '×', gen: (r) => mul(r, 2, 9, 1, 9) },
  { id: 'div1', label: '나눗셈', op: '÷', gen: (r) => div(r, 2, 9, 1, 9) },
];

// 단계마다 쓰는 묻는 방식과 어려움(1 쉬움 → 3 생각하기). 새 단계에서는 1부터 나오고, 익숙해지면 2·3이 섞인다.
const PLAN = [
  { size: '1', cap: 10, story: { add: 1, rank: 1, more: 2, which: 2, table: 2, three: 3, me: 3, tale: 3 }, calc: { count: 1, word: 1, mid: 1, seq: 1, same: 2, big: 2, blankB: 3 } },
  { size: '1', cap: 10, story: { add: 1, more: 1, rank: 1, three: 2, which: 2, tale: 2, table: 2, back: 3, updown: 3, me: 3 }, calc: { count: 1, ten: 1, word: 1, seq: 1, blankB: 2, same: 2, big: 2, fix: 3 } },
  { size: '2', cap: 20, story: { add: 1, more: 1, rank: 1, back: 2, three: 2, updown: 2, which: 2, tale: 2, table: 2, fewer: 3, order: 3, me: 3, pickadd: 3, wonder: 3 }, calc: { word: 1, tens: 1, seq: 1, step: 2, blankB: 2, blankA: 2, twin: 2, same: 2, big: 2, bal: 3, fix: 3 } },
  { size: '1', cap: 10, story: { left: 1, part: 1, diff: 1, need: 1, less: 2, grow: 2, lost: 2, which: 2, tale: 2, table: 2, before: 3, twice: 3, downup: 3, enough: 3 }, calc: { seq: 1, ten: 1, blankB: 2, same: 2, big: 2, fam: 2, fix: 3 } },
  { size: '2', cap: 20, story: { left: 1, part: 1, diff: 1, need: 1, less: 1, grow: 2, lost: 2, before: 2, twice: 2, downup: 2, which: 2, tale: 2, table: 2, enough: 2, over: 3, between: 3, picksub: 3, wonder: 3 }, calc: { seq: 1, step: 2, blankB: 2, same: 2, big: 2, fam: 2, blankA: 3, odd: 3, fix: 3 } },
  { size: '3', cap: 99, story: { add: 1, more: 1, rank: 1, back: 2, three: 2, updown: 2, which: 2, tale: 2, table: 2, fewer: 3, pickadd: 3, wonder: 3 }, calc: { tens: 1, step: 1, pm: 1, word: 1, seq: 1, most: 1, blankB: 2, same: 2, big: 2, cards: 2, bal: 3, fix: 3 } },
  { size: '3', cap: 99, story: { left: 1, part: 1, diff: 1, need: 1, less: 1, grow: 2, lost: 2, before: 2, twice: 2, downup: 2, which: 2, tale: 2, table: 2, over: 3, picksub: 3, enough: 3, wonder: 3 }, calc: { pm: 1, seq: 1, most: 1, step: 2, blankB: 2, same: 2, big: 2, cards: 2, fam: 2, blankA: 3, fix: 3 } },
  { size: '', cap: 99, story: { groups: 1, rows: 1, legs: 1, rate: 1, times: 2, which: 2, tale: 2, plusone: 3, duel: 3, wonder: 3 }, calc: { repeat: 1, seq: 1, next: 2, swap: 2, same: 2, big: 2, blankB: 3, odd: 3 } },
  { size: '', cap: 99, story: { groups: 1, rows: 1, legs: 1, rate: 1, times: 1, plusone: 2, minusone: 2, which: 2, tale: 2, duel: 3, wonder: 3 }, calc: { repeat: 1, next: 1, swap: 1, seq: 1, same: 2, big: 2, blankB: 2, blankA: 2, fix: 3 } },
  { size: '', cap: 99, story: { share: 1, pack: 1, legsback: 2, howtimes: 2, which: 2, tale: 2, sharesub: 3, shareadd: 3, wonder: 3 }, calc: { inv: 1, seq: 1, blankB: 2, same: 2, big: 2, blankA: 3, fix: 3 } },
];

// ── 이름·조사 ───────────────────────────────────────────────────────────
export function hasJong(s) { const c = String(s || '').charCodeAt(String(s || '').length - 1) - 0xac00; return c >= 0 && c < 11172 && c % 28 !== 0; }
// 한국 이름은 성을 떼고 부른다: 홍길동 → 길동(3글자이고 첫 글자가 성씨일 때). 받침이 있으면 '이'를 붙인다: 길동이, 지호
const FAMILY = '김이박최정강조윤장임한오서신권황안송류유전홍고문양손배백허남심노하곽성차주우구민나진지엄채원천방공현함변염여추도소석선설마길연위표명기반라왕금옥육인맹제모탁국어은편용';
export function callName(name) {
  const n = String(name || '').trim(), s = /^[가-힣]{3}$/.test(n) && FAMILY.includes(n[0]) ? n.slice(1) : n || '친구';
  return s + (hasJong(s) ? '이' : '');
}
// 수를 읽었을 때 받침이 있는지: 1 일, 3 삼, 6 육, 7 칠, 8 팔, 10 십
export const numJong = (n) => '013678'.includes(String(n).slice(-1));
// 말 뒤에 알맞은 조사 붙이기: jo(8,'을','를') → 8을, jo('3개','을','를') → 3개를
export const jo = (x, w, wo) => { const s = String(x); return s + ((/\d$/.test(s) ? numJong(s) : hasJong(s)) ? w : wo); };
export const fill = (t, v) => t.replace(/\{(\w)(?:\|([^|}]*)\|([^}]*))?\}/g, (_, k, w, wo) => v[k] + (w === undefined ? '' : (typeof v[k] === 'number' ? numJong(v[k]) : hasJong(v[k])) ? w : wo));
// ☐를 ‘네모’라고 읽을 때 뒤따르는 조사도 맞춘다(☐이 → 네모가)
export const boxed = (t) => t.replace(/[☐□](이|을|은|과|으로)(?=[\s.,?!]|$)/g, (_, j) => '네모' + { 이: '가', 을: '를', 은: '는', 과: '와', 으로: '로' }[j]).replace(/[☐□]/g, '네모');
const pickOf = (r, arr) => arr[Math.floor(r() * arr.length)];
export function names(name, r) {
  const N = callName(name), f = shuffle(FRIENDS.filter((x) => x !== N), r);
  return { N, F: f[0], G: f[1], H: f[2] };
}

// ── 보기 만들기 ─────────────────────────────────────────────────────────
// 보기 4개. 비슷한 수와 흔한 실수(lures: 더하기·빼기를 바꿔 푼 값, 한 단계를 빠뜨린 값)를 섞되,
// 정답이 몇 번째로 큰 수인지는 매번 달라지게 한다(계산하지 않고 고르는 요령이 통하지 않게).
export function buildChoices(answer, rng, lures = [], ban = []) {
  const near = answer >= 20 ? [1, 2, 3, 10] : [1, 2, 3], ok = (n) => Number.isInteger(n) && n >= 0 && n !== answer && !ban.includes(n);
  const trap = [...new Set(lures)].filter(ok);
  const side = (sign) => {
    const t = shuffle(trap.filter((n) => (n - answer) * sign > 0), rng).slice(0, rng() < 0.75 ? 1 : 0);
    return [...t, ...shuffle(near.map((o) => answer + o * sign).filter((n) => ok(n) && !t.includes(n)), rng)];
  };
  const low = side(-1), high = side(1);
  const below = Math.floor(rng() * (Math.min(3, low.length) + 1));    // 정답보다 작은 보기의 개수(0~3)
  const out = [...low.slice(0, below), ...high.slice(0, 3 - below)];
  for (let k = 4; out.length < 3; k++) if (ok(answer + k) && !out.includes(answer + k)) out.push(answer + k);
  return shuffle([answer, ...out], rng);
}

// ── 이야기(서술형) ──────────────────────────────────────────────────────
// 종류마다 [답, 흔한 실수들]. 수가 어울리지 않으면 null → 다시 뽑는다.
const TOLD = {
  add: (v) => [v.a + v.b, [Math.abs(v.a - v.b)]],
  more: (v) => [v.a + v.b, [Math.abs(v.a - v.b), v.b]],
  back: (v) => [v.a + v.b, [Math.abs(v.a - v.b)]],
  fewer: (v) => [v.a + v.b, [Math.abs(v.a - v.b)]],
  pickadd: (v) => [v.a + v.b, [v.a + v.b + v.x, v.a + v.x]],
  three: (v, r, p) => { const m = Math.min(9, p.cap - v.a - v.b); if (m < 1) return null; v.c = ri(r, 1, m); return [v.a + v.b + v.c, [v.a + v.b, v.b + v.c]]; },
  updown: (v, r, p) => { v.c = ri(r, 1, Math.min(p.size === '3' ? 20 : 8, v.a + v.b - 1)); return [v.a + v.b - v.c, [v.a + v.b, v.a + v.b + v.c]]; },
  order: (v) => v.a > 1 && v.b > 1 && [v.a + v.b - 1, [v.a + v.b, v.a + v.b + 1]],
  me: (v, r, p) => v.a + v.b < p.cap && [v.a + v.b + 1, [v.a + v.b, v.a + v.b - 1]],
  left: (v) => [v.a - v.b, [v.a + v.b, v.b]],
  part: (v) => v.a > v.b && [v.a - v.b, [v.a + v.b]],
  diff: (v) => v.a > v.b && [v.a - v.b, [v.a + v.b, v.b]],
  less: (v) => v.a > v.b && [v.a - v.b, [v.a + v.b, v.b]],
  over: (v) => v.a > v.b && [v.a - v.b, [v.a + v.b]],
  grow: (v) => v.a > v.b && [v.a - v.b, [v.a + v.b, v.b]],
  need: (v) => v.a > v.b && [v.a - v.b, [v.a + v.b, v.b]],
  lost: (v) => v.a > v.b && [v.a - v.b, [v.a + v.b, v.b]],
  before: (v) => v.a > v.b && [v.a - v.b, [v.a + v.b]],
  picksub: (v) => v.a > v.b && [v.a - v.b, [v.a + v.x - v.b, v.a - v.x]],
  between: (v) => v.a - v.b > 1 && [v.a - v.b - 1, [v.a - v.b, v.a - v.b + 1]],
  twice: (v, r) => { if (v.a - v.b < 2) return null; v.c = ri(r, 1, Math.min(9, v.a - v.b - 1)); return [v.a - v.b - v.c, [v.a - v.b, v.a - v.c]]; },
  downup: (v, r, p) => { const m = Math.min(9, p.cap - v.a + v.b); if (m < 1) return null; v.c = ri(r, 1, m); return [v.a - v.b + v.c, [v.a - v.b, Math.abs(v.a - v.b - v.c)]]; },
  groups: (v) => v.b > 1 && [v.a * v.b, [v.a + v.b, v.a * (v.b - 1), v.a * (v.b + 1)]],
  rows: (v) => v.b > 1 && [v.a * v.b, [v.a + v.b, v.a * (v.b - 1), v.a * (v.b + 1)]],
  rate: (v) => v.b > 1 && [v.a * v.b, [v.a + v.b, v.a * (v.b - 1), v.a * (v.b + 1)]],
  times: (v) => v.b > 1 && [v.a * v.b, [v.a + v.b, v.a * (v.b - 1), v.a * (v.b + 1)]],
  plusone: (v, r) => { v.c = ri(r, 1, v.a - 1); return v.b > 1 && [v.a * v.b + v.c, [v.a * v.b, v.a + v.b + v.c]]; },
  minusone: (v, r) => { v.c = ri(r, 1, Math.min(9, v.a * v.b - 1)); return v.b > 1 && [v.a * v.b - v.c, [v.a * v.b, v.a * v.b + v.c]]; },
  share: (v) => [v.a / v.b, [v.a - v.b, v.b]],
  pack: (v) => v.a > v.b && [v.a / v.b, [v.a - v.b, v.b]],
  howtimes: (v) => v.a > v.b && [v.a / v.b, [v.a - v.b, v.b]],
  sharesub: (v, r) => { const q = v.a / v.b; v.c = ri(r, 1, q - 1); return q > 1 && [q - v.c, [q, v.a - v.b - v.c]]; },
  shareadd: (v, r) => { const q = v.a / v.b; v.c = ri(r, 1, 9); return [q + v.c, [q, v.a - v.b + v.c]]; },
};

// 글감 표에 없는 특별한 문제들(식 고르기·이야기 고르기·견주기·표 읽기 …)
const SPECIAL = {
  legs(v, r) { const set = LEGS[v.a]; if (!set || v.b < 2) return null; const i = Math.floor(r() * set.length); return { k: 'groups', shape: `legs${v.a}${i}`, text: set[i][0], u: set[i][1], ans: v.a * v.b, lures: [v.a + v.b, v.a * (v.b - 1), v.a * (v.b + 1)] }; },
  legsback(v) { const t = v.a > v.b && LEGS_BACK[v.b]; return t && { k: 'pack', shape: `legsback${v.b}`, text: t[0], u: t[1], ans: v.a / v.b, lures: [v.a - v.b, v.b] }; },
  which(v, r, p, op) {
    if (v.a === v.b || v.b < 2) return null;
    const i = Math.floor(r() * WHICH[op].length), [text, tip] = WHICH[op][i], big = Math.max(v.a, v.b), small = Math.min(v.a, v.b);
    const e = { '+': `${v.a} + ${v.b}`, '-': `${big} - ${small}`, '×': `${v.a} × ${v.b}`, '÷': `${v.a} ÷ ${v.b}` };
    const others = op === '÷' ? [e['×'], e['+'], e['-']] : op === '×' ? [e['+'], e['-'], `${v.a} + ${v.a}`] : op === '+' ? [e['-'], `${v.a} + ${v.a}`, `${v.b} + ${v.b}`] : [e['+'], `${v.a} + ${v.a}`, `${v.b} + ${v.b}`];
    return { shape: `which${op}${i}`, text, tip, ans: e[op], choices: others, op };
  },
  tale(v, r, p, op) {
    if (op === '+' && v.a < v.b) [v.a, v.b] = [v.b, v.a];
    if (v.a <= v.b || v.b < 2) return null;                    // "3개 중 5개를 먹었다" 같은 엉뚱한 보기가 안 나오게
    const i = Math.floor(r() * TALES.length), [what, t] = TALES[i];
    return { shape: `tale${op}${i}`, text: `‘${v.a} ${op} ${v.b}’에 알맞은 ${what} 이야기는?`, ans: t[op], choices: Object.keys(t).filter((o) => o !== op).map((o) => t[o]), op };
  },
  rank(v, r, p) {
    const i = Math.floor(r() * RANK.length), [text, sign, size, u] = RANK[i]; if (!size.includes(p.size)) return null;
    const lo = p.size === '3' ? 12 : 1, hi = p.size === '1' ? 9 : p.size === '2' ? 20 : 60;
    [v.a, v.b, v.c] = [ri(r, lo, hi), ri(r, lo, hi), ri(r, lo, hi)]; if (new Set([v.a, v.b, v.c]).size < 3) return null;
    const best = sign > 0 ? Math.max(v.a, v.b, v.c) : Math.min(v.a, v.b, v.c), who = { [v.a]: '{F}', [v.b]: '{G}', [v.c]: '{N}' };
    return { shape: `rank${i}`, text, u, ans: who[best], choices: ['{F}', '{G}', '{N}', '모두 같아요'].filter((c) => c !== who[best]), sign, best };
  },
  table(v, r, p, op) {
    const i = Math.floor(r() * TABLES.length), [head, u, set] = TABLES[i], [s, t, n] = shuffle([0, 1, 2], r); if (v.a === v.b) return null;
    const num = []; num[s] = v.a; num[t] = v.b; num[n] = ri(r, 1, p.size === '1' ? 9 : p.size === '2' ? 15 : 40); if (num[n] === v.a || num[n] === v.b) return null;
    const list = set.map(([ic, nm], j) => `${ic} ${nm} ${num[j]}${u}`).join('\n'), A = set[s][1], B = set[t][1];
    const ask = op === '+' ? `${A}${hasJong(A) ? '과' : '와'} ${B}${hasJong(B) ? '을' : '를'} 합하면 모두 몇 ${u}일까요?` : `${A}${hasJong(A) ? '은' : '는'} ${B}보다 몇 ${u} 더 많을까요?`;
    return { shape: `table${i}`, text: `${head}\n${list}\n${ask}`, u, ans: op === '+' ? v.a + v.b : v.a - v.b, lures: op === '+' ? [v.a + num[n], v.a + v.b + num[n]] : [v.a + v.b, Math.abs(v.a - num[n])], lab: [A, B], op };
  },
  enough(v, r) {
    const d = v.a - v.b; if (!d) return null;
    const less = r() < 0.5, have = less ? v.b : v.a, want = less ? v.a : v.b, i = Math.floor(r() * 2);
    v.have = have; v.want = want;
    const text = i ? `빵이 ${have}개, 접시가 ${want}개 있어요. 접시마다 빵을 하나씩 놓으면 빵은 어떻게 될까요?` : `사탕이 ${have}개 있어요. 친구 ${want}명에게 하나씩 나누어 주면 사탕은 어떻게 될까요?`;
    const ans = less ? `${d}개 모자라요` : `${d}개 남아요`, set = [`${d}개 모자라요`, `${d}개 남아요`, '남지도 모자라지도 않아요', less ? `${d + 1}개 모자라요` : `${d + 1}개 남아요`];
    return { shape: `enough${i}`, text, ans, choices: set.filter((c) => c !== ans), what: i ? '빵' : '사탕' };
  },
  duel(v, r, p, op, skill) {
    const w = r() < 0.3 ? { a: v.b, b: v.a } : skill.gen(r); if (v.b < 2 || w.b < 2 || (w.a === v.a && w.b === v.b)) return null;
    v.c = w.a; v.d = w.b; const s = v.a * v.b, t = v.c * v.d, ans = s === t ? '둘이 똑같아요' : s > t ? '{F}' : '{G}';
    return { shape: 'duel', text: `{F}는 귤을 ${v.a}개씩 ${v.b}봉지, {G}는 ${v.c}개씩 ${v.d}봉지 샀어요. 누가 귤을 더 많이 샀을까요?`, ans, choices: ['{F}', '{G}', '둘이 똑같아요', '알 수 없어요'].filter((c) => c !== ans) };
  },
  wonder(v, r, p, op) {
    const pool = op === '×' || op === '÷' ? WONDER_MUL : WONDER, i = Math.floor(r() * pool.length); if (v.b < 2) return null;
    const [text, ans, choices, tip, why] = pool[i];
    return { shape: `wonder${pool === WONDER ? 0 : 1}${i}`, text, ans, choices, tip, why };
  },
};

// low: 이보다 쉬운 종류는 빼고 낸다(센 기술 도전)
export function storyQuestion(idx, rng = Math.random, name = '친구', tier = 3, low = 1) {
  idx = Math.min(idx, SKILLS.length - 1);
  const skill = SKILLS[idx], plan = PLAN[idx], who = names(name, rng);
  const kinds = Object.keys(plan.story).filter((k) => plan.story[k] <= tier && plan.story[k] >= low);
  const rowsOf = (k) => ROWS[k].filter((x) => !plan.size || x[0].includes(plan.size));
  const weight = (k) => (ROWS[k] ? Math.min(8, rowsOf(k).length) : 4);
  for (;;) {
    let w = rng() * kinds.reduce((s, k) => s + weight(k), 0), k = kinds[0];
    for (const x of kinds) { k = x; w -= weight(x); if (w < 0) break; }
    const v = { ...skill.gen(rng), ...who }; let q;
    if (ROWS[k]) {
      const list = rowsOf(k), row = list[Math.floor(rng() * list.length)];
      if (!row) continue;
      do v.x = ri(rng, 2, plan.size === '3' ? 30 : 9); while (v.x === v.a || v.x === v.b);
      const [ans, lures] = TOLD[k](v, rng, plan) || []; if (ans === undefined || (row[4] && !row[4](v))) continue;
      q = { k, shape: k + ROWS[k].indexOf(row), text: row[2], u: row[1], ans, lures, lab: row[3] };
    } else q = SPECIAL[k](v, rng, plan, skill.op, skill);
    if (!q) continue;
    const say = (s) => (typeof s === 'string' ? fill(s, v).replace(/(^|\D)1번째/g, '$1첫 번째') : s), ans = say(q.ans);
    return {
      skillId: skill.id, skillIdx: idx, text: say(q.text), answer: ans, form: k, shape: q.shape,
      choices: q.choices ? shuffle([ans, ...q.choices.map(say)], rng) : buildChoices(ans, rng, q.lures),
      meta: { kind: 'story', k: q.k || k, v, u: q.u || '', ans, lab: q.lab && q.lab.map(say), op: q.op, tip: say(q.tip), why: say(q.why), sign: q.sign, best: q.best, what: q.what },
    };
  }
}

// ── 계산: 같은 계산도 여러 방식으로 묻는다 ──────────────────────────────
const compute = (a, b, op) => (op === '+' ? a + b : op === '-' ? a - b : op === '×' ? a * b : a / b);
const UNITS = ['', '하나', '둘', '셋', '넷', '다섯', '여섯', '일곱', '여덟', '아홉'], TENS = ['', '열', '스물', '서른', '마흔', '쉰', '예순', '일흔', '여든', '아흔'];
const FRUIT = [['🍓', '딸기'], ['🍎', '사과'], ['⭐', '별'], ['🎈', '풍선'], ['🍪', '쿠키']];
const ex = (g, op) => `${g.a} ${op} ${g.b}`;

const CALC = {
  // 그림을 세어 더하기
  count({ a, b }, r) { if (a > 6 || b > 6) return null; const [ic, nm] = pickOf(r, FRUIT); return { text: `${ic.repeat(a)}\n${ic.repeat(b)}\n${nm}${hasJong(nm) ? '은' : '는'} 모두 몇 개일까요?`, ans: a + b, lures: [Math.max(a, b)] }; },
  // 빈칸(뒤): 3 + ☐ = 8
  blankB({ a, b }, r, op) { const s = compute(a, b, op); if (op === '-' && s < 1) return null; return { text: `${a} ${op} ☐ = ${s}`, ans: b, lures: [op === '+' ? a + s : op === '-' ? a + s : s, s] }; },
  // 빈칸(앞): ☐ + 3 = 8
  blankA({ a, b }, r, op) { const s = compute(a, b, op); if (op === '-' && s < 1) return null; return { text: `☐ ${op} ${b} = ${s}`, ans: a, lures: [op === '-' ? Math.abs(s - b) : s + b, s] }; },
  // 뛰어 세기: 2, 4, 6, ☐
  seq(g, r, op, idx) {
    const d = [1, r() < 0.6 ? 2 : 1, pickOf(r, [2, 2, 5]), -1, pickOf(r, [-1, -2]), pickOf(r, [5, 10, 2]), pickOf(r, [-5, -10, -2]), g.a, g.a, -g.b][idx];
    const s = d > 0 ? (idx >= 7 ? d * ri(r, 1, 4) : ri(r, 1, idx === 5 ? 30 : idx === 2 ? 8 : 5)) : idx === 9 ? -d * ri(r, 5, 9) : idx === 3 ? ri(r, 5, 10) : idx === 4 ? ri(r, 8, 20) : ri(r, 45, 80);
    const t = [0, 1, 2, 3].map((i) => s + d * i); if (t[3] < 0 || t[3] > PLAN[idx].cap) return null; const hole = r() < 0.7 ? 3 : 2;
    return { text: t.map((n, i) => (i === hole ? '☐' : n)).join(',  ') + '\n☐에 들어갈 수는?', ans: t[hole], lures: [t[hole] + Math.abs(d), t[hole] - Math.abs(d), t[2] + Math.sign(d)].filter((n) => !t.includes(n)), v: { d: Math.abs(d), down: d < 0, t, hole } };
  },
  // 답이 가장 큰(작은) 식
  big(g, r, op, idx) {
    const set = [g]; for (let i = 0; i < 60 && set.length < 4; i++) { const n = SKILLS[idx].gen(r); if (set.every((x) => compute(x.a, x.b, op) !== compute(n.a, n.b, op))) set.push(n); } if (set.length < 4) return null;
    const up = r() < 0.6, best = set.reduce((m, x) => ((compute(x.a, x.b, op) > compute(m.a, m.b, op)) === up ? x : m));
    return { text: `답이 가장 ${up ? '큰' : '작은'} 식은 어느 것일까요?`, ans: ex(best, op), choices: set.filter((x) => x !== best).map((x) => ex(x, op)), v: { up, set: set.map((x) => [ex(x, op), compute(x.a, x.b, op)]) } };
  },
  // 답이 8인 식 찾기
  same(g, r, op, idx) {
    const s = compute(g.a, g.b, op), set = []; for (let i = 0; i < 80 && set.length < 3; i++) { const n = SKILLS[idx].gen(r), t = compute(n.a, n.b, op); if (t !== s && Math.abs(t - s) < (idx > 4 ? 30 : 6) && !set.includes(ex(n, op))) set.push(ex(n, op)); } if (set.length < 3) return null;
    return { text: `답이 ${s}인 식은 어느 것일까요?`, ans: ex(g, op), choices: set, v: { s, a: g.a, b: g.b } };
  },
  // 양쪽을 같게: 3 + 5 = 4 + ☐
  bal({ a, b }, r) { const c = ri(r, Math.max(1, a - 4), a + 4), n = a + b - c; if (n < 1 || c === a || c === b) return null; return { text: `${a} + ${b} = ${c} + ☐`, ans: n, lures: [a + b, b, a + b + c], v: { c } }; },
  // 수를 나타내는 말: 열셋 → 13
  word(g, r, op, idx) {
    const n = idx < 2 ? ri(r, 3, 10) : idx === 2 ? ri(r, 11, 20) : ri(r, 21, 99), t = Math.floor(n / 10), o = n % 10, w = TENS[t] + UNITS[o];
    return { text: `‘${w}’${hasJong(w) ? '을' : '를'} 숫자로 쓰면 무엇일까요?`, ans: n, lures: n > 10 ? [o * 10 + t, t * 100 + o, o, (t + 1) * 10 + o] : [], v: { n, t, o, w, tw: TENS[t], ow: UNITS[o] } };
  },
  // 두 수 사이
  mid(g, r) { const n = ri(r, 1, 8), next = r() < 0.5; return next ? { text: `${n} 바로 다음 수는 무엇일까요?`, ans: n + 1, v: { n, next } } : { text: `${n}${numJong(n) ? '과' : '와'} ${n + 2} 사이에 있는 수는 무엇일까요?`, ans: n + 1, lures: [n, n + 2], v: { n } }; },
  // 10 만들기
  ten(g, r) { const a = ri(r, 1, 9); return { text: `${a}${numJong(a) ? '과' : '와'} 더해서 10이 되는 수는 무엇일까요?`, ans: 10 - a, lures: [a], v: { a } }; },
  // 10개씩 묶음과 낱개
  tens(g, r, op, idx) { const t = idx < 4 ? 1 : ri(r, 2, 9), o = ri(r, 1, 9); return { text: `10개씩 묶음 ${t}개와 낱개 ${o}개는 모두 몇 개일까요?`, ans: t * 10 + o, lures: [o * 10 + t, t + o, t * 10], v: { t, o } }; },
  // 1·10 큰 수, 작은 수
  pm(g, r) { const n = ri(r, 21, 79), k = r() < 0.6 ? 10 : 1, up = r() < 0.5; return { text: `${n}보다 ${k}만큼 더 ${up ? '큰' : '작은'} 수는 무엇일까요?`, ans: up ? n + k : n - k, lures: [n + 1, n - 1, n + 10, n - 10], v: { n, k, up } }; },
  // 가장 큰 수 고르기
  most(g, r) { const t = ri(r, 2, 8), o = ri(r, 1, 8), set = [...new Set([t * 10 + o, o * 10 + t, (t + 1) * 10 + ri(r, 0, o), t * 10 + ri(r, 0, 9), ri(r, 11, 99)])].slice(0, 4), up = r() < 0.6; if (set.length < 4 || Math.min(...set) < 10) return null; const ans = up ? Math.max(...set) : Math.min(...set); return { text: `가장 ${up ? '큰' : '작은'} 수는 어느 것일까요?`, ans, choices: set.filter((n) => n !== ans), v: { up, set } }; },
  // 풀이의 빈칸 채우기
  step({ a, b }, r, op, idx) {
    const J = (n) => (numJong(n) ? '을' : '를'), oa = a % 10, ob = b % 10, ta = a - oa, tb = b - ob;
    if (idx === 2) { if (a > 9 || b > 9 || a + b < 11) return null; return { text: `${a} + ${b}${J(b)} 쉽게 풀어요.\n${a} + ${10 - a} = 10\n10 + ☐ = ${a + b}`, ans: a + b - 10, lures: [b, 10 - a], v: { p: 10 - a } }; }
    if (idx === 4) { if (a < 11 || a > 18 || b > 9 || b <= oa) return null; return { text: `${a} - ${b}${J(b)} 쉽게 풀어요.\n${a} - ${oa} = 10\n10 - ☐ = ${a - b}`, ans: b - oa, lures: [b, oa], v: { p: oa } }; }
    if (idx === 5) { if (tb < 10 || !oa || !ob) return null; return { text: `${a} + ${b}${J(b)} 나누어 풀어요.\n${ta} + ${tb} = ${ta + tb}\n${oa} + ${ob} = ☐`, ans: oa + ob, lures: [a + b], v: { oa, ob } }; }
    if (tb < 10 || !ob || a === b) return null; return { text: `${a} - ${b}${J(b)} 나누어 풀어요.\n${a} - ${tb} = ${a - tb}\n${a - tb} - ${ob} = ☐`, ans: a - b, lures: [a - tb, a - tb + ob], v: { p: a - tb, ob } };
  },
  // 같은 수 두 번
  twin(g, r) { const n = ri(r, 2, 9); return { text: `같은 수를 두 번 더했더니 ${2 * n}${numJong(2 * n) ? '이' : '가'} 됐어요.\n☐ + ☐ = ${2 * n}`, ans: n, lures: [2 * n, 2 * n - 2], v: { n } }; },
  // 덧셈과 뺄셈은 짝꿍
  fam({ a, b }) { const d = a - b; if (d < 1 || d === b) return null; return { text: `${b} + ${d} = ${a}${numJong(a) ? '이에요' : '예요'}.\n그럼 ${a} - ${b}${numJong(b) ? '은' : '는'} 얼마일까요?`, ans: d, lures: [b, a + b], v: { d } }; },
  // 틀린 답 바르게 고치기
  fix({ a, b }, r, op, idx, who) { const s = compute(a, b, op), w = s + pickOf(r, idx > 4 && op !== '÷' ? [10, -10, 1, -1] : [1, -1, 2]); if (w < 1 || s < 1 || w > PLAN[idx].cap) return null; return { text: `{F}가 ‘${a} ${op} ${b} = ${w}’${numJong(w) ? '이라고' : '라고'} 썼는데 틀렸어요. 바르게 고친 답은 얼마일까요?`, ans: s, ban: [w], v: { w, F: who.F } }; },
  // 둘씩 짝 짓기
  odd(g, r) { const want = r() < 0.5 ? 1 : 0, ans = ri(r, 2, 9) * 2 + want, set = []; while (set.length < 3) { const n = ri(r, 2, 9) * 2 + (1 - want); if (!set.includes(n)) set.push(n); } return { text: want ? '둘씩 짝을 지으면 하나가 남는 수는 어느 것일까요?' : '둘씩 짝을 지으면 남는 것이 없는 수는 어느 것일까요?', ans, choices: set, v: { want } }; },
  // 숫자 카드로 두 자리 수 만들기
  cards(g, r) { const x = ri(r, 1, 9), y = ri(r, 1, 9), up = r() < 0.6; if (x === y) return null; const hi = Math.max(x, y), lo = Math.min(x, y), ans = up ? hi * 10 + lo : lo * 10 + hi; return { text: `숫자 카드 ${x}, ${y}${numJong(y) ? '을' : '를'} 한 번씩 써서 만들 수 있는 가장 ${up ? '큰' : '작은'} 두 자리 수는 무엇일까요?`, ans, lures: [lo * 10 + hi, hi * 10 + lo, x + y], v: { hi, lo, up } }; },
  // 더하기를 곱하기로
  repeat({ a, b }, r) { const n = 2 + (b % 4); return { text: `${Array(n).fill(a).join(' + ')}${numJong(a) ? '과' : '와'} 답이 같은 식은 어느 것일까요?`, ans: `${a} × ${n}`, choices: [`${a} + ${n}`, `${a} × ${n + 1}`, n > 2 ? `${a} × ${n - 1}` : `${a} × ${n + 2}`], v: { n } }; },
  // 한 번 더 더하면
  next({ a, b }) { if (b < 2) return null; return { text: `${a} × ${b}${numJong(b) ? '은' : '는'} ${a} × ${b - 1}보다 얼마나 더 클까요?`, ans: a, lures: [1, b, a * b] }; },
  // 순서를 바꾼 곱셈
  swap({ a, b }) { if (a === b || b < 2) return null; const s = a * b, set = [[a, '+', b], [a, '×', b + 1], [b, '×', a - 1], [a + 1, '×', b], [a, '×', a]].filter(([x, o, y]) => y > 0 && compute(x, y, o) !== s).map((t) => t.join(' ')); return { text: `${a} × ${b}${numJong(b) ? '과' : '와'} 답이 같은 식은 어느 것일까요?`, ans: `${b} × ${a}`, choices: [...new Set(set)].slice(0, 3) }; },
  // 곱셈으로 나눗셈 풀기
  inv({ a, b }) { const q = a / b; return { text: `${b} × ${q} = ${a}${numJong(a) ? '이에요' : '예요'}.\n그럼 ${a} ÷ ${b}${numJong(b) ? '은' : '는'} 얼마일까요?`, ans: q, lures: [b, a], v: { q } }; },
};

// 계산 문제. form이 'plain'이면 가장 기본인 "3 + 2 = ?"만 낸다(새 단계의 첫 설명에 쓴다).
export function mathQuestion(idx, rng = Math.random, tier = 3, form = null, name = '친구', low = 1) {
  idx = Math.min(idx, SKILLS.length - 1);
  const skill = SKILLS[idx], op = skill.op, kinds = Object.keys(PLAN[idx].calc).filter((k) => PLAN[idx].calc[k] <= tier && PLAN[idx].calc[k] >= low);
  if (form !== 'plain' && (low > 1 || rng() < 0.7)) {
    for (let i = 0; i < (low > 1 ? 40 : 12); i++) {
      const k = pickOf(rng, kinds), g = skill.gen(rng), who = names(name, rng), q = CALC[k](g, rng, op, idx, who);
      if (!q || (q.choices && new Set([q.ans, ...q.choices]).size !== 4)) continue;
      const text = fill(q.text, who);
      return {
        skillId: skill.id, skillIdx: idx, text, answer: q.ans, form: k, shape: text,
        choices: q.choices ? shuffle([q.ans, ...q.choices], rng) : buildChoices(q.ans, rng, q.lures, q.ban),
        meta: { kind: 'calc', k, op, v: { a: g.a, b: g.b, ...q.v }, ans: q.ans },
      };
    }
  }
  if (low > 1) return storyQuestion(idx, rng, name, tier, low);
  const { a, b } = skill.gen(rng), answer = compute(a, b, op);
  return { skillId: skill.id, skillIdx: idx, text: `${a} ${op} ${b} = ?`, answer, form: 'plain', choices: buildChoices(answer, rng, op === '-' ? [a + b] : op === '+' ? [Math.abs(a - b)] : op === '×' ? [a + b, a * (b - 1), a * (b + 1)] : [a - b]), meta: { kind: 'arith', op, a, b, answer } };
}

// ── 수 뽑기 ─────────────────────────────────────────────────────────────
function ri(r, lo, hi) { return lo + Math.floor(r() * (hi - lo + 1)); }
function pair(r, alo, ahi, blo, bhi) { return { a: ri(r, alo, ahi), b: ri(r, blo, bhi) }; }
function sumCap(r, lo, hi, cap) {
  let a = ri(r, lo, hi), b = ri(r, lo, hi);
  if (a + b > cap) { a = ri(r, lo, Math.max(lo, cap - lo)); b = ri(r, lo, Math.max(lo, cap - a)); }
  return { a, b };
}
// 답이 0인 뺄셈은 가끔만 나오게 한다
function sub(r, lo, hi) { const a = ri(r, lo, hi); let b = ri(r, 1, a); if (b === a && r() < 0.75) b = ri(r, 1, a - 1); return { a, b }; }
function mul(r, alo, ahi, blo, bhi) { return { a: ri(r, alo, ahi), b: ri(r, blo, bhi) }; }
function div(r, alo, ahi, blo, bhi) { const b = ri(r, alo, ahi); const q = ri(r, blo, bhi); return { a: b * q, b }; }
export function shuffle(arr, r = Math.random) {
  for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
  return arr;
}
