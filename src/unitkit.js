// 새 단계의 문제를 만드는 도구. 글감은 data/course/*.js 의 units 에 있다.
//   단원 = { id, label, grade, forms: { 이름: [어려움 1~3, 나오는 정도, 유형 이름, (g) => 문제 | null] } }
//   문제 = { t: 글, a: 정답, bad: [틀린 보기], h: 힌트, h2: 두 번째 힌트, x: 풀이, v: 그림, hv: 힌트 그림, xv: 풀이 그림, key: 구별할 값, u: 단위, say: 읽어 줄 말, ear: 소리를 들어야 푸는 문제, order: 보기를 이 순서 그대로 }
//   정답이 수면 틀린 보기는 모자라도 된다(비슷한 수로 채운다). 정답이 글이면 틀린 보기 셋이 있어야 한다.
import { shuffle, jo, hasJong, numJong, names } from './mathq.js';

export { jo, hasJong, numJong };
export const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));
export const lcm = (a, b) => (a / gcd(a, b)) * b;
export const num = (x) => Math.round(x * 1e6) / 1e6;                         // 0.1 + 0.2 → 0.3
export const comma = (n) => String(n).replace(/^-?\d+/, (m) => m.replace(/\B(?=(\d{3})+(?!\d))/g, ','));
export const divisors = (n) => Array.from({ length: n }, (_, i) => i + 1).filter((k) => n % k === 0);
// 분수 글자: fr(3, 4) → '{3/4}', mix(1, 3, 4) → '{1 3/4}', low(6, 8) → '{3/4}'(약분), 가분수·자연수도 알아서: tidy(7, 4) → '{1 3/4}', tidy(8, 4) → '2'
export const fr = (n, d) => `{${n}/${d}}`;
export const mix = (w, n, d) => (n ? (w ? `{${w} ${n}/${d}}` : fr(n, d)) : String(w));
export const low = (n, d) => { const g = gcd(n, d); return d / g === 1 ? String(n / g) : fr(n / g, d / g); };
export const tidy = (n, d) => { const g = gcd(n, d); n /= g; d /= g; return d === 1 ? String(n) : n > d ? mix(Math.floor(n / d), n % d, d) : fr(n, d); };
// 조사: eul(8) → 8을, iga('사과') → 사과가. {3/4}처럼 분수로 끝나면 분자(위의 수)를 읽는 소리에 맞춘다('사분의 삼'을)
const tail = (x) => String(x).replace(/\{(?:-?\d+ )?([^{}/]+)\/[^{}/]+\}$/, '$1').replace(/[’'”"*)\]]+$/, '');
const put = (w, wo) => (x) => { const t = tail(x), u = { cm: wo, m: wo, km: wo, mm: wo, g: '램', kg: '램', L: wo, mL: wo, '%': wo, '°': wo, '²': wo, '³': wo }, k = Object.keys(u).find((s) => t.endsWith(s) && /[\d.]/.test(t)); return String(x) + (k ? (u[k] === '램' ? w : u[k]) : jo(t, w, wo).slice(t.length)); };      // cm(센티미터)·kg(킬로그램)도 읽는 소리대로
export const eul = put('을', '를'), eun = put('은', '는'), iga = put('이', '가'), gwa = put('과', '와'), ya = put('이야', '야'), yeyo = put('이에요', '예요');
export const josa = (x, w, wo) => put(w, wo)(x);                              // 그 밖의 조사: josa(5, '이라', '라') + '는' → 5라는
export const ro = (x) => { const t = tail(x), last = t.slice(-1); if (/\d/.test(last)) return x + (/[036]/.test(last) ? '으로' : '로'); if (/\dk?g$/.test(t)) return x + '으로'; const c = (last.charCodeAt(0) - 0xac00) % 28; return x + (hasJong(t) && c !== 8 ? '으로' : '로'); };

const FRIENDS = ['피카츄', '꼬부기', '파이리', '이상해씨', '푸린', '이브이', '잠만보', '나옹', '고라파덕', '토게피', '팽도리', '마릴', '라프라스'];
// 문제를 만드는 함수가 받는 도우미
export function kit(r, name = '친구') {
  const int = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1)), pick = (a) => a[Math.floor(r() * a.length)], mixed = (a) => shuffle([...a], r), { N, F, G } = names(name, r), mons = mixed(FRIENDS);
  return { r, int, pick, mix: mixed, some: (a, n) => mixed(a).slice(0, n), coin: (p = 0.5) => r() < p, N, F, G, mon: mons[0], mon2: mons[1], step: (lo, hi, k) => k * int(Math.ceil(lo / k), Math.floor(hi / k)) };
}

