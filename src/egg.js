// 포켓몬 알: 문제를 맞힐 때마다 알이 따뜻해지고 금이 가다가, 배틀이 끝난 무대에서 직접 두드려 깨운다. 알의 종류와 규칙은 data/eggs.js.
//  - 저장: state.egg 지금 품고 있는 알 / state.eggRest 다음 알을 찾기까지 쉬는 배틀 / state.hatched 아기마다 태어난 수(없으면 아직 알을 받은 적이 없다)
//  - 껍데기가 깨지는 순간 '포켓몬이 늘었다'와 '알이 없어졌다'를 한 번에 저장한다 → 장면 도중에 꺼도 알을 잃거나 두 번 태어나지 않는다.
import * as C from './creatures.js';
import { artOf, artUrl } from './data/dex.js';
import { BABIES, EGG_DEFS, FEEL, FIRST, REST, crackOf, goodEgg, hatchedKinds, newEgg } from './data/eggs.js';
import { eggUrl } from './data/eggart.js';
import { evoLevel } from './data/moves.js';
import { BORN } from './data/care.js';
import { sfx } from './audio.js';
import * as storage from './storage.js';

const $ = (id) => document.getElementById(id);
const TAPS = 3;                      // 깨울 때 두드리는 수
const WAIT = 2600;                   // 이만큼 가만히 있으면 저절로 한 번 두드려진다(ms) → 장면이 멈춰 있지 않는다
const MOOD = ['새근새근 자고 있어요. 아직 시간이 걸릴 것 같아요.', '가끔 꿈틀꿈틀 움직여요!', '안에서 콩콩 소리가 나요. 곧 만날 수 있어요!', '지금 깨어나려고 해요! 배틀이 끝나면 만나요.'];

export class Egg {
  constructor(game) {
    this.g = game;
    this.run = null;                 // 지금 하고 있는 알 장면(지방을 바꾸면 비워진다)
    this.seen = null;                // 이미 알을 살핀 배틀
    this.news = '';                  // 다음 문제를 낼 때 알 단추가 보여 줄 움직임
    this.gave = false;               // 게임을 시작하면서 방금 첫 알을 맡겼다
    const on = (id, fn) => { const el = $(id); if (el) el.onclick = fn; };
    on('egg-chip', () => { sfx.tap(); this.open(); }); on('dex-egg', () => { sfx.tap(); this.open(); }); on('egg-tap', () => this.tap());
    this.chip();
  }
  get state() { return this.g.state; }
  get egg() { return goodEgg(this.state.egg); }
  get left() { const e = this.egg; return e ? Math.max(0, e.need - e.n) : 0; }

  // ---- 품기 -----------------------------------------------------------------
  // 문제를 맞혔다(배틀·리그·시험). 저장은 부른 쪽에서 한다
  warm() { const e = this.egg; if (!e || e.n >= e.need) return; const was = crackOf(e); e.n++; this.news = crackOf(e) > was ? 'crack' : 'warm'; this.chip(); }
  // 문제창 위의 알 단추: 앞으로 맞힐 문제 수
  chip() {
    const el = $('egg-chip'), e = this.egg; if (!el) return; el.classList.toggle('hidden', !e); if (!e) return; const n = this.left;
    el.innerHTML = `<img src="${eggUrl(EGG_DEFS.get(e.id).type, crackOf(e))}" alt="" />${n || '!'}`; el.classList.toggle('soon', n <= 3); el.setAttribute('aria-label', n ? `포켓몬 알. ${n}문제 더 맞히면 깨어나요` : '포켓몬 알. 곧 깨어나요');
  }
  // 새 문제가 나왔다: 방금 따뜻해진 알이 콩 뛰고, 금이 갔으면 알려 준다
  show() {
    const el = $('egg-chip'), m = this.news; this.news = ''; if (!m || !el || !this.egg) return; el.dataset.say = m === 'crack' ? (this.left ? '금이 갔다!' : '깨어난다!') : ''; el.classList.remove('warm', 'crack'); void el.offsetWidth; el.classList.add(m);
    if (m === 'crack') sfx.cue('crack', 1);
  }

