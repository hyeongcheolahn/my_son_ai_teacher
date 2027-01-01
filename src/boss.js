// 보스 배틀(👑): 배틀을 여러 번 이기면 커다란 전설의 포켓몬이 나타난다. 내 포켓몬 셋이 한 문제씩 번갈아 앞에 나가 싸우고, 정답이 셋 모이면 합동 공격을 한다.
//  - 배틀 자체는 전설의 야생 배틀과 같다(g.enemy). 다른 점은 foe.boss = { team: [{ uid, hp }], stars, at } 에 적고, 저장과 이어 하기는 keep.js가 그대로 맡는다.
//  - 앞에 선 포켓몬이 state.activeUid다 → 공격·회복·경험치·변신은 모두 그 포켓몬에게 간다. 함께 다니던 포켓몬은 교체할 때처럼 state.leadUid에 적어 두고, 다음 배틀에 돌아온다(swap.home).
//  - state.boss = { wait: 앞으로 이겨야 할 배틀 수, id: 기다리는 보스, tries: 그 보스에게 진 횟수, n: 이긴 횟수, wins: { 보스: 이긴 횟수 } }
import { effectiveness, josa, typeColor, typeLabel } from './creatures.js';
import { AGAIN, BOSSES, EVERY, FIRST, JOINT, LATER, MARKS, STARS, TEAM, THROWS, TURNS, UNIT, XP, beaten, choose, force, hpOf, pain, pool } from './data/boss.js';
import { WON } from './data/care.js';
import { artOf, artUrl } from './data/dex.js';
import { strongTypes } from './data/league.js';
import { sfx } from './audio.js';
import * as storage from './storage.js';

const $ = (id) => document.getElementById(id);
const SHOWN = 12;                                         // 도전장에 먼저 보여 줄 마릿수(그다음은 '모두 보기')
const READY = 15;                                         // 문제를 이만큼은 맞혀 본 다음에
const TAG = (e) => (e > 1 ? '<em class="hi">효과 굉장!</em>' : e < 1 ? '<em class="low">불리해요</em>' : '<em>보통</em>');
const pic = (d, c = 'lg-mini') => `<img class="${c}" src="${artUrl(artOf(d))}" alt="${d.name}" />`;
const chip = (t) => `<i class="lg-type" style="background:${typeColor(t)}">${typeLabel(t)}</i>`;

export class Boss {
  constructor(game) {
    this.g = game; this.then = null; this.seen = null;    // then: 도전장이 열려 있을 때, '나중에'를 누르면 이어서 할 일. seen: 이미 물어본 배틀
    this.team = [];                                       // 도전장에서 고른 셋(앞에 나갈 차례대로)
    const on = (id, fn) => { const el = $(id); if (el) el.onclick = () => { sfx.tap(); fn(); }; };
    on('boss-go', () => this.go()); on('boss-later', () => this.later());
  }
  get state() { return this.g.state; }
  get rec() { const s = this.state, r = s.boss; return r && typeof r === 'object' && Number.isFinite(r.wait) ? r : (s.boss = { wait: FIRST, id: null, tries: 0, n: 0, wins: {} }); }
  get foe() { const f = this.g.enemy; return f && f.boss ? f : null; }                    // 지금 싸우는 보스
  get on() { return !!this.foe; }
  mon(uid) { return this.state.owned.find((o) => o.uid === uid); }
  get front() { const f = this.foe; return f && f.boss.team.find((t) => t.uid === this.state.activeUid); }

