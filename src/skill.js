// 기술: 지금 쓸 기술 고르기, '배웠다!' 카드, 다음에 배울 기술 미리 보기. 표와 규칙은 data/moves.js.
//  - 진화하거나(메가진화·거다이맥스·테라스탈도) 어떤 레벨이 되면 새 기술을 배우고, 바로 다음 공격부터 그 기술을 쓴다.
//  - 저장하는 것은 없다. 무엇을 쓸 수 있는지는 포켓몬의 종류·레벨·모습만으로 정해지므로, 전부터 키우던 포켓몬도 곧바로 제 기술을 쓴다.
import * as C from './creatures.js';
import { artOf, artUrl } from './data/dex.js';
import { fresh, kit, nextMoves, rankOf } from './data/moves.js';
import { say } from './voice.js';
import { sfx } from './audio.js';

const $ = (id) => document.getElementById(id);
const SHOW = 2600;                   // '배웠다!' 카드를 보여 주는 시간(ms)
const FORCE = [1, 1.2, 1.4];         // 기술 단계마다 세지는 공격
const EASE = [1, 0.94, 0.88];        // 세진 만큼 상대 체력도 늘리되 조금 덜 늘린다 → 푸는 문제 수는 거의 같고, 자랄수록 살짝 유리하다
const GRAND = [0.72, 1, 1.24];       // 기술 단계마다 커지는 연출

export class Skill {
  constructor(game) { this.g = game; this.turn = {}; this.wait = []; this.stop = 0; }

  base(o) { return C.getCreatureDef(o.subject, o.speciesId) || C.findDefAnywhere(o.speciesId); }
  kit(o) { const d = o && this.base(o); return kit(o || { lv: 1 }, d || { type: 'normal' }); }
  rank(o) { const d = o && this.base(o); return d ? rankOf(d, o.lv) - 1 : 0; }
  force(o) { return FORCE[this.rank(o)]; }
  ease(o) { return EASE[this.rank(o)]; }
  grand(o) { return GRAND[this.rank(o)]; }

  // 이번에 쓸 기술. 새로 배운 것부터 차례로 돌아가며 쓴다. fin: 마지막 일격(필살기)
  pick(o, fin) { const k = this.kit(o), list = fin ? k.fin : k.atk, t = this.turn[o ? o.uid : 0] || (this.turn[o ? o.uid : 0] = { atk: 0, fin: 0 }); return list[t[fin ? 'fin' : 'atk']++ % list.length]; }
  // 다음에 나갈 필살기(차례는 넘기지 않는다)
  peek(o) { const f = this.kit(o).fin, t = this.turn[o ? o.uid : 0]; return f[(t ? t.fin : 0) % f.length]; }
  // 상대가 쓸 기술. 제 단계의 기술과 그 아래 기술을 섞어 쓴다. ko: 내 포켓몬을 쓰러뜨리는 공격
  foe(f, ko) {
    const d = C.findDefAnywhere(f.def.id) || f.def, lv = f.lv || 1, k = kit({ lv }, d, true); if (ko) return k.fin[0];
    const low = k.rank > 1 ? kit({ lv: 1 }, { ...d, isLegendary: false, evolvesToId: 'x', stage: k.rank - 1 }, true).atk : lv >= 8 ? k.fin.filter((m) => m.fx) : [], all = [...k.atk, ...low]; return all[Math.floor(Math.random() * all.length)];
  }
  // 필살기를 외치는 말
  shout(m, who) { return m.pre === 'z' ? `${who}의 Z기술!` : m.pre === 'max' ? `${who} 다이맥스!` : /^gmax/.test(m.ult || '') ? '거다이맥스 기술!' : `${who}의 필살기!`; }