// 수로 된 보기: 쓴 사람이 적은 흔한 실수를 먼저 넣고, 모자라면 자릿수에 어울리는 가까운 수로 채운다
function around(a, lures, r) {
  const dp = (String(a).split('.')[1] || '').length, u = 10 ** -dp, size = Math.abs(a) / u, near = size >= 1000 ? [10, 100, 1000, 1] : size >= 100 ? [10, 1, 100, 2, 20] : size >= 20 ? [1, 2, 10, 3, 5] : [1, 2, 3, 4], neg = a < 0 || lures.some((x) => x < 0);
  const ok = (n) => Number.isFinite(n) && n !== a && (neg || n >= 0), out = [...new Set(lures.map(num))].filter(ok), pool = shuffle(near.flatMap((k) => [num(a + k * u), num(a - k * u)]), r); let bad = shuffle(out, r).slice(0, 3);
  for (const n of pool) { if (bad.length >= 3) break; if (ok(n) && (n !== 0 || size < 2 || neg) && !bad.includes(n)) bad.push(n); } for (let k = 5; bad.length < 3; k++) { const n = num(a + k * u); if (!bad.includes(n)) bad.push(n); } return bad;
}

export const unitOptions = { listen: true };      // listen: 소리를 들을 수 있을 때만 듣기 문제를 낸다
export function finish(unit, id, form, raw, r) {
  if (!raw || raw.a == null || !raw.t || (raw.ear && !unitOptions.listen)) return null; const u = raw.u || '', isNum = typeof raw.a === 'number', a = isNum ? num(raw.a) : raw.a;
  const bad = isNum ? around(a, (raw.bad || []).filter((x) => typeof x === 'number'), r) : [...new Set(raw.bad || [])].filter((b) => b !== a && b !== '' && b != null).slice(0, 3); if (bad.length < 3) return null;
  const sep = isNum && (unit.comma || [a, ...bad].some((n) => Math.abs(n) >= 10000)), show = (n) => (typeof n === 'number' ? (sep ? comma(n) : String(n)) + u : String(n)), text = show(a), all = [text, ...bad.map(show)]; if (new Set(all).size < 4) return null; const plain = isNum && !u && !all.some((c) => c.includes(','));      // 하나라도 쉼표를 찍으면 네 보기 모두 글자로
  return {
    skillId: unit.id, form: `${unit.id}:${id}`, key: `${id}${raw.key != null ? raw.key : ''}`, shape: `${unit.id}:${id}:${raw.key != null ? raw.key : raw.t}`, kl: form[2], lv: form[0], text: raw.t, answer: plain ? a : text, choices: (raw.order || shuffle(all, r)).map((c) => (plain ? Number(c) : c)),
    h: raw.h, x: raw.x, ...Object.fromEntries(['h2', 'v', 'hv', 'xv', 'ear'].filter((k) => raw[k]).map((k) => [k, raw[k]])), ...(raw.order ? { keep: true } : {}), ...(raw.say ? { say: typeof raw.say === 'string' ? { text: raw.say, lang: /[가-힣]/.test(raw.say) ? 'ko-KR' : 'en-US', auto: !/[가-힣]/.test(raw.say) } : raw.say } : {}), ...(isNum && raw.type !== false ? { num: a, ...(u ? { u } : {}) } : {}),
  };
}
// 단원에서 문제 하나. tier: 어려움의 위, low_: 어려움의 아래
export function unitQuestion(unit, r = Math.random, tier = 3, name = '친구', low_ = 1, only = null) {
  const all = Object.entries(unit.forms), fit = all.filter(([k, f]) => (!only || only.includes(k)) && f[0] <= tier && f[0] >= low_), top = Math.max(...all.map(([, f]) => f[0])), use = fit.length ? fit : all.filter(([, f]) => f[0] === Math.min(top, tier) || f[0] === top);
  for (let i = 0; i < 80; i++) {
    let w = r() * use.reduce((s, [, f]) => s + f[1], 0); const [id, form] = use.find(([, f]) => (w -= f[1]) < 0) || use[0], q = finish(unit, id, form, form[3](kit(r, name)), r); if (q) return q;
  }
  throw new Error(`${unit.id}: 문제를 만들지 못했어요(어려움 ${low_}~${tier})`);
}
// 표에 적어 둔 문제들: list([[글, 정답, '틀린|보기|셋', 힌트, 풀이, 더(그림 등)], …]) → 문제 만드는 함수
export const list = (rows) => (g) => { const i = g.int(0, rows.length - 1), [t, a, bad, h, x, more] = rows[i], f = (s) => (typeof s === 'string' ? s.replace(/\{N\}/g, g.N).replace(/\{F\}/g, g.F) : s); return { t: f(t), a: f(a), bad: (Array.isArray(bad) ? bad : bad.split('|')).map(f), h: f(h), x: f(x), key: i, ...more }; };