  // ---- 나타나기까지 -----------------------------------------------------------
  // 배틀을 이겼다(야생 · 리그)
  tick() {
    const r = this.rec; if (r.wait <= 0) return; r.wait--; if (r.wait === 1 && this.state.owned.length >= TEAM) this.g._enqueueToast({ icon: '👑', title: '보스가 다가온다!', name: '배틀을 한 번 더 이기면 만나요', color: '#ffd23f' });
  }
  // 도전할 수 있는지: 포켓몬이 셋 이상이고, 졸업 시험이나 우두머리가 기다리지 않고, 다른 지방에 싸우다 만 보스가 없을 때
  get ready() { const g = this.g, s = this.state; return s.owned.length >= TEAM && (s.totalCorrect || 0) >= READY && !g.graduating() && !g.engine.gates().length && !Object.values(s.battle || {}).some((b) => b && b.boss); }
  // 미션 창에 적는 한 줄
  get hint() {
    const s = this.state, n = this.rec.wait; if (this.on) return ''; if (s.owned.length < TEAM) return '포켓몬을 세 마리 모으면 <b>보스</b>에게 도전할 수 있어요!';
    return n > 0 ? `배틀을 <b>${n}번</b> 더 이기면 <b>보스</b>가 나타나요!` : '이 배틀이 끝나면 <b>보스</b>가 나타날지도 몰라요!';
  }
  // 배틀이 끝나고 다음 배틀로 가기 전에 부른다. 보스가 나타날 때가 됐으면 도전장을 보여 준다
  hold(then) { const f = this.g.enemy; if (!f || this.seen === f) return false; this.seen = f; if (f.busy || this.rec.wait > 0 || !this.ready) return false; this.open(then); return true; }

  // ---- 도전장 ----------------------------------------------------------------
  // 함께 다니던 포켓몬(lead)이 맨 앞, 그다음은 보스에게 잘 통하는 순서, 같으면 덜 아프게 맞는 순서, 레벨 순서. 같은 종류는 하나만(세 마리가 안 되면 모두)
  list(def, lead) {
    const g = this.g, key = (o) => o.speciesId + (o.form || ''), me = this.mon(lead), seen = new Set(me ? [key(me)] : []);
    const all = this.state.owned.map((o) => ({ o, d: g.displayDef(o) })).filter((x) => x.d).map((x) => ({ ...x, e: effectiveness(x.d.type, def.type), hurt: effectiveness(def.type, x.d.type) })).sort((a, b) => (b.o === me) - (a.o === me) || b.e - a.e || a.hurt - b.hurt || b.o.lv - a.o.lv);
    const one = all.filter((x) => x.o === me || (!seen.has(key(x.o)) && seen.add(key(x.o)))); return one.length >= TEAM ? one : all;
  }
  // 기다리던 보스가 이 지방에도 있으면 그 보스, 아니면 새로 고른다
  pickDef() { const s = this.state, r = this.rec, at = s.currentSubject, old = r.id && pool(s, at).find((d) => d.id === r.id); if (old) return old; const d = choose(s, at, r.wins); r.tries = 0; r.id = d.id; return d; }
  // 다른 전설과 같은 레벨. 내 포켓몬들이 더 자랐으면 그만큼 보스도 강하다(레벨은 이름표와 잡은 뒤의 레벨에만 쓰인다)
  level() { const top = this.state.owned.map((o) => o.lv || 1).sort((a, b) => b - a).slice(0, TEAM), avg = top.reduce((a, b) => a + b, 0) / Math.max(1, top.length); return Math.max(Math.round(Math.max(1, this.g.engine.baseCount() - 1) * 1.5) + 8, Math.round(avg)); }

