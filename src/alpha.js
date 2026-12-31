// 우두머리 도전(🔥): 한 단원을 다 익히면(능숙도가 차면) 그 단원을 지키는 커다란 포켓몬과 겨룬다. 그 단원의 어려운 문제 여섯 개를 맞히면 이기고, 단원을 통과하고, 우두머리가 친구가 된다.
//  - 배틀은 야생 배틀과 같다(g.enemy). 다른 점은 foe.alpha = { i: 단원 번호, miss: 틀린 수 }와 크게 그리는 def.boss뿐이다. 저장과 이어 하기는 keep.js가 맡는다.
//  - 맞힌 문제 수로 이긴다: 레벨이나 상성이 아무리 좋아도 문제를 풀지 않고는 못 이긴다. 이기면 볼을 고르지 않아도 따라온다.
import { creatureSubject, findDefAnywhere, getCreatureDef, josa } from './creatures.js';
import { ALPHAS } from './data/alphas.js';
import { artOf, artUrl } from './data/dex.js';
import { ballLook } from './data/balls.js';
import { sfx } from './audio.js';
import * as storage from './storage.js';

const $ = (id) => document.getElementById(id), HITS = 6, TURNS = 9, HP = 600;

export class Alpha {
  constructor(game) { this.g = game; this.seen = null; this.then = null; const on = (id, fn) => { const el = $(id); if (el) el.onclick = () => { sfx.tap(); fn(); }; }; on('alpha-go', () => { const i = this.i; this.stop(); this.begin(i); }); on('alpha-later', () => { const then = this.stop(); if (then) then(); }); on('alpha-say', () => this.say()); }
  get state() { return this.g.state; }
  get foe() { const f = this.g.enemy; return f && f.alpha ? f : null; }
  // 과목 s의 i번째 단원을 지키는 포켓몬
  defOf(s, i) { const l = ALPHAS[s] || ALPHAS.math, id = l[Math.min(i, l.length - 1)]; return getCreatureDef(creatureSubject(s), id) || findDefAnywhere(id); }
  won(def) { return !!this.state.dexCaught[def.id]; }
  // 겨룰 수 있는지: 방금 다 익힌 단원, 또는 예전에 통과했지만 아직 우두머리를 데려오지 않은 단원
  can(i) { const e = this.g.engine; return e.examWaiting(i) || (!!e.known && e.known(i) && !this.won(this.defOf(this.state.currentSubject, i))); }

  // ---- 도전장 ---------------------------------------------------------------
  // 배틀이 끝났을 때 이 과목에 우두머리가 기다리고 있으면 보여 준다(배틀마다 한 번)
  hold(then) { const g = this.g, f = g.enemy, i = g.engine.gates()[0]; if (i == null || !f || this.seen === f || f.busy) return false; this.seen = f; this.i = i; this.then = then; this.card(); return true; }
  card() {
    const g = this.g, d = this.defOf(this.state.currentSubject, this.i), nm = g.engine.levels ? g.engine.levels[this.i].label : g.engine.currentSkill().label; $('alpha-art').src = artUrl(artOf(d)); $('alpha-art').classList.toggle('dark', !this.won(d));
    $('alpha-body').innerHTML = `<h2>${nm}의 우두머리!</h2><p>어려운 문제 <b>여섯 개</b>를 맞히면 이겨요.<br>이기면 <b>다음 단원</b>으로 가고, 우두머리가 <b>친구</b>가 돼요!</p>`; this.text = `우두머리가 나타났어! 어려운 문제 여섯 개를 맞히면 이길 수 있어. 지금까지 배운 힘을 보여 주자!`;
    $('alpha-modal').classList.remove('hidden'); sfx.cutin(); if (!sfx.isMuted()) setTimeout(() => { if (this.then) this.say(); }, 700);
  }
  say() { this.g.speakTeach(this.text); }
  stop() { const then = this.then; this.then = null; const m = $('alpha-modal'); if (m) m.classList.add('hidden'); try { window.speechSynthesis.cancel(); } catch { /* 소리가 없는 기기 */ } return then; }

