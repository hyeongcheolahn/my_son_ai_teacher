// 두 기기에서 따로 논 기록을 하나로 합친다(계산만 한다: 저장소·화면·서버는 cloud.js).
//   base   두 기기가 마지막으로 똑같았을 때의 기록(log는 뺀 것). 모르면 null
//   mine   이 기기의 기록 / theirs  NAS의 기록
// 원칙: 한쪽만 바뀐 칸은 바뀐 쪽을 쓰고, 둘 다 바뀐 칸은 두 기기에서 한 일을 모두 남긴다(맞힌 문제 +3과 +5 → +8).
//       base를 모르면 더할 수 없다(같은 것을 두 번 셀 수 있다) → 큰 쪽을 남긴다. 포켓몬은 어떤 경우에도 사라지지 않는다.
import { bar, FIRST_QUIZ, FIRST_SET, FIRST_TICKETS, ready } from './mastery.js';
const own = (o, k) => (o && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined);
const obj = (o) => (o && typeof o === 'object' && !Array.isArray(o) ? o : {});
const arr = (l) => (Array.isArray(l) ? l : []);
const num = (v) => (Number.isFinite(v) ? v : 0);
const keysOf = (...l) => [...new Set(l.flatMap((o) => Object.keys(obj(o))))];
const UNIQUE = 1e12;                 // 이보다 큰 번호는 만들 때부터 겹치지 않는다(newUid)
const LOG = 1000, REVIEW = 40, SEEN = 60;
export const TOP_LV = 100;           // 포켓몬의 가장 높은 레벨

// 내용이 같은지(칸의 순서는 보지 않는다. undefined인 칸은 없는 것과 같다)
export function eq(a, b) {
  if (a === b) return true; if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  const live = (o) => Object.keys(o).filter((k) => o[k] !== undefined), x = live(a), y = live(b); return x.length === y.length && x.every((k) => own(b, k) !== undefined && eq(a[k], b[k]));
}
// base로 남겨 둘 것: 문제별 기록(log)은 크고, 합칠 때 base가 필요 없다
export const lean = ({ log, ...s }) => s;
// 새 포켓몬의 번호. 두 기기에서 따로 잡아도 겹치지 않게 시각으로 만든다(예전에는 1, 2, 3 …)
export function newUid(owned, now = Date.now(), rnd = Math.random()) { let u = now * 1000 + Math.floor(rnd * 1000); while (arr(owned).some((o) => o.uid === u)) u++; return u; }

// 한쪽만 바뀌었으면 바뀐 쪽, 둘 다 바뀌었으면 both(). 둘이 똑같이 바뀐 것도 '둘 다'다(한 문제씩 맞혔으면 두 문제)
const three = (b, a, t, both) => (eq(a, b) ? t : eq(t, b) ? a : both());
// 이름표마다 하나씩(업적·도감 …). 한쪽에서 지운 것은 지운다(진도 초기화)
function each(b, a, t, both) { const out = {}; for (const k of keysOf(t, a)) { const x = own(b, k), y = own(a, k), z = own(t, k), v = three(x, y, z, () => (y === undefined ? z : z === undefined ? y : both(x, y, z))); if (v !== undefined) out[k] = v; } return out; }
const dayNo = (d) => Math.round(Date.parse(d) / 864e5);
const yes = () => true;
const later = (a, t, k) => ((own(a, k) || '') > (own(t, k) || '') ? a : t);

