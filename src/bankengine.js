// 영어·한자·과학·한글 엔진. MathEngine과 같은 쓰임새이고, 문제는 bankq.js가 만든다.
// 진급: 한 단계에서 "정답"을 NEED_PER_LEVEL 개 모으면 다음 단계. 틀리면 진도 정지 + 같은 문제 재출제.
import { NEED_PER_LEVEL, freshQuestion, examPaper, tierOf } from './mathengine.js';
import { bankQuestion } from './bankq.js';

const WINDOW = 12;

export class BankEngine {
  constructor(bank, state, rng = Math.random, name = '친구') {
    this.rng = rng;
    this.name = name || '친구';
    this.levels = (bank && bank.levels) || [];
    this.state = state || { current: 0, skills: {} };
    for (const l of this.levels) {
      if (!this.state.skills[l.id]) this.state.skills[l.id] = { attempts: 0, correct: 0, recent: [], totalTime: 0, levelCorrect: 0, mastered: false };
      if (this.state.skills[l.id].levelCorrect == null) this.state.skills[l.id].levelCorrect = 0;
    }
    if (this.state.current == null) this.state.current = 0;
    this._repeat = null;
  }

  currentSkill() {
    const l = this.levels[Math.min(this.state.current, this.levels.length - 1)];
    return { id: l.id, label: l.label };
  }

  skillsCount() { return this.levels.length; }

  nextQuestion() {
    if (this._repeat) {
      const q = this._repeat; this._repeat = null;
      return { ...q, choices: q.choices ? shuffle([...q.choices], this.rng) : undefined };
    }
    return freshQuestion(this, () => this._make());
  }
  _make() {
    let idx = this.state.current;
    if (this.state.current > 0 && this.rng() < 0.2) idx = Math.floor(this.rng() * this.state.current); // 복습
    const lvl = this.levels[idx];
    return { ...bankQuestion(lvl, this.rng, tierOf(this.state, lvl.id, idx), this.name), skillId: lvl.id, skillIdx: idx };
  }

  // 포켓몬 리그: lo~hi 단계에서 가장 어려운 문제만(따라쓰기 제외). 틀린 문제는 여기서도 다시 나온다.
  leagueQuestion(lo, hi) {
    if (this._repeat) return this.nextQuestion();
    return freshQuestion(this, () => { const idx = lo + Math.floor(this.rng() * (hi - lo + 1)), l = this.levels[idx]; return { ...bankQuestion(l, this.rng, 3, this.name, false), skillId: l.id, skillIdx: idx }; });
  }

  // 센 기술 도전: 지금 단계(가끔 바로 앞 단계)에서 어려운 쪽 문제만(따라쓰기 제외)
  hardQuestion(top = this.state.current) {
    return freshQuestion(this, () => { const idx = Math.min(top > 0 && this.rng() < 0.3 ? top - 1 : top, this.levels.length - 1), l = this.levels[idx]; return { ...bankQuestion(l, this.rng, 3, this.name, false, 2), skillId: l.id, skillIdx: idx }; });
  }

  markWrong(q) { if (q) this._repeat = q; }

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

  // 종합 시험(따라쓰기 제외, 보기 있는 문제만)
  examWaiting() { const st = this.state.skills[this.currentSkill().id]; return !!st.examPending; }
  examPool(n = 5) {
    const top = this.state.current;
    return examPaper(n, () => {
      const idx = top > 0 && this.rng() < 0.35 ? Math.floor(this.rng() * (top + 1)) : top;
      const lvl = this.levels[idx], q = bankQuestion(lvl, this.rng, 2, this.name, false);
      return { ...q, choices: shuffle([...q.choices], this.rng), skillId: lvl.id };
    });
  }
  passExam() {
    const st = this.state.skills[this.currentSkill().id];
    st.examPending = false; st.mastered = true;
    let promoted = null;
    if (this.state.current < this.levels.length - 1) {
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

  progress() {
    const st = this.state.skills[this.currentSkill().id];
    if (this.state.current >= this.levels.length - 1 && st.mastered) return 1;
    return Math.min((st.levelCorrect || 0) / NEED_PER_LEVEL, 1);
  }

  graduationReady() {
    const last = this.levels[this.levels.length - 1];
    return this.state.current >= this.levels.length - 1 && this.state.skills[last.id].mastered;
  }

  report() {
    return this.levels.map((l, i) => {
      const st = this.state.skills[l.id];
      const acc = st.attempts ? st.correct / st.attempts : 0;
      return {
        label: l.label,
        attempts: st.attempts,
        accuracy: acc,
        avgTime: st.attempts ? st.totalTime / st.attempts / 1000 : 0,
        mastered: st.mastered || i < this.state.current,
        current: i === this.state.current,
        locked: i > this.state.current,
        levelCorrect: i === this.state.current ? (st.levelCorrect || 0) : (i < this.state.current ? NEED_PER_LEVEL : 0),
        need: NEED_PER_LEVEL,
      };
    });
  }
}

function shuffle(arr, r) {
  for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
  return arr;
}
