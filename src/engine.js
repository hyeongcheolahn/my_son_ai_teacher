// 과목 하나의 학습 엔진: 어떤 단계의 어떤 어려움을 낼지 고르고, 결과를 능숙도(mastery.js)에 적고, 단계를 넘긴다. 배틀과 공부방이 함께 쓴다.
//   state = { current: 지금 단계, skills: { 단계: 기록 }, seen: 요즘 나온 문제 }
import { COURSE, BASE, unitForm } from './course.js';
import { unitQuestion } from './unitkit.js';
import { shuffle } from './mathq.js';
import * as M from './mastery.js';

// 같은 문제인지 구별하는 이름표. 시계·그림 문제는 지문이 모두 같으므로 시각과 그림까지 넣는다.
export const qKey = (q) => String(q.text) + (q.clock ? '|' + JSON.stringify(q.clock) : '') + (q.v ? '|' + JSON.stringify(q.v) : '');
// 문장에서 수·낱말만 지우고 남긴 '문장 틀'. 같은 틀이 이어지지 않게 고르는 데 쓴다.
const formOf = (q) => q.form || String(q.text).replace(/[‘'"“「][^’'"”」]*[’'"”」]|[A-Za-z]+|[\u4e00-\u9fff]+|\d+/g, '#');
// 문제 이름표(짧게). 상황이 같으면 수가 달라도 같은 이름표가 된다.
const tagOf = (q) => { let h = 7; for (const c of q.shape || qKey(q)) h = (h * 31 + c.codePointAt(0)) >>> 0; return h.toString(36); };
const REMEMBER = 60;
// 한동안 안 나온 문제를 고른다: 후보를 여러 개 만들어 보고, 최근 60문제에 없던 것(없으면 가장 오래된 것)을,
// 그중에서도 묻는 방식이 방금과 다르고 같은 글자·낱말(key)을 바로 또 묻지 않는 것을 낸다. 최근 목록은 과목 기록에 함께 저장해 앱을 다시 켜도 이어진다.
export function freshQuestion(engine, make, none = false) {
  const seen = engine.state.seen || (engine.state.seen = []), forms = engine._forms || (engine._forms = []), keys = engine._keys || (engine._keys = []); let best = null, top = -Infinity;
  for (let i = 0; i < 24 && top < 1000; i++) {
    const q = make(); if (!q) continue; const at = seen.lastIndexOf(tagOf(q)), f = forms.lastIndexOf(formOf(q)), score = (at < 0 ? 1000 : (seen.length - at) * 8) - (f < 0 ? 0 : 400 - 100 * (forms.length - 1 - f)) - (q.key && keys.includes(q.key) ? 250 : 0);
    if (score > top) { best = q; top = score; }
  }
  if (!best) { if (none) return null; throw new Error('문제를 만들지 못했어요'); }
  seen.push(tagOf(best)); if (seen.length > REMEMBER) seen.splice(0, seen.length - REMEMBER); forms.push(formOf(best)); if (forms.length > 3) forms.shift(); keys.push(best.key || ''); if (keys.length > 2) keys.shift(); return best;
}
// 시험지: 같은 문제·같은 상황이 두 번 들어가지 않게 n문제를 모은다(make가 null이면 다시 뽑는다).
export function examPaper(n, make) {
  const out = [], seen = new Set(); for (let i = 0; out.length < n && i < n * 30; i++) { const q = make(out.length); if (!q || (seen.has(q.shape || qKey(q)) && i < n * 20)) continue; seen.add(q.shape || qKey(q)); out.push(q); } return out;
}
const mixed = (q, r) => (q.keep || !q.choices ? q : { ...q, choices: shuffle([...q.choices], r) });

