// 배틀 중 포켓몬 교체. 불리한 상대가 나오면 첫 문제를 내기 전에 누구로 바꿀지 묻고, 그 밖에는 내 정보창(🔄)을 눌러 언제든 바꾼다.
//  - 기회(⏳)도 보던 문제도 그대로다. 상대 체력은 남은 비율을 지킨 채 새 포켓몬의 힘에 맞추므로 달라지는 것은 상성뿐이다.
//    (레벨이 낮은 친구로 바꿔도 손해가 없고, 약한 친구로 상대를 불러낸 뒤 센 친구로 한 번에 이기는 꼼수도 통하지 않는다)
//  - 배틀이 끝나면 원래 함께 다니던 포켓몬이 돌아온다. 돌아올 포켓몬은 state.leadUid에 적어 둔다(교체하지 않았으면 null).
import { effectiveness, josa, typeColor, typeLabel } from './creatures.js';
import { strongTypes } from './data/league.js';
import { artOf, artUrl } from './data/dex.js';
import { sfx } from './audio.js';
import * as storage from './storage.js';

const $ = (id) => document.getElementById(id);
const SHOWN = 12;                 // 고르는 줄에 보여 줄 수(나머지는 가방에서)
const SEND = 680, CHANGE = 1900;  // 새 포켓몬을 내보내는 때 / 교체가 모두 끝나는 때(ms). 장면은 scene.swapAlly
const TAG = (e) => (e > 1 ? '<em class="hi">효과 굉장!</em>' : e < 1 ? '<em class="low">불리해요</em>' : '<em>보통</em>');
const pic = (d) => `<img class="lg-mini" src="${artUrl(artOf(d))}" alt="" />`;
const chip = (t) => `<i class="lg-type" style="background:${typeColor(t)}">${typeLabel(t)}</i>`;

export class Swap {
  constructor(game) {
    this.g = game;
    this.rest = new Map();        // 이번 배틀에서 볼로 돌아간 포켓몬의 체력
    this.then = null;             // 고르는 창이 열려 있을 때, 닫은 뒤 이어서 할 일
    this.sel = null;              // 고르는 창에서 고른 포켓몬
    this.next = null;             // 공격이 끝나면 내보낼 포켓몬(가방에서 고른 경우)
    this.now = null;              // 지금 하고 있는 교체(그 사이 지방을 바꾸면 비워진다)
    const on = (id, fn) => { const el = $(id); if (el) el.onclick = fn; };
    on('ally-panel', () => this.tap());
    on('swap-stay', () => { sfx.tap(); this.stay(); });
    on('swap-go', () => { sfx.tap(); this.go(); });
  }
  get state() { return this.g.state; }
  get isOpen() { return !!this.then; }
  // 배틀마다 먼저 나오는 포켓몬
  get leadUid() { const s = this.state; return this.next != null ? this.next : s.leadUid != null ? s.leadUid : s.activeUid; }
  get live() { const f = this.g.enemy; return !!f && !f.boss && f.energy > 0 && !f.over; }      // 보스 배틀에서는 셋이 저절로 번갈아 나간다(boss.js)

  // ---- 상성 -----------------------------------------------------------------
  // 이 포켓몬의 공격이 지금 상대에게 몇 배로 통하는지
  eff(o) { const d = o && this.g.displayDef(o), f = this.g.enemy; return d && f ? effectiveness(d.type, f.def.type) : 1; }
  // 바꿀 수 있는 포켓몬. 공격이 잘 통하는 순서로, 같으면 덜 아프게 맞는 순서로. 같은 종류는 가장 센 하나만.
  list() {
    const g = this.g, f = g.enemy, me = g.activeOwned(), key = (o) => o.speciesId + (o.form || ''), seen = new Set(me ? [key(me)] : []);
    return g.state.owned.filter((o) => o !== me).map((o) => ({ o, d: g.displayDef(o) })).filter((x) => x.d).map((x) => ({ ...x, e: effectiveness(x.d.type, f.def.type), hurt: g.hurtBy(x.o, f) }))
      .sort((a, b) => b.e - a.e || a.hurt - b.hurt || b.o.lv - a.o.lv).filter((x) => !seen.has(key(x.o)) && seen.add(key(x.o)));
  }
  // 지금 불리한데 더 잘 싸울 친구가 있는지
  bad() { const e = this.eff(this.g.activeOwned()); if (e >= 1) return false; const best = this.list()[0]; return !!best && best.e > e; }
  // 가방의 포켓몬 칸에 붙일 표시: 지금 싸우는지, 지금 상대에게 유리한지
  tag(o) { const b = this.g.boss.foe; if (b && !b.over && b.boss.team.some((t) => t.uid === o.uid)) return '<div class="pfit"><em>배틀 중</em></div>'; if (!this.live) return ''; const e = this.eff(o); return `<div class="pfit">${o === this.g.activeOwned() ? '<em>배틀 중</em>' : ''}${e === 1 ? '' : TAG(e)}</div>`; }
  // 이 포켓몬이 나갔을 때 상대의 가득 찬 체력
  full(o, d, f = this.g.enemy) { return f.trainer ? this.g.league.energy(o, d, f.def) : Math.max(40, Math.round(this.g.avgDmg(o, f.lv) * f.hits)); }
  // 이 포켓몬이면 정답 몇 번쯤에 이기는지
  need({ o, d, e }) { const f = this.g.enemy; return Math.max(1, Math.ceil(((f.energy / f.maxEnergy) * this.full(o, d)) / (24 * e * this.g._power(o, f.lv) * (f.boost || 1)))); }

