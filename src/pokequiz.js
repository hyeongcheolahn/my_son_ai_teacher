// 포켓몬 퀴즈의 문제 만들기. 계산만 한다(화면과 차례는 pquiz.js).
//  - 자료는 모두 공식 자료(data/pokefacts.js)다. 답이 하나뿐일 때만 낸다: 헷갈릴 수 있는 것(게임에 없는 진화, 메가진화, 닮은 그림자)은 뺀다.
//  - 문제 하나: { k 종류, g 무리, text 물음, sub 작은 글, ui 푸는 방법, cells 고르는 칸들, cols 몇 칸씩, grid 3×3 그림판인가, ans 정답 칸(들),
//                stage 위에 보여 줄 것, pre 먼저 잠깐 보여 줄 것, hint(고른 칸 또는 null) → 힌트, why 풀이, badge 답한 뒤 칸마다 보여 줄 것, need 그림이 없으면 풀 수 없나 }
//      ui: pick 하나 고르기 / many 모두 찾기 / two 둘 찾기 / order 차례로 누르기 / spell 글자 놓기 / link 짝짓기 / swap 조각 맞추기
//      칸: { d 도감 번호, m 그림을 어떻게(dark 그림자, shiny 색 다름, flip 뒤집기, left·right 반쪽, ball 덮개), nm 이름을 보일까 } 또는 { t 글 } 또는 { ty 타입 }
import { FACTS, twins } from './data/pokefacts.js';
import { effectiveness, josa, TYPE_META, typeLabel } from './creatures.js';

const TYPES = Object.keys(TYPE_META), REGION = ['관동', '성도', '호연', '신오', '하나', '칼로스', '알로라', '가라르', '팔데아'], LAST = [151, 251, 386, 493, 649, 721, 809, 905, 1e4];
const CHO = [...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'], COUNT = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉'], ROW = ['윗줄', '가운뎃줄', '아랫줄'];
export const F = new Map(FACTS.map((p) => [p.n, p]));
export const chosung = (w) => [...w].map((x) => CHO[Math.floor((x.charCodeAt(0) - 0xac00) / 588)]).join('');
const rootOf = (p) => { let x = p; while (F.has(x.from)) x = F.get(x.from); return x.from || x.n; };
for (const p of FACTS) { p.fam = rootOf(p); p.kids = []; p.gen = LAST.findIndex((n) => p.n <= n) + 1; p.len = [...p.name].length; p.pure = /^[가-힣]+$/.test(p.name); p.cho = p.pure ? chosung(p.name) : ''; }
for (const p of FACTS) if (F.has(p.from)) F.get(p.from).kids.push(p);
const is = (p, f) => p.fl.includes(f), has = (t) => (p) => p.types.includes(t);
export const more = (p) => p.kids.length > 0;                              // 더 진화한다(진화한 모습도 게임에 있다)
export const done = (p) => !is(p, 'U') && !is(p, 'G');                     // 더 진화하지 않는다(메가진화도 없다)
const rare = (p) => /[LM]/.test(p.fl);
// 누구나 아는 포켓몬. 쉬운 단계에서는 이들과 아이가 만나 본 포켓몬이 자주 나온다
const FAMOUS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 16, 19, 25, 26, 27, 35, 37, 38, 39, 41, 43, 50, 52, 54, 56, 58, 59, 60, 63, 65, 66, 68, 72, 74, 77, 79, 81, 92, 94, 95, 98, 100, 104, 109, 113, 116, 120, 123, 125, 126, 128, 129, 130, 131, 132, 133, 135, 137, 138, 140, 142, 143, 147, 148, 149, 150, 152, 155, 158, 161, 163, 172, 173, 174, 175, 179, 183, 185, 187, 194, 196, 197, 204, 206, 212, 214, 216, 231, 246, 248, 249, 252, 255, 257, 258, 263, 270, 280, 282, 285, 287, 293, 300, 304, 311, 312, 315, 325, 328, 333, 351, 353, 359, 363, 370, 371, 376, 384, 387, 392, 405, 440, 445, 446, 447, 448, 468, 495, 498, 501, 504, 506, 509, 522, 529, 531, 532, 551, 570, 571, 572, 582, 587, 607, 610, 613, 633, 643, 644, 650, 653, 656, 658, 661, 667, 669, 674, 677, 700, 702, 716, 888].filter((n) => F.has(n));

// ---- 글 ----
const jo = (w, a, b) => josa(w, a, b).slice(w.length), nm = (p, a = '', b = '') => `*${p.name}*${a ? jo(p.name, a, b) : ''}`, eun = (p) => nm(p, '은', '는'), i_ = (p) => nm(p, '이', '가'), eul = (p) => nm(p, '을', '를');
const ty = (p) => p.types.map(typeLabel).join('·'), num = (n) => COUNT[n] || String(n), up = (p) => p.kids.slice(0, 2).map((k) => k.name).join('·') + (p.kids.length > 2 ? ' 등' : '');
const ro = (w) => jo(w, '으로', '로');
export const cm = (h) => (h < 10 ? `${h * 10}cm` : h % 10 ? `${Math.floor(h / 10)}m ${(h % 10) * 10}cm` : `${h / 10}m`), kg = (w) => (w < 10 ? `${w * 100}g` : `${w / 10}kg`);
// 크기를 떠올릴 수 있는 것과 견주기(딱 비슷할 때만)
const like = (h) => (h === 3 ? '30cm 자와 길이가 비슷해요.' : h >= 16 && h <= 18 ? '어른의 키와 비슷해요.' : h >= 29 && h <= 32 ? '농구 골대와 비슷한 높이예요.' : h >= 45 && h <= 56 ? '기린의 키와 비슷해요.' : h >= 100 && h <= 120 ? '버스 한 대와 비슷한 길이예요!' : '');
const likeW = (w) => (w <= 1 ? '사과 한 개보다 가벼워요!' : w >= 95 && w <= 105 ? '쌀 10kg 한 포대와 비슷해요.' : w >= 4000 && w <= 5500 ? '말 한 마리만큼 무거워요!' : '');
// 진화의 차례: 파이리 → 리자드 → 리자몽
const path = (p) => { const l = [p]; while (F.has(l[0].from)) l.unshift(F.get(l[0].from)); return l; };