// ---- 두 엔진이 함께 쓰는 것 ----
class Engine {
  constructor(state, rng, name) { this.rng = rng; this.name = !name ? '친구' : name.length > 1 ? name : '민준'; this.state = state; this._repeat = null; this._twins = []; }
  // star: 상대의 세기 1~4. 셀수록 어려운 문제
  nextQuestion(star = 2) {
    if (this._repeat) { const q = this._repeat; this._repeat = null; return mixed(q, this.rng); }      // 방금 틀린 문제를 한 번 더
    for (const t of this._twins) t.in--; const w = this._twins.findIndex((t) => t.in <= 0); if (w >= 0) { const q = this.twin(this._twins.splice(w, 1)[0].q); if (q) return q; }
    return freshQuestion(this, () => this.make(star));
  }
  // 틀린 문제를 기억한다: 바로 한 번 더, 그리고 세 문제 뒤에 쌍둥이 문제
  markWrong(q) { if (!q) return; if (!q.again && !q.twin && !q.ai && q.form !== 'trace' && !this._twins.some((t) => t.q.form === q.form)) this._twins.push({ q, in: 3 }); this._repeat = { ...q, again: true }; }
  // 쌍둥이 문제: 묻는 방법은 같고 수나 내용이 다른 문제
  twin(q) {
    const l = this.levelFor(q); if (!l || q.ai) return null; const f = unitForm(l, q);
    for (let k = 0; k < (f ? 12 : 60); k++) { const z = f ? l.make(this.rng, this.name, 3, 1, { only: [f] }) : l.make(this.rng, this.name, Math.max(q.lv || 1, 1), 1, { noTrace: true }); if (z && z.form === q.form && qKey(z) !== qKey(q)) return { ...this.tag(z, l), twin: true }; } return null;
  }
  // [어려움의 위, 아래]: 아이의 능숙도와 상대의 세기로 정한다
  range(st, star) { const t = M.tier(st), top = Math.min(3, t + (star >= 3 ? 1 : 0)), hi = star === 1 ? Math.min(2, top) : top; return [hi, star >= 4 ? Math.min(3, Math.max(2, top)) : star === 3 ? hi : this.rng() < 0.6 ? hi : 1]; }
  // 약한 유형이 있으면 셋에 한 번은 그 유형으로
  lean(q, st, again) { const bad = M.weak(st).map((x) => x[0]); if (bad.length && this.rng() < 0.35) for (let k = 0; k < 24 && !(q && bad.includes(q.kl)); k++) { const z = again(); if (z && bad.includes(z.kl)) return z; } return q; }
}

export class CourseEngine extends Engine {
  constructor(subject, state, rng = Math.random, name = '친구') {
    super(state || { current: 0, skills: {} }, rng, name); this.subject = subject; this.levels = COURSE[subject]; if (!this.state.skills) this.state.skills = {}; if (!(this.state.current >= 0)) this.state.current = 0;
    this.levels.forEach((l, i) => { const st = this.state.skills[l.id]; if (st) { if (st.attempts || st.mastered || st.levelCorrect || st.les || st.m) M.upgrade(st, i); else delete this.state.skills[l.id]; } }); this.state.current = Math.min(this.state.current, this.levels.length - 1); this._skip();
  }
  // 이미 통과한 단계에 서 있으면 다음 단계로(예전의 마지막 단계를 끝낸 아이는 새 단원으로 이어진다)
  _skip() { while (this.state.current < this.levels.length - 1 && this.st(this.state.current).mastered) this.state.current++; }
  // 단계의 기록. 아직 풀지 않은 단계는 빈 기록을 보여 줄 뿐 저장하지 않는다(own이 만든다)
  st(i = this.state.current) { return this.state.skills[this.levels[i].id] || M.upgrade(M.blank()); }
  own(i = this.state.current) { const id = this.levels[i].id; return this.state.skills[id] || (this.state.skills[id] = M.upgrade(M.blank())); }
  get here() { return this.levels[this.state.current]; }
  currentSkill() { return { id: this.here.id, label: this.here.label }; }
  skillsCount() { return this.levels.length; }
  baseCount() { return BASE[this.subject]; }
  known(i) { return i < this.state.current || !!this.st(i).mastered; }
  levelFor(q) { const l = this.levels[q.skillIdx]; return l && l.id === q.skillId ? l : this.levels.find((x) => x.id === q.skillId) || null; }
  tag(q) { return q; }