  // ---- 내 정보창의 교체 단추 -----------------------------------------------------
  refresh() {
    const b = $('swap-btn'); if (!b) return; const can = this.live && !this.g.power.on && this.list().length > 0; b.classList.toggle('hidden', !can); if (!can) return;
    const bad = this.bad(), good = this.eff(this.g.activeOwned()) > 1; b.classList.toggle('bad', bad); b.classList.toggle('good', good);
    b.innerHTML = `${bad ? '<em>불리해요!</em> ' : good ? '<em>유리해요!</em> ' : ''}<b>🔄 교체</b>`;
  }
  // 문제를 푸는 중에 눌렀다 → 고르고 나면 보던 문제로 돌아온다
  tap() { const g = this.g; if (g.locked || g.power.on || g.hud.mode !== 'quiz' || !this.live || !this.list().length) return; sfx.tap(); this.open(this.sameQuestion()); }
  sameQuestion() {
    const g = this.g, t0 = performance.now();
    return () => { g.qStart += performance.now() - t0; g.locked = false; g.hud.show('quiz'); g.refreshTransformBtn(); g.bag.refresh(); this.refresh(); };   // 고르는 데 쓴 시간은 푼 시간에서 뺀다
  }

  // 문제를 내기 직전에 부른다. 할 일이 있으면 true(끝나면 문제로 이어진다): 가방에서 고른 포켓몬 내보내기 / 불리한 상대를 처음 만났을 때 묻기
  before() {
    const g = this.g, f = g.enemy, go = () => g.nextQuestion(); if (!this.live) return false;
    if (this.next != null) { const uid = this.next; this.next = null; if (uid !== this.state.activeUid) { this.play(uid, go, true); return true; } }
    if (f.asked || !this.bad()) return false; f.asked = true;
    g.showMessage(`${josa(g.activeDef().name, '이', '가')} 불리해! 바꿔 볼까?`, '#ffb14a', 2400); this.open(go); return true;
  }

  // ---- 고르는 창 --------------------------------------------------------------
  open(then) {
    const g = this.g, list = this.list(); this.then = then; g.locked = true; this.sel = list[0].o.uid; $('transform-btn').classList.add('hidden');
    $('swap-dock').classList.remove('hidden'); this.draw(list); $('swap-row').scrollLeft = 0; g.hud.show('swap');
  }
  close() { this.then = null; const d = $('swap-dock'); if (d) d.classList.add('hidden'); }
  stay() { const then = this.then; if (!then) return; this.close(); then(); }
  go() { const then = this.then; if (!then) return; this.close(); this.play(this.sel, then); }

  draw(all = this.list()) {
    const g = this.g, f = g.enemy, me = g.activeDef(), strong = strongTypes(f.def.type), row = $('swap-row'), t = typeLabel(f.def.type);
    $('swap-tip').innerHTML = `${chip(f.def.type)} 타입에는 ${strong.map(chip).join('')} 타입이 강해요!<button class="lg-say" aria-label="읽어 주기">🔊</button>`;
    $('swap-tip').querySelector('.lg-say').onclick = () => { sfx.tap(); g.speakTeach(`상대는 ${t} 타입이야. ${t} 타입에는 ${strong.map(typeLabel).join(', ')} 타입이 강해. 누구로 바꿀까?`); };
    row.innerHTML = all.slice(0, SHOWN).map((x) => `<button class="lg-pick" data-u="${x.o.uid}">${pic(x.d)}<b>${x.d.name}</b><span>Lv.${x.o.lv} ${chip(x.d.type)}</span>${TAG(x.e)}</button>`).join('') + (all.length > SHOWN ? `<button class="lg-pick lg-more">모두 보기<br>${g.state.owned.length}마리</button>` : '');
    row.querySelectorAll('.lg-pick[data-u]').forEach((b) => { b.onclick = () => { sfx.tap(); this.sel = +b.dataset.u; this.pick(all); }; });
    const more = row.querySelector('.lg-more'); if (more) more.onclick = () => { sfx.tap(); g.bag.open('mon'); };
    $('swap-stay').innerHTML = `${pic(me)}<span>그대로${TAG(this.eff(g.activeOwned()))}</span>`; this.pick(all);
  }
  pick(all) {
    const x = all.find((y) => y.o.uid === this.sel) || all[0]; $('swap-row').querySelectorAll('.lg-pick').forEach((b) => b.classList.toggle('on', b.dataset.u === String(x.o.uid)));
    $('swap-go').innerHTML = `🔄 교체!<small>정답 ${this.need(x)}번쯤이면 이겨요</small>`; this.g.scene.preload(x.d);     // 그림을 미리 받아 두면 볼에서 바로 나온다
  }