  open(then) {
    const g = this.g, s = this.state, r = this.rec, d = (this.def = this.pickDef()), all = (this.all = this.list(d, g.swap.leadUid)); this.then = then; g.locked = true; this.team = all.slice(0, TEAM).map((x) => x.o.uid); this.picked = [];
    storage.save(s); this.lv = this.level(); const strong = strongTypes(d.type), won = beaten(s), name = josa(d.name, '이', '가'), again = r.tries > 0, box = $('boss-modal'); box.style.setProperty('--tc', typeColor(d.type)); $('boss-art').src = artUrl(artOf(d)); $('boss-art').alt = d.name;
    $('boss-body').innerHTML = `<h2>${again ? `${name} 다시 나타났다!` : `커다란 ${name} 나타났다!`}</h2><p class="bs-lv"><b>Lv.${this.lv}</b> ${chip(d.type)}</p>
      <p class="bs-how">${again ? '지난번에 싸워서 조금 지쳐 있어요. 이번엔 이길 수 있어요!' : s.bossTry ? '세 마리가 힘을 합쳐 싸워요!' : '세 마리가 <b>한 문제씩 번갈아</b> 싸워요. <br>정답을 맞히면 ⭐이 모이고, <b>별 세 개</b>면 <b>합동 공격</b>!'}</p>
      <div class="lg-strong bs-tip">${chip(d.type)} 타입에는 ${strong.map(chip).join('')} 타입이 강해요!</div>
      <h3>함께 싸울 셋 <small>눌러서 바꿔요</small></h3><div id="boss-row" class="lg-mine"></div>
      <div class="bs-rec">👑 이긴 보스 <b>${won.length}</b> / ${BOSSES.length}<span>${BOSSES.map((b) => pic(b, won.includes(b) ? '' : 'no')).join('')}</span></div>`;
    const say = () => g.speakTeach(`${again ? `${name} 다시 나타났어! 이번엔 이길 수 있어!` : `커다란 ${name} 나타났어! 포켓몬 세 마리가 힘을 합쳐 싸우자!`} ${typeLabel(d.type)} 타입에는 ${strong.map(typeLabel).join(', ')} 타입이 강해.${s.bossTry ? '' : ' 정답을 맞히면 별이 모이고, 별 세 개가 모이면 합동 공격이 나가!'}`, `${again ? '보스가 다시 나타났어! 이번엔 이길 수 있어!' : '커다란 보스가 나타났어! 포켓몬 세 마리가 힘을 합쳐 싸우자!'} ${typeLabel(d.type)} 타입에는 ${strong.map(typeLabel).join(', ')} 타입이 강해.${s.bossTry ? '' : ' 정답을 맞히면 별이 모이고, 별 세 개가 모이면 합동 공격이 나가!'}`);
    $('boss-say').onclick = () => { sfx.tap(); say(); }; this.row();
    box.classList.remove('hidden'); box.querySelector('.modal-box').scrollTop = 0; g.scene.say('roar'); if (!sfx.isMuted()) setTimeout(() => { if (this.then) say(); }, 1100);
  }
  row(more = false) {
    const all = this.all, list = more ? all : all.slice(0, SHOWN), row = $('boss-row'); row.innerHTML = list.map((x) => `<button class="lg-pick" data-u="${x.o.uid}">${pic(x.d)}<b>${x.d.name}</b><span>Lv.${x.o.lv} ${chip(x.d.type)}</span>${TAG(x.e)}</button>`).join('') + (list.length < all.length ? `<button class="lg-pick lg-more">모두 보기<br>${all.length}마리</button>` : '');
    row.querySelectorAll('.lg-pick').forEach((b) => { b.onclick = () => { sfx.tap(); if (b.dataset.u) this.choose(+b.dataset.u); else this.row(true); }; }); this.mark();
  }
  // 언제나 셋이 골라져 있다. 새로 누르면 저절로 골라졌던 친구가 뒤에서부터 빠지고, 셋 다 직접 골랐으면 먼저 고른 친구가 빠진다(세 번 누르면 원하는 셋이 된다)
  choose(uid) { this.picked = [...this.picked.filter((u) => u !== uid), uid]; if (!this.team.includes(uid)) { const out = [...this.team].reverse().find((u) => !this.picked.includes(u)) ?? this.picked.find((u) => this.team.includes(u)); this.team = [...this.team.filter((u) => u !== out), uid]; } this.mark(); }
  mark() { $('boss-body').querySelectorAll('.lg-pick').forEach((b) => { const i = this.team.indexOf(+b.dataset.u); b.classList.toggle('on', i >= 0); if (i >= 0) b.dataset.n = i + 1; else delete b.dataset.n; }); for (const x of this.all) if (this.team.includes(x.o.uid)) this.g.scene.preload(x.d); }
  // 창을 닫는다(고르고 나서, 또는 다른 지방으로 갔을 때)
  stop() { const then = this.then; this.then = null; const m = $('boss-modal'); if (m) m.classList.add('hidden'); return then; }
  later() { const then = this.stop(); if (!then) return; this.rec.wait = LATER; storage.save(this.state); this.g.showMessage('좋아, 다음에 도전하자!', '#cdd6ee', 1200); then(); }
  go() { if (!this.then) return; this.stop(); this.start(this.team.slice()); }