  // ---- 받기·찾기 ---------------------------------------------------------------
  // 게임을 시작할 때: 다 된 알이 기다리면 먼저 깨운다(이어 할 배틀이 있으면 busy → 그 배틀이 끝난 다음에). 알을 받은 적이 없으면 오박사님이 첫 알을 맡긴다
  gift(done, busy) {
    const s = this.state, e = this.egg; if (e && e.n >= e.need && !busy) { this.hatch(done); return; } if (s.hatched || (s.totalCorrect || 0) < FIRST) { done(); return; }
    s.hatched = {}; this.gave = true; const egg = (s.egg = newEgg(s)); storage.save(s); this.chip();
    this.g._openTeach('🥚 오박사님이 알을 맡겼어요!', `<div class="egg-big"><img src="${eggUrl(EGG_DEFS.get(egg.id).type, 0, 256)}" alt="" /></div><div class="teach-explain td-text">문제를 맞힐 때마다 알이 따뜻해져요.<br><b>${egg.need}문제</b>를 맞히면 <b>아기 포켓몬</b>이 깨어나요!<br>누가 태어날까요?</div>`,
      '소중히 돌볼게요! ▶', done, null, null, `오박사님이 포켓몬 알을 맡겼어! 문제를 맞힐 때마다 알이 따뜻해져. ${egg.need}문제를 맞히면 아기 포켓몬이 깨어나. 누가 태어날까?`);
  }
  // 배틀이 끝나고 다음 배틀로 가기 전에 부른다. 깨어날 알이나 새로 찾은 알이 있으면 보여 준 뒤에 then으로 이어 간다
  hold(then) {
    const s = this.state, e = this.egg, foe = this.g.enemy; if (foe && this.seen === foe) return false; this.seen = foe;
    if (e) { if (e.n < e.need) return false; this.hatch(then); return true; }
    if (!s.hatched) { if ((s.totalCorrect || 0) < FIRST) return false; this.gift(then); return true; }
    if (s.eggRest > 0) { s.eggRest--; return false; } this.find(then); return true;
  }
  find(then) {
    const g = this.g, s = this.state, e = (s.egg = newEgg(s)), r = this.start('find', then); storage.save(s);
    r.show = g.scene.egg(EGG_DEFS.get(e.id).type); g.showMessage('앗! 포켓몬 알이 있다!', '#ffe27a', 2000); this.later(r, 950, () => this.ask('톡! 알을 데려가자'));
  }