  // ---- 바꾸기 ----------------------------------------------------------------
  // 지금 포켓몬이 볼로 돌아오고 uid가 나온다. stayOn: 배틀이 끝나도 계속 함께 다닌다(가방에서 고른 경우)
  play(uid, then, stayOn = false) {
    const g = this.g, s = this.state, f = g.enemy, out = g.activeDef(), me = (this.now = {}), on = () => this.now === me && g.enemy === f;
    this.rest.set(s.activeUid, g.allyHP); const lead = s.leadUid != null ? s.leadUid : s.activeUid; s.leadUid = stayOn || uid === lead ? null : lead; s.activeUid = uid;
    const o = g.activeOwned(), d = g.activeDef(), full = this.full(o, d); f.energy = (f.energy / f.maxEnergy) * full; f.maxEnergy = full; g.allyHP = this.rest.has(uid) ? this.rest.get(uid) : 100;
    if (g.league.match) g.league.match.mine.add(uid); storage.save(s);
    g.locked = true; g.hud.show('battle'); g.showMessage(`돌아와, ${out.name}!`, '#fff', SEND); g.scene.swapAlly(d);
    setTimeout(() => { if (!on()) return; g.showAlly(g.allyHP); g.showMessage(`가라, ${d.name}!`, '#7fe3e0', 1150); }, SEND);
    setTimeout(() => { if (!on()) return; this.now = null; const u = this.next; this.next = null; if (u != null && u !== uid) this.play(u, then, true); else then(); }, CHANGE);
  }

  // 가방에서 함께 다닐 포켓몬을 골랐다. 이제부터 배틀마다 이 포켓몬이 먼저 나온다.
  lead(uid) {
    const g = this.g, s = this.state, then = this.then, was = this.leadUid; if (then) this.close();                                  // 고르는 창의 '모두 보기'로 왔을 수도 있다
    if (g.boss.on) { s.leadUid = uid === s.activeUid ? null : uid; storage.save(s); if (uid !== was) g.showMessage('보스 배틀이 끝나면 함께 가자!', '#7fe3e0', 1500); return; }
    if (this.live && uid !== s.activeUid) {
      if (then || (!g.locked && !g.power.on)) this.play(uid, then || this.sameQuestion(), true);
      else { this.next = uid; g.showMessage('공격이 끝나면 나갈게!', '#7fe3e0', 1300); }
      return;
    }
    this.next = null; s.leadUid = null; if (uid !== s.activeUid) { s.activeUid = uid; g.setActiveAlly(); } storage.save(s);
    if (uid !== was) g.showMessage(`${g.activeDef().name}, 가자!`, '#7fe3e0', 1000); if (then) then();
  }

  // 저장해 둔 배틀로 돌아왔다: 그때 싸우던 포켓몬을 내보내고, 쉬던 포켓몬의 체력을 되살린다
  put({ uid, rest }) { const s = this.state; this.rest = new Map(rest); if (uid !== s.activeUid && s.owned.some((o) => o.uid === uid)) { s.leadUid = s.activeUid; s.activeUid = uid; } }

  // 새 배틀을 시작하기 전: 교체했던 포켓몬은 쉬고 원래 포켓몬이 돌아온다. 돌아왔으면 그 포켓몬의 체력을 돌려준다(화면은 부른 쪽에서 맞춘다).
  home() {
    const s = this.state, uid = this.leadUid, hp = this.rest.get(uid), back = uid !== s.activeUid && s.owned.some((o) => o.uid === uid), team = this.g.boss.leave();      // 보스와 싸운 셋이 서 있었으면 혼자 다시 선다
    this.close(); this.next = this.now = null; this.rest.clear(); s.leadUid = null; if (!back) return team ? 100 : null; s.activeUid = uid; return hp == null ? 100 : hp;
  }
}
