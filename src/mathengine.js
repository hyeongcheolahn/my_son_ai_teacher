// 적응형 난이도 엔진.
// 미취학(한 자리 덧셈)부터 시작해, 한 단계에서 정답을 충분히 많이 맞히면 다음 단계로 진급한다.
// (예전: 정답률 기반으로 너무 빨리 진급 → 지금: 정답 개수 기반으로 천천히, 틀리면 진도 정지)
import { SHAPE_STAGES, shapeQuestion } from './shapes.js';
import { SKILLS, mathQuestion, storyQuestion, shuffle } from './mathq.js';
import { askQuestion } from './askq.js';

export { SKILLS, mathQuestion, storyQuestion, askQuestion };
export const MATH_LEVELS = SKILLS.length;

// 한 단계를 통과(진급)하는 데 필요한 "정답" 개수. (예전보다 약 3배 — 천천히 충분히 연습)
export const NEED_PER_LEVEL = 18;

const WINDOW = 12; // 최근 결과 추적(부모 보기용 정답률)

// 같은 문제인지 구별하는 이름표. 시계 문제는 지문이 모두 같으므로 시각까지 넣는다.
export const qKey = (q) => String(q.text) + (q.clock ? '|' + JSON.stringify(q.clock) : '');
// 문장에서 수·낱말만 지우고 남긴 '문장 틀'. 같은 틀이 이어지지 않게 고르는 데 쓴다.
const formOf = (q) => q.form || String(q.text).replace(/[‘'"“「][^’'"”」]*[’'"”」]|[A-Za-z]+|[\u4e00-\u9fff]+|\d+/g, '#');
// 문제 이름표(짧게). 상황이 같으면 수가 달라도 같은 이름표가 된다.
const tagOf = (q) => { let h = 7; for (const c of q.shape || qKey(q)) h = (h * 31 + c.codePointAt(0)) >>> 0; return h.toString(36); };
const REMEMBER = 60;
// 한동안 안 나온 문제를 고른다: 후보를 여러 개 만들어 보고, 최근 60문제에 없던 것(없으면 가장 오래된 것)을,
// 그중에서도 묻는 방식이 방금과 다르고 같은 글자·낱말(key)을 바로 또 묻지 않는 것을 낸다.
// 최근 목록은 과목 기록에 함께 저장해 앱을 다시 켜도 이어진다.
export function freshQuestion(engine, make) {
  const seen = engine.state.seen || (engine.state.seen = []), forms = engine._forms || (engine._forms = []), keys = engine._keys || (engine._keys = []);
  let best = null, top = -Infinity;
  for (let i = 0; i < 24 && top < 1000; i++) {
    const q = make(), at = seen.lastIndexOf(tagOf(q)), f = forms.lastIndexOf(formOf(q));
    const score = (at < 0 ? 1000 : (seen.length - at) * 8) - (f < 0 ? 0 : 400 - 100 * (forms.length - 1 - f)) - (q.key && keys.includes(q.key) ? 250 : 0);
    if (score > top) { best = q; top = score; }
  }
  seen.push(tagOf(best)); if (seen.length > REMEMBER) seen.splice(0, seen.length - REMEMBER);
  forms.push(formOf(best)); if (forms.length > 3) forms.shift();
  keys.push(best.key || ''); if (keys.length > 2) keys.shift();
  return best;
}
// 숙련도 1~3: 새 단계에서는 쉬운 모양부터 내고, 맞힌 문제가 쌓이면 생각하는 문제를 섞는다. 요즘 많이 틀리면 한 칸 쉽게.
export function tierOf(state, id, idx) {
  if (idx < state.current) return idx < state.current - 1 ? 3 : 2;   // 지나온 단계(복습)
  const st = state.skills[id], r = st.recent, n = st.levelCorrect || 0, t = st.mastered || n >= 10 ? 3 : n >= 4 ? 2 : 1;
  return r.length >= 8 && r.reduce((a, c) => a + c, 0) < r.length * 0.6 ? Math.max(1, t - 1) : t;
}
// 시험지: 같은 문제·같은 상황이 두 번 들어가지 않게 n문제를 모은다(make가 null이면 다시 뽑는다).
export function examPaper(n, make) {
  const out = [], seen = new Set();
  for (let i = 0; out.length < n && i < n * 30; i++) { const q = make(); if (!q || (seen.has(q.shape || qKey(q)) && i < n * 20)) continue; seen.add(q.shape || qKey(q)); out.push(q); }
  return out;
}

