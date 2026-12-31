// AI 선생님(NAS에 로그인했을 때만): 약한 유형의 새 문제를 만들고, 다르게 설명하고, 하루에 한 번 오늘의 도움말을 고른다. 부탁은 NAS의 server.js를 거쳐 Claude에게 간다.
//  - 무엇을 잘하고 못하는지는 이 기기가 판단한다(mastery.js·advice.js). NAS가 없어도 공부방은 그대로 돌아간다.
//  - 학습 기록의 요약만 보내고, 아이의 이름은 보내지 않는다.
import * as M from './mastery.js';
import * as P from './plan.js';
import { advice, look, tipKey, tipText, wordy } from './advice.js';
import { SUBJECT_LABEL, dayKey, studyBrief } from './analytics.js';
import * as storage from './storage.js';
import { bare } from './viz.js';

const EARLY = new Set(['예비초', '첫걸음']);      // 글을 배우는 중인 단원은 글로만 된 문제를 만들지 않는다
const sorry = (x) => ({ error: x === 429 ? 'AI 선생님이 오늘은 일을 많이 했어요. 내일 다시 만나요!' : x === 404 ? 'NAS의 server.js를 새 것으로 바꾸면 쓸 수 있어요.' : x === 401 ? 'NAS 로그인이 풀렸어요. 부모님께 알려 주세요.' : 'AI 선생님과 연결하지 못했어요. 조금 뒤에 다시 해 주세요.' });
const answer = (p) => p.then((r) => r || { error: '답을 받지 못했어요.' }, sorry);
export const ready = () => storage.syncOn() && storage.caps().ai >= 2;

// ---- 약한 유형의 새 문제 ---------------------------------------------------------
// 글만으로 물을 수 있는 단원에서만
export const can = (l) => ready() && !EARLY.has(l.grade) && look(l).part >= 0.6;
const flat = (t) => bare(String(t).replace(/\{([^{}]+)\}/g, '$1')), closed = (w) => { const c = w.charCodeAt(w.length - 1) - 44032; return c >= 0 && c % 28 > 0; };      // {3/4} → 3/4 · 받침으로 끝나는 이름인지
// 아이 이름은 문제에 없는 흔한 이름으로 바꾼다(조사가 어긋나지 않게 받침이 있는 이름끼리, 없는 이름끼리)
const mask = (name, texts) => { const all = texts.join(' '); if (!name || name.length < 2 || !all.includes(name)) return { on: (t) => t, off: (t) => t }; const to = (closed(name) ? ['민준', '서윤', '도현'] : ['서아', '하루', '윤우']).find((x) => x !== name && !all.includes(x)) || '친구', swap = (a, b) => (t) => (t == null ? t : String(t).split(a).join(b)); return { on: swap(name, to), off: swap(to, name) }; };
const tall = (t) => String(t).replace(/(^|[^\d/.])(?:(\d+) )?(\d+)\/(\d+)(?![\d/.])/g, (_, b, w, n, d) => `${b}${w ? `{${w} ${n}/${d}}` : `{${n}/${d}}`}`);      // 3/4 → {3/4}(위아래로 쌓은 분수). 뒤돌아보는 정규식은 옛 사파리에서 앱이 통째로 멈추므로 쓰지 않는다
export function order(state, e, s, i, name, n = 8) {
  const l = e.levels[i], { kinds, words } = look(l), st = e.st(i), f = st.f || {}, rate = (k) => { const x = f[k]; return x && x[0] + x[1] >= 1 ? x[0] / (x[0] + x[1]) : null; }, bad = M.weak(st, 2).map((x) => x[0]).filter((k) => kinds.includes(k)), can = [...new Set(words.map((q) => q.kl))], list = [...bad.filter((k) => can.includes(k)), ...can.filter((k) => !bad.includes(k)).sort((a, b) => (rate(a) ?? 0.8) - (rate(b) ?? 0.8))].slice(0, 10), some = [];
  for (const k of list) for (const q of words.filter((x) => x.kl === k).slice(0, 2)) if (some.length < 8) some.push(q); const one = (q) => ({ q: flat(q.text), c: (q.choices || []).map(flat), a: flat(q.answer) });      // 예시는 아이 이름 없이 만든 문제다
  return { subject: s, unit: l.label, grade: l.grade, n, kinds: list.map((k) => ({ k, r: rate(k) })), samples: some.map(one), missed: (state.review || []).filter((q) => q.subject === s && q.skillId === l.id && wordy(q)).slice(-6).map((q) => { const x = { ...one(q), w: q.w != null ? flat(q.w) : null }, { on } = mask(name, [x.q, ...x.c, x.a, x.w || '']); return { q: on(x.q), c: x.c.map(on), a: on(x.a), w: on(x.w) }; }) };
}
export async function practice(state, e, s, i, name) {
  const l = e.levels[i], r = await answer(storage.aiPractice(order(state, e, s, i, name))); if (r.error || !Array.isArray(r.list)) return { error: r.error || '답을 받지 못했어요.' }; const t = s === 'math' ? tall : (x) => String(x);
  return { list: r.list.map((q) => ({ text: t(q.text), choices: q.choices.map(t), answer: t(q.answer), h: q.hint, x: t(q.why), kl: q.kind, lv: 2, skillId: l.id, skillIdx: i, form: 'ai', shape: q.text, ai: 1 })).filter((q) => q.choices.includes(q.answer) && new Set(q.choices).size === q.choices.length) };
}