  // ---- 배틀 -----------------------------------------------------------------
  start(uids) {
    const g = this.g, s = this.state, r = this.rec, def = { ...this.def, boss: true }, hp = hpOf(r.tries); g.swap.home(); g.locked = true; const lead = s.activeUid;
    const f = (g.enemy = { at: s.currentSubject, def, lv: this.lv, energy: hp, maxEnergy: hp, hits: 6, isLegendary: true, graduation: false, turnsLeft: TURNS, maxTurns: TURNS, throwsLeft: THROWS, maxThrows: THROWS, asked: true, boss: { team: uids.map((uid) => ({ uid, hp: 100 })), stars: 0, at: 0 } });
    this.lead(uids[0], lead); s.dexSeen[def.id] = true; s.bossTry = (s.bossTry || 0) + 1; storage.save(s); g.bag.closeCatch(); $('transform-btn').classList.add('hidden'); g.hud.show('battle'); this.enter(100); g.showEnemy(); $('app').classList.add('calling'); const on = () => g.enemy === f;
    g.showMessage(`가자! ${uids.map((u) => g.displayDef(this.mon(u)).name).join(' · ')}!`, '#7fe3e0', 1500);
    setTimeout(() => { if (!on()) return; $('app').classList.remove('calling'); g.scene.spawnEnemy(def); g.showMessage(`👑 커다란 ${josa(def.name, '이', '가')} 나타났다!`, '#ffd23f', 2300); }, 1500);
    setTimeout(() => { if (on()) g.scene.roar(); }, 3500); setTimeout(() => { if (on()) g.nextQuestion(); }, 4800);
  }
  // uid가 앞에 선다. 함께 다니던 포켓몬(was)은 배틀이 끝나면 돌아온다
  lead(uid, was = this.g.swap.leadUid) { const s = this.state; s.activeUid = uid; s.leadUid = uid === was ? null : was; }
  // 서 있는 포켓몬들을 무대에 세우고 화면을 맞춘다
  enter(hp) {
    const g = this.g, me = this.front, up = this.foe.boss.team.filter((t) => t !== me && t.hp > 0); g.scene.party([me, ...up].map((t) => ({ key: t.uid, def: g.displayDef(this.mon(t.uid)) }))); $('app').classList.add('boss'); g.showAlly(hp); this.draw();
  }
  // 무대를 떠난다(다음 배틀이 시작되거나 다른 지방으로 갔을 때, swap.home에서). 무대에 셋이 서 있었으면 true
  leave() { const sc = this.g.scene, had = !!sc.mates; sc.solo(); $('app').classList.remove('boss', 'calling'); $('boss-team').classList.add('hidden'); if (had) $('enemy-team').className = 'hidden'; return had; }

  // 문제를 내기 직전: 한 문제를 풀 때마다 다음 친구가 앞으로 나온다
  before() {
    const f = this.foe; if (!f) return; const g = this.g, b = f.boss, me = this.front, used = f.used || 0; if (b.at === used && me && me.hp > 0) return; b.at = used;
    const i = b.team.indexOf(me), n = b.team.length; let to = null; for (let k = 1; k <= n && !to; k++) { const t = b.team[(i + k + n) % n]; if (t.hp > 0) to = t; } if (!to || to === me) return;
    if (me && me.hp > 0) me.hp = Math.max(1, g.allyHP); this.lead(to.uid); g.scene.front(to.uid); g.showAlly(to.hp); this.draw();
  }