// 가장 많이 생각하는 문제(센 기술 도전)
export function hardMath(idx, rng, name) { const r = rng(); return r < 0.35 ? askQuestion(idx, rng, name, 3, 3) : r < 0.8 ? storyQuestion(idx, rng, name, 3, 3) : mathQuestion(idx, rng, 3, null, name, 3); }

export class MathEngine {
  constructor(state, rng = Math.random, name = '친구') {
    this.rng = rng;
    this.name = name || '친구';
    // state: { current: idx, skills: { id: {attempts, correct, recent:[], totalTime, levelCorrect, mastered} } }
    this.state = state || { current: 0, skills: {} };
    for (const s of SKILLS) {
      if (!this.state.skills[s.id]) this.state.skills[s.id] = { attempts: 0, correct: 0, recent: [], totalTime: 0, levelCorrect: 0, mastered: false };
      if (this.state.skills[s.id].levelCorrect == null) this.state.skills[s.id].levelCorrect = 0;
    }
    if (this.state.current == null) this.state.current = 0;
    this._repeat = null; // 직전에 틀린 문제(다시 출제용)
  }

  currentSkill() { return SKILLS[this.state.current]; }
  skillsCount() { return SKILLS.length; }

  // 다음 문제: 직전에 틀렸으면 같은 문제 재출제(진도 정지), 아니면 도형·시계/묻고 생각하기/이야기/계산을 섞어서
  nextQuestion() {
    if (this._repeat) {
      const q = this._repeat; this._repeat = null;
      return q.keep ? q : { ...q, choices: shuffle([...q.choices], this.rng) };
    }
    return freshQuestion(this, () => this._make());
  }
  _make() {
    let idx = this.state.current;
    if (this.state.current > 0 && this.rng() < 0.2) idx = Math.floor(this.rng() * this.state.current); // 복습
    const r = this.rng(), tier = this._tier(idx);
    if (r < 0.17) return this.shapesQuestion();                         // 도형·시계
    if (r < 0.44) return askQuestion(idx, this.rng, this.name, tier);   // 묻고 생각하기(까닭·방법·추리)
    if (r < 0.72) return storyQuestion(idx, this.rng, this.name, tier); // 이야기(서술형)
    return mathQuestion(idx, this.rng, tier, null, this.name);          // 계산
  }
  _tier(idx) { return tierOf(this.state, SKILLS[idx].id, idx); }
  // 포켓몬 리그: lo~hi 단계에서 여러 번 생각하는 문제만. 틀린 문제는 여기서도 다시 나온다.
  leagueQuestion(lo, hi) {
    if (this._repeat) return this.nextQuestion();
    return freshQuestion(this, () => {
      const idx = lo + Math.floor(this.rng() * (hi - lo + 1)), r = this.rng(), at = { skillId: SKILLS[idx].id, skillIdx: idx };
      if (r < 0.1) return { ...shapeQuestion(Math.min(SHAPE_STAGES - 1, Math.floor(idx / 2)), this.rng, 3, this.name), ...at };
      if (r < 0.38) return askQuestion(idx, this.rng, this.name, 3, 2);
      return r < 0.82 ? storyQuestion(idx, this.rng, this.name, 3) : mathQuestion(idx, this.rng, 3, null, this.name);
    });
  }

  // 센 기술 도전: 지금 단계(가끔 바로 앞 단계)에서 가장 많이 생각하는 문제만. 아직 배우지 않은 단계의 문제는 내지 않는다.
  hardQuestion(top = this.state.current) {
    return freshQuestion(this, () => {
      return hardMath(top > 0 && this.rng() < 0.3 ? top - 1 : top, this.rng, this.name);
    });
  }