/** opt: { newer: 'mine'|'theirs' 더 나중에 논 쪽, root(과목, 종): 진화 가족의 첫 종, need(lv): 다음 레벨까지 경험치, full: 한 단계에 필요한 정답 수, now } → { data, moved: 번호를 바꾼 포켓몬 수 } */
export function merge(base, mine, theirs, opt = {}) {
  const { root = (s, id) => id, need = (lv) => 3 + lv, full = 18, now = Date.now() } = opt, known = !!base, B = obj(base), T = obj(theirs); let A = obj(mine), moved = 0; if (eq(A, T)) return { data: T, moved };      // 이미 같은 기록
  const add = (b, a, t) => (known ? Math.max(0, num(a) + num(t) - num(b)) : Math.max(num(a), num(t)));
  const counts = (b, a, t) => {
    if (a === undefined && t === undefined) return undefined; const out = {}; for (const k of keysOf(t, a)) { const x = own(b, k), y = own(a, k), z = own(t, k), n = add(x, y, z); if (n > 0 || !known || x === undefined || (y !== undefined && z !== undefined)) out[k] = n; } return out;      // 한쪽에서 지운 칸(진도 초기화)은 다른 쪽도 그대로면 지운다
  };

  // ---- 번호가 같은데 다른 포켓몬 → 이 기기 것의 번호를 바꾼다(예전 방식의 번호끼리만 생길 수 있다) ----
  const kin = (x) => x.subject + '|' + root(x.subject, x.speciesId), at = (l) => new Map(arr(l).filter(Boolean).map((o) => [o.uid, o])), bOwn = at(B.owned), tOwn = at(T.owned), swap = new Map();
  for (const o of arr(A.owned)) { const t = o && tOwn.get(o.uid); if (t && o.uid < UNIQUE && !(known && bOwn.has(o.uid)) && kin(t) !== kin(o)) swap.set(o.uid, newUid([...arr(A.owned), ...arr(T.owned)], now + ++moved)); }
  if (moved) {
    const to = (u) => (swap.has(u) ? swap.get(u) : u), fight = (f) => (f && typeof f === 'object' ? { ...f, uid: to(f.uid), lead: to(f.lead), ...(Array.isArray(f.rest) ? { rest: f.rest.map((r) => (Array.isArray(r) ? [to(r[0]), ...r.slice(1)] : r)) } : {}), ...(f.boss ? { boss: { ...f.boss, team: arr(f.boss.team).map((m) => ({ ...m, uid: to(m.uid) })) } } : {}), ...(f.match ? { match: { ...f.match, mine: arr(f.match.mine).map(to) } } : {}) } : f);
    A = { ...A, owned: A.owned.map((o) => ({ ...o, uid: to(o.uid) })), activeUid: to(A.activeUid), leadUid: to(A.leadUid), battle: Object.fromEntries(Object.entries(obj(A.battle)).map(([k, f]) => [k, fight(f)])) };
  }
  const isNew = opt.newer !== 'theirs', pick = (a, t) => (isNew ? a : t), over = (a, t) => (isNew ? { ...t, ...a } : { ...a, ...t }), N = pick(A, T);      // 모르는 칸은 나중에 논 쪽을 따른다

  // ---- 포켓몬 한 마리: 두 기기에서 얻은 경험치를 모두 더하고, 모습(진화·변신)은 더 자란 쪽 ----
  const total = (o) => { let n = num(o.xp); for (let l = 1; l < o.lv; l++) n += need(l); return n; };
  function mon(b, a, t) {
    const y = total(a), z = total(t), grown = (o) => root(o.subject, o.speciesId) !== o.speciesId, hi = y !== z ? (y > z ? a : t) : grown(a) !== grown(t) ? (grown(a) ? a : t) : pick(a, t), look = (o) => [o.speciesId, o.form, o.tera], [speciesId, form, tera] = b ? three(look(b), look(a), look(t), () => look(hi)) : look(hi), out = { ...(hi === a ? t : a), ...hi, speciesId, form, tera, shiny: a.shiny || t.shiny };
    const top = Math.max(TOP_LV, num(a.lv), num(t.lv)); let n = b ? Math.max(y, z, y + z - total(b)) : Math.max(y, z), lv = 1; while (lv < top && n >= need(lv)) n -= need(lv++); out.lv = lv; out.xp = lv === TOP_LV ? 0 : n;
    if (a.heart || t.heart) out.heart = Math.min(100, b ? add(b.heart, a.heart, t.heart) : Math.max(num(a.heart), num(t.heart)));
    if (a.care && t.care) out.care = a.care.d === t.care.d ? { d: a.care.d, p: Math.max(num(a.care.p), num(t.care.p)), e: Math.max(num(a.care.e), num(t.care.e)) } : later(a.care, t.care, 'd');
    for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k]; return out;
  }
  function owned() {
    const a = at(A.owned), out = [...tOwn.values()].map((t) => { const m = a.get(t.uid), b = known ? bOwn.get(t.uid) : null; return !m ? t : b ? three(b, m, t, () => mon(b, m, t)) : eq(m, t) ? t : mon(null, m, t); });
    return out.concat([...a.values()].filter((o) => !tOwn.has(o.uid)));
  }

  // ---- 과목 진도 ----
  const skill = (b, a, t) => {
    const x = over(a, t), was = (k) => num(own(b, k)), down = (k) => num(a[k]) < was(k) || num(t[k]) < was(k), grow = (k, max = Infinity) => Math.min(max, !known ? Math.max(num(a[k]), num(t[k])) : down(k) ? num(pick(a, t)[k]) : add(was(k), a[k], t[k])); for (const k of ['attempts', 'correct', 'totalTime']) x[k] = add(was(k), a[k], t[k]);
    x.mastered = known ? three(!!own(b, 'mastered'), !!a.mastered, !!t.mastered, () => true) : !!(a.mastered || t.mastered); x.levelCorrect = grow('levelCorrect', full);      // 줄었으면 도전에 졌거나 어른이 단계를 바꾼 것 → 나중에 논 쪽
    if (a.m == null || t.m == null) { if (x.examPending || (!x.mastered && x.levelCorrect >= full)) x.examPending = !x.mastered && x.levelCorrect >= full; return x; }      // 한쪽이 예전 앱의 기록(엔진이 열 때 능숙도를 채운다)
    // 능숙도(mastery.js): 두 기기에서 오른 만큼을 합친다
    x.m = Math.round(grow('m', 100) * 10) / 10; x.r1 = grow('r1'); x.r3 = grow('r3'); x.top = Math.min(100, Math.max(x.m, known && down('top') ? num(pick(a, t).top) : Math.max(num(a.top), num(t.top))));
    if (a.f || t.f) { const f = each(own(b, 'f'), a.f, t.f, (p, y, z) => [0, 1].map((i) => Math.round(add(p && p[i], y[i], z[i]) * 10) / 10)), late = Object.keys(obj(pick(a, t).f)); x.f = Object.fromEntries([...Object.keys(f).filter((k) => !late.includes(k)), ...late.filter((k) => own(f, k))].slice(-14).map((k) => [k, f[k]])); }      // 오래된 유형부터 버린다
    if (a.rv || t.rv) x.rv = three(own(b, 'rv'), a.rv, t.rv, () => (a.rv && t.rv ? (num(a.rv.due) * 100 + num(a.rv.n) > num(t.rv.due) * 100 + num(t.rv.n) ? a.rv : t.rv) : a.rv || t.rv)); for (const k of ['les', 'last']) if (a[k] || t[k]) x[k] = Math.max(num(a[k]), num(t[k]));
    x.examPending = !x.mastered && ((known ? three(!!own(b, 'examPending'), !!a.examPending, !!t.examPending, () => true) : !!(a.examPending || t.examPending)) || ready(x)); x.levelCorrect = x.mastered ? full : Math.floor(full * bar(x)); return x;
  };
  const study = (b, a, t) => {
    const top = () => Math.max(num(a.current), num(t.current)), cur = known && b ? three(num(b.current), num(a.current), num(t.current), top) : top(), flat = own(a, 'levelCorrect') != null || own(t, 'levelCorrect') != null, on = [a, t].filter((o) => num(o.current) === cur);
    let x = over(a, t); if (!flat) x.skills = each(own(b, 'skills'), a.skills, t.skills, skill);
    else {      // 랜덤 모드는 단계마다가 아니라 지금 단계의 기록 하나뿐이다: 같은 단계에 있으면 합치고, 다르면 그 단계에 있는 쪽을 따른다
      const sum = Object.fromEntries(['attempts', 'correct', 'totalTime'].map((k) => [k, add(own(b, k), a[k], t[k])])); x = on.length === 2 ? skill(b && num(b.current) === cur ? b : { ...sum, attempts: num(own(b, 'attempts')), correct: num(own(b, 'correct')), totalTime: num(own(b, 'totalTime')) }, a, t) : { ...(on[0] || pick(a, t)), ...sum };
    }
    x.current = cur; if (a.seen || t.seen) x.seen = [...arr(pick(t, a).seen), ...arr(pick(a, t).seen)].filter((v, i, l) => l.lastIndexOf(v) === i).slice(-SEEN); return x;
  };
  // 공부방(study.js): 연 배틀과 한 배틀, 날마다 한 공부는 더하고, 도장·수업은 모두 남기고, 오늘의 공부는 같은 차림이면 해낸 것을 합친다. 설정은 칸마다(그날만 바꾼 시간표는 날마다) 바꾼 쪽을 쓴다
  const room = (b, a, t) => {
    if (!a || !t) return a || t; const plan = (o) => [own(o, 'day'), own(o, 'plan'), own(o, 'sig')], did = (o) => arr(o.plan).filter((x) => x.ok).length, id = (x) => [x.k, x.s, x.u, JSON.stringify(x.f)].join('|');
    const last = (x, y, z) => (y > z ? y : z), set = (x, y, z) => { const p = known ? x : FIRST_SET, o = each(p, y, z, (q, u, v) => pick(u, v)); if (y.dates && z.dates) o.dates = each(own(p, 'dates'), y.dates, z.dates, (q, u, v) => pick(u, v)); return o; };      // 언제 갈라졌는지 모르면 처음 값에서 달라진 쪽
    const R = { tickets: (x, y, z) => add(x ?? FIRST_TICKETS, y, z), quiz: (x, y, z) => add(x ?? FIRST_QUIZ, y, z), open: counts, used: counts, rare: (x, y, z) => (y.w !== z.w ? later(y, z, 'w') : !y.id || !z.id ? { w: y.w } : { ...pick(y, z), on: Math.min(num(y.on), num(z.on)), miss: Math.max(num(y.miss), num(z.miss)) }), boss: (x, y, z) => each(known ? x : {}, y, z, (p, q, r) => Math.min(num(q), num(r)) || pick(q, r)), stamps: (x, y, z) => each(known ? x : {}, y, z, yes), min: counts, lessons: (x, y, z) => each(known ? x : {}, y, z, (p, q, r) => ({ ...over(q, r), n: add(own(p, 'n'), q.n, r.n), s: Math.max(num(q.s), num(r.s)) })), place: (x, y, z) => each(known ? x : {}, y, z, (p, q, r) => pick(q, r)), did: (x, y, z) => each(known ? x : {}, y, z, counts), from: last, gift: last, set };
    const x = {}; for (const k of keysOf(t, a)) { const [p, q, r] = [own(b, k), own(a, k), own(t, k)], v = q === undefined || r === undefined ? (known && p !== undefined ? three(p, q, r, () => q ?? r) : q ?? r) : three(known ? p : NaN, q, r, () => (own(R, k) ? R[k](p, q, r) : pick(q, r))); if (v !== undefined) x[k] = v; }
    const [day, list, sig] = three(known ? plan(b) : NaN, plan(a), plan(t), () => { if (a.day !== t.day) return plan(later(a, t, 'day')); const la = arr(a.plan), lt = arr(t.plan); return la.length === lt.length && la.every((y, i) => id(y) === id(lt[i])) ? [a.day, la.map((y, i) => (y.ok || lt[i].ok ? { ...y, ok: 1 } : y)), a.sig] : plan(did(a) === did(t) ? pick(a, t) : did(a) > did(t) ? a : t); });
    if (day !== undefined) x.day = day; else delete x.day; if (list !== undefined) x.plan = list; else delete x.plan; if (sig !== undefined) x.sig = sig; else delete x.sig; return x;
  };

  // ---- 리그·보스·알·미션 ----
  const league = (b, a, t) => {
    const rank = (r) => num(r.round) * 100 + num(r.n), hi = rank(a) === rank(t) ? pick(a, t) : rank(a) > rank(t) ? a : t, lo = hi === a ? t : a, halls = new Map(); for (const h of [...arr(t.hall), ...arr(a.hall)]) if (h && !(halls.has(h.round) && halls.get(h.round).t <= h.t)) halls.set(h.round, h);
    return { ...hi, wins: add(own(b, 'wins'), a.wins, t.wins), used: [...new Set([...arr(hi.used), ...(hi.round === lo.round ? arr(lo.used) : [])])], hall: [...halls.values()].sort((x, y) => x.round - y.round) };
  };
  const egg = (b, a, t) => {
    const was = (e) => !!e && !!b && e.id === b.id && e.need === b.need, e = a || t;      // was: 헤어지기 전부터 품던 알
    if (a && t && a.id === t.id && a.need === t.need) return { ...t, ...a, n: Math.min(a.need, was(a) ? add(b.n, a.n, t.n) : Math.max(num(a.n), num(t.n))) };
    return a && t ? (was(a) ? t : was(t) ? a : pick(a, t)) : !e || was(e) ? null : e;      // 한쪽에서 이미 깨어난 알은 없앤다(두 번 태어나지 않게). 새로 찾은 알은 남긴다
  };
  const mission = (b, a, t) => {
    if (!a || !t || a.day !== t.day) return !a ? t : !t ? a : later(a, t, 'day'); const la = arr(a.list), lt = arr(t.list), done = (m) => arr(m.list).filter((x) => x.ok).length + (m.box ? 9 : 0);
    if (!(la.length === lt.length && la.every((x, i) => x.k === lt[i].k && x.need === lt[i].need && x.t === lt[i].t && x.s === lt[i].s))) return done(a) === done(t) ? pick(a, t) : done(a) > done(t) ? a : t;      // 두 기기가 따로 받은 미션이면 더 많이 이룬 쪽
    const lb = b && b.day === a.day ? arr(b.list) : []; return { ...t, ...a, ...(a.box || t.box ? { box: 1 } : {}), list: la.map((x, i) => { const y = lt[i]; return x.ok || y.ok ? { ...y, ...x, n: x.need, ok: 1 } : { ...y, ...x, n: Math.min(x.need - 1, x.k === 'combo' ? Math.max(num(x.n), num(y.n)) : add(own(lb[i], 'n'), x.n, y.n)) }; }) };
  };
  // 며칠째: 두 기기에서 논 날이 이어지면 이어서 센다
  function days() {
    const p = (o) => [own(o, 'lastPlayDay') || null, num(own(o, 'streak'))]; if (known) { const v = three(p(B), p(A), p(T), () => null); if (v) return v; }
    const hi = later(A, T, 'lastPlayDay'), lo = hi === A ? T : A, h = dayNo(hi.lastPlayDay), l = dayNo(lo.lastPlayDay), from = h - num(hi.streak) + 1; if (!Number.isFinite(l)) return p(hi);
    return [hi.lastPlayDay, Math.max(num(hi.streak), l >= from - 1 ? h - Math.min(from, l - num(lo.streak) + 1) + 1 : 0)];
  }
  // 문제별 기록과 틀린 문제
  function log() { const seen = new Set(), out = []; for (const e of [...arr(T.log), ...arr(A.log)]) { if (!e) continue; const k = `${e.t}|${e.skillId}|${e.ms}`; if (!seen.has(k)) { seen.add(k); out.push(e); } } return out.sort((x, y) => x.t - y.t).slice(-LOG); }
  function review() { const by = (l) => Object.fromEntries(arr(l).filter(Boolean).map((r) => [r.key, r])); return Object.values(each(known ? by(B.review) : {}, by(A.review), by(T.review), (b, a, t) => pick(a, t))).slice(-REVIEW); }

  // ---- 칸마다 ----
  const most = (b, a, t) => Math.max(num(a), num(t)), same = (v) => (k) => v(own(B, k), own(A, k), own(T, k)), map = (both) => same((b, a, t) => (a === undefined && t === undefined ? undefined : each(known ? b : {}, a, t, both)));
  const RULES = {
    log, review, owned, uidSeq: same(most), subjects: map(study), league: map(league), battle: map((b, a, t) => pick(a, t)), mission: same(mission), egg: same(egg), study: same(room),
    boss: same((b, a, t) => (a && t ? { ...over(a, t), n: add(own(b, 'n'), a.n, t.n), wins: counts(own(b, 'wins'), obj(a.wins), obj(t.wins)) } : a || t)),
    achievements: map((b, a, t) => Math.min(a, t)), items: same((b, a, t) => (known && b === undefined && a && t ? each({}, a, t, most) : counts(b, a, t))),      // base에 가방이 아직 없었으면 두 기기가 시작 선물을 따로 받은 것이다
    pq: same((b, a, t) => (a && t ? { ...over(a, t), n: counts(own(b, 'n'), obj(a.n), obj(t.n)), r: counts(own(b, 'r'), obj(a.r), obj(t.r)) } : a || t)),      // 포켓몬 퀴즈: 나온 횟수와 맞힌 횟수는 더하고, 실력은 나중에 논 쪽
    achSeen: same(most), bagSeen: same((b, a, t) => (a === undefined && t === undefined ? undefined : most(b, a, t))), careDay: same((b, a, t) => (String(a || '') > String(t || '') ? a : t)),
  };
  for (const k of ['dexSeen', 'dexShiny', 'graduated', 'lessonsSeen']) RULES[k] = map(yes);
  for (const k of ['dexCaught', 'stickers', 'itemsFound', 'hatched']) RULES[k] = same(counts);
  for (const k of ['totalCorrect', 'totalWrong', 'pets', 'missionWins', 'missionDays', 'powerTry', 'powerWins', 'bossTry']) RULES[k] = same((b, a, t) => (a === undefined && t === undefined ? undefined : add(b, a, t)));

  const out = {}; for (const k of keysOf(T, A)) { const both = () => (own(RULES, k) ? RULES[k](k) : own(N, k) ?? own(pick(T, A), k)), v = known ? three(own(B, k), own(A, k), own(T, k), both) : both(); if (v !== undefined) out[k] = v; }
  if ('lastPlayDay' in out || 'streak' in out) [out.lastPlayDay, out.streak] = days();
  // 지금 함께 다니는 포켓몬은 둘이 한 덩어리다(교체한 포켓몬과 돌아올 포켓몬)
  const who = (o) => [own(o, 'activeUid') ?? null, own(o, 'leadUid') ?? null], live = (u) => arr(out.owned).some((o) => o.uid === u); [out.activeUid, out.leadUid] = three(known ? who(B) : null, who(A), who(T), () => who(N));
  if (!live(out.leadUid)) out.leadUid = null; if (!live(out.activeUid)) out.activeUid = out.leadUid ?? (arr(out.owned)[0] ? out.owned[0].uid : null);
  return { data: out, moved };
}
