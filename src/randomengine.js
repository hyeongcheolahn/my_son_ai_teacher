// 랜덤 모드 엔진: 수학(도형·시계 포함)·한글·영어·한자·과학을 섞어서 낸다.
// 정답을 NEED_PER_LEVEL 개 모으면 전체 난이도(Lv)가 한 칸 오른다. 틀리면 같은 문제 재출제(진도 정지).
import { mathQuestion, storyQuestion, MATH_LEVELS, NEED_PER_LEVEL, freshQuestion, examPaper } from './mathengine.js';
import { bankQuestion, buildBank } from './bankq.js';
import { SHAPE_STAGES, shapeQuestion } from './shapes.js';

const BANK_SUBJECTS = ['korean', 'english', 'hanja', 'science'];
const ALL_SUBJECTS = ['math', ...BANK_SUBJECTS];

export class RandomEngine {
  constructor(state, rng = Math.random, name = '친구') {
    this.rng = rng;
    this.name = name || '친구';
    this.state = state || { current: 0, levelCorrect: 0, attempts: 0, correct: 0 };
    if (this.state.current == null) this.state.current = 0;
    if (this.state.levelCorrect == null) this.state.levelCorrect = 0;
    if (this.state.attempts == null) this.state.attempts = 0;
    if (this.state.correct == null) this.state.correct = 0;
    this.banks = {};
    let maxLevels = MATH_LEVELS;
    for (const s of BANK_SUBJECTS) {
      const b = buildBank(s);
      this.banks[s] = b;
      if (b) maxLevels = Math.max(maxLevels, b.levels.length);
    }
    this.maxLevel = maxLevels - 1;
    this._repeat = null;
  }

  currentSkill() { return { id: 'rnd', label: `랜덤 Lv.${this.state.current + 1}` }; }
  skillsCount() { return this.maxLevel + 1; }

  nextQuestion() {
    if (this._repeat) {
      const q = this._repeat; this._repeat = null;
      return { ...q, choices: q.choices ? shuffle([...q.choices], this.rng) : undefined };
    }
    return freshQuestion(this, () => this._makeQ());
  }

  // 고른 단계(다섯에 한 번은 지나온 단계). 과목마다 단계 수가 달라 그 과목의 마지막 단계에서 멈춘다.
  _level(n) { const top = Math.min(this.state.current, n - 1); return top > 0 && this.rng() < 0.2 ? Math.floor(this.rng() * top) : top; }
  _makeQ(trace = true, hard = false) {
    const sub = ALL_SUBJECTS[Math.floor(this.rng() * ALL_SUBJECTS.length)], n = this.state.levelCorrect, tier = hard || n >= 10 ? 3 : n >= 4 ? 2 : 1;
    if (sub === 'math' && hard) { const idx = Math.min(this.state.current, MATH_LEVELS - 1); return { ...(this.rng() < 0.75 ? storyQuestion(idx, this.rng, this.name, 3, 3) : mathQuestion(idx, this.rng, 3, null, this.name, 3)), skillId: 'rnd', subjectTag: 'math' }; }
    if (sub === 'math') {
      const idx = this._level(MATH_LEVELS), r = this.rng();
      const q = r < 0.2 ? shapeQuestion(Math.min(SHAPE_STAGES - 1, Math.floor(idx / 2)), this.rng, tier, this.name)
        : r < 0.6 ? storyQuestion(idx, this.rng, this.name, tier) : mathQuestion(idx, this.rng, tier, null, this.name);
      return { ...q, skillId: 'rnd', subjectTag: 'math' };
    }
    const bank = this.banks[sub], q = bankQuestion(bank.levels[hard ? Math.min(this.state.current, bank.levels.length - 1) : this._level(bank.levels.length)], this.rng, tier, this.name, trace, hard ? 2 : 1);
    return { ...q, choices: q.choices && shuffle([...q.choices], this.rng), skillId: 'rnd', subjectTag: sub };
  }

  // 센 기술 도전: 고른 단계에서 어려운 쪽 문제만(따라쓰기 제외)
  hardQuestion() { return freshQuestion(this, () => this._makeQ(false, true)); }

  markWrong(q) { if (q) this._repeat = q; }

  record(skillId, correct) {
    this.state.attempts++;
    if (correct) this.state.correct++;
    if (correct && !this.state.examPending) {
      this.state.levelCorrect++;
      if (this.state.levelCorrect >= NEED_PER_LEVEL) { this.state.examPending = true; return { exam: true }; }
    }
    return null;
  }

  // 종합 시험(따라쓰기 제외)
  examWaiting() { return !!this.state.examPending; }
  examPool(n = 5) {
    return examPaper(n, () => this._makeQ(false));
  }
  passExam() {
    this.state.examPending = false;
    let promoted = null;
    if (this.state.current < this.maxLevel) {
      const from = this.currentSkill().label;
      this.state.current++; this.state.levelCorrect = 0;
      promoted = { fromLabel: from, toLabel: this.currentSkill().label };
    } else { this.state.levelCorrect = NEED_PER_LEVEL; }
    return promoted;
  }
  failExam() { this.state.examPending = false; this.state.levelCorrect = Math.floor(NEED_PER_LEVEL * 0.6); }

  progress() { return Math.min(this.state.levelCorrect / NEED_PER_LEVEL, 1); }
  graduationReady() { return false; } // 랜덤 모드는 끝없이 연습

  report() {
    const acc = this.state.attempts ? this.state.correct / this.state.attempts : 0;
    return [{
      label: `랜덤 모드 · Lv.${this.state.current + 1}`,
      attempts: this.state.attempts, accuracy: acc, avgTime: 0,
      mastered: false, current: true, locked: false,
      levelCorrect: this.state.levelCorrect, need: NEED_PER_LEVEL,
    }];
  }
}

function shuffle(arr, r) {
  for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
  return arr;
}
