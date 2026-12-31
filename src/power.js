// 센 기술 도전(💥): 문제를 푸는 동안 원할 때 누르면 지금 단계에서 가장 많이 생각하는 문제가 나오고, 맞히면 필살기가 두 배의 힘으로 나간다.
//  - 야생은 배틀마다 한 번, 리그 대결은 한 판에 한 번. 틀려도 상대가 때리지 않고 연속 정답도 끊기지 않는다(기회 ⏳만 하나 쓴다).
//  - 풀던 문제는 엔진에 맡겨 두었다가 도전이 끝나면 다시 낸다 → 어려워 보이는 문제를 이 단추로 건너뛸 수 없다.
//  - 저장하는 것은 '이번 배틀에서 썼다'는 표시뿐(foe.power / match.power). 도전하다가 게임을 닫으면 풀던 보통 문제부터 이어지고, 도전도 다시 할 수 있다.
import { josa } from './creatures.js';
import { sfx } from './audio.js';

const $ = (id) => document.getElementById(id);
const START = 5;                      // 이만큼 맞힌 뒤부터 단추가 보인다(처음 온 아이에게 단추가 너무 많지 않게)
const CHARGE = 1300, MISS = 1250;     // 힘을 모으는 장면 / 빗나간 장면의 길이(ms)
export const POWER = 2;               // 맞혔을 때의 힘

export class Power {
  constructor(game) {
    this.g = game; this.foe = null;   // foe: 지금 도전 문제를 풀고 있는 상대
    this.kept = null;                 // 이번 배틀에 뽑아 둔 어려운 문제. 그만두었다가 다시 눌러도 같은 문제가 나온다(쉬운 것이 나올 때까지 고를 수 없게)
    const b = $('power-btn'); if (b) b.onclick = () => this.tap();
  }
  // 도전 문제를 풀고 있는지. 상대가 바뀌면(다른 과목으로 가는 등) 저절로 끝난다
  get on() { return !!this.foe && this.foe === this.g.enemy; }
  get book() { return this.g.league.match || this.g.enemy; }          // '썼다'고 적어 두는 곳
  get can() { const g = this.g, f = g.enemy; return !!f && f.energy > 0 && !f.over && !this.book.power && (g.state.totalCorrect || 0) >= START; }

  // 단추와 문제창의 띠를 지금 상태에 맞춘다(문제를 낼 때, 변신이나 교체를 하고 돌아왔을 때)
  refresh() {
    const g = this.g, b = $('power-btn'), tag = $('hard-tag'), quiz = $('quiz'), on = this.on; if (!b) return;
    b.classList.toggle('hidden', !(on || this.can)); b.classList.toggle('back', on); b.classList.toggle('new', !on && !g.state.powerTry);
    b.innerHTML = on ? '<span class="tf-ic">↩️</span><span>그만두기</span>' : '<span class="tf-ic">💥</span><span>센 기술!<small>어려운 문제 도전</small></span>';
    if (!on) g.scene.charged(false); if (quiz) quiz.classList.toggle('hard', on); if (!tag) return; tag.classList.toggle('hidden', !on);
    if (on) { const m = g.skill.peek(g.activeOwned()); tag.innerHTML = `💥 맞히면 <b>${m.name}</b>! 힘이 ${POWER}배`; g.scene.charged(true); }
  }

  tap() {
    const g = this.g; if (g.locked || g.hud.mode !== 'quiz') return;
    if (this.on) { sfx.tap(); this.foe = null; g.nextQuestion(); return; }                            // 그만두기 → 풀던 문제로
    if (this.can) { sfx.tap(); this.start(); }
  }
  start() {
    const g = this.g, f = g.enemy, key = this.book; g.locked = true; g.engine.markWrong(g.q);         // 풀던 문제를 맡겨 둔다
    if (!this.kept || this.kept.key !== key) this.kept = { key, q: g.league.match ? g.league.hard() : g.engine.hardQuestion(f.alpha && g.engine.levels ? f.alpha.i : undefined) };
    g.hud.show('battle'); g.scene.charge(); g.showMessage(`${josa(g.activeDef().name, '은', '는')} 힘을 모으고 있다!`, '#ffd23f', CHARGE);
    if (!g.state.powerTry && !sfx.isMuted()) g.speakTeach('어려운 문제에 도전! 맞히면 힘이 두 배가 돼!');
    const go = () => { if (g.enemy !== f || g.exit.hold(go)) return; this.foe = f; g.q = this.kept.q; g.ask(); };
    setTimeout(go, CHARGE);
  }

  // 답을 골랐다: 맞혀도 틀려도 이번 배틀의 도전은 끝난다(문제창의 띠는 다음 문제를 낼 때 지운다)
  spend(ok) {
    const s = this.g.state; this.book.power = true; this.kept = null; s.powerTry = (s.powerTry || 0) + 1; if (ok) s.powerWins = (s.powerWins || 0) + 1; this.foe = null;
  }
  // 틀렸다: 풀이를 본 다음 기술이 빗나간다. 상대는 때리지 않는다
  miss(done) {
    const g = this.g, f = g.enemy; g.hud.show('battle');
    setTimeout(() => { if (g.enemy !== f) { done(false); return; } g.scene.fizzle(); g.showMessage('앗! 기술이 빗나갔다!', '#9fd0ff', MISS - 150); setTimeout(() => done(g.enemy === f), MISS); }, 250);
  }
}