// ---- 다시 설명 -----------------------------------------------------------------
// way: 'easy' 더 쉽게 | 'other' 다른 방법으로. given: 아이가 이미 읽은 설명
export async function explain(q, { s, unit, picked, given, way = 'easy', name = '', hint = false } = {}) {
  const all = [q.text, ...(q.choices || []), q.answer, picked == null ? '' : picked, given || ''].map(flat), { on, off } = mask(name, all), t = (x) => on(flat(x));
  const r = await answer(storage.aiExplain({ subject: q.subjectTag || q.subject || s, unit, question: t(q.text), choices: q.choices && q.choices.map(t), correctAnswer: t(q.answer), ...(picked != null ? { studentAnswer: t(picked) } : {}), ...(hint ? { hint: true } : { way }), given: given ? t(given).slice(0, 700) : undefined })); return r.explain ? { text: off(r.explain) } : { error: r.error || '답을 받지 못했어요.' };
}

// ---- 오늘의 도움말 ---------------------------------------------------------------
// 이레 동안 스무 문제 넘게 풀었으면 하루에 한 번, 할 수 있는 공부 가운데 무엇이 좋을지 묻는다 → 새로 받았으면 true
let asking = false, failed = '';
export async function coach(state, engine) {
  const r = P.room(state), key = dayKey(); if (!ready() || r.set.ai === 0 || asking || failed === key || (r.coach && r.coach.d === key)) return false; if ((state.log || []).filter((x) => x.t > Date.now() - 7 * 864e5).length < 20) return false;
  const tips = advice(state, engine).slice(0, 10), nm = (t) => SUBJECT_LABEL[t.s] || '', text = (t) => tipText(t, nm(t), t.s ? engine(t.s) : null).t, more = P.subjectsOf(state).slice(0, 3).filter((s) => (state.subjects || {})[s]).map((s) => ({ k: 'go', s, id: engine(s).here.id })), all = [...tips, ...more]; if (!all.length) return false; asking = true;
  try {
    const x = await answer(storage.aiCoach({ data: studyBrief(state), options: all.map((t) => ({ t: t.k === 'go' ? `${nm(t)} 지금 단원 ‘${engine(t.s).here.label}’ 계속하기` : text(t) })) })); if (x.error || !x.kid) { failed = key; return false; }
    r.coach = { d: key, kid: x.kid, parent: x.parent || '', next: (x.next || []).filter((y) => all[y.i]).map((y) => { const { w, ...t } = all[y.i]; return { ...t, why: y.why }; }) }; storage.save(state); return true;
  } finally { asking = false; }
}
// 오늘 보여 줄 도움말: AI가 고른 것이 있으면 그것부터, 없으면 이 기기가 고른 것. 오늘 이미 한 것과 오늘의 공부에 든 것은 뺀다
export function tips(state, engine, n = 1) {
  const r = P.room(state), key = dayKey(), c = r.coach && r.coach.d === key ? r.coach : null, done = r.tips && r.tips.d === key ? r.tips.k || [] : [], inPlan = (t) => (r.plan || []).some((p) => (p.k === 'fix' && tipKey({ ...p.f, s: p.s }) === tipKey(t)) || (['review', 'wrong'].includes(p.k) && t.k === p.k)), mine = advice(state, engine).filter((t) => t.w >= 50), keys = new Set(mine.map(tipKey));
  const picked = c ? c.next.filter((t) => keys.has(tipKey(t))) : [], out = [...picked, ...mine.filter((t) => !picked.some((x) => tipKey(x) === tipKey(t)))].filter((t) => !done.includes(tipKey(t)) && !inPlan(t)); return { list: out.slice(0, n), kid: c && c.kid, parent: c && c.parent };
}
export function did(state, t) { const r = P.room(state), key = dayKey(); if (!r.tips || r.tips.d !== key) r.tips = { d: key, k: [] }; if (!r.tips.k.includes(tipKey(t))) r.tips.k.push(tipKey(t)); }