  // ---- 배틀 -----------------------------------------------------------------
  // 무대에 세울 모습: 크고 붉은 기운
  dress(def) { return { ...def, boss: true, alpha: true }; }
  begin(i) {
    const g = this.g, s = this.state, def = this.dress(this.defOf(s.currentSubject, i)); g.comeHome(); g.locked = true;
    const f = (g.enemy = { at: s.currentSubject, def, lv: g.baseLevel(i) + 5, energy: HP, maxEnergy: HP, hits: HITS, isLegendary: false, graduation: false, star: 4, turnsLeft: TURNS, maxTurns: TURNS, throwsLeft: 1, maxThrows: 1, asked: true, alpha: { i, miss: 0 } }), on = () => g.enemy === f;
    s.dexSeen[def.id] = true; g.hud.show('battle'); g.bag.closeCatch(); g.scene.spawnEnemy(def); g.showEnemy(); g.showMessage(`🔥 우두머리 ${josa(def.name, '이', '가')} 나타났다!`, '#ff8a5c', 2300); storage.save(s);
    setTimeout(() => { if (on()) g.scene.roar(); }, 2000); setTimeout(() => { if (on()) g.nextQuestion(); }, 3400);
  }
  // 정답 하나의 힘. eff: 상성(유리하면 한 문제를 아낄 수 있다), power: 센 기술이면 2
  damage(eff, power) { const f = this.foe; return (f.maxEnergy / HITS) * (1 + Math.random() * 0.05) * (eff >= 2 ? 1.2 : 1) * Math.min(1.5, f.boost || 1) * power; }

  // 이겼다. 이긴 순간 '볼에 들어간 것'으로 적어 둔다 → 연출 도중에 닫아도 다음에 이어서 친구가 된다. ms 뒤에 연출을 시작한다
  win(f, ms) {
    const g = this.g, on = () => g.enemy === f, nm = f.def.name; f.caught = true; storage.save(g.state); g.showMessage(`🎉 우두머리 ${josa(nm, '을', '를')} 이겼다!`, '#ffd23f', 2400);
    setTimeout(() => { if (!on()) return; g.scene.weaken(); if (!f.looted) g.bag.won(f); g.scene.cheer(); sfx.fanfare(); storage.save(g.state); }, ms); setTimeout(() => { if (on()) g.showMessage(`${josa(nm, '이', '가')} 너를 인정했어! 함께 가고 싶대!`, '#7dffae', 2200); }, ms + 1900);
    setTimeout(() => { if (!on()) return; sfx.throw(); g.scene.throwPokeball((n) => sfx.wobble(n), () => { if (on()) g.onCaught(); }, true, ballLook('ultra')); }, ms + 3600);
  }
  // 친구가 됐다: 단원을 통과한다 → { from, to } 또는 null. perfect: 한 문제도 틀리지 않았다
  pass(f) { const e = this.g.engine, i = f.alpha.i, r = e.examWaiting(i) ? e.passExam(i) : null; return { r, perfect: !f.alpha.miss }; }
  // 기회를 다 썼다
  lose() {
    const g = this.g, f = this.foe, e = g.engine, { i } = f.alpha, kind = e.weakest(i); g.locked = true; f.over = true; if (e.examWaiting(i)) e.failExam(i); storage.save(g.state); g.hud.show('battle'); g.bag.closeCatch(); $('transform-btn').classList.add('hidden'); sfx.escape();
    g.showMessage(`${josa(f.def.name, '은', '는')} 산으로 돌아갔다…`, '#9fb3e0', 1800); g.scene.fleeEnemy(() => setTimeout(() => { if (g.enemy === f) g.study.failed({ s: f.at, i, def: f.def, kind }); }, 300));
  }
}