  // ---- 배웠다! ------------------------------------------------------------------
  // o가 자라기 전의 기술 was와 견주어 새로 배운 것이 있으면 카드를 준비한다. at: 이만큼 뒤에 바로 보여 준다(ms). 없으면 다음 문제를 내기 직전에.
  learned(o, was, at = null) {
    const now = this.kit(o), atk = fresh(now.atk, was.atk)[0], fin = fresh(now.fin, was.fin)[0]; if (!atk && !fin) return 0; this.turn[o.uid] = null;                     // 새 기술부터 쓴다
    const c = { uid: o.uid, d: this.g.displayDef(o), atk, fin, a0: was.atk[0], f0: was.fin[0], more: now.atk.length > was.atk.length }; if (at == null) { this.wait = this.wait.filter((x) => x.uid !== o.uid).concat(c); return 0; }
    const g = this.g, foe = g.enemy; setTimeout(() => { if (g.enemy === foe) this.card(c); }, at); return SHOW;
  }
  // 문제를 내거나 다음 배틀로 넘어가기 직전에 부른다. 보여 줄 카드가 있으면 보여 준 뒤에 이어 간다.
  hold(then) {
    const c = this.wait.shift(); if (!c) return false; const g = this.g, foe = g.enemy; g.locked = true; g.hud.show('battle'); this.card(c); setTimeout(() => { if (g.enemy === foe) then(); }, SHOW); return true;
  }
  card(c) {
    const el = $('learn-card'); if (!el) return; const name = c.d.name.replace(' 💎', ''), top = c.atk || c.fin, row = (ic, t, a, b) => `<p>${ic} ${t} ${a && a.name !== b.name ? `<s>${a.name}</s> ➜ ` : ''}<b>${b.name}</b></p>`;
    el.style.setProperty('--c', C.typeColor(c.d.type)); el.innerHTML = `<img src="${artUrl(artOf(c.d))}" alt="" /><div><h3>${C.josa(name, '은', '는')} <b>${top.name}</b>${C.josa(top.name, '을', '를').slice(top.name.length)} 배웠다!</h3>${c.atk ? row('⚔️', '공격', c.more ? null : c.a0, c.atk) : ''}${c.fin ? row('🔥', '필살기', c.f0, c.fin) : ''}</div>`;
    el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); clearTimeout(this.stop); this.stop = setTimeout(() => el.classList.remove('on'), SHOW - 80);
    sfx.cue('learn'); if (!sfx.isMuted()) setTimeout(() => say(`${C.josa(name, '은', '는')} ${C.josa(top.name, '을', '를')} 배웠다!`, 'ko-KR', `새 기술 ${C.josa(top.name, '을', '를')} 배웠어요!`), 420);
  }

  // 변신 단추에 붙일 말: 변신하면 배우는 기술
  hint(o) { const n = this.next(o); if (!n || /^Lv/.test(n.when) || o.lv < n.lv) return ''; const m = n.atk || n.fin; return `<small>새 기술 ${m.name}</small>`; }

  // ---- 다음에 배울 기술 -------------------------------------------------------------
  next(o) { const d = o && this.base(o); return d ? nextMoves(o, d, d.evolvesToId ? C.evolveDef(o.subject, o.speciesId) : null) : null; }
  // 다음에 배울 기술 한 줄(HTML). 모두 배웠으면 ''
  soon(o) {
    const n = this.next(o), one = (ic, x) => (x ? `<span>${ic} <b>${x.name}</b></span> ` : ''); if (!n) return '';
    return `${n.to ? (o.lv >= n.lv ? `<em>${C.josa(n.to.name, '으로', '로')} 진화하면</em>` : `Lv.${n.lv}에 ${C.josa(n.to.name, '으로', '로')} 진화하면`) : /^Lv/.test(n.when) ? n.when : o.lv >= n.lv ? `<em>${n.when}</em>` : `Lv.${n.lv}에 ${n.when}`} ${one('⚔️', n.atk)}${one('🔥', n.fin)}`;
  }
  // 가방의 포켓몬 탭 맨 위: 대표 포켓몬의 기술과 다음에 배울 기술
  panel(o) {
    const g = this.g, d = g.displayDef(o), k = this.kit(o), n = this.soon(o), m = (x) => `<b>${x.name}</b>`; if (!d) return '';
    const lock = n ? `<p class="mon-lock">🔒 ${n}</p>` : '<p class="mon-lock">🌟 배울 수 있는 기술을 모두 배웠어요!</p>';
    return `<img src="${artUrl(artOf(d))}" alt="" /><div><h3>${d.name} <small>Lv.${o.lv}</small></h3><p>⚔️ 공격 ${k.atk.map(m).join(' · ')}</p><p>🔥 필살기 ${k.fin.map(m).join(' · ')}</p>${lock}</div>`;
  }
}