  // ---- 문제 내기 ----
  // 배운 단계에서만 낸다
  make(star = 2) { return this.from(this.pickLevel(star), star); }
  from(i, star = 2, o = {}) { const st = this.st(i), [hi, low] = this.range(st, star), l = this.levels[i]; return this.lean(l.make(this.rng, this.name, hi, low, { think: star >= 4, ...o }), st, () => l.make(this.rng, this.name, hi, 1, o)); }
  // 어느 단계에서 낼지: 지금 단계가 절반쯤, 나머지는 앞에서 배운 단계(되짚을 때가 된 것과 약한 것부터). 아직 배우지 않은 새 단계는 드물게
  pickLevel(star = 2) {
    const cur = this.state.current, st = this.st(cur); if (!cur) return 0; const p = !st.les && st.attempts < 6 ? (this.levels[cur].base ? 0.35 : 0.12) : star >= 3 && M.tier(st) < 2 ? 0.2 : 0.5; if (this.rng() < p) return cur;
    const w = this.levels.slice(0, cur).map((l, i) => { const s = this.st(i); return (M.due(s) ? 6 : s.m < 70 && s.attempts ? 3 : 1) * (i >= cur - 4 ? 2 : 1); }); let k = this.rng() * w.reduce((a, b) => a + b, 0); const i = w.findIndex((x) => (k -= x) < 0); return i < 0 ? cur - 1 : i;
  }
  // 포켓몬 리그: lo~hi 단계의 생각하는 문제만. 틀린 문제는 여기서도 다시 나온다 / 센 기술 도전: 지금 단계의 가장 어려운 문제
  leagueQuestion(lo, hi) { if (this._repeat) return this.nextQuestion(); return freshQuestion(this, () => this.levels[lo + Math.floor(this.rng() * (hi - lo + 1))].make(this.rng, this.name, 3, this.rng() < 0.6 ? 3 : 2, { think: true, noTrace: true })); }
  hardQuestion(top = this.state.current) { const st = this.st(top); if (top > 0 && !st.les && st.attempts < 6) top--; return freshQuestion(this, () => this.levels[top > 0 && this.rng() < 0.3 ? top - 1 : top].make(this.rng, this.name, 3, 3, { think: true, noTrace: true, noShape: true })); }

  // 우두머리 도전: 그 단계의 문제만, 어려운 쪽으로
  gateQuestion(i) { if (this._repeat) return this.nextQuestion(); return freshQuestion(this, () => this.levels[i].make(this.rng, this.name, 3, this.rng() < 0.6 ? 2 : 1, { noTrace: true, noShape: true })); }

  // ---- 공부방 ----
  // 연습 한 번: 쉬운 것부터 차츰 어렵게. 약한 유형 두 개, 손으로 해 보기 두 개까지 → [{ q } | { act: 몇 번째 활동 }]
  practice(i, n = 8) {
    const st = this.st(i), t = M.tier(st), l = this.levels[i], a = shuffle([...l.acts.keys()], this.rng), at = !a.length ? [] : a.length > 1 && n >= 7 ? [1, 5] : [2], bad = M.weak(st).map((x) => x[0]), out = [], path = [t - 1, t - 1, t, t, t, t, t, t + 1].map((x) => Math.max(1, Math.min(3, x)));
    for (let k = 0; k < n; k++) {
      if (at.includes(k)) { out.push({ act: a[at.indexOf(k)] }); continue; } const h = path[Math.min(k, path.length - 1)], want = bad.length && (k === 3 || k === 6) ? bad[k === 3 ? 0 : bad.length - 1] : null;
      out.push({ q: freshQuestion(this, () => { if (want) for (let j = 0; j < 30; j++) { const q = l.make(this.rng, this.name, 3, 1); if (q && q.kl === want) return q; } return l.make(this.rng, this.name, h, h, { noShape: k < 5 }); }) });      // 예전 수학 단계의 모양·시계 문제는 뒤쪽에만
    } return out;
  }
  // 약한 유형만 모아서: 쉬운 것부터 차츰 어렵게
  drill(i, kind, n = 6) {
    const l = this.levels[i], t = M.tier(this.st(i)), had = new Set(), id = (q) => qKey(q) + JSON.stringify([q.pic, q.answer]), only = l.unit ? Object.keys(l.unit.forms).filter((k) => l.unit.forms[k][2] === kind) : [], one = (hi, times, any) => { for (let j = 0; j < times; j++) { const q = l.make(this.rng, this.name, hi, 1, { noTrace: true, ...(only.length && !any ? { only } : {}) }); if (q && (any || q.kl === kind) && !had.has(id(q))) return q; } return null; };
    return Array.from({ length: n }, (_, k) => { const hi = Math.min(3, Math.max(1, k < 2 ? t - 1 : k < 4 ? t : t + 1)), q = freshQuestion(this, () => one(hi, 12) || one(3, only.length ? 40 : 160), true) || one(3, 40, true) || l.make(this.rng, this.name, 3, 1, { noTrace: true }); had.add(id(q)); return { q }; });      // 그 유형의 문제가 몇 개 없으면 같은 단원의 다른 유형으로 채운다
  }
  // 되짚기: 되짚을 때가 된 단계들에서 골고루
  review(list, n = 5) { return Array.from({ length: n }, (_, k) => ({ q: freshQuestion(this, () => this.levels[list[k % list.length]].make(this.rng, this.name, 3, k % 3 ? 2 : 1, { noTrace: true })) })); }
  // 시험지(건너뛰기·진단): 따라 쓰기는 빼고
  test(i, n, hi = 3, low = 2) { return examPaper(n, (k) => { const q = this.levels[i].make(this.rng, this.name, hi, k % 2 ? low : hi, { noTrace: true, noShape: true }); return q && q.choices ? q : null; }); }
  // 되짚을 때가 된 단계 번호들(오래 기다린 것부터)
  dues(today = M.dayNo()) { return this.levels.map((l) => l.i).filter((i) => M.due(this.st(i), today)).sort((a, b) => this.st(a).rv.due - this.st(b).rv.due); }