  // 앞에 선 포켓몬의 공격 한 번. eff: 상성, power: 센 기술이면 2
  damage(eff, power) { const f = this.foe; return UNIT * (0.93 + Math.random() * 0.14) * force(eff) * (f.boost || 1) * power; }
  hurt(eff) { return pain(eff); }
  // 체력 한 칸이 깨졌으면 휘청거린다
  cracked(was) { const f = this.foe, k = (e) => Math.ceil((e / f.maxEnergy) * MARKS - 1e-6); if (f.energy <= 0 || k(f.energy) === k(was)) return; setTimeout(() => { if (this.foe === f && f.energy > 0) this.g.scene.stagger(); }, 620); }
  // 공격이 끝났다: 별을 채우고(센 기술은 둘), 다 모이면 합동 공격을 한 다음 done으로 이어 간다
  after(hard, done) {
    const f = this.foe, b = f.boss; if (f.energy <= 0) { done(true); return; } const was = b.stars; b.stars = Math.min(STARS, was + (hard ? 2 : 1)); this.draw(was); this.g.scene.say('star', b.stars);
    if (b.stars < STARS) done(true); else setTimeout(() => { if (this.foe === f) this.joint(f, done); else done(false); }, 420);
  }
  joint(f, done) {
    const g = this.g, b = f.boss, up = b.team.filter((t) => (t === this.front ? g.allyHP : t.hp) > 0), defs = up.map((t) => g.displayDef(this.mon(t.uid))), dmg = UNIT * JOINT * (0.95 + Math.random() * 0.1), type = g.activeDef().type; g.hud.show('battle'); g.showMessage('⭐⭐⭐ 합동 공격!', '#ffd23f', 1900); sfx.cutin();
    setTimeout(() => {
      if (g.enemy !== f) { done(false); return; } b.stars = 0; this.draw();
      let run = null; const r = g.scene.joint(() => {
        if (g.enemy !== f) return; const was = f.energy; sfx.hit(type, 1.6, true); f.energy = Math.max(0, was - dmg); if (run) run.hit(); else g.setEnemyEnergy(true); if (f.energy <= 0) g.downed(f, Math.max(900, r.total - r.impact - 250)); else this.cracked(was);
      }, (k) => { if (run) run.beat(k); }); run = g.hits(f, dmg, { ...r, type, big: true });
      setTimeout(() => done(g.enemy === f), Math.max(r.impact + 700, r.total - 250));
    }, g.hud.cutTeam(defs, '합동 공격'));
  }
  // 앞에 선 포켓몬이 쓰러졌다: 쉬러 가고 다음 친구가 나온다. 모두 쓰러지면 남은 기회가 없어진다(→ lose)
  fell(f) {
    const g = this.g, me = this.front, nm = g.activeDef().name; f.fainted = true; if (me) me.hp = 0; g.allyHP = 0; g.scene.faint(g.scene.ally); this.draw(); const up = f.boss.team.filter((t) => t.hp > 0).length; if (!up) f.turnsLeft = 0;
    setTimeout(() => { if (this.foe === f) g.showMessage(up ? `${josa(nm, '은', '는')} 잠깐 쉴게! 남은 친구 ${up}마리!` : '세 마리가 모두 지쳤어…', up ? '#7fe3e0' : '#9fb3e0', 1500); }, 500);
  }