// ---- 고르기 ----
class Ctx {
  constructor({ rng = Math.random, lv = 1, known = null, recent = null, read = true } = {}) { Object.assign(this, { rng, lv, known: new Set([...FAMOUS, ...(known || [])]), recent: recent || new Set(), read }); }
  int(a, b) { return a + Math.floor(this.rng() * (b - a + 1)); }
  any(l) { return l[Math.floor(this.rng() * l.length)]; }
  mix(l) { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  // 아는 포켓몬은 자주, 방금 나온 포켓몬은 드물게
  order(l) { const w = (p) => (this.known.has(p.n) ? [6, 2.5, 1.3][this.lv - 1] : 1) * (this.recent.has(p.n) ? 0.1 : 1); return l.map((p) => [this.rng() ** (1 / w(p)), p]).sort((a, b) => b[0] - a[0]).map((x) => x[1]); }
  one(l, but = []) { const f = new Set(but.map((p) => p.fam)); return this.order(l.filter((p) => !f.has(p.fam)))[0] || null; }
  // 진화 가족이 겹치지 않게 n마리. 모자라면 null
  some(l, n, but = []) { const f = new Set(but.map((p) => p.fam)), out = []; for (const p of this.order(l)) { if (out.length === n) break; if (!f.has(p.fam)) { f.add(p.fam); out.push(p); } } return out.length === n ? out : null; }
}
const fams = (l) => new Set(l.map((p) => p.fam)).size, pics = (l, x = {}) => l.map((p) => ({ d: p.n, ...x })), top = (l) => { const n = {}; let best = l[0]; for (const x of l) { n[x] = (n[x] || 0) + 1; if (n[x] > n[best]) best = x; } return best; };
const nine = (l) => ({ ui: 'pick', grid: 1, cols: 3, cells: pics(l) }), four = (l, x) => ({ ui: 'pick', cols: 2, cells: pics(l, x) }), words = (l) => ({ ui: 'pick', cols: 2, cells: l.map((t) => ({ t })) });
// 답(p)을 다른 보기와 갈라 주는 이야기
function clue(c, p, others) {
  const all = (x) => [...x.types].sort().join(), l = [[`*${ty(p)} 타입*이야!`, others.filter((o) => all(o) === all(p)).length], [`이름이 *${num(p.len)} 글자*야!`, others.filter((o) => o.len === p.len).length + 0.2]];
  if (more(p)) l.push([`나중에 ${nm(p.kids[0])}${ro(p.kids[0].name)} 진화해!`, 0.6]); else if (F.has(p.from)) l.push([`${i_(F.get(p.from))} 진화한 모습이야!`, 0.6]);
  if (p.pure) l.push([`이름이 *${p.name[0]}*${ro(p.name[0])} 시작해!`, others.filter((o) => o.name[0] === p.name[0]).length + 0.8]);
  const min = Math.min(...l.map((x) => Math.floor(x[1]))); return `찾는 포켓몬은 ${c.any(l.filter((x) => Math.floor(x[1]) === min))[0]}`;
}
// 보기로 함께 둘 포켓몬: 쉬우면 색과 타입이 다르게, 어려우면 닮게
function near(c, p, n, extra = () => true, but = []) {
  const ok = FACTS.filter((o) => o.fam !== p.fam && extra(o)), same = (o) => (o.color === p.color) + o.types.some((t) => p.types.includes(t)); return c.some(ok.filter(c.lv === 1 ? (o) => !same(o) : c.lv === 2 ? (o) => same(o) >= 1 : (o) => same(o) === 2), n, [p, ...but]) || c.some(ok.filter((o) => same(o) >= 1), n, [p, ...but]) || c.some(ok, n, [p, ...but]);
}

const MAKE = {
  // ---- 찾기: 3×3 그림판에서 혼자 다른 하나 ----
  type9(c) {
    const lead = (t) => FACTS.filter((p) => (c.lv === 1 ? p.types[0] === t : p.types.includes(t))), t = c.any(TYPES.filter((x) => fams(lead(x)) >= 12)), eight = c.some(lead(t), 8), col = top(eight.map((p) => p.color)), rest = FACTS.filter((p) => !p.types.includes(t));
    const odd = c.one(c.lv === 2 ? rest : rest.filter((p) => (p.color === col) === (c.lv === 3)), eight); if (!odd) return null; const l = c.mix([...eight, odd]), T = typeLabel(t);      // 어려운 단계에서는 색이 닮아 속기 쉬운 포켓몬(물빛의 미뇽처럼)
    if (TYPES.some((u) => u !== t && l.filter(has(u)).length > 6)) return null;      // 다른 타입으로도 '혼자 다르다'고 볼 수 있으면 버린다
    return { text: '혼자만 타입이 다른 포켓몬은?', ...nine(l), ans: [l.indexOf(odd)], badge: 'type', hint: (i) => `${i == null ? '' : `${eun(l[i])} ${ty(l[i])} 타입이야. `}여덟 마리는 모두 *${T} 타입*을 가지고 있어. ${T} 타입이 *아닌* 포켓몬을 찾아봐!`, why: `${eun(odd)} ${ty(odd)} 타입이에요. 나머지 여덟 마리는 모두 *${T}* 타입을 가지고 있어요.` };
  },
  lone9(c) {
    const eight = c.some(FACTS.filter(more), 8), odd = c.one(FACTS.filter((p) => is(p, 'O') && !is(p, 'G') && !rare(p))), l = c.mix([...eight, odd]);
    return { text: '혼자만 진화하지 않는 포켓몬은?', ...nine(l), ans: [l.indexOf(odd)], badge: 'next', hint: (i) => `${i == null ? `${eun(eight[0])} *${up(eight[0])}*${ro(up(eight[0]))}` : `${eun(l[i])} *${up(l[i])}*${ro(up(l[i]))}`} 진화해. *진화하지 않는* 포켓몬은 *${ty(odd)} 타입*이야!`, why: `${eun(odd)} 진화하지 않는 포켓몬이에요. 나머지는 모두 진화하면 모습이 바뀌어요.` };
  },
  up9(c) {
    const eight = c.some(FACTS.filter((p) => p.from && done(p) && !rare(p)), 8), odd = c.one(FACTS.filter((p) => more(p) && (c.lv === 1 ? !p.from : c.lv === 3 ? !!p.from : true)), eight), l = c.mix([...eight, odd]);
    return { text: '혼자만 더 진화할 수 있는 포켓몬은?', ...nine(l), ans: [l.indexOf(odd)], badge: 'next', hint: (i) => `${i == null ? '' : `${eun(l[i])} 이미 다 자란 모습이야. `}*더 자랄 수 있는* 포켓몬은 *${ty(odd)} 타입*이야!`, why: `${eun(odd)} *${up(odd)}*${ro(up(odd))} 진화해요. 나머지는 모두 마지막 모습이에요.` };
  },
  legend9(c) {
    const eight = c.some(FACTS.filter((p) => !rare(p) && !is(p, 'B') && (c.lv === 1 ? more(p) && !p.from : c.lv === 3 ? !more(p) && p.h >= 12 : true)), 8), odd = c.one(FACTS.filter((p) => is(p, 'L'))), l = c.mix([...eight, odd]);
    return { text: '전설의 포켓몬은 누구일까요?', ...nine(l), ans: [l.indexOf(odd)], badge: 'kind', hint: (i) => `${i == null ? '' : `${eun(l[i])} 전설의 포켓몬이 아니야. `}전설의 포켓몬은 옛이야기에 나올 만큼 아주 드물어. *${ty(odd)} 타입*을 찾아봐!`, why: `${eun(odd)} 전설의 포켓몬이에요. 옛이야기에 나올 만큼 아주 드물어요.` };
  },
  baby9(c) {
    const eight = c.some(FACTS.filter((p) => !rare(p) && !is(p, 'B') && (c.lv === 1 ? p.from && p.h >= 10 : c.lv === 3 ? more(p) && p.h <= 6 : true)), 8), odd = c.one(FACTS.filter((p) => is(p, 'B') && more(p)), eight), l = c.mix([...eight, odd]);
    return { text: '아기 포켓몬은 누구일까요?', ...nine(l), ans: [l.indexOf(odd)], badge: 'kind', hint: () => `자라서 *${up(odd)}*${jo(up(odd), '이', '가')} 되는 아기 포켓몬이 숨어 있어. 누구일까?`, why: `${eun(odd)} 아기 포켓몬이에요. 자라면 *${up(odd)}*${jo(up(odd), '이', '가')} 돼요.` };
  },
  start9(c) {
    const eight = c.some(FACTS.filter((p) => is(p, 'S')), 8), odd = c.one(FACTS.filter((p) => !is(p, 'S') && more(p) && !p.from && !is(p, 'B') && ![25, 133].includes(p.n) && p.types.some((t) => ['fire', 'water', 'grass'].includes(t)) === (c.lv > 1))), l = c.mix([...eight, odd]);
    return { text: '혼자만 스타팅 포켓몬이 아닌 포켓몬은?', sub: '스타팅은 모험을 떠날 때 처음 고르는 포켓몬이에요.', ...nine(l), ans: [l.indexOf(odd)], badge: 'kind', hint: (i) => `${i == null ? '' : `${eun(l[i])} ${REGION[l[i].gen - 1]}지방의 스타팅 포켓몬이야. `}${c.lv === 1 ? '여덟 마리는 모두 *풀·불꽃·물* 가운데 한 타입이야. 다른 타입을 찾아봐!' : `스타팅이 아닌 포켓몬은 *${ty(odd)} 타입*이야!`}`, why: `${eun(odd)} 모험을 하다가 만나는 포켓몬이에요. 나머지는 모두 처음에 고르는 스타팅 포켓몬이에요.` };
  },
  region9(c) {
    const g = c.any([1, 2, 3, 5, 6]), own = (p) => p.gen === g && !rare(p), eight = c.some(FACTS.filter(own), 8), odd = c.one(FACTS.filter((p) => p.gen !== g && !rare(p)), eight), l = c.mix([...eight, odd]), R = REGION[g - 1];
    return { text: '혼자만 다른 지방에서 온 포켓몬은?', sub: '처음 발견된 지방을 떠올려 보세요.', ...nine(l), ans: [l.indexOf(odd)], badge: 'region', hint: (i) => `${i == null ? '' : `${eun(l[i])} ${REGION[l[i].gen - 1]}지방에서 왔어. `}여덟 마리는 모두 *${R}지방* 포켓몬이야. 하나만 *${REGION[odd.gen - 1]}지방*에서 왔어!`, why: `${eun(odd)} *${REGION[odd.gen - 1]}지방*에서, 나머지는 모두 *${R}지방*에서 처음 발견됐어요.` };
  },

  // ---- 여러 마리 찾기와 세기 ----
  all9(c) {
    const t = c.any(TYPES.filter((x) => fams(FACTS.filter(has(x))) >= 14)), n = c.int(3, c.lv === 1 ? 3 : 4), T = typeLabel(t), yes = c.some(FACTS.filter((p) => (c.lv === 1 ? p.types[0] === t : has(t)(p))), n); if (!yes) return null; const no = c.some(FACTS.filter((p) => !has(t)(p)), 9 - n, yes), l = c.mix([...yes, ...no]);
    return { ui: 'many', grid: 1, cols: 3, cells: pics(l), text: `*${T}* 타입을 모두 찾아보세요!`, sub: `모두 ${num(n)} 마리예요.`, ans: yes.map((p) => l.indexOf(p)), badge: 'type', hint: (i, { found = [] } = {}) => (i == null ? `하나 알려 줄게. ${i_(yes.find((p) => !found.includes(l.indexOf(p))) || yes[0])} *${T} 타입*이야!` : `${eun(l[i])} ${ty(l[i])} 타입이야. *${T} 타입*을 찾아봐!`), why: `*${T}* 타입은 ${yes.map((p) => nm(p)).join(', ')}${jo(yes[n - 1].name, '이에요', '예요')}.` };
  },
  pair(c) {
    const n = c.lv === 1 ? 6 : 9, a = c.one(FACTS.filter(more)), b = c.any(a.kids), l = c.mix([a, b, ...c.some(FACTS, n - 2, [a])]);
    return { ui: 'two', grid: 1, cols: 3, cells: pics(l), text: '진화 가족인 둘을 찾아보세요!', sub: '한 마리가 자라면 다른 한 마리가 돼요.', ans: [l.indexOf(a), l.indexOf(b)], hint: (i) => (i == null ? `*${ty(a)} 타입*을 잘 봐. ${c.lv === 1 ? `${eun(a)} 자라면 누가 될까?` : '색깔과 생김새가 닮은 둘이 있어!'}` : `그 둘은 다른 가족이야. *색깔과 생김새*가 닮은 둘을 찾아봐!`), why: `${i_(a)} 진화하면 *${b.name}*${jo(b.name, '이', '가')} 돼요!` };
  },
  count9(c) {
    const t = c.any(TYPES.filter((x) => fams(FACTS.filter(has(x))) >= 16)), n = c.int(2, 3 + c.lv), T = typeLabel(t), yes = c.some(FACTS.filter((p) => (c.lv === 1 ? p.types[0] === t : has(t)(p))), n); if (!yes) return null; const l = c.mix([...yes, ...c.some(FACTS.filter((p) => !has(t)(p)), 9 - n, yes)]), from = Math.max(1, n - c.int(0, 3)), nums = [0, 1, 2, 3].map((k) => from + k);
    return { ...words(nums.map((k) => `${k}마리`)), cols: 4, stage: { grid: pics(l), mark: yes.map((p) => l.indexOf(p)), badge: 'type' }, text: `*${T}* 타입은 모두 몇 마리일까요?`, ans: [nums.indexOf(n)], peek: 1, hint: () => `타입을 보여 줄게. *${T}*${jo(T, '이라고', '라고')} 적힌 포켓몬을 하나씩 짚으며 다시 세어 봐!`, why: `*${T}* 타입은 ${yes.map((p) => p.name).join(', ')}, 모두 *${num(n)} 마리*예요.` };
  },

  // ---- 그림 수수께끼 ----
  shadow(c) {
    const p = c.one(FACTS), l0 = near(c, p, 3, (o) => (c.lv === 1 ? o.shape !== p.shape : o.shape === p.shape) && !twins.has(`${p.n}-${o.n}`)), l = c.mix([p, ...l0]);
    return { ...words(l.map((x) => x.name)), stage: { d: p.n, m: 'dark' }, text: '그림자의 주인은 누구일까요?', ans: [l.indexOf(p)], hint: () => clue(c, p, l0), why: `그림자의 주인은 ${nm(p)}${jo(p.name, '이었어요', '였어요')}! ${ty(p)} 타입이에요.` };
  },
  shadow4(c) {
    const p = c.one(FACTS), l0 = c.some(FACTS.filter((o) => (c.lv === 1 ? o.shape !== p.shape : o.shape === p.shape) && !twins.has(`${p.n}-${o.n}`)), 3, [p]); if (!l0) return null; const l = c.mix([p, ...l0]);
    return { ...four(l, { m: 'dark', nm: 0 }), stage: { d: p.n, nm: 1 }, text: `${nm(p)}의 그림자를 찾아보세요!`, ans: [l.indexOf(p)], hint: () => '머리와 꼬리, 삐죽 나온 곳의 *모양*을 하나씩 견주어 봐!', why: `이 그림자가 ${nm(p)}의 그림자예요. ${ty(p)} 타입이에요.` };
  },
  zoom(c) {
    const p = c.one(FACTS), l0 = near(c, p, 3), l = c.mix([p, ...l0]), w = c.lv > 1 && c.read;
    return { ...(w ? words(l.map((x) => x.name)) : four(l)), stage: { d: p.n, m: 'zoom', f: [0.38, 0.3, 0.23][c.lv - 1], at: p.spots[c.lv - 1] }, text: '누구를 크게 본 그림일까요?', ans: [l.indexOf(p)], hint: () => `조금 멀리서 보여 줄게. ${w ? clue(c, p, l0) : '*색깔과 무늬*를 잘 봐!'}`, why: `${nm(p)}${jo(p.name, '이었어요', '였어요')}! ${ty(p)} 타입이에요.` };
  },
  open(c) {
    const p = c.one(FACTS), l0 = near(c, p, 3), l = c.mix([p, ...l0]), n = c.lv === 1 ? 3 : 4;
    return { ...(c.read ? words(l.map((x) => x.name)) : four(l)), stage: { d: p.n, m: 'cover', n, max: 4 }, text: '숨은 포켓몬은 누구일까요?', sub: '칸을 눌러 열어 보세요. 네 칸까지 열 수 있어요.', ans: [l.indexOf(p)], hint: () => `칸을 더 열어 줄게. ${clue(c, p, l0)}`, why: `숨은 포켓몬은 ${nm(p)}${jo(p.name, '이었어요', '였어요')}!` };
  },
  half(c) {
    const p = c.one(FACTS), l0 = c.some(FACTS.filter((o) => (o.color === p.color) === (c.lv > 1)), 3, [p]), l = c.mix([p, ...l0]);
    return { ...four(l, { m: 'right', nm: 0 }), stage: { d: p.n, m: 'left' }, text: '나머지 반쪽은 어느 것일까요?', ans: [l.indexOf(p)], hint: () => '가운데에서 *선과 색깔*이 딱 이어지는 쪽을 찾아봐!', why: `두 쪽을 붙이면 ${i_(p)} 돼요!` };
  },
  name(c) {
    const p = c.one(FACTS.filter((x) => x.pure)), l0 = c.some(FACTS.filter((o) => o.pure && (c.lv === 1 ? o.len === p.len : o.name[0] === p.name[0] || o.name.slice(-1) === p.name.slice(-1))), 3, [p]) || c.some(FACTS.filter((o) => Math.abs(o.len - p.len) < 2), 3, [p]); if (!l0) return null; const l = c.mix([p, ...l0]);
    return { ...words(l.map((x) => x.name)), stage: { d: p.n }, text: '이 포켓몬의 이름은 무엇일까요?', ans: [l.indexOf(p)], hint: () => clue(c, p, l0), why: `이 포켓몬은 ${nm(p)}${jo(p.name, '이에요', '예요')}. ${ty(p)} 타입이에요.` };
  },

  // ---- 눈썰미·기억·퍼즐 ----
  shiny9(c) {
    const p = c.one(FACTS.filter((x) => x.shiny === (c.lv === 1 ? 2 : c.any([1, 2])))), k = c.int(0, 8);
    return { ui: 'pick', grid: 1, cols: 3, cells: Array.from({ length: 9 }, (_, i) => ({ d: p.n, nm: 0, m: i === k ? 'shiny' : '' })), text: `혼자만 색이 다른 ${eul(p)} 찾아보세요!`, ans: [k], hint: () => `*${ROW[Math.floor(k / 3)]}*을 잘 봐!`, why: `${k + 1}번이 색이 다른 ${nm(p)}${jo(p.name, '이에요', '예요')}. 아주 드물게 만날 수 있어요!` };
  },
  flip9(c) {
    const p = c.one(FACTS.filter((x) => (c.lv === 1 ? x.flip === 2 : x.flip > 0))), k = c.int(0, 8), turn = c.rng() < 0.5;
    return { ui: 'pick', grid: 1, cols: 3, cells: Array.from({ length: 9 }, (_, i) => ({ d: p.n, nm: 0, m: (i === k) !== turn ? 'flip' : '' })), text: `혼자만 반대쪽을 보는 ${eul(p)} 찾아보세요!`, ans: [k], hint: () => `*${ROW[Math.floor(k / 3)]}*을 잘 봐!`, why: `${k + 1}번 ${nm(p)}만 반대쪽을 보고 있었어요!` };
  },
  other9(c) {
    const p = c.one(FACTS.filter((x) => more(x) && x.kids.some((y) => (y.color === x.color) === (c.lv > 1)))); if (!p) return null; const q = c.any(p.kids.filter((y) => (y.color === p.color) === (c.lv > 1))), [a, b] = c.rng() < 0.5 ? [p, q] : [q, p], k = c.int(0, 8);
    return { ui: 'pick', grid: 1, cols: 3, cells: Array.from({ length: 9 }, (_, i) => ({ d: (i === k ? b : a).n, nm: 0 })), text: '혼자만 다른 포켓몬을 찾아보세요!', ans: [k], hint: () => `*${ROW[Math.floor(k / 3)]}*을 잘 봐!`, why: `${k + 1}번은 ${nm(b)}, 나머지는 모두 ${nm(a)}${jo(a.name, '이에요', '예요')}. 둘은 진화 가족이에요!` };
  },
  gone(c) {
    const n = 3 + c.lv, set = c.some(FACTS, n), p = set[0], left = c.mix(set.slice(1)), l0 = near(c, p, 3, () => true, set); if (!l0) return null; const l = c.mix([p, ...l0]);
    return { ...four(l), pre: { cells: pics(c.mix(set)), cols: n === 4 ? 2 : 3, ms: 3500 + n * 700, text: '누가 있는지 잘 보고 기억해 보세요!' }, stage: { row: pics(left) }, text: '누가 사라졌을까요?', ans: [l.indexOf(p)], hint: () => `사라진 포켓몬은 *${ty(p)} 타입*이야!`, why: `사라진 포켓몬은 ${nm(p)}${jo(p.name, '이에요', '예요')}!` };
  },
  seat(c) {
    const n = [4, 6, 9][c.lv - 1], cols = n === 4 ? 2 : 3, l = c.some(FACTS, n), k = c.int(0, n - 1), p = l[k], rows = n / cols, r = Math.floor(k / cols);
    return { ui: 'pick', grid: 1, cols, cells: pics(l, { m: 'ball', nm: 0 }), pre: { cells: pics(l), cols, grid: 1, ms: 3000 + n * 800, text: '어디에 누가 있는지 잘 보고 기억해 보세요!' }, text: `${eun(p)} 어디에 있었을까요?`, face: p.n, ans: [k], hint: () => `*${rows === 2 ? (r ? '아랫줄' : '윗줄') : ROW[r]}*에 있었어!`, why: `${eun(p)} *${k + 1}번* 자리에 있었어요!` };
  },
  puzzle(c) {
    const p = c.one(FACTS), n = c.lv === 1 ? 2 : 3; let at; do at = c.mix(Array.from({ length: n * n }, (_, i) => i)); while (at.filter((x, i) => x === i).length > (n === 2 ? 0 : 1));
    return { ui: 'swap', cells: [], d: p.n, n, at, text: '조각을 맞춰 포켓몬을 완성해 보세요!', sub: '조각 두 개를 누르면 서로 자리를 바꿔요.', ans: [], hint: () => '완성된 그림을 잠깐 보여 줄게!', why: `완성! ${nm(p)}${jo(p.name, '이에요', '예요')}. ${ty(p)} 타입이에요.` };
  },

  // ---- 자라기와 견주기 ----
  evo(c) {
    const three = FACTS.filter((p) => more(p) && F.has(p.from)), how = c.any(['next', 'next', 'prev', 'mid']), b = how === 'mid' ? c.one(three) : null, a = b ? F.get(b.from) : c.one(FACTS.filter(more)), z = b ? c.any(b.kids) : c.any(a.kids), p = how === 'mid' ? b : how === 'next' ? z : a, l0 = near(c, p, 3), l = c.mix([p, ...l0]), line = path(z).map((x) => x.name).join(' → ');
    const row = how === 'mid' ? [{ d: a.n }, { ask: 1 }, { d: z.n }] : how === 'next' ? [{ d: a.n }, { ask: 1 }] : [{ ask: 1 }, { d: z.n }], text = how === 'mid' ? '가운데에 들어갈 포켓몬은?' : how === 'prev' ? `진화해서 ${i_(z)} 되는 포켓몬은?` : is(a, 'V') ? `${i_(a)} 진화하면 될 수 있는 포켓몬은?` : `${eun(a)} 무엇으로 진화할까요?`;
    return { ...four(l), stage: { row, arrow: 1 }, text, ans: [l.indexOf(p)], hint: (i) => `${i == null ? '' : `${eun(l[i])} 다른 가족이야. `}*${(how === 'next' ? a : z).name}*${jo((how === 'next' ? a : z).name, '과', '와')} *닮은 곳*이 있는 *${ty(p)} 타입* 포켓몬을 찾아봐!`, why: `*${line}* 차례로 진화해요!` };
  },
  order(c) {
    const how = c.any(['evo', 'h', 'w']); let l, rest;
    if (how === 'evo') { const a = c.one(FACTS.filter((p) => !p.from && p.kids.some(more))), b = c.any(a.kids.filter(more)); l = [a, b, c.any(b.kids)]; }
    else { const gap = how === 'h' ? [2, 1.5, 1.3][c.lv - 1] : [3, 2, 1.6][c.lv - 1], n = c.lv === 1 ? 3 : 4; l = []; for (const p of c.order(FACTS)) { if (l.length === n) break; if (l.every((q) => q.fam !== p.fam && Math.max(p[how], q[how]) / Math.min(p[how], q[how]) >= gap)) l.push(p); } l.sort((a, b) => a[how] - b[how]); if (l.length < n) return null; }
    do rest = c.mix(l); while (rest.every((p, i) => p === l[i])); const val = how === 'h' ? (p) => `키가 ${cm(p.h)}` : (p) => `몸무게가 ${kg(p.w)}이`;
    return { ui: 'order', cols: l.length === 3 ? 3 : 2, cells: pics(rest), text: how === 'evo' ? '*진화하는 차례*대로 눌러 보세요!' : how === 'h' ? '키가 *작은* 포켓몬부터 차례대로 눌러 보세요!' : '몸무게가 *가벼운* 포켓몬부터 차례대로 눌러 보세요!', ans: l.map((p) => rest.indexOf(p)), badge: how === 'evo' ? null : how,
      hint: (i, { k = 0 } = {}) => (how === 'evo' ? `맨 처음은 *가장 어린* 모습, 맨 끝은 *다 자란* 모습이야!${k ? '' : ` ${ty(l[0])} 타입의 *${l[0].name}*부터 눌러 봐.`}` : i == null ? `${eun(l[l.length - 1])} ${val(l[l.length - 1])}야. 더 ${how === 'h' ? '작은' : '가벼운'} 포켓몬부터 눌러 봐!` : `${eun(rest[i])} ${val(rest[i])}야. 더 ${how === 'h' ? '작은' : '가벼운'} 포켓몬이 있어!`), why: how === 'evo' ? `*${l.map((p) => p.name).join(' → ')}* 차례로 자라요!` : `${l.map((p) => `${p.name} ${how === 'h' ? cm(p.h) : kg(p.w)}`).join(', ')} 차례예요!` };
  },
  tall(c) {
    const [key, big, word] = c.any(c.lv === 1 ? [['h', 1, '클까요'], ['h', 0, '작을까요'], ['w', 1, '무거울까요']] : [['h', 1, '클까요'], ['h', 0, '작을까요'], ['w', 1, '무거울까요'], ['w', 0, '가벼울까요']]), gap = [2.4, 1.6, 1.25][c.lv - 1], v = (p) => (big ? p[key] : 1 / p[key]), l0 = c.some(FACTS, 4).sort((a, b) => v(b) - v(a)); if (v(l0[0]) / v(l0[1]) < gap) return null;
    const p = l0[0], l = c.mix(l0), say = (x) => (key === 'h' ? `키는 *${cm(x.h)}*` : `몸무게는 *${kg(x.w)}*`), ya = key === 'h' ? '야' : '이야', adj = { 클까요: '큰', 작을까요: '작은', 무거울까요: '무거운', 가벼울까요: '가벼운' }[word], extra = key === 'h' ? like(p.h) : likeW(p.w);
    return { ...four(l), text: `누가 가장 ${word}?`, sub: '그림 크기 말고 진짜 크기를 떠올려 보세요.', ans: [l.indexOf(p)], badge: key, hint: (i) => (i == null ? `${nm(l0[1])}의 ${say(l0[1])}${ya}. 더 *${adj}* 포켓몬이 있어!` : `${nm(l[i])}의 ${say(l[i])}${ya}. 더 *${adj}* 포켓몬이 있어!`), why: `${nm(p)}의 ${say(p)}${key === 'h' ? '예요' : '이에요'}. 넷 가운데 가장 ${{ 큰: '커요', 작은: '작아요', 무거운: '무거워요', 가벼운: '가벼워요' }[adj]}!${extra ? ` ${extra}` : ''}` };
  },

  // ---- 생각하기 ----
  // 세 고개: 이야기 셋이 저마다 보기 하나씩을 지운다. 셋을 모두 맞춰 봐야 하나가 남는다
  who(c) {
    const p = c.one(FACTS), all = c.mix(tales(c, p)), use = all.slice(0, 3); if (use.length < 3) return null; const l0 = []; let but = [p];
    for (const t of use) { const o = c.one(FACTS.filter((x) => t.no(x) && use.every((u) => u === t || u.ok(x))), but); if (!o) return null; l0.push(o); but = [...but, o]; } const l = c.mix([p, ...l0]);
    return { ...four(l), text: '나는 누구일까요?', list: use.map((t) => t.me), ans: [l.indexOf(p)], hint: (i) => { const x = i == null ? c.any(l0) : l[i], k = use.findIndex((t) => t.no(x)); return `${i == null ? '아닌 포켓몬을 하나씩 지워 봐! ' : ''}${eun(x)} ${use[k].tell(x)} *${k + 1}번* 이야기와 맞지 않아!`; }, why: `세 이야기에 모두 맞는 포켓몬은 ${nm(p)}뿐이에요!` };
  },
  fact(c) {
    const p = c.one(FACTS), n = c.lv === 1 ? 3 : 4, all = c.mix(facts(c, p)), kinds = [...new Set(all.map((x) => x.k))]; if (kinds.length < n) return null; const pick = c.mix(kinds).slice(0, n), bad = c.int(0, n - 1), l = pick.map((k, i) => all.find((x) => x.k === k && x.ok === (i !== bad))); if (l.some((x) => !x)) return null;
    return { ui: 'pick', cols: 1, cells: l.map((x) => ({ t: x.t })), stage: { d: p.n, small: 1, nm: 1 }, text: `${nm(p)}에 대한 이야기예요. *틀린* 것은?`, ans: [bad], hint: (i) => (i == null ? `*${l[bad].about}*${jo(l[bad].about, '을', '를')} 다시 떠올려 봐!` : `그 말은 맞아! *${l[bad].about}*${jo(l[bad].about, '을', '를')} 다시 떠올려 봐.`), why: `틀린 것은 *${bad + 1}번*이에요. ${l[bad].fix}` };
  },
  ox(c) {
    const p = c.one(FACTS), yes = c.rng() < 0.5, x = c.any(facts(c, p).filter((f) => f.ok === yes)); if (!x) return null;
    return { ui: 'pick', cols: 2, cells: [{ t: '⭕', say: '맞아요' }, { t: '❌', say: '아니에요' }], ox: 1, stage: { d: p.n, small: 1 }, text: `${eun(p)} ${x.t.replace(/\.$/, '')}.`, sub: '맞으면 ⭕, 틀리면 ❌를 눌러요.', ans: [yes ? 0 : 1], hint: () => `*${x.about}*${jo(x.about, '을', '를')} 잘 떠올려 봐!`, why: `${yes ? '맞는 말이에요! ' : ''}${x.fix}` };
  },
  type(c) {
    const two = c.lv > 1, p = c.one(FACTS.filter((x) => x.types.length === (two ? 2 : 1))), other = c.mix(TYPES.filter((t) => !p.types.includes(t))).slice(0, two ? 4 : 3), l = c.mix([...p.types, ...other]), weak = TYPES.filter((t) => p.types.reduce((m, d) => m * effectiveness(t, d), 1) >= 2).slice(0, 2).map(typeLabel);
    return { ui: two ? 'many' : 'pick', cols: 2, cells: l.map((t) => ({ ty: t })), stage: { d: p.n, nm: 1 }, text: two ? `${nm(p)}의 타입 *두 개*를 모두 골라 보세요!` : `${nm(p)}의 타입은 무엇일까요?`, ans: p.types.map((t) => l.indexOf(t)), hint: () => (weak.length ? `*${weak.join('·')} 타입* 기술을 맞으면 아주 아파해!` : '생김새와 색깔을 잘 봐!'), why: `${eun(p)} *${ty(p)}* 타입이에요.` };
  },
  genus(c) {
    const p = c.one(FACTS), l0 = near(c, p, 3, (o) => o.genus !== p.genus), l = c.mix([p, ...l0]);
    return { ...four(l), text: `‘${p.genus}’이라고 불리는 포켓몬은?`, sub: `포켓몬마다 부르는 말이 따로 있어요. ${p.genus === '쥐포켓몬' ? '파이리는 도롱뇽포켓몬!' : '피카츄는 쥐포켓몬!'}`, ans: [l.indexOf(p)], badge: 'genus', hint: (i) => `${i == null ? '' : `${eun(l[i])} *${l[i].genus}*이야. `}${clue(c, p, l0)}`, why: `${eun(p)} *${p.genus}*이에요.` };
  },
  match(c) {
    const single = FACTS.filter((p) => p.types.length === 1), foe = c.one(single), d = foe.types[0], good = TYPES.filter((t) => effectiveness(t, d) >= 2 && effectiveness(d, t) <= 1), p = good.length && c.one(single.filter((x) => good.includes(x.types[0]))); if (!p) return null; const l0 = c.some(single.filter((x) => effectiveness(x.types[0], d) < 2 && x.types[0] !== p.types[0]), 3, [p, foe]); if (!l0) return null; const l = c.mix([p, ...l0]), D = typeLabel(d), strong = TYPES.filter((t) => effectiveness(t, d) >= 2).map(typeLabel);
    return { ...four(l, c.lv === 1 ? { chip: 1 } : {}), stage: { d: foe.n, nm: 1, chip: 1 }, text: '누구를 내보내면 가장 유리할까요?', sub: '상대에게 *효과가 굉장한* 타입을 찾아보세요.', ans: [l.indexOf(p)], badge: 'type', hint: (i) => `${i == null ? '' : `${eun(l[i])} ${ty(l[i])} 타입이야. `}*${D} 타입*은 *${strong.join('·')}* 타입에게 약해!`, why: `*${ty(p)}* 타입의 기술은 *${D}* 타입에게 효과가 굉장해요. ${i_(p)} 딱이에요!` };
  },

  // ---- 낱말 ----
  cho(c) {
    const ok = FACTS.filter((x) => x.pure && x.len >= (c.lv === 1 ? 2 : 3) && x.len <= 5), p = c.one(ok), rest = ok.filter((o) => o.cho !== p.cho && (c.lv === 1 || o.len === p.len)), l0 = (c.lv > 1 && c.some(rest.filter((o) => o.cho[0] === p.cho[0]), 3, [p])) || c.some(rest, 3, [p]), l = c.mix([p, ...l0]);
    return { ...(c.lv === 2 ? words(l.map((x) => x.name)) : four(l, c.lv === 3 ? { nm: 0 } : {})), stage: { jamo: [...p.cho] }, text: '첫소리만 보고 이름을 맞혀 보세요!', ans: [l.indexOf(p)], hint: () => `첫 글자는 *${p.name[0]}*${jo(p.name[0], '이야', '야')}!`, why: `*${p.cho.split('').join(' ')}* → *${p.name}*! ${ty(p)} 타입이에요.` };
  },
  spell(c) {
    const p = c.one(FACTS.filter((x) => x.pure && x.len >= (c.lv === 1 ? 2 : 3) && x.len <= [3, 4, 6][c.lv - 1])), name = [...p.name], more_ = c.mix([...new Set(FACTS.filter((x) => x.pure).flatMap((x) => [...x.name]))].filter((x) => !name.includes(x))).slice(0, c.lv === 1 ? 1 : 2); let l; do l = c.mix([...name, ...more_]); while (l.slice(0, name.length).join('') === p.name);
    return { ui: 'spell', cells: l.map((t) => ({ t })), word: name, stage: { d: p.n }, text: '글자를 차례대로 눌러 이름을 완성해 보세요!', ans: [], hint: () => `이 포켓몬은 ${nm(p)}${jo(p.name, '이야', '야')}! 글자를 찾아봐.`, why: `*${p.name}*! ${ty(p)} 타입 포켓몬이에요.` };
  },
  link(c) {
    const n = c.lv === 1 ? 3 : 4, p = c.one(FACTS), l = c.lv === 3 ? [p, ...near(c, p, n - 1)] : c.some(FACTS, n), a = c.mix(l); let b; do b = c.mix(l); while (b.every((x, i) => x === a[i]));
    return { ui: 'link', cells: pics(a, { nm: 0 }), names: b.map((x) => x.name), ans: a.map((x) => b.indexOf(x)), text: '그림과 이름을 짝지어 보세요!', sub: '그림을 하나 누르고, 알맞은 이름을 눌러요.', hint: () => `${eun(a[0])} *${ty(a[0])} 타입*이야. ${a[0].pure ? `이름이 *${a[0].name[0]}*${ro(a[0].name[0])} 시작해!` : ''}`, why: `그림은 위에서부터 *${a.map((x) => x.name).join(', ')}*${jo(a[n - 1].name, '이에요', '예요')}.` };
  },
};

// 세 고개에 쓰는 이야기. ok: 이 이야기에 맞는가, no: 분명히 맞지 않는가(어중간하면 둘 다 아니다), me: 스스로 하는 말, tell: 다른 포켓몬은 왜 아닌지
function tales(c, p) {
  const out = [], t = c.any(p.types); out.push({ ok: has(t), no: (x) => !has(t)(x), me: `나는 *${typeLabel(t)} 타입*이야.`, tell: (x) => `*${ty(x)} 타입*이야.` });
  if (p.h >= 13 || p.h <= 7) { const big = p.h >= 13; out.push({ ok: (x) => (big ? x.h >= 13 : x.h <= 7), no: (x) => (big ? x.h <= 7 : x.h >= 13), me: `내 키는 1m보다 *${big ? '커' : '작아'}*.`, tell: (x) => `키가 *${cm(x.h)}*야.` }); }
  if (p.w >= 1200 || p.w <= 70) { const big = p.w >= 1200; out.push({ ok: (x) => (big ? x.w >= 1200 : x.w <= 70), no: (x) => (big ? x.w <= 800 : x.w >= 150), me: big ? '내 몸무게는 100kg보다 *무거워*.' : '내 몸무게는 10kg보다 *가벼워*.', tell: (x) => `몸무게가 *${kg(x.w)}*이야.` }); }
  if (more(p) || done(p)) { const m = more(p); out.push({ ok: m ? more : done, no: m ? done : more, me: m ? '나는 *더 진화할 수* 있어.' : '나는 *더 진화하지* 않아.', tell: (x) => (more(x) ? `*${up(x)}*${ro(up(x))} 진화해.` : '더 진화하지 않아.') }); }
  if (c.read && p.pure) out.push({ ok: (x) => x.pure && x.len === p.len, no: (x) => x.pure && x.len !== p.len, me: `내 이름은 *${num(p.len)} 글자*야.`, tell: (x) => `이름이 *${num(x.len)} 글자*야.` });
  if (c.lv > 1) out.push({ ok: (x) => x.gen === p.gen, no: (x) => x.gen !== p.gen, me: `나는 *${REGION[p.gen - 1]}지방*에서 처음 발견됐어.`, tell: (x) => `*${REGION[x.gen - 1]}지방*에서 왔어.` });
  return out;
}
// 틀린 말 찾기와 O·X에 쓰는 말. k: 무엇에 대한 말인가, ok: 맞는 말인가, fix: 바른 설명
function facts(c, p) {
  const out = [], add = (k, about, yes, no, fix) => { out.push({ k, about, ok: true, t: yes, fix }, { k, about, ok: false, t: no, fix }); }, t = c.any(p.types), w = c.any(TYPES.filter((x) => !p.types.includes(x)));
  add('type', '타입', `${typeLabel(t)} 타입이에요.`, `${typeLabel(w)} 타입이에요.`, `${eun(p)} *${ty(p)}* 타입이에요.`);
  if (more(p)) add('evo', '진화', '더 진화할 수 있어요.', '더 진화하지 않아요.', `${eun(p)} *${up(p)}*${ro(up(p))} 진화해요.`); else if (done(p)) add('evo', '진화', '더 진화하지 않아요.', '더 진화할 수 있어요.', `${eun(p)} ${p.from ? '이미 다 자란 마지막 모습이에요' : '진화하지 않는 포켓몬이에요'}.`);
  if (p.h >= 13 || p.h <= 7) add('h', '키', `키가 1m보다 ${p.h > 10 ? '커요' : '작아요'}.`, `키가 1m보다 ${p.h > 10 ? '작아요' : '커요'}.`, `${nm(p)}의 키는 *${cm(p.h)}*예요.`);
  if (p.w >= 1200 || p.w <= 700) add('w', '몸무게', `몸무게가 100kg보다 ${p.w > 1000 ? '무거워요' : '가벼워요'}.`, `몸무게가 100kg보다 ${p.w > 1000 ? '가벼워요' : '무거워요'}.`, `${nm(p)}의 몸무게는 *${kg(p.w)}*이에요.`);
  if (c.lv > 1) { const g = c.any([1, 2, 3, 5, 6].filter((x) => x !== p.gen)); add('gen', '지방', `${REGION[p.gen - 1]}지방에서 처음 발견됐어요.`, `${REGION[g - 1]}지방에서 처음 발견됐어요.`, `${eun(p)} *${REGION[p.gen - 1]}지방*에서 처음 발견됐어요.`); }
  const o = c.one(FACTS.filter((x) => x.genus !== p.genus && !x.types.some((y) => p.types.includes(y))), [p]); add('genus', '부르는 말', `${p.genus}이라고 불려요.`, `${o.genus}이라고 불려요.`, `${eun(p)} *${p.genus}*이라고 불려요.`);
  if (F.has(p.from)) { const f = F.get(p.from), x = c.one(FACTS.filter((y) => more(y) && y.types.some((z) => f.types.includes(z))), [p]); if (x) add('from', '어릴 때 모습', `${josa(f.name, '이', '가')} 진화한 모습이에요.`, `${josa(x.name, '이', '가')} 진화한 모습이에요.`, `${eun(p)} *${f.name}*${jo(f.name, '이', '가')} 진화한 모습이에요.`); }
  return out;
}

// 종류: [무리, 가장 쉬운 단계, 얼마나 자주, 글을 읽어야 하나, 그림이 없으면 풀 수 없나]
export const KINDS = {
  type9: ['find', 1, 3, 0, 0], lone9: ['find', 1, 1, 0, 0], up9: ['find', 1, 1, 0, 0], legend9: ['find', 1, 1, 0, 0], baby9: ['find', 1, 1, 0, 0], start9: ['find', 1, 1, 0, 0], region9: ['find', 2, 1, 0, 0],
  all9: ['many', 1, 1, 0, 0], pair: ['many', 1, 1, 0, 0], count9: ['many', 1, 1, 0, 0],
  shadow: ['look', 1, 1, 1, 1], shadow4: ['look', 1, 1, 0, 1], zoom: ['look', 1, 1, 0, 1], open: ['look', 1, 1, 0, 1], half: ['look', 1, 1, 0, 1], name: ['look', 1, 1, 1, 1],
  shiny9: ['eye', 1, 1, 0, 1], flip9: ['eye', 1, 1, 0, 1], other9: ['eye', 1, 1, 0, 1], gone: ['eye', 1, 1, 0, 1], seat: ['eye', 1, 1, 0, 1], puzzle: ['eye', 1, 1, 0, 1],
  evo: ['grow', 1, 2, 0, 0], order: ['grow', 1, 2, 0, 0], tall: ['grow', 1, 2, 0, 0],
  who: ['think', 1, 2, 0, 0], fact: ['think', 1, 1, 1, 0], ox: ['think', 1, 1, 0, 0], type: ['think', 1, 1, 0, 0], genus: ['think', 2, 1, 0, 0], match: ['think', 1, 1, 0, 0],
  cho: ['word', 1, 1, 1, 0], spell: ['word', 1, 1, 1, 1], link: ['word', 1, 1, 1, 1],
};
export const GROUPS = [...new Set(Object.values(KINDS).map((x) => x[0]))];

/** 문제 하나. o: { rng, lv 1~3, known 만나 본 포켓몬(도감 번호), recent 방금 나온 포켓몬, read 한글을 읽나, n 종류마다 나온 횟수, not 피할 무리, need: false면 그림 없이도 풀 수 있는 것만, kind 이 종류로, group 이 무리에서(없으면 아무거나) } */
export function makeQuiz(o = {}) {
  const rng = o.rng || Math.random, n = o.n || {}, lv = o.lv || 1;
  for (let k = 0; k < 400; k++) {
    const c = new Ctx({ ...o, rng, lv: lv > 1 && rng() < 0.25 ? lv - 1 : lv }), list = Object.keys(KINDS).filter((x) => KINDS[x][1] <= c.lv && (c.read || !KINDS[x][3]) && (o.need !== false || !KINDS[x][4]) && (o.group ? KINDS[x][0] === o.group : !(o.not || []).includes(KINDS[x][0]))); let kind = o.kind; if (!kind && !list.length) return makeQuiz({ ...o, group: null, not: [] });
    if (!kind) { const g = c.any([...new Set(list.map((x) => KINDS[x][0]))]), score = (x) => ((n[x] || 0) + rng() * 0.9) / KINDS[x][2]; kind = list.filter((x) => KINDS[x][0] === g).map((x) => [score(x), x]).sort((a, b) => a[0] - b[0])[0][1]; }
    const q = MAKE[kind](c); if (q) return { k: kind, g: KINDS[kind][0], need: !!KINDS[kind][4], lv: c.lv, sub: '', ...q };
  }
  return null;
}
// 이 문제에 나온 포켓몬들(방금 나온 것은 한동안 덜 나오게)
export const seenIn = (q) => [...new Set([...q.cells, ...((q.stage && (q.stage.row || q.stage.grid)) || []), ...((q.pre && q.pre.cells) || []), q.stage || {}, q].map((x) => x.d).filter(Boolean))];
// 나온 낱말로 타입을 묻지 않아도 되게, 칸마다 답한 뒤에 보여 줄 것
export function badgeOf(kind, n) {
  const p = F.get(n); if (!p) return ''; if (kind === 'type') return { types: p.types }; if (kind === 'next') return { t: more(p) ? `→ ${p.kids.length > 2 ? `${p.kids[0].name} 등` : up(p)}` : p.from ? '마지막 모습' : '진화 안 해요' }; if (kind === 'region') return { t: `${REGION[p.gen - 1]}지방` }; if (kind === 'genus') return { t: p.genus };
  if (kind === 'kind') return { t: is(p, 'L') ? '전설' : is(p, 'B') ? '아기' : is(p, 'S') ? '스타팅' : '' }; if (kind === 'h') return { t: cm(p.h), v: p.h }; if (kind === 'w') return { t: kg(p.w), v: p.w }; return '';
}