  // ---- 결과 적기 ----
  // 지금 단계의 능숙도가 다 차면 { exam: true } → 우두머리 도전. 이미 지나온 단계(건너뛴 것)가 다 차면 바로 통과로 적는다
  record(skillId, correct, ms = 0, q = null) {
    const l = this.levelFor({ skillIdx: q ? q.skillIdx : -1, skillId }); if (!l) return null; const st = this.own(l.i), e = M.learn(st, { ok: correct, lv: (q && q.lv) || 1, again: !!(q && q.again), kind: q && q.kl, ms }); if (!e.ready) return null;
    if (l.i === this.state.current) return { exam: true }; if (l.i < this.state.current) M.pass(st); return null;
  }
  examWaiting(i = this.state.current) { return !!this.st(i).examPending; }
  gates() { return this.levels.map((l) => l.i).filter((i) => this.examWaiting(i)); }      // 우두머리가 기다리는 단계들(앞서 배운 단계도)
  // 진단: idx 앞의 단계는 이미 아는 것으로 적고(며칠 안에 되짚어 확인한다) 거기서 시작한다
  jump(idx) { for (let i = 0; i < idx; i++) { const st = this.own(i); if (st.mastered) continue; M.pass(st); st.m = st.top = 78; st.rv = { n: 0, due: M.dayNo() + 1 + (i % 5) }; } if (idx > this.state.current) this.state.current = Math.min(idx, this.levels.length - 1); this._skip(); this._twins = []; }
  passExam(i = this.state.current) { const from = this.levels[i], was = this.state.current; M.pass(this.own(i)); this._skip(); if (this.state.current === was) return null; this._twins = []; return { fromLabel: from.label, toLabel: this.here.label }; }
  failExam(i = this.state.current) { M.fail(this.own(i)); }
  // 우두머리에게 졌을 때 다시 볼 유형
  weakest(i = this.state.current) { const w = M.weak(this.st(i), 1); return w.length ? w[0][0] : null; }

  progress() { return M.bar(this.st()); }
  graduationReady() { return this.known(this.baseCount() - 1); }
  report() {
    return this.levels.map((l, i) => { const st = this.st(i), cur = i === this.state.current; return {
      id: l.id, key: l.key, label: l.label, grade: l.grade, base: l.base, attempts: st.attempts, accuracy: st.attempts ? st.correct / st.attempts : 0, avgTime: st.attempts ? st.totalTime / st.attempts / 1000 : 0, mastered: !!st.mastered || i < this.state.current, passed: !!st.mastered, current: cur, locked: i > this.state.current && !st.mastered,
      m: Math.round(st.m), grow: M.grow(st), bar: M.bar(st), due: M.due(st), weak: M.weak(st), les: !!st.les,
    }; });
  }
}

