// 묻고 생각하는 수학 문제 — 얼마인지 셈하는 문제가 아니라 까닭·방법·판단·추리를 묻는다. 글감은 data/asks.js.
// 문제의 모양은 shapes.js와 같다. 문제마다 힌트(h), 두 번째 힌트(h2), 풀이(x)를 함께 만든다.
//   t    : 힌트 창의 제목
//   say  : 그림 글자가 든 문제를 읽어 줄 말
//   글 안의 '\t'은 칸을 맞추는 자리다(game.js가 표처럼 줄을 맞춰 보여 준다)
//   keep : 보기의 차례를 섞지 않는다(①②③처럼 차례가 있는 보기)
import { SKILLS, shuffle as mix, fill, jo, names } from './mathq.js';
import { KINDS, ASKS, ABLE, EXTRA, MONS, RACES, HATS, GRAPHS, SHOP } from './data/asks.js';

const shuffle = (a, r) => mix([...a], r);
const pick = (a, r) => a[Math.floor(r() * a.length)];
const int = (r, lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
const within = (lv, idx) => idx >= +lv[0] && idx <= +lv[1];
const upto = (lo, hi) => Array.from({ length: Math.max(0, hi - lo + 1) }, (_, i) => lo + i);
// 말 뒤의 조사: isare(8) → 8이에요, ro(6) → 6으로, end(7, '을', '를') → 을(*굵은 글씨* 뒤에 붙일 때)
const isare = (x) => jo(x, '이에요', '예요');
const ro = (n) => n + (/[036]$/.test(n) ? '으로' : '로');
const end = (x, w, wo) => jo(x, w, wo).slice(String(x).length);
const eul = (x) => jo(x, '을', '를'), eun = (x) => jo(x, '은', '는'), iga = (x) => jo(x, '이', '가'), wa = (x) => jo(x, '과', '와'), nikka = (x) => jo(x, '이니까', '니까');
const COUNT = ['', '하나', '둘', '셋', '넷', '다섯', '여섯', '일곱', '여덟', '아홉', '열'];
const MARKS = ['①', '②', '③'], UNKNOWN = '알 수 없어요';
// 단계에 어울리는 서로 다른 두 수 [큰 수, 작은 수]
function two(r, idx) { const top = idx < 2 ? 9 : idx < 5 ? 19 : 60, a = int(r, 2, top), b = int(r, 2, top); return a === b ? two(r, idx) : [Math.max(a, b), Math.min(a, b)]; }

// ── 누구 말이 맞을까: [단계, 어려움, 만들기 → [앞 말, 맞는 말, 틀린 말, 틀린 말, 힌트, 풀이]] ─────────────
const WHO = [
  ['06', 1, (r, i) => { const [a, b] = two(r, i); return ['', `${iga(a)} ${b}보다 커`, `${iga(b)} ${a}보다 커`, `${wa(a)} ${eun(b)} 같은 수야`, `*${b}*부터 하나씩 세어 봐. ${iga(a)} 나올까?`, `${eun(a)} ${b}보다 뒤에 나오는 수라서 더 커요.`]; }],
  ['05', 1, (r, i) => { const [a, b] = two(r, i); return ['', `${a}에 ${eul(b)} 더하면 ${a}보다 커져`, `${a}에 ${eul(b)} 더하면 ${a}보다 작아져`, `${a}에 ${eul(b)} 더해도 그대로 ${a}${end(a, '이야', '야')}`, `사탕 ${a}개에 ${b}개를 *더 받으면* 어떻게 될까?`, '더하면 늘어나서 처음보다 커져요.']; }],
  ['36', 1, (r, i) => { const [a, b] = two(r, i); return ['', `${a}에서 ${eul(b)} 빼면 ${a}보다 작아져`, `${a}에서 ${eul(b)} 빼면 ${a}보다 커져`, `${a}에서 ${eul(b)} 빼도 그대로 ${a}${end(a, '이야', '야')}`, `사탕 ${a}개에서 ${b}개를 *먹으면* 어떻게 될까?`, '빼면 줄어들어서 처음보다 작아져요.']; }],
  ['79', 1, (r, i) => { const a = int(r, 4, i === 7 ? 5 : 9); return ['', `${a} × 3은 ${a} + ${a} + ${wa(a)} 같아`, `${a} × 3은 ${a} + 3과 같아`, `${a} × 3은 3 + 3과 같아`, `${a} × 3은 *${a}개씩 3묶음*이라는 뜻이야.`, `${eul(a)} 3번 더한 것이 ${a} × 3이에요.`]; }],
  ['99', 1, (r) => { const b = int(r, 2, 5), a = b * int(r, 2, 6), n = ['', '', '둘', '셋', '넷', '다섯'][b]; return ['', `${a} ÷ ${eun(b)} ${a}개를 ${n}이 똑같이 나누는 거야`, `${a} ÷ ${eun(b)} ${a}개에 ${b}개를 더하는 거야`, `${a} ÷ ${eun(b)} ${a}개를 ${b}번 더하는 거야`, '*÷*는 나누기야. 나누면 한 사람의 몫은 처음보다 많아질까, 적어질까?', `${a} ÷ ${eun(b)} ${a}개를 ${b}명이 똑같이 나눌 때 한 명의 몫이에요.`]; }],
  ['09', 2, (r, i) => { const k = int(r, 2, i < 5 ? 5 : 9); return [`쿠키 ${2 * k}개를 둘이 똑같이 나누려고 해요.`, `${k}개씩 나누면 돼`, `나는 ${k + 1}개, 너는 ${k - 1}개야`, `${k + 1}개씩 나누면 돼`, `두 사람의 쿠키가 *같은지*, 모두 모으면 *${2 * k}개*가 되는지 살펴봐.`, `${k}개씩 둘이면 모두 ${2 * k}개이고, 두 사람이 똑같아요.`]; }],
  ['29', 2, (r, i) => { const n = int(r, 11, i < 5 ? 19 : 59), o = n % 10, yes = `${eun(n)} 둘씩 짝이 딱 맞아`, no = `${eun(n)} 둘씩 짝지으면 하나가 남아`; return ['', n % 2 ? no : yes, n % 2 ? yes : no, `${eun(n)} 10보다 작아`, `뒤 숫자 *${o}*${end(o, '을', '를')} 봐. 0, 2, 4, 6, 8로 끝나면 짝이 딱 맞는 수야.`, `${eun(n)} ${ro(o)} 끝나서 둘씩 짝지으면 ${n % 2 ? '하나가 남아요.' : '남는 것이 없어요.'}`]; }],
  ['22', 2, (r) => { const a = int(r, 7, 9), p = 10 - a, b = int(r, p + 2, 9); return [`${a} + ${eul(b)} 쉽게 푸는 방법을 말했어요.`, `${a}에 ${eul(p)} 먼저 더해 10을 만들자`, `${a}에서 ${eul(b)} 빼자`, `${wa(a)} ${eul(b)} 붙여서 ${jo(`${a}${b}`, '이라고', '라고')} 쓰자`, `10을 만들면 쉬워져. ${iga(a)} *10이 되려면* 얼마가 더 필요하지?`, `${a}에 ${eul(p)} 더하면 10! 남은 ${eul(b - p)} 더하면 ${isare(a + b)}.`]; }],
  ['44', 2, (r) => { const a = int(r, 11, 16), o = a % 10, b = int(r, o + 1, 9); return [`${a} - ${eul(b)} 쉽게 푸는 방법을 말했어요.`, `${eul(o)} 먼저 빼서 10을 만들자`, `${a}에 ${eul(b)} 더하자`, `${wa(o)} ${eul(b)} 더하자`, `10에서 빼면 쉬워. ${a}에서 *얼마를 빼면 10*이 될까?`, `${a}에서 ${eul(o)} 빼면 10! 거기서 ${eul(b - o)} 더 빼면 ${isare(a - b)}.`]; }],
  ['56', 2, (r) => { const t = int(r, 2, 4) * 10, u = int(r, 1, 4) * 10, a = t + pick([-1, 1], r), b = u + pick([-1, 1, 2], r); return [`${a} + ${eul(b)} 어림했어요.`, `${t + u}쯤 될 거야`, `${t}쯤 될 거야`, `${t + u + 30}쯤 될 거야`, `${eun(a)} *${t}*에 가깝고, ${eun(b)} *${u}*에 가까워.`, `${t} + ${u} = ${nikka(t + u)} ${t + u}쯤이에요.`]; }],
  ['59', 2, (r) => { const s = int(r, 2, 6), t = int(r, s + 1, 9), a = s * 10 + int(r, 5, 9), b = t * 10 + int(r, 0, 4); return ['', `${iga(b)} 더 커. 앞 숫자를 봐`, `${iga(a)} 더 커. 뒤 숫자를 봐`, `${wa(a)} ${eun(b)} 똑같이 커`, '10개씩 *묶음의 수*가 많은 쪽이 더 큰 수야.', `${eun(b)} 10개씩 묶음이 ${t}개, ${eun(a)} ${s}개라서 ${iga(b)} 더 커요.`]; }],
  ['78', 2, (r, i) => { const a = int(r, 3, i === 7 ? 5 : 9), b = int(r, 2, 6); return a === b ? null : [`${a} × ${eul(b)} 구하는 방법을 말했어요.`, `${eul(a)} ${b}번 더하면 돼`, `${a}에 ${eul(b)} 더하면 돼`, `${eul(a)} ${a}번 더하면 돼`, `${a} × ${eun(b)} *${a}개씩 ${b}묶음*이라는 뜻이야.`, `${Array(b).fill(a).join(' + ')} = ${a * b}! ${eul(a)} ${b}번 더한 수예요.`]; }],
  ['99', 2, (r) => { const b = int(r, 2, 6), q = int(r, 3, 9), a = b * q; return [`${a} ÷ ${eul(b)} 구하는 방법을 말했어요.`, `${b}단에서 ${eul(a)} 찾으면 돼`, `${a}에서 ${eul(b)} 한 번 빼면 돼`, `${eul(a)} ${b}번 더하면 돼`, `${b}개씩 *몇 묶음*이 ${iga(a)} 되는지 찾는 거야.`, `${b} × ${q} = ${nikka(a)} ${a} ÷ ${b} = ${q}!`]; }],
  ['02', 3, () => ['', '어떤 수에 0을 더하면 그대로야', '어떤 수에 1을 더하면 그대로야', '어떤 수에 0을 더하면 0이야', '‘어떤 수’ 자리에 *5*를 넣고 하나씩 해 봐.', '0은 하나도 없다는 뜻이라서, 더해도 그대로예요.']],
  ['06', 3, () => ['', '더할 때는 차례를 바꿔도 돼', '큰 수에만 더할 수 있어', '차례를 바꾸면 답이 작아져', '*2 + 5*와 *5 + 2*를 둘 다 풀어 봐. 어떻게 됐어?', '어느 쪽을 먼저 놓아도 모은 것은 똑같아요.']],
  ['36', 3, () => ['', '많이 뺄수록 적게 남아', '많이 뺄수록 많이 남아', '많이 빼도 남는 것은 똑같아', '*9 - 1*과 *9 - 5*를 풀어 봐. 어느 쪽이 더 많이 남지?', '사탕을 많이 먹을수록 남은 사탕은 적어져요.']],
  ['36', 3, () => ['', '같은 수를 빼면 0이 돼', '0을 빼면 0이 돼', '1을 빼면 그대로야', '*7 - 7*, *7 - 0*, *7 - 1*을 하나씩 풀어 봐.', '7에서 7을 빼면 하나도 남지 않아요. 그래서 0이에요.']],
  ['56', 3, () => ['', '두 자리 수는 한 자리 수보다 커', '뒤 숫자가 큰 수가 언제나 더 커', '99 다음에 오는 수는 없어', '틀린 말에는 *맞지 않는 수*가 꼭 있어. 19와 21을 넣어 볼까?', '가장 작은 두 자리 수 10도 가장 큰 한 자리 수 9보다 커요.']],
  ['79', 3, () => ['', '어떤 수에 1을 곱하면 그대로야', '어떤 수에 1을 곱하면 1만큼 커져', '어떤 수에 0을 곱하면 그대로야', '*6 × 1*은 6이 한 번, *6 × 0*은 6이 한 번도 없다는 뜻이야.', '한 번만 있으니까 그대로예요. 0을 곱하면 0이 돼요.']],
  ['99', 3, () => ['', '나누는 사람이 많으면 몫이 작아져', '나누는 사람이 많으면 몫이 커져', '몇 명이 나누어도 몫은 똑같아', '쿠키 12개를 *2명*이 나눌 때와 *6명*이 나눌 때를 떠올려 봐.', '12개를 2명이 나누면 6개씩, 6명이 나누면 2개씩이에요.']],
];

// ── 수 수수께끼의 말: [글, 맞는 수인지] ──────────────────────────────────────────────
const between = (lo, hi) => [`${lo}보다 크고 ${hi}보다 작아요.`, (x) => x > lo && x < hi];
const pair = (n) => [n % 2 ? '둘씩 짝을 지으면 하나가 남아요.' : '둘씩 짝을 지으면 남는 것이 없어요.', (x) => x % 2 === n % 2];
const table = (d) => [`${d}단에 나와요.`, (x) => x % d === 0 && x <= d * 9];
const D = (x) => [Math.floor(x / 10), x % 10], sum = (x) => D(x)[0] + D(x)[1], gap = (x) => D(x)[0] - D(x)[1];
// 단계(idx)와 어려움(t)에 맞는 [답, 말들]. 맞는 수가 하나뿐인지는 riddle()에서 살핀다.
function clues(r, idx, t) {
  if (idx > 6) {                                                 // 구구단에 나오는 수
    const top = idx === 7 ? 5 : 9, k = int(r, 2, top), n = k * int(r, 2, 8);
    if (t === 1) return [n, table(k), between(Math.max(1, n - int(r, 1, 3)), n + int(r, 1, 3))];
    if (t === 2) return k % 2 ? [n, table(k), between(Math.max(1, n - k - int(r, 0, 1)), n + int(r, 1, k)), pair(n)] : null;   // 짝수 단의 수는 모두 짝이 맞는다
    const d = pick(upto(2, top).filter((x) => x % k && k % x && table(x)[1](n)), r); if (!d) return null;
    return [n, [`${k}단에도 ${d}단에도 나와요.`, (x) => table(k)[1](x) && table(d)[1](x)], between(Math.max(1, n - int(r, 2, 9)), n + int(r, 1, 9))];
  }
  if (idx > 4) {                                                 // 두 자리 수
    const n = int(r, 21, 98), [d, o] = D(n), tens = [`10개씩 묶음이 ${d}개예요.`, (x) => D(x)[0] === d], total = [`두 숫자를 더하면 ${iga(d + o)} 돼요.`, (x) => sum(x) === d + o]; if (!o) return null;
    if (t === 1) return [n, tens, [`낱개가 ${o}개예요.`, (x) => D(x)[1] === o]];
    if (d === o) return t === 2 ? [n, between(d * 10 - 1, d * 10 + 10), ['두 숫자가 똑같아요.', (x) => gap(x) === 0]] : null;
    return t === 2 ? [n, tens, total] : [n, total, [`앞 숫자가 뒤 숫자보다 ${Math.abs(d - o)}만큼 ${d > o ? '커요' : '작아요'}.`, (x) => gap(x) === d - o]];
  }
  const n = int(r, 2, idx < 2 ? 8 : 18);                         // 10까지의 수, 20까지의 수
  if (t === 1) return [n, between(n - 1, n + 1)];
  if (t === 2) { const no = n + pick([-1, 1], r); return [n, between(Math.min(n, no) - 1, Math.max(n, no) + 1), [`${eun(no)} 아니에요.`, (x) => x !== no]]; }
  return [n, between(n - 2, n + int(r, 1, 2)), pair(n)];
}

// ── 틀린 곳 찾기: [식, 풀이 세 줄, 바르게 고친 세 줄]. wrong(1~3) 줄에서 틀리고, 그다음 줄은 틀린 값으로 이어 간다. 0이면 모두 맞다 ──
function solving(r, idx, wrong) {
  const e = (n, ok) => (wrong === n ? ok + pick([1, -1], r) : ok), minus = [3, 4, 6].includes(idx), o = minus ? '-' : '+', f = (x, y) => (minus ? x - y : x + y);
  if (idx < 2 || idx === 3) {                                    // 손가락으로 세기
    const a = int(r, minus ? 5 : 2, minus ? 9 : 5), b = int(r, 2, minus ? a - 2 : 4), x = e(1, a), y = e(2, b), s = f(x, y); if (s < 1 || s > 9) return null;
    return [`${a} ${o} ${b}`, [`손가락 ${x}개를 펴요`, `${y}개를 ${minus ? '접어요' : '더 펴요'}`, `펴진 손가락은 ${e(3, s)}개예요`], [`손가락을 ${a}개 펴야 해요`, `${b}개를 ${minus ? '접어야' : '더 펴야'} 해요`, `세어 보면 ${s}개예요`]];
  }
  if (idx === 2 || idx === 4) {                                  // 10을 만들어 풀기
    const a = minus ? int(r, 11, 16) : int(r, 6, 9), p = Math.abs(a - 10), b = int(r, p + 1, 9), q = e(1, b - p), ten = e(2, 10), s = f(ten, q); if (q < 1) return null;
    return [`${a} ${o} ${b}`, [`${eul(b)} ${wa(p)} ${ro(q)} 갈라요`, `${a} ${o} ${p} = ${ten}`, `${ten} ${o} ${q} = ${e(3, s)}`], [`${eun(b)} ${wa(p)} ${ro(b - p)} 갈라요`, `${a} ${o} ${p} = 10이에요`, `${ten} ${o} ${q} = ${isare(s)}`]];
  }
  if (idx < 7) {                                                 // 묶음끼리, 낱개끼리
    const ta = int(r, minus ? 4 : 2, minus ? 9 : 5), tb = minus ? int(r, 1, ta - 2) : int(r, 1, 4), oa = int(r, minus ? 3 : 1, minus ? 9 : 5), ob = minus ? int(r, 1, oa - 1) : int(r, 1, 3), t = e(1, f(ta, tb)) * 10, u = e(2, f(oa, ob)), s = t + u; if (u < 1) return null;
    return [`${ta * 10 + oa} ${o} ${tb * 10 + ob}`, [`${ta * 10} ${o} ${tb * 10} = ${t}`, `${oa} ${o} ${ob} = ${u}`, `${t} + ${u} = ${e(3, s)}`], [`${ta * 10} ${o} ${tb * 10} = ${isare(f(ta, tb) * 10)}`, `${oa} ${o} ${ob} = ${isare(f(oa, ob))}`, `${t} + ${u} = ${isare(s)}`]];
  }
  if (idx < 9) {                                                 // 여러 번 더하기
    const a = int(r, 4, idx === 7 ? 5 : 9), m = e(2, 2 * a), s = m + a;
    return [`${a} × 3`, ...(wrong === 1 ? [[`${a}에 3을 더하면 돼요`, `${a} + 3 = ${a + 3}`, `그래서 답은 ${isare(a + 3)}`], [`${eul(a)} 3번 더해야 해요`]]
      : [[`${eul(a)} 3번 더하면 돼요`, `${a} + ${a} = ${m}`, `${m} + ${a} = ${e(3, s)}`], ['', `${a} + ${a} = ${isare(2 * a)}`, `${m} + ${a} = ${isare(s)}`]])];
  }
  const b = int(r, 3, 9), q = int(r, 3, 8), a = b * q, k = e(2, q);   // 구구단에서 찾기
  return [`${a} ÷ ${b}`, ...(wrong === 1 ? [[`${a}에서 ${eul(b)} 한 번 빼면 돼요`, `${a} - ${b} = ${a - b}`, `그래서 답은 ${isare(a - b)}`], [`${b}단에서 ${eul(a)} 찾아야 해요`]]
    : [[`${b}단에서 ${eul(a)} 찾아요`, `${b} × ${k} = ${a}`, `그래서 답은 ${isare(e(3, k))}`], ['', `${b} × ${q} = ${isare(a)}`, `${b} × ${k} = ${nikka(a)} 답은 ${isare(k)}`]])];
}

// ── 만드는 문제: (난수, 단계, 이름들, 어려움) → { key, v, text, ans, bad, h, h2, x } 또는 null(다시 뽑는다) ──────────
const MAKE = {
  // 이 이야기로 답할 수 있는(없는) 질문
  able(r, idx, v, t) {
    if (t > 2) return null;
    const i = int(r, 0, ABLE.length - 1), [tale, can, cant] = ABLE[i], no = t > 1, [a, b] = shuffle(two(r, idx), r);
    return { key: i + (no ? 'n' : 'y'), v: { a, b }, text: `${tale}\n이 이야기${no ? '만으로는 답할 수 없는' : '로 답할 수 있는'} 질문은 무엇일까요?`, ans: pick(no ? cant : can, r), bad: shuffle(no ? can : cant, r),
      h: no ? '질문을 하나씩 읽으면서 *이야기에서 답을 찾아봐*. 답을 찾을 수 없는 질문이 하나 있어!' : '이야기에 *나온 것만* 가지고 알아낼 수 있어야 해. 나오지 않은 것을 묻는 질문을 빼 보자.',
      x: no ? '이야기에 나오지 않은 것은 알 수 없어요.' : `이야기에 나온 두 수 ${wa(a)} ${b}만 있으면 알 수 있어요.` };
  },
  // 이야기에서 필요 없는 말
  extra(r, idx, v, t) {
    const e = t === 2 && pick(EXTRA.filter((x) => within(x[0], idx)), r); if (!e) return null;
    const [, p, q, no, want, less] = e, set = two(r, idx > 6 ? 0 : idx), [a, b] = less ? set : shuffle(set, r), cut = (s) => s.replace(/\.$/, '');
    return { key: EXTRA.indexOf(e), v: { a, b }, text: `${pick([[no, p, q], [p, no, q], [p, q, no]], r).join(' ')}\n${want} 알아볼 때 필요 없는 말은 무엇일까요?`, ans: cut(no), bad: [cut(p), cut(q), '모두 필요해요'],
      h: '말을 하나씩 *손으로 가려* 봐. 가려도 답을 구할 수 있는 말은 무엇일까?', x: '이 말은 없어도 답을 구할 수 있어요. 수가 나오는 두 말은 꼭 있어야 해요.' };
  },
  // 세 친구 가운데 누구 말이 맞을까
  who(r, idx, v, t) {
    const set = WHO.filter((w) => within(w[0], idx) && w[1] === t); if (!set.length) return null;
    const w = pick(set, r), m = w[2](r, idx); if (!m) return null; const [head, ok, no1, no2, h, x] = m, [A, B, C] = shuffle([v.F, v.G, v.H], r);
    return { key: WHO.indexOf(w), text: `${head ? head + '\n' : ''}${shuffle([[A, ok], [B, no1], [C, no2]], r).map(([k, s]) => `${k}:\t“${s}.”`).join('\n')}\n맞게 말한 친구는 누구일까요?`, ans: A, bad: [B, C, '아무도 없어요'], h, x };
  },
  // 나는 어떤 수일까요
  riddle(r, idx, v, t) {
    const m = clues(r, idx, t); if (!m) return null; const [n, ...set] = m, all = upto(idx > 4 && idx < 7 ? 10 : 1, idx < 2 ? 10 : idx < 5 ? 20 : 99), fits = all.filter((x) => set.every(([, f]) => f(x)));
    const first = all.filter(set[0][1]); if (fits.length !== 1 || fits[0] !== n || (set.length > 1 && first.length < 2)) return null;
    const near = (list, k) => shuffle(list.sort((x, y) => Math.abs(x - n) - Math.abs(y - n)).slice(0, k), r), only = (i) => all.filter((x) => set.every(([, f], j) => f(x) === (i !== j)));   // 틀린 보기: 말 하나에만 어긋나는 수부터
    const rest = set.length > 2 ? '나머지 말' : '두 번째 말';
    return { key: `${idx > 6 ? 'x' : idx > 4 ? 'd' : 's'}${t}${n}`, text: `나는 어떤 수일까요?\n${set.map(([s]) => s).join('\n')}`, ans: n, bad: [...set.flatMap((_, i) => near(only(i), 4).slice(0, 1)), ...near(all.filter((x) => x !== n), 8)],
      h: set.length > 1 ? `첫 번째 말에 맞는 수를 *모두 적은* 다음, ${rest}에 맞지 않는 수를 지워 봐.` : '수를 차례로 말해 봐. *두 수 사이*에 무엇이 있을까?',
      h2: set.length > 1 ? `첫 번째 말에 맞는 수: *${first.length < 7 ? first.join(', ') : first.slice(0, 5).join(', ') + '…'}*\n이 가운데 ${rest}에도 맞는 수는?` : `*${n - 1}* 바로 다음 수를 말해 봐.`,
      x: `${set.length > 1 ? '모든 말' : '이 말'}에 맞는 수는 ${n}뿐이에요.` };
  },
  // 차례 세우기: 견준 말을 이어서 한 줄로 세운다. 가끔은 차례를 알 수 없는 이야기도 나온다.
  race(r, idx, v, t) {
    const c = pick(RACES, r), n = t > 2 && c.who !== 'kid' && r() < 0.6 ? 4 : 3, k = { tall: 1, heavy: 2 }[c.who]; let line;
    if (k) { line = shuffle(MONS, r).slice(0, n).sort((a, b) => b[k] - a[k]); if (line.some((m, i) => i && line[i - 1][k] < m[k] * 1.25)) return null; line = line.map((m) => m[0]); }
    else line = shuffle(c.who === 'mon' ? MONS.map((m) => m[0]) : c.who === 'kid' ? [v.F, v.G, v.N] : c.who, r).slice(0, n);
    const say = (A, B, back) => fill(back ? c.down : c.up, { A, B }), [A, B, C] = line, i = RACES.indexOf(c);
    if (c.two && t > 1 && r() < 0.35) {
      const sure = r() < 0.5, [p, q] = shuffle(sure ? [A, C] : [B, C], r);
      return { key: i + (sure ? 's' : 'u'), text: `${say(A, B)}\n${sure ? say(B, C, t > 2) : say(A, C)}\n${wa(p)} ${q} 가운데 ${c.two}`, ans: sure ? A : UNKNOWN, bad: [...(sure ? [C, UNKNOWN] : [B, C]), '둘이 똑같아요'],
        h: sure ? `${eul(B)} *가운데에 놓고* 양쪽을 견주어 봐.` : `${wa(B)} ${eul(C)} *바로 견준 말*이 있는지 찾아봐.`,
        x: sure ? `${c.row} 차례로 쓰면 ${line.slice(0, 3).join(' → ')}! 그래서 ${isare(A)}.` : `${wa(B)} ${eun(C)} 둘 다 ${A}하고만 견주었어요. 둘 가운데 어느 쪽인지는 알 수 없어요.` };
    }
    const told = line.slice(1).map((x, j) => [line[j], x, t > 1 && r() < 0.4]), order = t > 1 ? shuffle(told, r) : told;
    let at = t === 1 ? pick([0, 2], r) : int(r, 0, 2); if (at === 1 && n > 3 && /가운데/.test(c.ask[1])) at = 0;
    const ans = line[at === 2 ? n - 1 : at];
    return { key: i + 'abc'[at] + n, text: `${order.map((x) => say(...x)).join('\n')}\n${c.ask[at]}`, ans, bad: [...line.filter((x) => x !== ans), UNKNOWN],
      h: `말을 하나씩 읽으면서 *${c.row} 차례로* 한 줄로 세워 봐.`, h2: `첫 번째 말대로 세우면 *${order[0][0]} → ${order[0][1]}*. 나머지는 어디에 설까?`, x: `${c.row} 차례로 쓰면 ${line.join(' → ')}!` };
  },
  // 하나씩 지워 가기: 답은 언제나 A = x, B = z, C = y
  hats(r, idx, v, t) {
    const i = int(r, 0, HATS.length - 1), [head, set, yes, no, ask] = HATS[i], [A, B, C] = shuffle([v.F, v.G, v.N], r), [x, y, z] = shuffle(set, r), put = (s, a, k) => fill(s, { A: a, x: k });
    const told = t < 3 ? [put(yes, A, x), put(no, B, y)] : shuffle([put(no, A, y), put(no, A, z), put(no, B, y)], r), who = t === 1 ? B : t === 2 ? C : pick([B, C], r), ans = who === B ? z : y;
    return { key: `${i}${t}${who === B ? 'b' : 'c'}`, text: `${head}\n${told.join('\n')}\n${put(ask, who, '')}`, ans, bad: [...set.filter((k) => k !== ans), UNKNOWN],
      h: t < 3 ? `확실한 말부터 볼까? *${A}*의 것은 벌써 정해졌어. 그러면 무엇이 남지?` : `*두 번* 나온 ${A}부터 알아내 봐. 셋 중에 둘이 아니라면?`,
      h2: t < 3 ? `${eul(x)} 지우면 *${wa(y)} ${z}*만 남아. ${B} 이야기를 다시 읽어 봐!` : `${A}는 ${y}도 ${z}도 아니니까 *${x}*! 이제 ${B}를 생각해 봐.`,
      x: `${A}는 ${x}, ${B}는 ${z}, ${C}는 ${isare(y)}.` };
  },
  // 친구가 푼 것에서 처음으로 틀린 곳(가끔은 틀린 곳이 없다)
  bug(r, idx, v, t) {
    const wrong = r() < 0.2 ? 0 : int(r, 1, 3), m = t > 1 && solving(r, idx, wrong); if (!m) return null; const [ex, rows, fix] = m, set = [...MARKS, '틀린 곳이 없어요'], ans = set[(wrong + 3) % 4];
    return { key: `${wrong}${ex}`, text: `${v.F}가 ${eul(ex)} 풀었어요.\n${rows.map((s, i) => `${MARKS[i]}\t${s}`).join('\n')}\n처음으로 틀린 곳은 어디일까요?`, ans, bad: set.filter((c) => c !== ans), keep: set,
      h: `${v.F}가 되었다고 생각하고 *①부터 차례로* 직접 해 봐.`, h2: wrong ? `*${MARKS[wrong % 3]}번*은 처음 틀린 곳이 아니야. 나머지를 다시 살펴봐.` : '세 줄을 모두 다시 해 봐. *정말* 틀린 곳이 있을까?',
      x: wrong ? `${ans}번이 틀렸어요. ${fix[wrong - 1]}.` : '세 줄 모두 맞게 풀었어요.' };
  },
  // 그림그래프: 맞는 말, 틀린 말, 알 수 없는 것
  graph(r, idx, v, t) {
    const i = int(r, 0, GRAPHS.length - 1), [head, count, set, cant] = GRAPHS[i], n = shuffle(upto(1, 7), r).slice(0, 3), by = [0, 1, 2].sort((a, b) => n[b] - n[a]), [T, M, L] = by.map((k) => set[k][1]);
    const yes = shuffle([`${iga(T)} 가장 많아요`, `${iga(L)} 가장 적어요`, `${iga(T)} ${M}보다 많아요`, `${iga(L)} ${M}보다 적어요`], r), no = shuffle([`${iga(L)} 가장 많아요`, `${iga(M)} 가장 많아요`, `${iga(T)} 가장 적어요`, `${iga(M)} ${T}보다 많아요`, `${wa(M)} ${iga(L)} 똑같아요`], r);
    const [ask, ans, bad] = [['맞는 말은 무엇일까요?', yes[0], no], ['틀린 말은 무엇일까요?', no[0], yes], ['이 그림만 보고는 알 수 없는 것은 무엇일까요?', cant, ['무엇이 가장 많은지', '무엇이 가장 적은지', fill(count, { x: pick(set, r)[1] })]]][t - 1];
    return { key: i + 'abc'[t - 1], text: `${head}\n${set.map(([ic, nm], k) => `${ic} ${nm}\t${'●'.repeat(n[k])}`).join('\n')}\n${ask}`, say: `${head} ${set.map(([, nm], k) => `${nm} ${COUNT[n[k]]}`).join(', ')}. ${ask}`, ans, bad,
      h: t < 3 ? '동그라미가 *가장 긴 줄*과 *가장 짧은 줄*을 먼저 찾아봐.' : '그림에는 *동그라미의 수*만 나와 있어. 동그라미를 세어서 알 수 있는 것을 하나씩 지워 봐.',
      x: t < 3 ? `동그라미가 많은 차례로 쓰면 ${by.map((k) => `${set[k][1]} ${n[k]}개`).join(', ')}예요.` : '동그라미를 세면 많고 적은 것은 알 수 있지만, 그림에 없는 것은 알 수 없어요.' };
  },
  // 규칙을 말로 하기
  rule(r, idx, v, t) {
    if (t < 3 && r() < 0.35) {
      const [[a, A], [b, B]] = shuffle([['🔴', '빨강'], ['🔵', '파랑'], ['🟡', '노랑']], r), k = t === 1 ? 0 : int(r, 1, 2), P = [[0, 1], [0, 1, 1], [0, 0, 1]][k], set = [`${wa(A)} ${iga(B)} 번갈아 나와요`, `${A} 하나, ${B} 둘이 되풀이돼요`, `${A} 둘, ${B} 하나가 되풀이돼요`, `${A}만 계속 나와요`], word = (row) => row.map((x) => [A, B][x]).join(', ');
      const row = upto(0, P.length * 2 + 1).map((i) => P[i % P.length]);
      return { key: 'c' + k, text: `${row.map((x) => [a, b][x]).join(' ')}\n어떤 규칙일까요?`, say: `${word(row)}. 어떤 규칙일까요?`, ans: set[k], bad: set.filter((_, i) => i !== k), h: `소리 내어 읽어 봐: *${word(row)}*! 어디서부터 다시 시작할까?`, x: `‘${word(P)}’ 한 묶음이 되풀이돼요.` };
    }
    const w = (d, up = d > 0) => `${Math.abs(d)}씩 ${up ? '커져요' : '작아져요'}`, odd = '커졌다 작아졌다 해요';
    if (t > 2) {
      if (idx < 2) return null; const s = int(r, 1, 6), g = [0, 1, 3, 6, 10].map((x) => s + x);
      return { key: 'g' + s, text: `${g.join(',  ')}\n어떤 규칙일까요?`, ans: '커지는 만큼이 1씩 늘어요', bad: [w(1), w(2), odd], h: `옆의 수와 *얼마나 차이 나는지* 적어 봐. ${s}에서 ${s + 1}까지는 1!`, h2: '차이를 차례로 쓰면 *1, 2, 3, 4*가 돼.', x: '1, 2, 3, 4… 커지는 만큼이 하나씩 늘어나요.' };
    }
    const d = pick([[1, 2], [1, 2], [2, 3, 5], [-1, -2, 2], [-2, -3, 5], [5, 10, 3], [-5, -10, 4], [3, 4, 5], [6, 7, 8, 9], [-4, -6, 7]][idx], r), n = Math.abs(d), s = d > 0 ? int(r, 1, idx < 2 ? 3 : 9) : n * 3 + int(r, 1, idx === 3 ? 4 : 9), g = [0, 1, 2, 3].map((k) => s + d * k);
    return { key: 'n' + d, text: `${g.join(',  ')}\n어떤 규칙일까요?`, ans: w(d), bad: [w(n, d < 0), w(n > 2 ? n - 1 : n + 1, d > 0), odd], h: `*${g[0]}*에서 *${g[1]}*${ro(g[1]).slice(String(g[1]).length)} 얼마나 바뀌었지? 그다음도 똑같이 바뀌는지 봐.`, x: `${g[0]}에서 ${g[1]}까지 ${n}, ${g[1]}에서 ${g[2]}까지도 ${n}! ${w(d)}.` };
  },
  // 가진 코인으로 살 수 있는(없는) 것
  buy(r, idx, v, t) {
    if (t > 2) return null; const top = [10, 10, 20, 10, 20, 60, 60, 60, 80, 80][idx], m = int(r, 4, top - 5), no = t > 1, cheap = shuffle(upto(Math.max(1, m - 12), m), r), dear = shuffle(upto(m + 1, Math.min(m + 12, top)), r), set = shuffle(SHOP, r), tag = (n, p) => `${n} (코인 ${p}개)`, p = (no ? dear : cheap)[0];
    return { key: `${no ? 'n' : 'y'}${m}`, text: `${v.N}는 코인을 ${m}개 가지고 있어요.\n하나만 산다면, 살 수 ${no ? '없는' : '있는'} 것은 무엇일까요?`, ans: tag(set[0], p), bad: (no ? cheap : dear).slice(0, 3).map((x, i) => tag(set[i + 1], x)),
      h: no ? `코인이 *${m}개보다 많이* 드는 것은 살 수 없어.` : `코인이 *${m}개이거나 더 적게* 드는 것만 살 수 있어.`, x: no ? `${p}개는 ${m}개보다 많아서 코인이 모자라요.` : p === m ? `코인이 ${m}개니까 딱 맞게 살 수 있어요.` : `${p}개는 ${m}개보다 적어서 살 수 있어요.` };
  },
  // 어림하기
  near(r, idx, v, t) {
    if (t !== 2 || idx < 5 || idx > 6) return null; const minus = idx === 6, p = int(r, minus ? 4 : 2, minus ? 8 : 4) * 10, q = int(r, 1, minus ? p / 10 - 2 : 4) * 10, a = p + pick([-2, -1, 1, 2], r), b = q + pick([-2, -1, 1, 2], r), o = minus ? '-' : '+', T = minus ? p - q : p + q, exact = minus ? a - b : a + b; if (T === q || T === exact) return null;
    return { key: `${a}${b}`, text: `${a} ${o} ${eul(b)} 어림해 봐요.\n답은 어느 수에 가장 가까울까요?`, ans: T, bad: [minus ? p + q : Math.abs(p - q) || T + 30, T + 20, T > 20 ? T - 20 : T + 40, T + 50],
      h: `${eun(a)} *${p}*에 가까워. ${eun(b)} 어느 수에 가까울까?`, h2: `*${p} ${o} ${q}*으로 생각해 봐.`, x: `${p} ${o} ${q} = ${T}! 정확한 답은 ${jo(exact, '이라서', '라서')} ${T}에 가까워요.` };
  },
  // 셈하지 않고 견주기: 언제나 c 쪽의 답이 더 크다
  same(r, idx, v, t) {
    if (t > 2) return null; const o = SKILLS[idx].op, hi = idx < 2 ? 4 : idx < 5 ? 8 : idx < 7 ? 20 : 9, big = o === '+' || o === '×', [b, c] = shuffle(o === '÷' ? [2, 3, 4, 6] : upto(2, hi), r).slice(0, 2).sort((x, y) => (big ? x - y : y - x));
    const a = o === '÷' ? pick([12, 24], r) : o === '-' ? b + int(r, 1, idx === 3 ? 9 - hi : 9) : int(r, 2, [5, 5, 9, 0, 0, 40, 0, 5, 9][idx]), E = (x) => `${a} ${o} ${x}`, W = { '+': '더하는 수', '-': '빼는 수', '×': '곱하는 수', '÷': '나누는 수' }[o];
    const x = `앞의 수가 같아요. ${{ '+': '많이 더할수록 답이 커져요.', '-': '조금 뺄수록 많이 남아요.', '×': '여러 번 더할수록 답이 커져요.', '÷': '적은 사람이 나눌수록 한 사람의 몫이 커져요.' }[o]}`;
    const h = { '+': `앞의 수는 둘 다 *${a}*${end(a, '이야', '야')}. 뒤에 *더하는 수*만 견주어 봐.`, '-': `앞의 수는 둘 다 *${a}*${end(a, '이야', '야')}. *많이 뺄수록* 남는 것은 어떻게 될까?`, '×': `둘 다 *${a}*${end(a, '을', '를')} 더하는 거야. *몇 번* 더하는지 견주어 봐.`, '÷': `쿠키 ${a}개를 *${b}명*이 나눌 때와 *${c}명*이 나눌 때를 떠올려 봐.` }[o];
    return t === 1 ? { key: 'p' + o, text: '셈하지 않고도 알 수 있어요.\n답이 더 큰 식은 어느 것일까요?', ans: E(c), bad: [E(b), '둘이 똑같아요', UNKNOWN], h, x }
      : { key: 'w' + o, text: `${E(b)}보다 ${E(c)}의 답이 더 커요.\n셈하지 않고도 알 수 있는 까닭은 무엇일까요?`, ans: `${W}가 더 ${big ? '커서' : '작아서'}`, bad: [`${W}가 더 ${big ? '작아서' : '커서'}`, '앞의 수가 서로 달라서', '두 식의 답이 같아서'], h, x };
  },
  // 눈을 감고 꺼내면 나오기 쉬운 색
  marble(r, idx, v, t) {
    if (t > 2) return null; const eq = r() < 0.3, a = int(r, 1, 4), b = eq ? a : a + int(r, 3, 6), [m, n] = shuffle([a, b], r), same = '둘이 똑같아요', ans = eq ? same : m > n ? '빨간 구슬' : '파란 구슬';
    return { key: eq ? 'e' : ans[0], text: `주머니에 빨간 구슬 ${m}개, 파란 구슬 ${n}개가 있어요.\n눈을 감고 하나를 꺼내면 어느 쪽이 나오기 쉬울까요?`, ans, bad: ['빨간 구슬', '파란 구슬', '노란 구슬', same].filter((c) => c !== ans), h: '주머니 속에 *더 많이* 든 것이 손에 잡히기 쉬워.', x: eq ? '두 색의 수가 같아서 나오기도 똑같이 쉬워요.' : `${ans}이 더 많아서 나오기 쉬워요.` };
  },
  // 한 수를 여러 가지로 말하기
  facts(r, idx, v, t) {
    if (t > 2) return null; const small = idx < 2 || idx === 3, n = small ? int(r, 4, 9) : int(r, 12, idx < 5 ? 19 : 59), [d, o] = D(n), a = int(r, 1, 3), lo = n - int(r, 2, 3), hi = n + int(r, 2, 4), read = (k) => `‘${COUNT[k]}’${end(COUNT[k], '이라고', '라고')} 읽어요`; if (!small && (!o || d === o)) return null;
    const tens = (x, y) => `10개씩 묶음 ${x}개와 낱개 ${y}개예요`, odd = '둘씩 짝지으면 하나가 남아요', even = '둘씩 짝이 딱 맞아요', make = (k) => `${wa(a)} ${eul(k)} 모은 수예요`;
    const yes = [`${n - 1}보다 1 큰 수예요`, `${n + 1}보다 1 작은 수예요`, `${lo}보다 커요`, `${hi}보다 작아요`, ...(small ? [make(n - a), read(n)] : [tens(d, o), n % 2 ? odd : even])], no = [`${n + 1}보다 1 큰 수예요`, `${n - 1}보다 1 작은 수예요`, `${hi}보다 커요`, `${lo}보다 작아요`, ...(small ? [make(n - a + 1), read(n + 1)] : [tens(o, d), n % 2 ? even : odd])];
    const [A, B] = t > 1 ? [no, yes] : [yes, no], j = int(r, 0, A.length - 1), fix = yes[[1, 0, 3, 2, 4, 5][j]];      // fix: 틀린 말을 바르게 고친 말
    return { key: `${t}${n}`, text: `${eul(n)} ${t > 1 ? '잘못' : '바르게'} 말한 것은 무엇일까요?`, ans: A[j], bad: shuffle(B, r), h: `*${n}*${end(n, '을', '를')} 머릿속에 떠올리고, 보기를 하나씩 맞춰 봐.`, x: t > 1 ? `이 말이 틀렸어요. ${eun(n)} ${fix}!` : `${n - 1}, ${n}, ${n + 1}! ${small ? `${eun(n)} ${make(n - a).replace('예요', '이고')}, ${read(n)}.` : `${eun(n)} ${tens(d, o)}.`}` };
  },
};

// 직접 쓴 글감에서 하나 고르기
function written(k, r, idx, tier, low) {
  const set = ASKS[k].filter((q) => within(q[0], idx) && q[1] <= tier && q[1] >= low); if (!set.length) return null;
  const q = pick(set, r); return { key: ASKS[k].indexOf(q), text: q[2], ans: q[3], bad: q[4].split('|'), h: q[5], x: q[6] };
}

// idx: 수학 단계, tier: 어려움 1~3, low: 이보다 쉬운 것은 빼고 낸다(센 기술 도전)
export function askQuestion(idx, rng = Math.random, name = '친구', tier = 3, low = 1) {
  const kinds = Object.keys(KINDS), total = kinds.reduce((s, k) => s + KINDS[k][1], 0), at = { skillId: SKILLS[idx].id, skillIdx: idx };
  for (let i = 0; i < 400; i++) {
    let w = rng() * total, k; for (k of kinds) if ((w -= KINDS[k][1]) < 0) break;
    const top = idx < 3 && low < 3 && (k === 'hats' || k === 'race') ? Math.min(2, tier) : tier;      // 어린 단계에서는 긴 추리를 내지 않는다(센 기술 도전 때만)
    const v = names(name, rng), q = ASKS[k] ? written(k, rng, idx, tier, low) : MAKE[k](rng, idx, v, int(rng, low, top)); if (!q) continue;
    const all = { ...v, ...q.v }, put = (s) => (typeof s === 'string' ? fill(s, all) : s), answer = put(q.ans), bad = [...new Set(q.bad.map(put))].filter((b) => b !== answer).slice(0, 3); if (bad.length < 3) continue;
    return { ...at, form: 'ask:' + k, key: `${k}${q.key}`, shape: `ask:${k}:${q.key}`, t: KINDS[k][0], text: put(q.text), answer, choices: q.keep || shuffle([answer, ...bad], rng), h: put(q.h), ...(q.h2 ? { h2: q.h2 } : {}), x: put(q.x),
      ...(q.keep ? { keep: true } : {}), ...(q.say ? { say: { text: q.say, lang: 'ko-KR', auto: false } } : {}) };
  }
  return null;
}