  // ---- 깨우기 -----------------------------------------------------------------
  hatch(then) {
    const g = this.g, e = this.egg, r = this.start('hatch', then), d = C.getCreatureDef('egg', e.id); r.def = e.shiny ? { ...d, shiny: true } : d;
    r.show = g.scene.egg(d.type); g.scene.preload(r.def); g.showMessage('어? 알이 움직인다!', '#ffe27a', 2000); this.later(r, 950, () => this.ask('톡톡! 알을 두드려 봐'));
  }
  start(kind, then) { const g = this.g; this.stop(); g.locked = true; g.hud.show('battle'); $('app').classList.add('hatching'); return (this.run = { kind, then, taps: 0, open: false }); }
  later(r, ms, fn) { setTimeout(() => { if (this.run === r) fn(); }, ms); }
  ask(text) { const el = $('egg-tap'); this.run.open = true; el.innerHTML = `<span><b>${text} 👆</b>${this.run.kind === 'hatch' ? `<i>${'<u></u>'.repeat(TAPS)}</i>` : ''}</span>`; el.classList.remove('hidden'); this.nudge(); }
  nudge() { const r = this.run; clearTimeout(r.wait); r.wait = setTimeout(() => { if (this.run !== r) return; if (this.g.exit.isOpen) this.nudge(); else this.tap(); }, WAIT); }
  tap() {
    const r = this.run, el = $('egg-tap'); if (!r || !r.open) return; r.open = false; r.taps++; if (r.kind === 'find') { el.classList.add('hidden'); clearTimeout(r.wait); this.take(r); return; }
    r.show.tap(); el.querySelectorAll('u').forEach((x, i) => x.classList.toggle('on', i < r.taps)); if (r.taps < TAPS) { this.later(r, 360, () => { r.open = true; }); this.nudge(); return; }
    clearTimeout(r.wait); this.later(r, 420, () => { el.classList.add('hidden'); this.born(r); });
  }
  take(r) { const g = this.g; r.show.join(() => { if (this.run !== r) return; sfx.cue('loot', 1); this.news = 'warm'; this.chip(); g.showMessage(`🥚 포켓몬 알을 얻었다! ${this.left}문제를 맞히면 깨어나요`, '#ffe27a', 2300); this.later(r, 1700, () => this.finish(r)); }); }
  // 껍데기가 깨진다: 저장부터 하고 장면을 보여 준다
  born(r) {
    const g = this.g, s = this.state, e = this.egg, d = r.def, lv = g.wildLevel(), uid = g.addOwned('egg', e.id, false, lv, !!e.shiny); Object.assign(s.owned.find((o) => o.uid === uid), { born: lv, heart: BORN }); s.hatched[e.id] = (s.hatched[e.id] || 0) + 1; s.egg = null; s.eggRest = REST; storage.save(s); this.chip();
    r.show.hatch(d, () => { if (this.run === r) this.card(r, uid, lv); }); this.later(r, 1300, () => { sfx.fanfare(); g.showMessage(`🎉 ${d.shiny ? '색이 다른 ' : ''}${C.josa(d.name, '이', '가')} 태어났다!`, d.shiny ? '#fff29a' : '#ffe27a', 2000); });
  }
  card(r, uid, lv) {
    const g = this.g, d = r.def, line = []; for (let n = C.evolveDef('egg', d.id); n; n = C.evolveDef('egg', n.id)) line.push(n);
    $('born-body').innerHTML = `<div class="egg-big born"><img src="${artUrl(artOf(d))}" alt="" /></div><h2>${d.shiny ? '✨ ' : ''}${d.name} <small>Lv.${lv}</small></h2><p><i class="lg-type" style="background:${C.typeColor(d.type)}">${C.typeLabel(d.type)}</i> 첫 기술 <b>${g.skill.kit(g.state.owned.find((o) => o.uid === uid)).atk[0].name}</b></p>
      <div class="born-line">${line.map((x) => `<span><img src="${artUrl(artOf(x))}" alt="" />${x.name}</span>`).join('➜')}</div><p>Lv.${evoLevel({ born: lv }, d)}에 <b>${line[0].name}</b>${C.josa(line[0].name, '으로', '로').slice(line[0].name.length)} 진화해요!</p>`;
    const go = (lead) => () => { sfx.tap(); $('born-modal').classList.add('hidden'); g._award({}); g._grantSticker(d.shiny ? 3 : 1); r.show.join(() => { if (this.run !== r) return; if (lead) g.swap.lead(uid); else g.showMessage(`🎒 ${C.josa(d.name, '이', '가')} 가방으로 들어갔어요`, '#7fe3e0', 1300); this.later(r, 1300, () => this.finish(r)); }); };
    $('message-banner').classList.remove('show'); $('born-lead').onclick = go(true); $('born-bag').onclick = go(false); $('born-modal').classList.remove('hidden');
  }
  finish(r) { this.stop(); this.g.exit.later(r.then); }
  // 장면을 치운다(끝났거나 다른 지방으로 갔다)
  stop() { const r = this.run; if (r) clearTimeout(r.wait); this.run = null; for (const [id, c] of [['app', 0], ['egg-tap', 1], ['born-modal', 1]]) { const el = $(id); if (el) el.classList.toggle(c ? 'hidden' : 'hatching', !!c); } }

  // ---- 알 창 ------------------------------------------------------------------
  open() {
    const s = this.state, e = this.egg, k = e ? crackOf(e) : 0, d = e && EGG_DEFS.get(e.id), n = this.left;
    $('egg-body').innerHTML = (e ? `<div class="egg-big k${k}"><img src="${eggUrl(d.type, k, 256)}" alt="" /></div><p class="egg-mood">${MOOD[k]}</p><div class="egg-bar"><i style="width:${Math.min(100, (e.n / e.need) * 100)}%"></i></div><p class="egg-left">${n ? `문제를 <b>${n}번</b> 더 맞히면 깨어나요!` : '이제 만날 시간이에요!'}</p><p class="egg-feel">🔎 ${FEEL[d.type]}</p>`
      : `<p class="egg-mood">지금은 품고 있는 알이 없어요.<br>${s.hatched ? '배틀을 하다 보면 새 알을 찾을 수 있어요!' : `문제를 ${FIRST}개 맞히면 오박사님이 알을 맡겨요!`}</p>`)
      + `<h3>알에서 태어난 친구 <b>${hatchedKinds(s)}</b> / ${BABIES.length}</h3><div class="egg-grid">${BABIES.map((id) => { const x = C.getCreatureDef('egg', id), c = (s.hatched || {})[id]; return c ? `<div><img src="${artUrl(id)}" alt="" />${x.name}${c > 1 ? `<em>×${c}</em>` : ''}</div>` : '<div class="no"><b>?</b>???</div>'; }).join('')}</div>`;
    $('egg-modal').classList.remove('hidden'); const box = $('egg-modal').querySelector('.modal-box'); if (box) box.scrollTop = 0;
  }
}