// 랜덤 모드: 여섯 과목을 섞어서 고른 단계(Lv)까지에서 낸다. 능숙도가 차면 Lv가 한 칸 오른다
const ALL = Object.keys(COURSE), TOP = Math.max(...ALL.map((s) => BASE[s]));
export class RandomEngine extends Engine {
  constructor(state, rng = Math.random, name = '친구') { super(state || {}, rng, name); const st = this.state; if (!(st.current >= 0)) st.current = 0; st.current = Math.min(st.current, TOP - 1); for (const [k, v] of Object.entries(M.blank())) if (st[k] == null) st[k] = v; M.upgrade(st); this.maxLevel = TOP - 1; }
  currentSkill() { return { id: 'rnd', label: `랜덤 Lv.${this.state.current + 1}` }; }
  skillsCount() { return TOP; }
  baseCount() { return TOP; }
  levelFor(q) { return (COURSE[q.subjectTag] || [])[q.skillIdx] || null; }
  tag(q, l) { return { ...q, skillId: 'rnd', subjectTag: l.key.split(':')[0] }; }
  // 고른 단계(다섯에 한 번은 지나온 단계). 과목마다 단계 수가 달라 그 과목의 기본 단계 끝에서 멈춘다
  level(top) { const s = ALL[Math.floor(this.rng() * ALL.length)], n = Math.min(this.state.current, BASE[s] - 1); return COURSE[s][!top && n > 0 && this.rng() < 0.2 ? Math.floor(this.rng() * n) : n]; }
  make(star = 2, o = {}) { const [hi, low] = this.range(this.state, star), one = (a, b) => { const l = this.level(star >= 4); return this.tag(l.make(this.rng, this.name, a, b, { think: star >= 4, ...o }), l); }; return this.lean(one(hi, low), this.state, () => one(hi, 1)); }
  hardQuestion() { return freshQuestion(this, () => { const l = this.level(true); return this.tag(l.make(this.rng, this.name, 3, 3, { think: true, noTrace: true, noShape: true }), l); }); }
  record(skillId, correct, ms = 0, q = null) { const e = M.learn(this.state, { ok: correct, lv: (q && q.lv) || 1, again: !!(q && q.again), kind: q && q.kl, ms }); return e.ready ? { exam: true } : null; }
  examWaiting() { return !!this.state.examPending; }
  gates() { return this.state.examPending ? [this.state.current] : []; }
  gateQuestion() { return this.nextQuestion(3); }
  passExam() {
    const st = this.state, from = this.currentSkill().label; if (st.current >= this.maxLevel) { M.pass(st); return null; }
    st.current++; Object.assign(st, { examPending: false, levelCorrect: 0, m: 0, top: 0, r1: 0, r3: 0, recent: [] }); return { fromLabel: from, toLabel: this.currentSkill().label };
  }
  failExam() { M.fail(this.state); }
  weakest() { const w = M.weak(this.state, 1); return w.length ? w[0][0] : null; }
  progress() { return M.bar(this.state); }
  graduationReady() { return false; }      // 랜덤 모드는 끝없이 연습
  report() { const st = this.state; return Array.from({ length: TOP }, (_, i) => { const cur = i === st.current; return { id: 'rnd', label: `랜덤 Lv.${i + 1}`, grade: '', base: true, attempts: cur ? st.attempts : 0, accuracy: cur && st.attempts ? st.correct / st.attempts : 0, avgTime: cur && st.attempts ? st.totalTime / st.attempts / 1000 : 0, mastered: i < st.current, passed: i < st.current, current: cur, locked: i > st.current, m: cur ? Math.round(st.m) : 0, grow: cur ? M.grow(st) : 0, bar: cur ? M.bar(st) : 0, due: false, weak: cur ? M.weak(st) : [], les: true }; }); }
}

// 과목에 맞는 학습 엔진. 모르는 과목이면 null
export function makeEngine(subject, state, name, rng = Math.random) { return subject === 'random' ? new RandomEngine(state, rng, name) : COURSE[subject] ? new CourseEngine(subject, state, rng, name) : null; }