  // 도형·시계 문제(현재 진도에 맞춰 난이도 선택). 진도는 현재 수학 단계로 기록된다.
  shapesQuestion() {
    const cur = this.state.current, top = Math.min(SHAPE_STAGES - 1, Math.floor(cur / 2)), back = top > 0 && this.rng() < 0.25;
    const q = back ? shapeQuestion(Math.floor(this.rng() * top), this.rng, 3, this.name) : shapeQuestion(top, this.rng, Math.max(cur % 2 ? 2 : 1, this._tier(cur)), this.name);
    return { ...q, skillId: this.currentSkill().id, skillIdx: cur };
  }

  // 틀린 문제를 기억 → 다음에 같은 문제를 다시 낸다.
  markWrong(q) { if (q) this._repeat = q; }

  // 결과 기록. 한 단계 정답을 NEED_PER_LEVEL 개 모으면 종합 시험을 알린다({exam:true}).
  record(skillId, correct, timeMs) {
    const st = this.state.skills[skillId];
    st.attempts++;
    if (correct) st.correct++;
    st.totalTime += timeMs;
    st.recent.push(correct ? 1 : 0);
    if (st.recent.length > WINDOW) st.recent.shift();

    const curId = this.currentSkill().id;
    if (skillId === curId && correct && !st.mastered && !st.examPending) {
      st.levelCorrect = (st.levelCorrect || 0) + 1;
      if (st.levelCorrect >= NEED_PER_LEVEL) { st.examPending = true; return { exam: true }; }
    }
    return null;
  }

  // 종합 시험: 현재 단계 + 이전 단계를 섞어 n문제
  examWaiting() { const st = this.state.skills[this.currentSkill().id]; return !!st.examPending; }
  examPool(n = 5) {
    const top = this.state.current;
    return examPaper(n, () => {
      const idx = top > 0 && this.rng() < 0.35 ? Math.floor(this.rng() * (top + 1)) : top;
      const r = this.rng();
      return r < 0.2 ? askQuestion(idx, this.rng, this.name, 2) : r < 0.6 ? storyQuestion(idx, this.rng, this.name, 2) : mathQuestion(idx, this.rng, 2, null, this.name);
    });
  }
  passExam() {
    const st = this.state.skills[this.currentSkill().id];
    st.examPending = false; st.mastered = true;
    let promoted = null;
    if (this.state.current < SKILLS.length - 1) {
      const from = this.currentSkill().label;
      this.state.current++;
      promoted = { fromLabel: from, toLabel: this.currentSkill().label };
    }
    return promoted;
  }
  failExam() {
    const st = this.state.skills[this.currentSkill().id];
    st.examPending = false; st.levelCorrect = Math.floor(NEED_PER_LEVEL * 0.6);
  }

  graduationReady() {
    const last = SKILLS[SKILLS.length - 1];
    return this.state.current >= SKILLS.length - 1 && this.state.skills[last.id].mastered;
  }

  // 현재 단계 진행도 0~1 (정답 개수 기반)
  progress() {
    const st = this.state.skills[this.currentSkill().id];
    if (this.state.current >= SKILLS.length - 1 && st.mastered) return 1;
    return Math.min((st.levelCorrect || 0) / NEED_PER_LEVEL, 1);
  }

  report() {
    return SKILLS.map((s, i) => {
      const st = this.state.skills[s.id];
      const acc = st.attempts ? st.correct / st.attempts : 0;
      const avg = st.attempts ? st.totalTime / st.attempts / 1000 : 0;
      return {
        label: s.label,
        attempts: st.attempts,
        accuracy: acc,
        avgTime: avg,
        mastered: st.mastered || i < this.state.current,
        current: i === this.state.current,
        locked: i > this.state.current,
        levelCorrect: i === this.state.current ? (st.levelCorrect || 0) : (i < this.state.current ? NEED_PER_LEVEL : 0),
        need: NEED_PER_LEVEL,
      };
    });
  }
}