  // ---- 끝 -------------------------------------------------------------------
  // 이겼다(bag.won에서 딱 한 번). 볼을 던지는 것은 그다음이다
  won(f) {
    const g = this.g, s = this.state, r = this.rec, id = f.def.id; r.wins = r.wins || {}; r.wins[id] = (r.wins[id] || 0) + 1; r.n = (r.n || 0) + 1; r.wait = EVERY; r.id = null; r.tries = 0; g.bag.roll(100, { lucky: true }); g.scene.cheer(); sfx.fanfare();
    for (const t of f.boss.team) { const o = this.mon(t.uid); if (!o) continue; this.grow(o); if (o.uid !== s.activeUid) g.care.add(o, WON); }      // 앞에 선 포켓몬의 하트는 care.won이 이미 올렸다
    g._grantSticker(2); g._award({}); storage.save(s);
  }
  // 앞에 선 포켓몬은 늘 하던 대로, 곁의 포켓몬은 레벨이 오르면 알림 카드로
  grow(o) {
    const g = this.g; if (o.uid === this.state.activeUid) { g.gainXp(XP); return; } const was = g.skill.kit(o); if (!g.grow(o, XP)) return;
    const d = g.displayDef(o); g._enqueueToast({ icon: pic(d), title: '⬆️ 레벨 업!', name: `${d.name} Lv.${o.lv}`, color: '#ffd23f' }); g.skill.learned(o, was);
  }
  // 기회를 다 썼거나 셋이 모두 지쳤다: 보스가 떠난다. 잃는 것은 없고, 다음에는 조금 지친 채로 다시 나타난다
  lose() {
    const g = this.g, s = this.state, r = this.rec, f = this.foe; if (!f) return; const near = f.energy <= f.maxEnergy * 0.4; g.locked = true; f.over = true; r.wait = AGAIN; r.id = f.def.id; r.tries = (r.tries || 0) + 1; storage.save(s); g.hud.show('battle'); g.bag.closeCatch(); $('transform-btn').classList.add('hidden');
    g.showMessage(`${josa(f.def.name, '이', '가')} 하늘로 돌아갔다…`, '#9fb3e0', 1900);
    g.scene.fleeEnemy(() => setTimeout(() => {
      if (g.enemy !== f) return; g.showMessage(near ? '아깝다! 거의 다 이겼어! 💪' : '잘 싸웠어! 또 도전하자! 💪', '#7fe3e0', 2200); g.bag.roll(100, { side: 'center' });
      setTimeout(() => { if (g.enemy === f) g.exit.later(() => g.betweenBattle()); }, 2100);
    }, 300));
  }

  // ---- 이어 하기(keep.js) -------------------------------------------------------
  // 저장된 팀을 확인한다. 없는 포켓몬은 빼고, 싸울 포켓몬이 없으면 null
  restore({ team, stars, at }, uid) {
    const list = (Array.isArray(team) ? team : []).filter((t) => t && this.mon(t.uid) && Number.isFinite(t.hp)).map((t) => ({ uid: t.uid, hp: Math.max(0, Math.min(100, t.hp)) })), me = list.find((t) => t.uid === uid && t.hp > 0) || list.find((t) => t.hp > 0); if (!me) return null;
    return { boss: { team: list, stars: Math.max(0, Math.min(STARS - 1, stars | 0)), at: at | 0 }, uid: me.uid };
  }

  // ---- 화면 -----------------------------------------------------------------
  // 내 정보창의 작은 그림 셋, 보스 정보창 아래의 별 셋. was: 새로 채운 별을 튀어 오르게
  draw(was = STARS) {
    const f = this.foe, box = $('boss-team'), g = this.g; if (!box || !f) return; box.classList.remove('hidden');
    box.innerHTML = f.boss.team.map((t) => { const me = t.uid === this.state.activeUid, hp = t.hp, d = g.displayDef(this.mon(t.uid));       // 앞에 선 포켓몬의 체력은 위의 큰 체력바에 있다
      return `<div class="${me ? 'on' : ''}${hp > 0 ? '' : ' out'}">${pic(d, '')}<i><u data-lv="${hp > 50 ? 'hi' : hp > 20 ? 'mid' : 'low'}" style="width:${hp}%"></u></i></div>`; }).join('');
    const st = $('enemy-team'); if (st) { st.className = 'stars'; st.innerHTML = this.stars(was); }
  }
  stars(was = STARS) { const n = this.foe.boss.stars; return `<b>합동 공격</b>${Array.from({ length: STARS }, (_, i) => `<s class="${i < n ? 'on' : ''}${i < n && i >= was ? ' pop' : ''}">★</s>`).join('')}`; }
}
