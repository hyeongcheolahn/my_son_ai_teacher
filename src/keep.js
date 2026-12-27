// 배틀 이어 하기: 지금 싸우는 배틀을 저장에 함께 적어 두고(state.battle[과목]), 다시 열거나 그 과목으로 돌아오면 그대로 이어 한다.
//  - 저장하기 직전마다 write()가 불리므로 진도·포켓몬·가방과 배틀은 언제나 같은 순간의 것이다.
//    잡은 순간에는 '포켓몬이 늘었다'와 '배틀이 끝났다'가 한 번에 적힌다 → 껐다 켜도 같은 포켓몬을 두 번 잡을 수 없다.
//  - 읽어 보고 이상하면 버리고 새 배틀을 시작한다. 이어 하려다 연달아 멈추면(TRIES번) 그 배틀은 그만둔다.
import * as C from './creatures.js';
import { opponent, peek } from './data/league.js';
import * as storage from './storage.js';

const TRIES = 3;
const wildDef = (b) => C.getCreatureDef(b.from, b.id) || C.findDefAnywhere(b.id);
const num = (v, lo = 0) => Number.isFinite(v) && v > lo;
const isQ = (q) => !!q && !!q.text && (Array.isArray(q.choices) || !!q.kind);
// 끝난 배틀: 잡았거나 보냄 / 대결이 끝남 / 풀 기회나 던질 기회가 없음(곧 도망간다)
const ended = (f, match) => !!f.over || (!!f.trainer && !match) || (f.energy > 0 ? !num(f.turnsLeft) : !f.trainer && !f.caught && !num(f.throwsLeft));

export class Keep {
  constructor(game) {
    this.g = game; this.pending = null;                        // pending: 이어 하는 연출 중인 상대
    storage.beforeSave(() => this.write());
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.calm()) storage.saveLocal(game.state); });
  }
  // 이어 하는 연출 중에 사람이 나갔다(다른 과목·창 닫기) → 멈춘 것이 아니므로 횟수에서 뺀다
  calm() { const f = this.pending; this.pending = null; if (f && f === this.g.enemy && f.tries) f.tries--; return !!f; }
  get all() { const s = this.g.state; if (!s.battle || typeof s.battle !== 'object' || Array.isArray(s.battle)) s.battle = {}; return s.battle; }

  // ---- 적기 -----------------------------------------------------------------
  // 지금 배틀을 적는다. 끝난 배틀이면 지운다.
  write() {
    const g = this.g, f = g.enemy, m = g.league.match; if (!f) return;
    if (ended(f, m)) { delete this.all[f.at]; return; }
    const { def, throwing, ...foe } = f;
    this.all[f.at] = {
      ...foe, id: def.id, from: def.subject, asked: !!f.asked && !g.swap.isOpen,
      uid: g.state.activeUid, lead: g.swap.leadUid, hp: g.allyHP || 100, rest: [...g.swap.rest], combo: g.bag.combo,
      ...(f.trainer ? { match: { i: m.o.i, round: peek(g.state, f.at).round, k: m.k, right: m.right, wrong: m.wrong, again: m.again, mine: [...m.mine], ...(m.power ? { power: true } : {}) } } : {}),
    };
  }
  // 다른 과목으로 떠난다: 적어 두고 자리를 비운다(늦게 끝나는 공격이 다음 배틀에 끼어들지 않는다)
  leave() { if (this.g.enemy) this.played = true; this.calm(); this.write(); this.clear(); }
  // 그 과목에서 싸우던 배틀을 버린다(부모가 단계를 바꾸면 새 단계의 상대부터). 이미 볼에 들어간 포켓몬은 남겨 두었다가 데려온다
  drop(subject) { const g = this.g, b = this.all[subject]; if (g.enemy && g.enemy.at === subject) this.clear(); this.pending = null; if (b && b.caught) b.graduation = false; else delete this.all[subject]; }

  // 자리를 비운다. 상대가 없으면 볼이나 바꿀 포켓몬을 고르던 줄도 닫는다
  clear() { const g = this.g; g.enemy = null; g.bag.closeCatch(); g.swap.close(); if (g.hud.mode === 'catch' || g.hud.mode === 'swap') g.hud.show('battle'); }

  // ---- 읽기 -----------------------------------------------------------------
  // 그 과목에서 기다리는 상대의 이름. 없으면 ''
  who(subject) { const b = this.all[subject]; if (!b) return ''; try { return b.match ? opponent(subject, b.match.i, b.match.round).name : wildDef(b).name; } catch { return ''; } }
  // 지금 과목에 이어 할 배틀이 있으면 꺼낸다. 없거나 이어 할 수 없으면 null
  find() {
    const at = this.g.state.currentSubject, b = this.all[at]; let x = null; if (!b) return null;
    try { x = this.read(at, b); } catch (e) { console.error('저장된 배틀을 읽지 못해 새 배틀로 시작해요:', e); }
    if (!x) delete this.all[at]; return x;
  }
  read(at, { id, from, uid, lead, hp, rest, combo, match, ...foe }) {
    const g = this.g; let def, m = null; if (ended(foe, match) || ![foe.lv, foe.maxEnergy, match ? 1 : foe.hits].every((v) => num(v)) || !num(foe.energy, -1) || foe.tries >= TRIES) return null;
    if (match) {
      const r = peek(g.state, at), o = opponent(at, match.i, match.round); def = o.team[match.k]; if (!g.league.isOpen || match.round !== r.round || match.i > r.n) return null;
      m = { ...match, o, mine: new Set(match.mine) };
    } else def = wildDef({ id, from });
    if (!def || def.id !== id || (foe.graduation && !g.graduating())) return null;
    if (foe.shiny) def = { ...def, shiny: true };
    if (foe.boss) { const b = g.boss.restore(foe.boss, uid); if (!b) return null; foe.boss = b.boss; uid = b.uid; def = { ...def, boss: true }; }
    if (foe.alpha) { if (!(foe.alpha.i >= 0) || (!foe.caught && !g.alpha.can(foe.alpha.i))) return null; def = g.alpha.dress(def); }      // 다른 기기에서 이미 통과한 단원이면 새 배틀로
    if (!isQ(foe.q)) foe.q = null;
    return { foe: { ...foe, at, def }, match: m, uid, lead, hp: num(hp) ? hp : 100, rest: Array.isArray(rest) ? rest.filter(Array.isArray) : [], combo: num(combo) ? combo : 0 };
  }

  // ---- 이어 하기 --------------------------------------------------------------
  back({ foe, match, combo }) {
    const g = this.g, who = match ? match.o.name : foe.def.name; g.locked = true; foe.tries = (foe.tries || 0) + 1; this.pending = foe; g.enemy = foe; g.league.match = match; if (!this.played) g.bag.combo = combo;      // 연속 정답 수는 새로 열었을 때만 되살린다
    g.hud.show('battle'); if (foe.boss) g.boss.enter(g.allyHP); g.scene.spawnEnemy(foe.def, (match && match.o.type) || foe.def.type); g.showEnemy(); g.refreshTop(); g.bag.closeCatch(); storage.save(g.state);
    g.showMessage(foe.caught ? `🎉 아까 잡은 ${who}!` : foe.energy <= 0 && !match ? `${C.josa(who, '을', '를')} 잡을 차례!` : `⚔️ ${C.josa(who, '과', '와')} 이어서 대결!`, '#ffd23f', 1500);
    setTimeout(() => { if (g.enemy !== foe) return; this.pending = null; this.go(foe); delete foe.tries; storage.saveLocal(g.state); }, foe.isLegendary ? 2300 : 1400);
  }
  // 멈췄던 곳: 쓰러뜨린 리그 상대 / 볼에 들어간 포켓몬 / 볼을 고르던 중 / 풀던 문제
  go(foe) {
    const g = this.g;
    if (foe.energy <= 0 && foe.trainer) g.league.down(foe);
    else if (foe.caught) g.onCaught();
    else if (foe.energy <= 0) { g.scene.weaken(); if (!foe.looted) g.bag.won(foe); g.showCatch(); }
    else { if (foe.q) g.engine.markWrong(foe.q); g.nextQuestion(); }                                                  // 엔진은 markWrong에 넣은 문제를 다시 낸다
  }
}
