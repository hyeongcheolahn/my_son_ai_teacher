import { BattleScene } from './scene.js';
import { mathQuestion, qKey } from './mathengine.js';
import { makeEngine, renderStages } from './stages.js';
import * as C from './creatures.js';
import * as storage from './storage.js';
import { FIND } from './data/items.js';
import { Bag } from './bag.js';
import { Swap } from './swap.js';
import { League, leagueText } from './league.js';
import { Keep } from './keep.js';
import { Exit } from './exit.js';
import { Skill } from './skill.js';
import { evoLevel } from './data/moves.js';
import { Egg } from './egg.js';
import { Mission } from './mission.js';
import { Care } from './care.js';
import { heartsOf } from './data/care.js';
import { Boss } from './boss.js';
import { TIRED } from './data/boss.js';
import { POWER, Power } from './power.js';
import { artOf, artStyle, artUrl, restyleImages, setArtStyle, spareUrl } from './data/dex.js';
import { SHINY_CATCH, SHINY_TURNS, rollShiny } from './data/shiny.js';
import { sfx, playUrl, stopUrl } from './audio.js';
import { requestMotionPermission } from './motion.js';
import { getStrokes } from './data/strokes.js';
import { bankOptions } from './bankq.js';
import { speak, speakSupported, speakFriendly } from './tts.js';
import { buildAnalysis, buildReportText, dayKey } from './analytics.js';
import { explainQuestion, hintQuestion, speakable } from './teach.js';
import { ACHIEVEMENTS, checkAchievements, achievementProgress } from './achievements.js';
import { STICKERS, drawSticker, addSticker, rarityColor, rarityLabel } from './stickers.js';
import { playRandomMiniGame } from './minigames.js';
import { BattleHud } from './hud.js';

const $ = (id) => document.getElementById(id);

const EXAM_N = 5;     // 종합 시험 문항 수
const EXAM_PASS = 4;  // 합격 기준(정답 개수)

// 시계 그림이 없으면 풀 수 없는 문제들(예전에는 복습 목록에 그림 없이 저장됐다)
const CLOCK_TEXTS = new Set(['시계는 지금 몇 시일까요?', '시계는 지금 몇 시 몇 분일까요?', '빨간 초바늘은 몇 초를 가리킬까요?']);

function shuffleArr(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
// 문제 글의 길이에 맞는 글씨 크기, 보기가 길면 한 줄에 하나씩
const textSize = (t) => { const n = [...String(t)].length + 5 * (String(t).split('\n').length - 1); return n > 62 ? 'tiny long' : n > 34 ? 'tiny' : n > 12 || (n > 9 && /[가-힣]{3}/.test(t)) ? 'small' : ''; };
// '\t'이 든 줄은 표처럼 칸을 맞춘다(그림그래프, 친구들의 말, 풀이 ①②③)
const lined = (t) => t.replace(/(?:[^\n]*\t[^\n]*\n)+/g, (m) => `<span class="q-rows">${m.trim().split(/[\t\n]/).map((c) => `<i>${c}</i>`).join('')}</span>\n`);
const longChoices = (cs) => ((cs || []).some((c) => String(c).length > 13) ? ' long' : '');
const escapeText = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const escapeAttr = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// 정보창에 적는 이름(색이 다른 포켓몬은 ✨)
const tagOf = (def, lv) => `${def.shiny ? '✨' : ''}${def.name} Lv.${lv}`;
// 그림을 못 받으면 대신할 그림으로 보여 준다(입체 → 일러스트, 색이 다른 → 보통)
document.addEventListener('error', (e) => { const i = e.target, u = i && i.tagName === 'IMG' && spareUrl(i.src); if (u) i.src = u; }, true);

// 그래픽 품질 설정은 학습 저장 데이터와 별개의 키에 둔다(진도에 영향 없음).
const GFX = [['auto', '✨ 그래픽: 자동(추천)'], ['high', '🌟 그래픽: 최고'], ['low', '🍃 그래픽: 가볍게']];
function gfxQuality() { try { const v = localStorage.getItem('gfx_quality'); return GFX.some((g) => g[0] === v) ? v : 'auto'; } catch { return 'auto'; } }

export class Game {
  constructor() {
    this.state = storage.load();
    this._ensureLevels();       // 기존 세이브 보유 포켓몬에 lv/xp 기본값 부여
    this.scene = new BattleScene($('scene'));
    this.hud = new BattleHud(this.scene);
    this.scene.onCue = (kind, v) => sfx.cue(kind, v); this.hud.onMode = (m) => sfx.mood(m);   // 장면 → 소리
    this.scene.setQuality(gfxQuality());
    this.locked = true;
    this.q = null;
    this.qStart = 0;
    this.allyHP = 100;
    this.enemy = null;          // { def, energy, maxEnergy, isLegendary, lv }
    this.engine = null;
    this.pendingEvolutions = 0;
    this.state.review = (this.state.review || []).filter((r) => r.text != null && (r.clock || !CLOCK_TEXTS.has(String(r.text))));
    if (!this.state.achievements) this.state.achievements = {};
    if (!this.state.stickers) this.state.stickers = {};
    this._achQueue = [];
    this._updateStreak();
    this.bag = new Bag(this);   // 아이템(없던 저장이면 시작 선물을 넣어 만든다)
    this.swap = new Swap(this);       // 배틀 중 포켓몬 교체
    this.league = new League(this);   // 졸업한 뒤의 도전(체육관·사천왕·챔피언)
    this.skill = new Skill(this);     // 자라면서 배우는 기술
    this.keep = new Keep(this);       // 싸우던 배틀을 저장해 두었다가 이어 하기
    this.exit = new Exit(this);       // 저장하고 나가기
    this.egg = new Egg(this);         // 문제를 맞히면 깨어나는 포켓몬 알
    this.power = new Power(this);     // 센 기술 도전: 어려운 문제를 맞히면 힘이 두 배
    this.mission = new Mission(this); // 오늘의 미션 세 개와 선물 상자
    this.care = new Care(this);       // 포켓몬 돌보기: 쓰다듬기·열매·하트
    this.boss = new Boss(this);       // 보스 배틀: 내 포켓몬 셋이 커다란 전설과 싸운다
    this.bindUI();
    this.applyProfile();
    this.updateReviewBadge();
    // 시작 시 이미 충족된 누적 업적은 조용히 채워 둔다(토스트 없이).
    checkAchievements(this.state, {});
    this.updateCollectionBadge();
    // 아직 아무것도 안 한 '열기만 한' 단계 → 이 기기에만 저장(서버로 올리지 않음).
    // 실제 학습이 시작되면 storage.save()가 서버에도 올린다.
    storage.saveLocal(this.state);
  }

  // 하루 1회: 연속 학습(streak) 갱신. 어제 놀았으면 +1, 아니면 1로 리셋.
  _updateStreak() {
    const today = dayKey(), yest = dayKey(Date.now() - 864e5);
    if (this.state.lastPlayDay === today) return;
    // 예전 저장은 세계 표준시 날짜라 하루 어긋날 수 있다 → 마지막으로 문제를 푼 시각도 함께 본다
    const log = this.state.log || [], last = log.length ? dayKey(log[log.length - 1].t) : null, on = (d) => this.state.lastPlayDay === d || last === d;
    this.state.streak = on(yest) || on(today) ? (this.state.streak || 0) + 1 : 1;
    this.state.lastPlayDay = today;
  }

  applyProfile() {
    const p = storage.getActiveProfile();
    if (p) {
      const av = $('trainer-avatar'); if (av) av.textContent = p.avatar;
      const nm = $('trainer-name'); if (nm) nm.textContent = p.name;
    }
  }

  _ensureLevels() {
    for (const o of this.state.owned) {
      if (o.lv == null) o.lv = 1;
      if (o.xp == null) o.xp = 0;
    }
  }

  bindUI() {
    // 안전 바인딩: 요소가 없어도(구버전 캐시 등) 에러로 전체 바인딩이 중단되지 않게 한다.
    const on = (id, handler) => { const el = $(id); if (el) el.onclick = handler; };
    on('start-btn', () => {
      sfx.unlock(); requestMotionPermission();
      try { if (speakSupported()) window.speechSynthesis.speak(new SpeechSynthesisUtterance(' ')); } catch {} // iOS 음성 잠금 해제
      this.openSubjectSelect();
    });
    on('catch-btn', () => this.throwBall());
    on('transform-btn', () => this.doTransform());
    on('dex-btn', () => this.openDex());
    on('collection-btn', () => this.openCollection());
    on('tab-ach', () => this.switchCollectionTab('ach'));
    on('tab-sticker', () => this.switchCollectionTab('sticker'));
    on('weekly-now-btn', () => this.sendWeeklyNow());
    on('parent-btn', () => this.openParent());
    on('party-btn', () => this.openParty());
    on('region-btn', () => this.openSubjectSelect());
    on('go-subject', () => { sfx.tap(); $('parent-modal').classList.add('hidden'); this.openSubjectSelect(); });
    on('go-home', () => { sfx.tap(); location.reload(); });
    const soundBtn = $('sound-toggle');
    if (soundBtn) {
      const renderSound = () => { soundBtn.textContent = sfx.isMuted() ? '🔇 소리 꺼짐' : '🔊 소리 켜짐'; };
      renderSound();
      soundBtn.onclick = () => { const next = !sfx.isMuted(); sfx.setMuted(next); renderSound(); if (!next) sfx.tap(); };
    }
    const ambBtn = $('amb-toggle');
    if (ambBtn) {
      const renderAmb = () => { ambBtn.textContent = sfx.ambientOff() ? '🍃 배경 소리 꺼짐' : '🍃 배경 소리 켜짐'; };
      renderAmb();
      ambBtn.onclick = () => { sfx.setAmbientOff(!sfx.ambientOff()); renderAmb(); sfx.tap(); };
    }
    const gfxBtn = $('gfx-toggle');
    if (gfxBtn) {
      const render = () => { gfxBtn.textContent = GFX.find((g) => g[0] === gfxQuality())[1]; };
      render();
      gfxBtn.onclick = () => {
        const next = GFX[(GFX.findIndex((g) => g[0] === gfxQuality()) + 1) % GFX.length][0];
        try { localStorage.setItem('gfx_quality', next); } catch {}
        this.scene.setQuality(next); render(); sfx.tap();
      };
    }
    const artBtn = $('art-toggle');
    if (artBtn) {
      const render = () => { artBtn.textContent = artStyle() === 'home' ? '🧸 포켓몬 그림: 입체' : '🎨 포켓몬 그림: 일러스트'; };
      render();
      artBtn.onclick = () => { setArtStyle(artStyle() === 'home' ? 'art' : 'home'); this.scene.restyle(); restyleImages(); render(); sfx.tap(); };
    }
    const moveBtn = $('motion-toggle');
    if (moveBtn) {
      const render = () => { moveBtn.textContent = this.scene.calm ? '🎬 배틀 움직임: 작게 (어지러울 때)' : '🎬 배틀 움직임: 크게'; };
      render();
      moveBtn.onclick = () => { const v = !this.scene.calm; try { localStorage.setItem('battle_motion', v ? 'calm' : 'full'); } catch {} this.scene.setCalm(v); render(); sfx.tap(); };
    }
    on('review-btn', () => this.openReview());
    on('profile-chip', () => { sfx.tap(); location.reload(); }); // 친구 바꾸기(프로필 선택 화면으로)
    on('reset-btn', () => {
      const p = storage.getActiveProfile();
      const who = p ? `'${p.name}'의 ` : '';
      if (confirm(`정말 ${who}학습 진도를 초기화할까요?\n(잡은 포켓몬과 레벨, 도감, 가방은 그대로 유지돼요)`)) { storage.reset(); location.reload(); }
    });
    on('report-offline-btn', () => this.showOfflineReport());
    on('report-ai-btn', () => this.showAiReport());
    on('sync-save', () => this.saveSyncSettings());
    on('subject-x', () => { sfx.tap(); $('subject-modal').classList.add('hidden'); });
    // 닫기(✕/닫기) 버튼 — 대상이 없어도 안전하게
    document.querySelectorAll('[data-close]').forEach((b) => {
      b.onclick = () => { const t = $(b.dataset.close); if (t) t.classList.add('hidden'); };
    });
    // 모달 바깥(어두운 영역) 탭으로 닫기 — 닫기 버튼이 있는 모달만
    document.querySelectorAll('.modal').forEach((m) => {
      m.addEventListener('click', (e) => {
        if (e.target === m && m.querySelector('[data-close]')) m.classList.add('hidden');
      });
    });
  }

  // ---- 과목/지방 선택 ----------------------------------------------------
  openSubjectSelect() {
    $('start-screen').classList.add('hidden');
    // 닫기 ✕는 이미 게임이 진행 중일 때만(=엔진 있음) 보여준다. 첫 실행 땐 반드시 과목을 골라야 함.
    const x = $('subject-x'); if (x) x.classList.toggle('hidden', !this.engine);
    const grid = $('subject-grid');
    grid.innerHTML = '';
    for (const s of C.SUBJECTS) {
      const grad = this.state.graduated[s.key], wait = this.keep.who(s.key);
      const cell = document.createElement('button');
      cell.className = 'subject-cell' + (wait && s.key === this.state.currentSubject ? ' last' : '');
      cell.innerHTML = `<div class="s-emoji s-${s.key}">${s.emoji}</div>
        <div class="s-label">${s.label}</div>
        <div class="s-region">${s.region}지방${grad ? ' 👑' : ''}</div>${grad ? `<div class="s-league">${leagueText(this.state, s.key)}</div>` : ''}${wait ? `<div class="s-wait">⚔️ ${wait}</div>` : ''}`;
      cell.onclick = () => { sfx.tap(); this.enterSubject(s.key); };
      grid.appendChild(cell);
    }
    $('subject-modal').classList.remove('hidden');
  }

  enterSubject(subject) {
    this.keep.leave();          // 싸우던 배틀은 그 과목에 적어 둔다(돌아오면 이어서)
    this.state.currentSubject = subject;
    if (!this.state.subjects[subject]) this.state.subjects[subject] = { current: 0, skills: {} };
    this.engine = makeEngine(subject, this.state.subjects[subject], this.kidName());
    // 시험을 앞두고 앱을 닫았거나 과목을 바꿨어도, 그 과목의 시험을 그 과목에서 다시 연다.
    this.pendingExam = !!this.engine.examWaiting(); this.inExam = false;
    this.swap.home();           // 교체해 둔 포켓몬이 있으면 원래 함께 다니던 포켓몬으로

    this.ensureStarter(subject);
    const left = this.keep.find();   // 이 과목에서 이어 할 배틀
    // 출전 포켓몬 지정 (랜덤/도형 모드는 다른 지방 포켓몬을 빌려 씀)
    const cs = C.creatureSubject(subject);
    const mine = this.state.owned.filter((o) => subject === 'random' || o.subject === cs || o.subject === 'egg');      // 알에서 태어난 포켓몬은 어느 지방에나 함께 간다
    if (mine.length && !mine.some((o) => o.uid === this.state.activeUid)) this.state.activeUid = (mine.find((o) => left && o.uid === left.lead) || mine.find((o) => o.subject === cs) || mine[0]).uid;

    this.league.cancel(); this.egg.stop(); this.mission.stop(); this.care.stop(); this.boss.stop();
    this.hideAllModals();
    if (left) this.swap.put(left);
    this.setActiveAlly(left ? left.hp : 100);
    this.refreshTop();
    storage.save(this.state);
    this.bag.gift(() => this.egg.gift(() => this.mission.gift(() => this.league.greet(() => (left ? this.keep.back(left) : this.spawnWild())), !!left), !!left));   // 가방을 처음 받았으면 선물부터, 알을 맡거나 깨우고, 오늘의 미션을 받고, 졸업한 지방이면 리그 초대장을 보여 준다
  }

  ensureStarter(subject) {
    if (subject === 'random') {
      // 랜덤 모드: 가진 포켓몬이 하나도 없을 때만 수학 지방 스타터를 준다.
      if (!this.state.owned.length) { const st = C.starterDef('math'); this.addOwned('math', st.id, true); }
      return;
    }
    const cs = C.creatureSubject(subject);
    if (!this.state.owned.some((o) => o.subject === cs)) {
      const st = C.starterDef(cs);
      this.addOwned(cs, st.id, true);
    }
  }

  // ---- 보유/파티 ---------------------------------------------------------
  addOwned(subject, speciesId, makeActive, lv = 1, shiny = false) {
    const uid = this.state.uidSeq++;
    this.state.owned.push({ uid, subject, speciesId, lv, xp: 0, ...(shiny ? { shiny: true } : {}) });
    if (shiny) this.markShiny(speciesId);
    this.state.dexSeen[speciesId] = true;
    this.state.dexCaught[speciesId] = (this.state.dexCaught[speciesId] || 0) + 1;
    if (makeActive || !this.state.activeUid) this.state.activeUid = uid;
    return uid;
  }

  markShiny(id) { if (!this.state.dexShiny) this.state.dexShiny = {}; this.state.dexShiny[id] = true; }      // 도감에 '색이 다른 모습'을 적는다
  activeOwned() { return this.state.owned.find((o) => o.uid === this.state.activeUid); }

  activeDef() {
    const o = this.activeOwned();
    if (!o) return null;
    return this.displayDef(o);
  }

  // 화면에 보일 def: 기본형 또는 초진화 폼(메가/거다이맥스)의 아트·이름·크기 반영(타입·id는 유지)
  displayDef(o) {
    const base = C.getCreatureDef(o.subject, o.speciesId) || C.findDefAnywhere(o.speciesId);
    if (!base) return base;
    let d = base;
    if (o.form) {
      const f = C.superForm(o.speciesId, o.form);
      if (f) d = { ...base, name: f.name, formArt: f.art, scale: (base.scale || 1) * (o.form === 'gmax' ? 1.3 : 1.12) }; // 화면 밖 방지로 축소(높이 상한과 함께)
    }
    if (o.tera) d = { ...d, tera: true, teraType: base.type, name: `${d.name} 💎` }; // 테라스탈: 아트 유지 + 결정 효과
    return o.shiny ? { ...d, shiny: true } : d;
  }

  // ---- 변신(진화 권한) ---------------------------------------------------
  // 자동 진화 대신, 레벨 도달 시 변신 가능 → 버튼으로 플레이어가 결정.
  transformFor(o) {
    if (!o) return null;
    const base = C.getCreatureDef(o.subject, o.speciesId);
    if (!base) return null;
    if (base.evolvesToId) {                                  // 단계 진화
      if (o.lv >= evoLevel(o, base)) { const n = C.evolveDef(o.subject, o.speciesId); return n ? { kind: 'evolve', label: `${n.name} 진화`, icon: '✨' } : null; }
      return null;
    }
    // 최종진화: 메가 → 거다이맥스 → 테라스탈 (종 경로에 맞게, 테라는 누구나 도달)
    const hasMega = !!C.superForm(o.speciesId, 'mega');
    const hasGmax = !!C.superForm(o.speciesId, 'gmax');
    if (!o.form) {
      if (hasMega && o.lv >= 18) return { kind: 'mega', label: '메가진화', icon: '🔥' };
      if (!hasMega && !o.tera && o.lv >= 20) return { kind: 'tera', label: '테라스탈', icon: '💎' };
    } else if (o.form === 'mega') {
      if (hasGmax && o.lv >= 30) return { kind: 'gmax', label: '거다이맥스', icon: '🌋' };
      if (!hasGmax && !o.tera && o.lv >= 30) return { kind: 'tera', label: '테라스탈', icon: '💎' };
    } else if (o.form === 'gmax') {
      if (!o.tera && o.lv >= 40) return { kind: 'tera', label: '테라스탈', icon: '💎' };
    }
    return null;
  }

  refreshTransformBtn() {
    const btn = $('transform-btn');
    if (!btn) return;
    const t = this.transformFor(this.activeOwned());
    if (t && !this.locked) { btn.innerHTML = `<span class="tf-ic">${t.icon}</span><span>${escapeText(t.label)}!${this.skill.hint(this.activeOwned())}</span>`; btn.classList.remove('hidden'); }
    else btn.classList.add('hidden');
    this.power.refresh();
  }

  doTransform() {
    const o = this.activeOwned();
    const t = this.transformFor(o);
    if (!o || !t) return;
    const was = this.skill.kit(o);
    $('transform-btn').classList.add('hidden');
    if (t.kind === 'evolve') {
      const next = C.evolveDef(o.subject, o.speciesId);
      o.speciesId = next.id; this.state.dexSeen[next.id] = true; if (o.shiny) this.markShiny(next.id);
      this.showMessage(`✨ ${C.josa(next.name, '으로', '로')} 진화!`, '#ffd23f', 1900);
      this._award({ evolved: true });
    } else if (t.kind === 'tera') {
      o.tera = true;
      this.showMessage(`💎 테라스탈! ${C.getCreatureDef(o.subject, o.speciesId).name}`, '#7fe3ff', 2100);
      this.scene.screenShake(0.5, 0.55);
      this._award({ tera: true });
    } else {
      o.form = t.kind;
      this.showMessage(`${t.icon} ${C.superForm(o.speciesId, t.kind).name}!`, '#ffd23f', 2100);
      this.scene.screenShake(0.4, 0.5);
      this._award(t.kind === 'mega' ? { mega: true } : {});
    }
    const disp = this.displayDef(o);
    $('ally-name').textContent = tagOf(disp, o.lv);
    storage.save(this.state);
    // 변신하는 동안은 문제창을 내리고, 끝나면 풀던 문제로 돌아온다(그 사이 새 배틀이 시작됐으면 그대로 둔다).
    const foe = this.enemy, wasOpen = !this.locked;
    this.locked = true;
    this.hud.show('battle');
    this.hud.setAlly(disp); this.boss.draw();
    this.scene.evolveAlly(disp, () => sfx.levelup());
    const card = this.skill.learned(o, was, 2300);                        // 모습이 드러나면 '○○를 배웠다!'
    setTimeout(() => {
      if (wasOpen && this.enemy === foe) { this.locked = false; this.hud.show('quiz'); }
      this.refreshTransformBtn();
    }, card ? 2300 + card : 3000);
  }

  // 출전 포켓몬을 무대에 세우고 정보창을 맞춘다
  setActiveAlly(hp = 100) { const def = this.activeDef(); if (def) this.scene.spawnAlly(def); this.showAlly(hp); }
  showAlly(hp) {
    const def = this.activeDef();
    const o = this.activeOwned();
    if (def) {
      $('ally-name').textContent = tagOf(def, o ? o.lv : 1);
      this.hud.setAlly(def); this.hud.tint('ally-panel', def.type);
    }
    this.allyHP = hp;
    this.setAllyHP();
    this.setAllyXp();
    this.refreshTransformBtn(); this.care.chip();
  }

  // ---- 레벨 / 경험치 -----------------------------------------------------
  xpNeeded(lv) { return 3 + lv; } // lv1→2: 4문제, lv2→3: 5문제 …

  gainXp(amount) {
    const o = this.activeOwned();
    if (!o) return;
    o.xp = (o.xp || 0) + amount;
    const was = this.skill.kit(o);
    let leveled = false;
    while (o.xp >= this.xpNeeded(o.lv)) { o.xp -= this.xpNeeded(o.lv); o.lv++; leveled = true; }
    if (leveled) this.onLevelUp(o, was);
    else if (o.uid === this.state.activeUid) this.refreshAllyName(o);
    if (o.uid === this.state.activeUid) this.setAllyXp();
    storage.save(this.state);
  }

  refreshAllyName(o) {
    const def = this.displayDef(o);
    if (def) $('ally-name').textContent = tagOf(def, o.lv);
  }

  // was: 레벨이 오르기 전의 기술. at: 새로 배운 기술을 이만큼 뒤에 바로 알린다(없으면 다음 문제를 내기 직전에)
  onLevelUp(o, was, at) {
    sfx.levelup();
    const def = this.displayDef(o);
    this.showMessage(`⬆️ ${def.name} Lv.${o.lv}!`, '#ffd23f', 1300);
    if (Math.random() < 0.45) this._grantSticker(1); // 레벨업 깜짝 스티커
    if (o.uid === this.state.activeUid) {
      this.refreshAllyName(o);
      this.scene.screenShake(0.15, 0.25);
      const t = this.transformFor(o);
      if (t) this.showMessage(`${t.icon} ${t.label} 가능! 버튼을 눌러요`, '#ffd23f', 2200);
      this.refreshTransformBtn();
    }
    if (was) this.skill.learned(o, was, at);
  }

  // ---- 포획 확률 ---------------------------------------------------------
  // 약할수록(에너지↓) 잘 잡히고, 레벨 높거나 전설이면 확 떨어진다.
  catchChance(enemy) {
    const weak = 1 - enemy.energy / enemy.maxEnergy;        // 0(만땅)~1(기절)
    let chance = 0.18 + weak * 0.42;                         // 기절 시 0.6 (이전 0.9 → 더 어렵게)
    chance *= Math.max(0.3, 1 - (enemy.lv || 1) * 0.025);    // 고레벨 페널티 강화
    if (enemy.isLegendary) chance *= 0.3;                    // 전설은 훨씬 낮음
    if (enemy.shiny) chance *= SHINY_CATCH;                  // 색이 다른 포켓몬은 조금 더 잘 잡힌다
    if (enemy.boss) chance *= TIRED;                         // 보스는 싸우느라 지쳐 있다
    return Math.max(0.04, Math.min(0.85, chance));
  }

  evolvableOwned() {
    return this.state.owned.filter((o) => C.evolveDef(o.subject, o.speciesId));
  }

  // 내 포켓몬 o가 레벨 lv인 상대에게 주는 평균 피해(상성은 보통으로 친다)
  // 상대 체력을 정할 때 쓰므로, 자라서 세진 만큼을 다 넣지 않고 조금 남긴다(skill.ease)
  avgDmg(o, lv) { return 22 * this._power(o, lv) * this.skill.ease(o); }
  _power(o, lv) { // 레벨 차이 × 메가/거다이맥스/테라 × 기술 단계
    return Math.max(0.6, Math.min(1.7, 1 + ((o ? o.lv : 1) - lv) * 0.05)) * (o && o.form ? (o.form === 'gmax' ? 1.7 : 1.4) : 1) * (o && o.tera ? 1.4 : 1) * this.skill.force(o);
  }

  // 상대 foe에게 한 번 맞을 때 내 포켓몬 o가 잃는 체력
  hurtBy(o, foe) {
    const d = this.displayDef(o), eff = d ? C.effectiveness(foe.def.type, d.type) : 1; if (foe.boss) return this.boss.hurt(eff);
    return 15 * eff * Math.max(0.6, Math.min(1.7, 1 + ((foe.lv || 1) - (o ? o.lv : 1)) * 0.05));
  }

  // ---- 야생/보스 등장 ----------------------------------------------------
  // 졸업 시험을 볼 차례인지: 마지막 단계까지 끝냈고, 아직 그 지방의 졸업 전설을 잡지 못했을 때
  graduating() {
    const s = this.state, k = s.currentSubject; if (!this.engine.graduationReady || !this.engine.graduationReady()) return false;
    return !(s.graduated[k] && s.dexCaught[C.legendaryDef(C.creatureSubject(k)).id]);
  }

  // 지금 문제 단계에 맞는 야생의 레벨(알에서 태어난 포켓몬도 이 레벨부터)
  wildLevel() { return 3 + (this.engine.state.current || 0) * 2 + Math.floor(Math.random() * 3); }
  comeHome() { const back = this.swap.home(); if (back != null) this.setActiveAlly(back); }
  spawnWild() {
    this.comeHome();   // 지난 배틀에서 교체했으면 원래 포켓몬이 돌아온다
    const subject = this.state.currentSubject;
    const cs = C.creatureSubject(subject);
    const graduation = this.graduating();

    let def, isLegendary = false;
    if (graduation) {
      def = C.legendaryDef(cs);
      isLegendary = true;
    } else if (subject === 'random') {
      def = C.pickAnyWildDef(Math.random, this.mission.lure());
    } else {
      def = C.pickWildDef(cs, Math.random, this.mission.lure());
    }
    // 야생으로 전설이 뽑히면 전설 대우(레벨↑·잡기 어려움·특별 메시지)
    if (def && def.isLegendary) isLegendary = true;
    const shiny = !graduation && rollShiny(this.state, def); if (shiny) def = { ...def, shiny };      // 아주 가끔 색이 다른 포켓몬
    // 야생 레벨 = 현재 문제 난이도 단계에 비례 (전설은 훨씬 높음)
    const maxStage = Math.max(1, this.engine.skillsCount() - 1);
    const lv = isLegendary ? Math.round(maxStage * 1.5) + 8 : this.wildLevel();

    // 체력을 '잡기까지 필요한 정답(공격) 횟수' 기준으로 만든다 → 격차가 커도 무한정 풀지 않게.
    // (내 포켓몬의 1회 평균 공격력 × 목표 횟수). 격차가 크면 목표 횟수가 조금 더 늘어 더 단단해진다.
    const o = this.activeOwned();
    const myLv = o ? o.lv : 1;
    const avgDmg = this.avgDmg(o, lv);                                // 상성 보통(×1) 가정한 평균 공격력
    const gap = Math.max(0, lv - myLv);
    const baseHits = graduation ? 7 : isLegendary ? 6 : (def.stage || 1) >= 3 ? 5 : 4;
    const targetHits = baseHits + Math.min(4, Math.floor(gap / 4));   // 레벨 격차가 클수록 조금 더 단단
    const maxEnergy = Math.max(40, Math.round(avgDmg * targetHits));
    // 질문(퀴즈) 한도: 정답 목표 + 오답/상성 여유. 다 쓰면 야생이 도망간다.
    const maxTurns = Math.round(targetHits * 1.5) + (graduation ? 4 : isLegendary ? 3 : 2) + (shiny ? SHINY_TURNS : 0);
    const maxThrows = isLegendary ? 2 : 3;                            // 포획 시도(공) 가능 횟수

    this.enemy = { at: subject, def, energy: maxEnergy, maxEnergy, hits: targetHits, isLegendary, lv, graduation, turnsLeft: maxTurns, maxTurns, throwsLeft: maxThrows, maxThrows, ...(shiny ? { shiny } : {}) };
    this.hud.show('battle'); // 등장 장면은 화면 가득
    this.scene.spawnEnemy(def);
    this.showEnemy();
    this.bag.closeCatch();
    this.state.dexSeen[def.id] = true;

    if (graduation) this.showMessage(`👑 졸업 시험! 전설의 ${def.name}!`, '#ffd23f', 1800);
    else if (shiny) this.showMessage(`✨ 우와! 색이 다른 ${C.josa(def.name, '이', '가')} 나타났다!`, '#fff29a', 2300);
    else if (isLegendary) this.showMessage(`✨ 전설의 ${def.name} 출현!! 잡아보자!`, '#ffd23f', 1800);
    else if (this.mission.wants(def)) this.showMessage(`🎯 찾던 ${C.typeLabel(def.type)} 타입! ${C.josa(def.name, '이다', '다')}!`, '#7dffae', 1100);
    else this.showMessage(`앗! 야생 ${def.name} 등장!`, '#ffd23f', 1100);

    storage.save(this.state);
    const foe = this.enemy;
    setTimeout(() => { if (this.enemy === foe) this.nextQuestion(); }, isLegendary || shiny ? 2500 : 1150);
  }

  // 상대 정보창(이름·타입·체력·남은 기회, 리그 대결이면 남은 포켓몬)을 지금 상대에 맞춘다
  showEnemy() {
    const { def, lv, trainer, boss } = this.enemy, badge = $('enemy-type'), team = $('enemy-team');
    this.hud.tint('enemy-panel', def.type);
    $('enemy-name').textContent = (boss ? '👑 ' : '') + tagOf(def, lv);
    badge.textContent = C.typeLabel(def.type) + (!trainer && this.mission.wants(def) ? ' 🎯' : '');      // 🎯 오늘의 미션에서 찾는 타입
    badge.style.background = C.typeColor(def.type);
    if (team) { team.className = trainer ? '' : boss ? 'stars' : 'hidden'; team.innerHTML = trainer ? this.league.balls() : boss ? this.boss.stars() : ''; }
    this.setEnemyEnergy();
    this.setEnemyTurns();
  }

  // 문제 글 + 읽어주기(🔊) 버튼 표시(배틀·시험·복습이 함께 쓴다). 영어 단어/따라쓰기는 자동으로 읽어 준다.
  applyQuestionText(q, qEl = $('question'), base = '') {
    qEl.className = `${base} ${textSize(q.text)}`.trim();
    const sp = this.questionSpeak(q);
    qEl.innerHTML = lined(escapeText(q.text)) + (sp ? ' <button class="speak-btn" title="읽어주기">🔊</button>' : '');
    if (sp) {
      qEl.querySelector('.speak-btn').onclick = (e) => { e.stopPropagation(); speak(sp.text, sp.lang); };
      if (sp.auto) setTimeout(() => { if (!this.exit.isOpen) speak(sp.text, sp.lang); }, 280);
    }
  }

  // 무엇을 읽어줄지 결정: 영어 단어가 있으면 그 단어(영어 발음), 따라쓰기는 글자, 그 외엔 문제 전체
  questionSpeak(q) {
    if (!speakSupported()) return null;
    if (q.say) return q.say;
    if (q.kind === 'trace') return { text: q.glyph, lang: /[A-Za-z]/.test(q.glyph) ? 'en-US' : 'ko-KR', auto: true };
    const m = String(q.text).match(/'([A-Za-z][A-Za-z .'-]*)'/);
    if (m) return { text: m[1], lang: 'en-US', auto: true };
    return { text: speakable(q.text), lang: 'ko-KR', auto: false };
  }

  nextQuestion() {
    if (this.exit.hold(() => this.nextQuestion())) return;   // 나가기 창이 떠 있으면 닫을 때까지 기다린다
    if (this.skill.hold(() => this.nextQuestion())) return;  // 방금 배운 기술이 있으면 먼저 보여 준다
    // 단계 정답을 다 모았으면 → 다음 일반 문제 대신 "종합 시험" 시작
    if (this.pendingExam && !this.inExam && !this.league.match && !this.boss.on) { this.pendingExam = false; this.startExam(); return; }   // 리그 대결이나 보스 배틀 중이면 끝난 뒤에
    if (this.swap.before()) return;   // 불리한 상대면 누구로 바꿀지 먼저 묻는다
    this.boss.before();               // 보스 배틀이면 다음 친구가 앞으로 나온다
    bankOptions.listen = speakSupported() && !sfx.isMuted();   // 듣기 문제는 들을 수 있을 때만
    this.q = this.league.match ? this.league.question() : this.engine.nextQuestion();
    if (this.enemy) this.enemy.q = this.q;
    this.ask();
    storage.saveLocal(this.state);      // 여기까지 저장(keep.js) → 지금 닫아도 이 문제부터 이어진다
    // 문제·선택지를 먼저 그린 뒤, 새 단계면 개념 미니레슨을 그 위에 띄운다(렌더를 막지 않음).
    this._maybeLesson();
  }
  // this.q를 문제창에 낸다(보통 문제는 nextQuestion, 센 기술 도전 문제는 power.js에서)
  ask() {
    this.hud.show('quiz');
    this.applyQuestionText(this.q);
    this.qStart = performance.now();
    this.locked = false;
    this.bag.refresh();        // 이번 문제의 아이템 확률, 지금 쓰면 좋은 아이템
    this.swap.refresh();       // 유리한지 불리한지
    const cracked = this.egg.news === 'crack'; this.egg.show(); this.mission.show(cracked);
    if (this.q.kind === 'trace') { this.renderTrace(this.q); this.refreshTransformBtn(); return; }
    if (this.q.kind === 'clock') { this.renderClock(this.q); this.refreshTransformBtn(); return; }
    const isText = typeof this.q.answer !== 'number';
    const box = $('choices');
    box.className = 'choices' + longChoices(this.q.choices);
    box.innerHTML = '';
    for (const c of (this.q.choices || [])) {
      const btn = document.createElement('button');
      btn.className = 'choice' + (isText ? ' text' : '');
      btn.textContent = c;
      btn.onclick = () => this.answer(c, btn);
      box.appendChild(btn);
    }
    this.refreshTransformBtn(); // 변신 가능하면 버튼 표시
  }

  _maybeLesson() { try { this.maybeMiniLesson(); } catch (e) { console.error('mini-lesson 오류(무시):', e); } }

  answer(value, btn) {
    if (this.locked) return;
    this.locked = true;
    sfx.tap();
    const correct = String(value) === String(this.q.answer), hard = this.power.on;
    this.lastWrong = correct ? null : value; // AI 선생님 설명에 쓸 '아이가 고른 답'
    // 같은 문제를 몇 번 틀렸는지 추적 → 3번 이상이면 그제서야 정답 공개
    const key = qKey(this.q);
    if (hard) { /* 센 기술 도전 문제는 한 번만 낸다. 풀던 보통 문제의 횟수는 그대로 둔다 */ }
    else if (correct) { this._wrongCount = 0; }
    else { this._wrongCount = (this._wrongKey === key ? (this._wrongCount || 0) : 0) + 1; this._wrongKey = key; }
    const reveal = !correct && (hard || this._wrongCount >= 3);
    const buttons = [...document.querySelectorAll('#choices .choice')];
    buttons.forEach((b) => (b.disabled = true));
    if (correct) {
      btn.classList.add('correct');
    } else {
      btn.classList.add('wrong');
      // 힌트 단계에선 정답을 표시하지 않음(3번 이상 틀렸을 때만 공개)
      if (reveal) buttons.find((b) => String(b.textContent) === String(this.q.answer))?.classList.add('correct');
    }
    this.resolveAnswer(correct, reveal);
  }

  // 정답/오답 공통 처리. 오답이면 진도가 오르지 않고 같은 문제를 다시 낸다.
  resolveAnswer(correct, reveal) {
    const time = performance.now() - this.qStart, hard = this.power.on;      // hard: 센 기술 도전 문제
    if (hard) this.power.spend(correct);
    this.bag.answered(correct, hard); this.league.answered(correct); this.mission.hit('combo', this.bag.combo);
    // 분석용 로그 기록(최근 1000개 유지)
    if (!this.state.log) this.state.log = [];
    this.state.log.push({ t: Date.now(), subject: this.q.subjectTag || this.state.currentSubject, skillId: this.q.skillId, correct, ms: Math.round(time), kind: this.q.kind || null, ...(hard ? { hard: 1 } : {}) });
    if (this.state.log.length > 1000) this.state.log.shift();
    const res = correct || !hard ? this.engine.record(this.q.skillId, correct, time) : null;      // 도전하다 틀린 것은 단원 성적에 넣지 않는다
    const promoted = null;
    if (res && res.exam) { this.pendingExam = true; if (!this.league.match && !this.boss.on) this.showMessage('이번 단계 끝! 종합 시험 도전! 📝', '#ffd23f', 1500); }
    if (correct) {
      this.state.totalCorrect++;
      if (this.enemy && !hard) this.enemy.q = null;   // 맞힌 문제는 이어 할 때 다시 내지 않는다(도전 문제를 맞혔으면 풀던 문제가 남아 있다)
      this.egg.warm(); this.mission.right(this.q.subjectTag || this.state.currentSubject); if (hard) this.mission.hit('power');
      sfx.correct(); this.flying = performance.now();        // 공격이 끝날 때까지는 나가기 창이 '저장하는 중'이라고 보여 준다
      this.doAttack((same) => this.afterAnswer(promoted, true, same), hard);
    } else if (hard) {
      this.state.totalWrong++;
      this.addReview(this.q);
      sfx.wrong();
      const cont = () => this.power.miss((same) => this.afterAnswer(promoted, false, same));
      try { this.showTeach(this.q, cont, true, '알겠어! ▶'); } catch (e) { console.error('teach 오류(무시):', e); cont(); }
    } else {
      this.state.totalWrong++;
      this.addReview(this.q);
      this.engine.markWrong(this.q); // 같은 문제 재출제 → 맞힐 때까지 진도 정지
      sfx.wrong();
      // 틀리면 "왜 그런지" 먼저 가르쳐 준 뒤, 같은 문제를 다시 풀게 한다.
      // (설명 단계에서 무슨 일이 생겨도 전투는 반드시 이어지도록 안전장치)
      const cont = () => {
        this.showMessage('이제 같은 문제 다시 도전! 💪', '#ff7a9c', 1100);
        this.enemyCounter((same) => this.afterAnswer(promoted, false, same));
      };
      try { this.showTeach(this.q, cont, reveal); } catch (e) { console.error('teach 오류(무시):', e); cont(); }
    }
    this.refreshTop();
    storage.save(this.state);
  }

  // ---- 배움(개념 미니레슨 / 틀렸을 때 가르치기) --------------------------
  // 새 단계면 미니레슨을 단계별 1회 보여준다(문제는 이미 그려진 상태 — 닫으면 바로 풀 수 있음).
  maybeMiniLesson() {
    if (this.inExam || this.league.match) return false;
    const skill = this.engine.currentSkill && this.engine.currentSkill();
    if (!skill) return false;
    const key = (this.state.currentSubject || '') + ':' + skill.id;
    if (!this.state.lessonsSeen) this.state.lessonsSeen = {};
    if (this.state.lessonsSeen[key]) return false;
    this.state.lessonsSeen[key] = true;
    storage.save(this.state);
    this.showMiniLesson(skill);
    return true;
  }

  showMiniLesson(skill) {
    // 설명 가능한 예시 문제 하나 고르기 (수학은 깔끔한 계산식으로)
    let sample = null;
    try { if (skill && skill.op != null) sample = mathQuestion((this.engine.state && this.engine.state.current) || 0, Math.random, 1, 'plain'); } catch {}
    if (!explainQuestion(sample)) {
      for (let i = 0; i < 8; i++) {
        const s = this.engine.nextQuestion();
        if (!sample) sample = s;
        if (explainQuestion(s)) { sample = s; break; }
      }
    }
    const ex = explainQuestion(sample);
    const title = '🎓 새로운 걸 배워요: ' + (skill && skill.label ? skill.label : '');
    let body = '';
    if (sample && sample.text) body += `<div class="teach-example">📖 이런 문제예요<br><b>${escapeText(sample.text)}</b></div>`;
    if (ex) body += `<div class="teach-explain"><div class="teach-explain-title">${ex.title}</div>${ex.html}</div>`;
    else body += '<div class="teach-explain td-text">차근차근 하나씩 풀어보면 돼요. 화이팅! 💪</div>';
    this._openTeach(title, body, '좋아, 풀어볼게! ▶', null, sample, null, ex && ex.speak);
  }

  showTeach(q, onDone, reveal, btnText = '알겠어! 다시 풀기 ▶') {
    // 처음 틀리면 생각할 거리, 두 번째는 조금 더 자세한 힌트(정답 비공개). 3번 이상 틀리면(reveal) 정답+설명 공개.
    const again = this._wrongCount >= 2, ex = reveal ? explainQuestion(q) : hintQuestion(q, this._wrongCount, this.lastWrong);
    if (!ex) { if (onDone) onDone(); return; } // 설명 없는 유형(따라쓰기 등)은 그냥 진행
    const body = `<div class="teach-explain"><div class="teach-explain-title">${ex.title}</div>${ex.html}</div>`;
    const title = reveal ? '정답을 같이 볼까? 💡' : again ? '조금만 더 알려 줄게 🤗' : '앗! 힌트를 줄게 🤔';
    const btn = reveal ? btnText : '힌트 보고 다시! ▶';
    this._openTeach(title, body, btn, onDone, q, this.lastWrong, ex.speak, !reveal);
  }

  // 읽어주기: NAS에 자연스러운 음성(ElevenLabs)이 있으면 그걸로, 없으면 브라우저 음성으로.
  speakTeach(text) {
    if (!text) return;
    try { window.speechSynthesis.cancel(); } catch {}
    stopUrl();
    if (storage.syncOn() && storage.caps().tts !== false) {
      storage.ttsAudioUrl(text)
        .then((url) => { if (url) playUrl(url); else speakFriendly(text); })
        .catch(() => speakFriendly(text));
    } else {
      speakFriendly(text);
    }
  }

  // 🤖 AI 선생님: NAS의 Claude가 이 문제를 아이 눈높이로 더 자세히 설명
  askAiTutor(q, studentAnswer, hint) {
    const out = $('teach-ai');
    $('teach-ai-btn').classList.add('hidden');
    out.classList.remove('hidden');
    out.textContent = hint ? '🤖 AI 선생님이 힌트를 생각하고 있어요… 잠깐만!' : '🤖 AI 선생님이 설명을 준비하고 있어요… 잠깐만!';
    storage.aiExplain({
      name: this._profileName(),
      subject: q.subjectTag || this.state.currentSubject,
      question: q.text,
      choices: q.choices,
      correctAnswer: q.answer,
      studentAnswer: studentAnswer != null ? studentAnswer : undefined,
      hint: !!hint,
    })
      .then((r) => {
        const msg = (r && r.explain) ? r.explain : (r && r.error) ? '오류: ' + r.error : '응답을 받지 못했어요.';
        out.textContent = msg;
        if (r && r.explain) { this._teachSpeak = r.explain; if (!sfx.isMuted()) this.speakTeach(r.explain); } // AI 답도 목소리로
      })
      .catch((code) => {
        out.textContent = (code === 404 || code === 400)
          ? '🤖 AI 선생님을 쓰려면 NAS 서버를 최신으로 업데이트해 주세요.\n(server.js 교체 후 컨테이너 재시작)'
          : 'AI 선생님과 연결하지 못했어요. NAS 서버가 켜져 있는지 확인해 주세요.';
      });
  }

  _openTeach(title, bodyHtml, btnLabel, onDone, q, studentAnswer, speakText, hint) {
    // 안전장치: 핵심 요소가 없으면(구버전 캐시 등) 모달을 띄우지 않고 그냥 진행 → 게임이 멈추지 않음
    const modal = $('teach-modal'), btn = $('teach-go'), bodyEl = $('teach-body');
    if (!modal || !btn || !bodyEl) { if (onDone) onDone(); return; }
    const t = $('teach-title'); if (t) t.innerHTML = title;
    bodyEl.innerHTML = bodyHtml;
    bodyEl.classList.toggle('with-clock', !!(q && q.clock));
    if (q && q.clock) { const c = document.createElement('canvas'); c.className = 'clock-canvas'; c.width = c.height = 220; bodyEl.prepend(c); this.drawClock(c, q.clock); }   // 시계를 보며 힌트를 읽게
    const ai = $('teach-ai'); if (ai) { ai.classList.add('hidden'); ai.textContent = ''; }
    // 🔊 다시 듣기 버튼 + 자동 읽어주기(친숙한 목소리)
    this._teachSpeak = speakText || '';
    const spk = $('teach-speak');
    if (spk) {
      spk.classList.toggle('hidden', !this._teachSpeak);
      spk.onclick = () => { sfx.tap(); if (this._teachSpeak) this.speakTeach(this._teachSpeak); };
    }
    const aiBtn = $('teach-ai-btn');
    if (aiBtn) {
      if (q && storage.syncOn()) {
        aiBtn.classList.remove('hidden');
        aiBtn.textContent = hint ? '🤖 AI 선생님께 힌트 더 받기' : '🤖 AI 선생님께 더 물어보기';
        aiBtn.onclick = () => { sfx.tap(); this.askAiTutor(q, studentAnswer, hint); };
      } else {
        aiBtn.classList.add('hidden');
      }
    }
    btn.textContent = btnLabel;
    btn.onclick = () => { sfx.tap(); try { window.speechSynthesis.cancel(); } catch {} stopUrl(); modal.classList.add('hidden'); if (onDone) onDone(); };
    modal.classList.remove('hidden');
    if (this._teachSpeak && !sfx.isMuted()) setTimeout(() => this.speakTeach(this._teachSpeak), 240);
  }

  // ---- 따라쓰기 문제 -----------------------------------------------------
  renderTrace(q) {
    const box = $('choices');
    box.className = 'choices trace';
    const strokes = getStrokes(q.glyph);
    box.innerHTML = `
      <div class="trace-wrap">
        <div class="trace-pad">
          <canvas class="trace-guide"></canvas>
          <canvas class="trace-demo"></canvas>
          <canvas class="trace-ink"></canvas>
        </div>
        <div class="trace-btns">
          ${strokes ? '<button class="trace-demo-btn">👀 순서 보기</button>' : ''}
          <button class="trace-clear">↺ 지우기</button>
          <button class="trace-done">✏️ 다 썼어요!</button>
        </div>
        <div class="trace-hint">${q.x ? `${escapeText(q.x)}<br>` : ''}${strokes ? '쓰는 순서를 보고 따라 써 보자' : '글자를 손가락으로 따라 써 보자'}</div>
      </div>`;
    const guide = box.querySelector('.trace-guide');
    const demo = box.querySelector('.trace-demo');
    const ink = box.querySelector('.trace-ink');
    const hint = box.querySelector('.trace-hint');
    const SIZE = Math.min(260, Math.max(180, Math.floor((box.clientWidth || 300) * 0.7)));
    for (const cv of [guide, demo, ink]) { cv.width = SIZE; cv.height = SIZE; }

    // 가이드(연한 글자) 그리기 — 동시에 마스크로도 쓴다.
    const gctx = guide.getContext('2d');
    gctx.clearRect(0, 0, SIZE, SIZE);
    gctx.fillStyle = 'rgba(120,124,150,0.40)';
    gctx.textAlign = 'center';
    gctx.textBaseline = 'middle';
    gctx.font = `bold ${Math.floor(SIZE * 0.72)}px "Apple SD Gothic Neo", system-ui, sans-serif`;
    gctx.fillText(q.glyph, SIZE / 2, SIZE / 2 + SIZE * 0.02);

    // 획순 시범(펜 애니메이션)
    const dctx = demo.getContext('2d');
    if (strokes) {
      this.playStrokeDemo(demo, dctx, strokes, SIZE);
      box.querySelector('.trace-demo-btn').onclick = () => { sfx.tap(); this.playStrokeDemo(demo, dctx, strokes, SIZE); };
    }

    // 잉크(사용자가 따라 쓰는 층)
    const ictx = ink.getContext('2d');
    ictx.lineCap = 'round';
    ictx.lineJoin = 'round';
    ictx.lineWidth = Math.max(14, SIZE * 0.07);
    ictx.strokeStyle = '#ff5a5f';

    let drawing = false, last = null, drewSomething = false;
    const pos = (e) => {
      const r = ink.getBoundingClientRect();
      const t = e.touches ? e.touches[0] : e;
      return { x: (t.clientX - r.left) * (SIZE / r.width), y: (t.clientY - r.top) * (SIZE / r.height) };
    };
    const down = (e) => { e.preventDefault(); drawing = true; last = pos(e); };
    const move = (e) => {
      if (!drawing) return; e.preventDefault();
      const p = pos(e);
      ictx.beginPath(); ictx.moveTo(last.x, last.y); ictx.lineTo(p.x, p.y); ictx.stroke();
      last = p; drewSomething = true;
    };
    const up = () => { drawing = false; };
    ink.addEventListener('touchstart', down, { passive: false });
    ink.addEventListener('touchmove', move, { passive: false });
    ink.addEventListener('touchend', up);
    ink.addEventListener('mousedown', down);
    ink.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
    this._traceCleanup = () => { window.removeEventListener('mouseup', up); };

    box.querySelector('.trace-clear').onclick = () => { sfx.tap(); ictx.clearRect(0, 0, SIZE, SIZE); drewSomething = false; hint.textContent = '글자를 손가락으로 따라 써 보자'; };
    box.querySelector('.trace-done').onclick = () => {
      if (this.locked) return;
      if (!drewSomething) { hint.textContent = '글자 위를 손가락으로 따라 써 보자!'; return; }
      const cov = this._traceCoverage(gctx, ictx, SIZE);
      if (cov >= 0.4) {
        this.locked = true;
        if (this._traceCleanup) this._traceCleanup();
        box.querySelector('.trace-done').disabled = true;
        this.resolveAnswer(true);
      } else {
        hint.textContent = '조금만 더 진하게 따라 써 볼까? ✏️';
      }
    };
  }

  // 가이드 글자 위에 잉크가 얼마나 겹쳤는지 비율(0~1)
  _traceCoverage(gctx, ictx, SIZE) {
    const g = gctx.getImageData(0, 0, SIZE, SIZE).data;
    const k = ictx.getImageData(0, 0, SIZE, SIZE).data;
    let need = 0, hit = 0;
    for (let i = 3; i < g.length; i += 4) {
      if (g[i] > 20) { need++; if (k[i] > 20) hit++; }
    }
    return need ? hit / need : 0;
  }

  // 획순 시범: 펜이 획을 순서대로 그리며 번호를 보여준다.
  playStrokeDemo(canvas, ctx, strokes, SIZE) {
    if (this._demoRAF) cancelAnimationFrame(this._demoRAF);
    const pad = SIZE * 0.12, span = SIZE - pad * 2;
    const map = (pt) => [pad + (pt[0] / 100) * span, pad + (pt[1] / 100) * span];
    const segInfo = strokes.map((s) => {
      const pts = s.map(map); const segs = []; let total = 0;
      for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); segs.push(l); total += l; }
      return { pts, segs, total: total || 1 };
    });
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(8, SIZE * 0.05);
    const STROKE_T = 0.55, PAUSE = 0.22;
    let si = 0, phase = 'draw', t0 = performance.now();

    const drawUpTo = (cur, frac) => {
      ctx.clearRect(0, 0, SIZE, SIZE);
      for (let k = 0; k <= cur && k < segInfo.length; k++) {
        const info = segInfo[k];
        const f = k < cur ? 1 : frac;
        ctx.strokeStyle = k === cur ? '#ffd23f' : 'rgba(255,210,63,.8)';
        ctx.beginPath(); ctx.moveTo(info.pts[0][0], info.pts[0][1]);
        const target = info.total * f; let acc = 0, px = info.pts[0][0], py = info.pts[0][1];
        for (let i = 1; i < info.pts.length; i++) {
          const l = info.segs[i - 1];
          if (acc + l <= target) { ctx.lineTo(info.pts[i][0], info.pts[i][1]); acc += l; px = info.pts[i][0]; py = info.pts[i][1]; }
          else { const r = (target - acc) / l; px = info.pts[i - 1][0] + (info.pts[i][0] - info.pts[i - 1][0]) * r; py = info.pts[i - 1][1] + (info.pts[i][1] - info.pts[i - 1][1]) * r; ctx.lineTo(px, py); break; }
        }
        ctx.stroke();
        this._drawStrokeNum(ctx, info.pts[0][0], info.pts[0][1], k + 1, SIZE);
        if (k === cur) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(px, py, SIZE * 0.032, 0, 7); ctx.fill(); }
      }
    };

    const step = () => {
      if (!canvas.isConnected) { this._demoRAF = null; return; }
      const now = performance.now(), dt = (now - t0) / 1000;
      if (phase === 'draw') {
        const frac = Math.min(dt / STROKE_T, 1);
        drawUpTo(si, frac);
        if (frac >= 1) { phase = 'pause'; t0 = now; }
      } else {
        drawUpTo(si, 1);
        if (dt >= PAUSE) {
          si++;
          if (si >= segInfo.length) { this._demoRAF = null; setTimeout(() => { if (canvas.isConnected) ctx.clearRect(0, 0, SIZE, SIZE); }, 1000); return; }
          phase = 'draw'; t0 = now;
        }
      }
      this._demoRAF = requestAnimationFrame(step);
    };
    this._demoRAF = requestAnimationFrame(step);
  }

  _drawStrokeNum(ctx, x, y, n, SIZE) {
    const r = SIZE * 0.052;
    ctx.save();
    ctx.fillStyle = '#ff5a5f'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = `bold ${Math.floor(r * 1.3)}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(n), x, y + r * 0.06);
    ctx.restore();
  }

  // ---- 시계 문제 -------------------------------------------------------
  renderClock(q) {
    const box = $('choices');
    box.className = 'choices clock';
    box.innerHTML = '<canvas class="clock-canvas" width="220" height="220"></canvas><div class="clock-opts"></div>';
    this.drawClock(box.querySelector('.clock-canvas'), q.clock);
    const opts = box.querySelector('.clock-opts');
    for (const c of q.choices) {
      const btn = document.createElement('button');
      btn.className = 'choice text';
      btn.textContent = c;
      btn.onclick = () => this.answer(c, btn);
      opts.appendChild(btn);
    }
  }

  drawClock(canvas, clock) {
    if (!canvas || !clock) return;
    const ctx = canvas.getContext('2d');
    const W = canvas.width, R = W / 2, cx = R, cy = R;
    ctx.clearRect(0, 0, W, W);
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#1b2a4a'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(cx, cy, R - 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // 분 눈금
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2;
      const big = i % 5 === 0;
      ctx.lineWidth = big ? 2.5 : 1; ctx.strokeStyle = '#9aa6c4';
      const r1 = R - 12, r2 = big ? R - 22 : R - 16;
      ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); ctx.stroke();
    }
    // 숫자
    ctx.fillStyle = '#1b2a4a'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `bold ${Math.floor(W * 0.1)}px system-ui, sans-serif`;
    for (let n = 1; n <= 12; n++) {
      const a = (n / 12) * Math.PI * 2 - Math.PI / 2;
      ctx.fillText(String(n), cx + Math.cos(a) * (R - 34), cy + Math.sin(a) * (R - 34));
    }
    const { h, m, s, hand } = clock;
    const hand2 = (a, len, w, col) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len); ctx.stroke(); };
    const hourA = (((h % 12) + (m || 0) / 60) / 12) * Math.PI * 2 - Math.PI / 2;
    const minA = ((m || 0) / 60) * Math.PI * 2 - Math.PI / 2;
    hand2(minA, R * 0.72, 5, '#2e6bff');     // 긴바늘(분)
    hand2(hourA, R * 0.48, 7, '#1b2a4a');   // 짧은바늘(시) — 겹쳐도 보이게 위에
    if (hand === 'hms' && s != null) hand2((s / 60) * Math.PI * 2 - Math.PI / 2, R * 0.8, 2, '#e53935'); // 초바늘
    ctx.fillStyle = '#1b2a4a'; ctx.beginPath(); ctx.arc(cx, cy, 7, 0, Math.PI * 2); ctx.fill();
  }

  // hard: 센 기술 도전에 성공했다 → 힘이 두 배인 필살기
  doAttack(done, hard = false) {
    const foe = this.enemy;
    const allyDef = this.activeDef();
    const allyType = (allyDef && allyDef.type) || 'normal'; // 공격은 공격자(내 포켓몬) 특성으로
    const eff = C.effectiveness(allyType, foe.def.type);                  // 타입 상성
    const o = this.activeOwned();
    const dmg = foe.boss ? this.boss.damage(eff, hard ? POWER : 1) : (20 + Math.random() * 8) * eff * this._power(o, foe.lv || 1) * (foe.boost || 1) * (hard ? POWER : 1);   // boost: 플러스파워
    const willFaint = foe.energy - dmg <= 0, fin = willFaint || hard;
    const power = eff <= 0.5 ? 0.7 : (eff >= 2 ? 1.5 : 1) * (o && (o.form || o.tera) ? 1.3 : 1) * (foe.boost ? 1.15 : 1); // 상성·폼 → 타격의 세기(효과가 별로면 언제나 가볍게, 연타 없이)
    const move = this.skill.pick(o, fin), look = move.type || allyType; // 마지막 일격은 필살기. look: 다른 타입인 전설의 기술(에어로블라스트 등)은 그 타입의 빛깔로
    const who = (allyDef && allyDef.name) || '내 포켓몬';
    const attack = () => {
      if (this.enemy !== foe) { done(false); return; }                    // 그 사이 지방을 바꿔 새 배틀이 시작됨
      let run = null;                                                       // 연타 숫자와 총 대미지 띠(효과가 별로인 공격은 숫자 하나만)
      const r = this.scene.attack('ally', look, () => {
        if (this.enemy !== foe) return;
        const was = foe.energy; sfx.hit(look, power, fin);
        foe.energy = Math.max(0, was - dmg);
        if (run) run.hit(); else { this.setEnemyEnergy(true); this.hud.damage('enemy', dmg, eff); }
        if (foe.boss) this.boss.cracked(was); if (eff >= 2) this.mission.hit('super');
        const lab = C.effectivenessLabel(eff);
        if (lab && foe.energy > 0 && look === allyType) this.showMessage(lab.text, lab.color, 1000);
        if (foe.energy <= 0 && foe.trainer) setTimeout(() => { if (this.enemy === foe) this.league.down(foe); }, Math.max(900, r.total - r.impact - 250));
        else if (foe.energy <= 0) this.downed(foe, Math.max(900, r.total - r.impact - 250));
      }, { finisher: fin, power: power * this.skill.grand(o) * (hard ? 1.2 : 1), move, onBeat: (k) => { if (run) run.beat(k); } });
      if (fin || eff > 0.5) run = this.hits(foe, dmg, { ...r, type: look, fin, big: fin || eff >= 2 });
      sfx.cast(look, r.impact / 1000, fin);
      setTimeout(() => { if (foe.boss && this.enemy === foe) this.boss.after(hard, done); else done(this.enemy === foe); }, Math.max(r.impact + 450, r.total - 220)); // 연기가 걷히는 동안 다음 문제를 준비
    };
    // 정답 표시를 잠깐 보여 준 뒤 문제창을 내리고 공격한다. 필살기는 컷인이 먼저 나온다.
    this.hud.show('battle', 170); if (hard) this.scene.charged(false);
    if (fin) {
      this.showMessage(this.skill.shout(move, who), '#ffd23f', 1500);
      setTimeout(() => { sfx.cutin(); setTimeout(attack, this.hud.cutIn(who, move.name, look)); }, 200);
    } else {
      this.showMessage(`${who}의 ${move.name}!`, '#fff', 1300);
      setTimeout(attack, 140);
    }
  }

  // 야생 포켓몬의 체력이 다 떨어졌다 → ms 뒤에 볼 고르는 창. 보스를 이겼으면 셋이 기뻐하는 장면부터
  downed(foe, ms) {
    const on = () => this.enemy === foe, name = foe.def.name; this.showMessage(foe.boss ? `🎉 ${C.josa(name, '을', '를')} 이겼다!` : foe.isLegendary ? '지금이야! 볼을 골라 던져!' : '기절 직전! 볼을 골라 던져!', foe.boss ? '#ffd23f' : '#36d36e', foe.boss ? 2400 : 2000);
    setTimeout(() => {
      if (!on()) return; this.scene.weaken(); this.bag.won(foe); if (!foe.boss) { this.showCatch(); return; } storage.save(this.state);
      setTimeout(() => { if (!on()) return; this.showCatch(); this.showMessage(`${C.josa(name, '은', '는')} 지쳤어! 볼을 골라 던져!`, '#36d36e', 2000); }, 1700);
    }, ms);
  }

  enemyCounter(done) {
    this.hud.show('battle');
    const foe = this.enemy;
    setTimeout(() => {
      if (this.enemy !== foe) { done(false); return; }                    // 그 사이 지방을 바꿔 새 배틀이 시작됨
      const allyDef = this.activeDef();
      const eff = allyDef ? C.effectiveness(foe.def.type, allyDef.type) : 1;
      const dmg = this.hurtBy(this.activeOwned(), foe);
      const willFaint = this.allyHP - dmg <= 0;
      const power = eff >= 2 ? 1.5 : eff <= 0.5 ? 0.7 : 1;
      const move = this.skill.foe(foe, willFaint), look = move.type || foe.def.type;
      this.showMessage(`${foe.def.name}의 ${move.name}!`, '#ff9a8a', 1300);
      const r = this.scene.attack('enemy', look, () => {
        if (this.enemy !== foe) return;
        sfx.hit(look, power * 0.85);
        this.allyHP = Math.max(0, this.allyHP - dmg);
        this.setAllyHP(true);
        this.hud.damage('ally', dmg, eff);
        if (this.allyHP <= 0) {
          setTimeout(() => {
            if (this.enemy !== foe || this.care.endure(foe) || this.bag.revive()) return;           // 친해진 포켓몬은 가끔, 기력의조각이 있으면 언제나 버텨 낸다
            if (foe.boss) { this.boss.fell(foe); return; }                                              // 보스 배틀에서는 쉬러 가고 다음 친구가 나온다
            foe.fainted = true;
            this.scene.faint(this.scene.ally, () => {
              if (this.enemy !== foe) return;
              this.showMessage('힘내자! 다시 일어났어!', '#7fe3e0', 1200);
              this.setActiveAlly();
            });
          }, 350);
        }
      }, { finisher: willFaint, power, move });
      sfx.cast(look, r.impact / 1000);
      // 내 포켓몬이 쓰러지면 다시 일어나는 장면까지 보고 다음 문제로
      setTimeout(() => done(this.enemy === foe), willFaint ? Math.max(r.total, r.impact + 1900) : r.total);
    }, 400);
  }

  afterAnswer(promoted, correct, sameBattle = true) {
    if (correct) { this.gainXp(2); this._award({}); } // 정답 → 경험치 + 업적 점검
    this.flying = 0; if (this.exit.isOpen) this.exit.draw();
    this.refreshTop();
    if (!sameBattle) return; // 공격 도중 지방을 바꿨으면 새 배틀이 이미 문제를 내고 있다
    if (promoted) {
      setTimeout(() => {
        sfx.levelup();
        this.showMessage(`🎉 진급! ${promoted.toLabel}`, '#ffd23f', 1800);
        this.scene.screenShake(0.2, 0.3);
      }, 600);
    }
    // 포획 대기 중이면 멈춤(포획 처리 → betweenBattle에서 진화)
    if (this.enemy && this.enemy.energy <= 0) { this.locked = true; return; }
    if (correct) this.bag.hit();          // 정답 → 확률에 따라 아이템 발견(연속으로 맞힐수록 잘 나온다)
    // 야생의 인내심: 정해진 퀴즈 수가 지나면 도망간다(너무 강한 상대를 무한정 풀지 않게)
    if (this._consumeTurn()) return;
    // 진급했으면 진화 기회 먼저, 아니면 다음 문제
    const delay = promoted ? 2200 : 380; // 공격 연출이 길어진 만큼 여기서 줄여 전체 속도는 비슷하게
    const foe = this.enemy;
    setTimeout(() => {
      if (this.enemy === foe) this.maybeEvolveThen(() => this.nextQuestion());
    }, delay);
  }

  // 질문 한도를 1 줄이고, 다 떨어지면 야생을 도망시킨다(도망시켰으면 true).
  _consumeTurn() {
    if (!this.enemy || this.inExam || (this.pendingExam && !this.enemy.trainer && !this.enemy.boss)) return false;
    this.enemy.turnsLeft = Math.max(0, (this.enemy.turnsLeft || 0) - 1);
    this.setEnemyTurns();
    if (this.enemy.turnsLeft <= 0) {                                       // 공격이 가라앉은 뒤에 도망간다
      const foe = this.enemy; this.locked = true;
      setTimeout(() => { if (this.enemy !== foe) return; if (foe.trainer) this.league.lose(); else if (foe.boss) this.boss.lose(); else this.enemyFlees(); }, 400);
      return true;
    }
    if (this.enemy.turnsLeft <= 2) this.showMessage(this.enemy.trainer || this.enemy.boss ? `⏳ 남은 기회 ${this.enemy.turnsLeft}번! 힘내자!` : `⚠️ ${C.josa(this.enemy.def.name, '이', '가')} 곧 도망가려 해요! (남은 기회 ${this.enemy.turnsLeft})`, '#ffb14a', 1300);
    return false;
  }

  // 야생이 도망 → 연출 후 다음 배틀로. 전설이면 "더 강해진 뒤 다시" 안내.
  enemyFlees() {
    this.locked = true;
    this.hud.show('battle');
    this.bag.closeCatch();
    $('transform-btn').classList.add('hidden');
    sfx.escape();
    const foe = this.enemy; if (foe) foe.over = true; storage.save(this.state);
    const nm = foe ? foe.def.name : '야생 포켓몬';
    const wasLegend = foe && foe.isLegendary;
    this.showMessage(foe && foe.boss ? `${C.josa(nm, '이', '가')} 하늘로 돌아갔다!` : `💨 ${C.josa(nm, '이', '가')} 도망쳤다!`, '#9fb3e0', 1800);
    this.scene.fleeEnemy(() => {
      setTimeout(() => {
        if (this.enemy !== foe) return;                                    // 그 사이 지방을 바꿔 새 배틀이 시작됨
        if (foe.boss) this.showMessage(`그래도 보스를 이겼어! ${C.josa(nm, '과', '와')} 또 만나자!`, '#7fe3e0', 1900);
        else if (wasLegend) this.showMessage('더 강해진 뒤에 다시 도전하자! 💪', '#7fe3e0', 1700);
        this.betweenBattle();
      }, 300);
    });
  }

  // 포획 기회 등장: 가방의 볼을 골라 던진다(버튼 또는 폰을 휙 던지는 동작)
  showCatch() {
    this.enemy.throwing = false;
    this.hud.show('catch');
    this.bag.openCatch();
    this.exit.note();
  }

  // ---- 포획 -------------------------------------------------------------
  throwBall() {
    const foe = this.enemy; // 던지는 사이 지방을 바꾸면 새 포켓몬에게 결과가 적용되지 않게 기억해 둔다
    if (!foe || foe.throwing || !this.bag.catching) return;                 // 버튼과 던지기 동작이 겹쳐도 한 번만
    const ball = this.bag.takeBall(); if (!ball) return;
    foe.throwing = true;
    this.bag.closeCatch();
    this.locked = true;
    this.hud.show('battle');
    sfx.throw();
    const success = Math.random() < ball.chance;
    if (success) foe.caught = true; else foe.throwsLeft = (foe.throwsLeft || 1) - 1;
    storage.save(this.state);                 // 결과를 먼저 적어 둔다 → 던지는 장면에서 닫아도 그대로 이어진다
    this.showMessage(`${ball.name} 던지기! (포획률 ${Math.round(ball.chance * 100)}%)`, '#fff', 1100);
    this.scene.throwPokeball(
      (n) => sfx.wobble(n),
      () => {
        if (this.enemy !== foe) return;
        if (foe.caught) {
          if (ball.id === 'heal' && this.allyHP < 100) this.bag.heal(100, true);   // 힐볼
          this.onCaught();
        } else {
          sfx.escape();
          if (foe.throwsLeft <= 0) {
            // 던질 기회가 다 떨어지면 야생이 도망간다
            this.showMessage('아쉽! 던질 기회를 다 썼어요…', '#ff7a9c', 1500);
            setTimeout(() => { if (this.enemy === foe) this.enemyFlees(); }, 1200);
          } else {
            this.showMessage(`아쉽! 튀어나왔다! (남은 기회 ${foe.throwsLeft}번)`, '#ff7a9c', 1400);
            setTimeout(() => { if (this.enemy === foe) this.showCatch(); }, 1300); // 남은 기회가 있으면 재도전
          }
        }
      },
      success,
      ball.look,
    );
  }

  // 포획 성공 → 데려갈지 경험치로 바꿀지 선택(전설과 색이 다른 포켓몬은 항상 데려감)
  onCaught() {
    sfx.catch();
    const enemy = this.enemy;
    if (enemy.isLegendary || enemy.shiny) { this._keepCaught(enemy); return; }
    $('catch-choice-title').textContent = `${enemy.def.name} Lv.${enemy.lv} 잡았다!`;
    $('choice-keep').onclick = () => { $('catch-choice-modal').classList.add('hidden'); this._keepCaught(enemy); };
    $('choice-xp').onclick = () => { $('catch-choice-modal').classList.add('hidden'); this._convertToXp(enemy); };
    $('catch-choice-modal').classList.remove('hidden');
  }

  _keepCaught(enemy) {
    enemy.over = true;                                                   // 끝난 배틀(다시 열어도 이어지지 않는다)
    // 잡은 포켓몬은 원래 지방 소속으로 저장(랜덤 모드에서도 도감/진화가 올바르게 동작)
    const subject = enemy.def.subject || this.state.currentSubject, first = !this.state.dexCaught[enemy.def.id];
    this.addOwned(subject, enemy.def.id, false, enemy.lv || 1, enemy.shiny);          // 잡을 때의 레벨 그대로
    const done = this.state.currentSubject; if (enemy.graduation) this.state.graduated[done] = true;      // 졸업은 졸업 시험에서만(야생 전설은 졸업이 아니다)
    this.gainXp(3); // 배틀 승리 보너스(출전 포켓몬)
    this.mission.caught(enemy.def, first);
    if (enemy.graduation) {
      this.showMessage(`👑 전설의 ${enemy.def.name} Lv.${enemy.lv} 포획! ${C.SUBJECTS.find((s) => s.key === done).region}지방 졸업!`, '#ffd23f', 2400);
    } else if (enemy.shiny) {
      sfx.fanfare(); this.showMessage(`✨ 색이 다른 ${C.josa(enemy.def.name, '을', '를')} 데려왔다!`, '#fff29a', 2400);
    } else if (enemy.isLegendary) {
      this.showMessage(enemy.boss ? `👑 ${C.josa(enemy.def.name, '이', '가')} 친구가 됐다! Lv.${enemy.lv}` : `✨ 전설의 ${enemy.def.name} Lv.${enemy.lv} 포획!`, '#ffd23f', 2400);
    } else {
      this.showMessage(`🎒 Lv.${enemy.lv} ${C.josa(enemy.def.name, '을', '를')} 데려왔다!`, '#36d36e', 1800);
    }
    this.refreshTop();
    storage.save(this.state);
    this._award({}); // 포획/졸업 업적 점검
    this._grantSticker(enemy.isLegendary || enemy.shiny ? 3 : 1); // 새 친구 기념 스티커(전설은 귀한 확률↑)
    this.scene.removeEnemy();
    setTimeout(() => { if (this.enemy === enemy) this.exit.later(() => this.league.greet(() => this.betweenBattle())); }, enemy.isLegendary || enemy.shiny ? 2500 : 1900);   // 방금 졸업했으면 리그 초대장부터
  }

  // 잡은 포켓몬을 경험치로 변환(출전 포켓몬에게). 레벨이 높을수록 경험치↑
  _convertToXp(enemy) {
    enemy.over = true;
    const amount = 6 + (enemy.lv || 1);
    this.state.dexSeen[enemy.def.id] = true; this.mission.caught(enemy.def, false);
    this.showMessage(`⭐ ${enemy.def.name} → 경험치 +${amount}!`, '#ffd23f', 1800);
    this.gainXp(amount);
    this.refreshTop();
    storage.save(this.state);
    this.scene.removeEnemy();
    setTimeout(() => { if (this.enemy === enemy) this.betweenBattle(); }, 1900);
  }

  betweenBattle() {
    if (this.exit.hold(() => this.betweenBattle())) return;
    if (this.skill.hold(() => this.betweenBattle())) return;
    if (this.scene.mates) this.comeHome();                     // 보스와 싸운 셋은 돌아가고, 함께 다니던 포켓몬만 남는다
    // 깨어날 알이나 새로 찾은 알 → 오늘의 미션(선물 상자·새 미션) → 하루에 한 번 놀고 싶어 하는 포켓몬
    if ([this.egg, this.mission, this.care].some((x) => x.hold(() => this.betweenBattle()))) { if (this.enemy) this.enemy.busy = true; return; }
    if (this.boss.hold(() => this.betweenBattle())) return;      // 보스가 나타날 때가 됐으면(위의 창이 하나도 뜨지 않았을 때만)
    this.maybeEvolveThen(() => this.maybeMiniGame(() => this.maybePokemonQuiz(() => this.spawnWild())));
  }

  // ---- 포켓몬 상식 퀴즈(중간중간 등장) -----------------------------------
  maybePokemonQuiz(cb) {
    if (Math.random() < 0.5) this.startPokemonQuiz(cb);
    else cb();
  }

  startPokemonQuiz(cb) {
    const quiz = C.makePokemonQuiz();
    this._pquizCb = cb;
    sfx.tap();
    const body = $('pquiz-body');
    body.innerHTML = `
      <img class="pquiz-img" src="${artUrl(quiz.image)}" alt="포켓몬" />
      <div class="pquiz-q">${escapeText(quiz.q)}</div>
      <div class="review-choices">
        ${quiz.choices.map((c) => `<button class="choice text" data-c="${escapeAttr(c)}">${escapeText(c)}</button>`).join('')}
      </div>`;
    body.querySelectorAll('.choice').forEach((btn) => {
      btn.onclick = () => this.answerPokemonQuiz(quiz, btn.dataset.c, btn, body);
    });
    $('pquiz-modal').classList.remove('hidden');
  }

  answerPokemonQuiz(quiz, value, btn, body) {
    const buttons = [...body.querySelectorAll('.choice')];
    buttons.forEach((b) => (b.disabled = true));
    const correct = String(value) === String(quiz.answer);
    if (correct) { btn.classList.add('correct'); sfx.correct(); }
    else { btn.classList.add('wrong'); buttons.find((b) => String(b.dataset.c) === String(quiz.answer))?.classList.add('correct'); sfx.wrong(); }
    setTimeout(() => {
      $('pquiz-modal').classList.add('hidden');
      if (correct) { this.showMessage('🎓 포켓몬 박사: 정답! 경험치 보너스 +3', '#ffd23f', 1600); this.gainXp(3); this.bag.roll(FIND.quiz, { side: 'center' }); }
      const cb = this._pquizCb; this._pquizCb = null;
      if (cb) cb();
    }, correct ? 950 : 1500);
  }

  // ---- 진화 -------------------------------------------------------------
  maybeEvolveThen(cb) {
    if (this.pendingEvolutions > 0 && this.evolvableOwned().length) {
      this.showEvolveModal(cb);
    } else {
      this.pendingEvolutions = 0;
      cb();
    }
  }

  showEvolveModal(cb) {
    const list = $('evolve-list');
    list.innerHTML = '';
    const evolvable = this.evolvableOwned();
    for (const o of evolvable) {
      const from = C.getCreatureDef(o.subject, o.speciesId);
      const to = C.evolveDef(o.subject, o.speciesId);
      const row = document.createElement('button');
      row.className = 'evolve-row';
      row.innerHTML = `<span class="mini-mon" style="background:${from.colors.body}"></span>
        <b>${from.name}</b> <span class="arrow">→</span> <b>${to.name}</b>
        <span class="mini-mon" style="background:${to.colors.body}"></span>`;
      row.onclick = () => { sfx.tap(); this.evolveOwned(o.uid); $('evolve-modal').classList.add('hidden'); this.pendingEvolutions = Math.max(0, this.pendingEvolutions - 1); const foe = this.enemy; setTimeout(() => { if (this.enemy === foe) this.maybeEvolveThen(cb); }, o.uid === this.state.activeUid ? 3000 : 1400); };
      list.appendChild(row);
    }
    $('evolve-skip').onclick = () => { this.pendingEvolutions = 0; $('evolve-modal').classList.add('hidden'); cb(); };
    $('evolve-modal').classList.remove('hidden');
  }

  evolveOwned(uid) {
    const o = this.state.owned.find((x) => x.uid === uid);
    if (!o) return;
    const next = C.evolveDef(o.subject, o.speciesId);
    if (!next) return;
    o.speciesId = next.id;
    this.state.dexSeen[next.id] = true;
    this.showMessage(`✨ ${C.josa(next.name, '으로', '로')} 진화!`, '#ffd23f', 1800);
    if (uid !== this.state.activeUid) sfx.levelup();
    else {
      this.hud.show('battle');
      this.hud.setAlly(next);
      this.scene.evolveAlly(next, () => sfx.levelup());
      $('ally-name').textContent = next.name;
    }
    storage.save(this.state);
    this._award({ evolved: true });
  }

  // ---- 파티 교체 ---------------------------------------------------------
  openParty() { this.bag.open(); }
  renderParty() {                          // 가방의 포켓몬 탭(⭐ 늘 먼저 나가는 포켓몬, 배틀 중이면 지금 상대와의 상성도)
    const grid = $('party-grid'), lead = this.swap.leadUid;
    grid.innerHTML = ''; const first0 = this.state.owned.find((x) => x.uid === lead), box = $('mon-lead'); if (box) box.innerHTML = first0 ? this.skill.panel(first0) : '';
    if (!this.state.owned.length) { grid.innerHTML = '<p style="opacity:.7">아직 포켓몬이 없어요.</p>'; }
    for (const o of this.state.owned) {
      const def = this.displayDef(o);
      if (!def) continue;
      const first = o.uid === lead;
      const cell = document.createElement('button');
      cell.className = 'party-cell' + (first ? ' active' : '');
      cell.innerHTML = `<img class="party-img" src="${artUrl(artOf(def))}" alt="${def.name}" />
        <div class="pname">${tagOf(def, o.lv)}${first ? ' ⭐' : ''}</div>
        <div class="ptype" style="color:${C.typeColor(def.type)}">${C.typeLabel(def.type)}${heartsOf(o) ? ` <i>💗${heartsOf(o)}</i>` : ''}</div>${this.swap.tag(o)}`;
      cell.onclick = () => { sfx.tap(); this.switchTo(o.uid); };
      grid.appendChild(cell);
    }
  }

  switchTo(uid) { $('party-modal').classList.add('hidden'); this.swap.lead(uid); }

  // ---- 도감 / 부모 보기 --------------------------------------------------
  openDex() {
    const subject = this.state.currentSubject || 'math';
    const grid = $('dex-grid');
    grid.innerHTML = '';
    for (const def of C.allDexDefs(subject)) {
      const seen = this.state.dexSeen[def.id];
      const count = this.state.dexCaught[def.id] || 0;
      const cell = document.createElement('div');
      cell.className = 'dex-cell' + (seen ? '' : ' locked') + (def.isLegendary ? ' legend' : '');
      const face = seen
        ? `<img class="dex-img" src="${artUrl(def.id)}" alt="${def.name}" />${(this.state.dexShiny || {})[def.id] ? `<img class="dex-shiny" src="${artUrl(def.id + '*')}" alt="색이 다른 ${def.name}" /><i>✨</i>` : ''}`
        : '<div class="disc" style="background:#444"><span class="qm">?</span></div>';
      cell.innerHTML = `
        <div class="dex-face">${face}</div>
        <div class="dname">${seen ? def.name : '???'}${def.isLegendary ? ' 👑' : ''}</div>
        <div class="dcount">${seen ? C.typeLabel(def.type) + ' · ' + (count ? '×' + count : '미포획') : ''}</div>`;
      grid.appendChild(cell);
    }
    $('dex-modal').classList.remove('hidden');
  }

  // ---- 학습 리포트 / 동기화 설정 -----------------------------------------
  _profileName() { const p = storage.getActiveProfile(); return p ? p.name : '아이'; }
  kidName() { const p = storage.getActiveProfile(); return (p && p.name) || '친구'; }      // 문제에 나오는 이름

  showOfflineReport() {
    sfx.tap();
    const out = $('report-out');
    const a = buildAnalysis(this.state);
    out.textContent = buildReportText(a, this._profileName());
    out.classList.remove('hidden');
  }

  showAiReport() {
    sfx.tap();
    const out = $('report-out');
    out.classList.remove('hidden');
    if (!storage.syncOn()) { out.textContent = '먼저 아래 ☁️ NAS 동기화 설정에서 서버 주소를 연결해 주세요.\n(AI 리포트는 NAS 서버가 Claude로 분석해 줍니다.)'; return; }
    out.textContent = '🤖 AI 선생님이 분석 중이에요… 잠시만요.';
    const a = buildAnalysis(this.state);
    storage.aiReport(this._profileName(), a)
      .then((r) => { out.textContent = (r && r.report) ? r.report : (r && r.error) ? '오류: ' + r.error : '응답을 받지 못했어요.'; })
      .catch(() => { out.textContent = 'NAS 서버에 연결하지 못했어요. 주소/토큰과 서버 실행 상태를 확인해 주세요.'; });
  }

  saveSyncSettings() {
    const url = $('sync-url').value.trim();
    const token = $('sync-token').value.trim();
    const status = $('sync-status');
    storage.setSync(url, token);
    if (!url) { status.textContent = '동기화 꺼짐(이 기기에만 저장)'; return; }
    status.textContent = '연결 확인 중…';
    storage.testSync()
      .then(() => { status.textContent = '✅ 연결 성공! 다른 기기에서도 같은 주소·토큰을 넣으면 동기화돼요.'; storage.pullAll().then(() => storage.pushProfiles()); })
      .catch(() => { status.textContent = '❌ 연결 실패. 주소(https)와 토큰, 서버 실행을 확인해 주세요.'; });
  }

  openParent() {
    // 동기화 설정 입력칸 채우기 + 리포트 출력 영역 초기화
    const su = $('sync-url'); if (su) su.value = storage.syncUrl();
    const st = $('sync-token'); if (st) st.value = storage.syncToken();
    const ro = $('report-out'); if (ro) { ro.textContent = ''; ro.classList.add('hidden'); }
    const ss = $('sync-status'); if (ss) ss.textContent = storage.syncOn() ? '연결됨: ' + storage.syncUrl() : '동기화 꺼짐(이 기기에만 저장)';
    renderStages(this, this.state.currentSubject || 'math');
    $('parent-modal').classList.remove('hidden');
  }

  // ---- 오답 복습 ---------------------------------------------------------
  addReview(q) {
    if (!q || !q.choices) return; // 따라쓰기 등 보기 없는 문제는 복습에 안 넣음
    if (!this.state.review) this.state.review = [];
    const key = qKey(q);
    if (this.state.review.some((r) => r.key === key)) return; // 중복 방지
    this.state.review.push({
      key, text: q.text, answer: q.answer,
      choices: [...q.choices], skillId: q.skillId, subject: q.subjectTag || this.state.currentSubject,
      ...(q.kind === 'clock' ? { kind: 'clock', clock: q.clock } : {}),    // 시계 그림도 함께 저장
      ...Object.fromEntries(['say', 'form', 'meta', 'pic', 'x', 'keep'].filter((k) => q[k]).map((k) => [k, q[k]])), // 읽어 줄 말, 틀렸을 때 보여 줄 까닭의 재료
    });
    if (this.state.review.length > 40) this.state.review.shift(); // 너무 쌓이지 않게
    this.updateReviewBadge();
  }

  updateReviewBadge() {
    const n = (this.state.review || []).length;
    const b = $('review-badge');
    if (!b) return;
    if (n > 0) { b.textContent = n; b.classList.remove('hidden'); }
    else b.classList.add('hidden');
  }

  openReview() {
    sfx.tap();
    this.reviewSession = [...(this.state.review || [])];
    this.reviewPos = 0;
    this.reviewRight = 0;
    $('review-modal').classList.remove('hidden');
    this.renderReviewCard();
  }

  renderReviewCard() {
    const body = $('review-body');
    const session = this.reviewSession || [];
    this._reviewFoot(null);
    if (!session.length) {
      body.innerHTML = '<p class="review-empty">아직 틀린 문제가 없어요!<br>잘하고 있어요 🎉</p>';
      return;
    }
    if (this.reviewPos >= session.length) {
      body.innerHTML = `<p class="review-empty">복습 끝! 🎉<br>맞춘 문제 <b>${this.reviewRight} / ${session.length}</b><br><small style="opacity:.7">맞춘 문제는 목록에서 빠졌어요</small></p>`;
      this.updateReviewBadge();
      return;
    }
    const item = session[this.reviewPos];
    const choices = item.keep ? item.choices : shuffleArr([...item.choices]);
    const isText = typeof item.answer !== 'number';
    body.innerHTML = `
      <div class="review-progress">${this.reviewPos + 1} / ${session.length}</div>
      <div class="review-q"></div>
      ${item.clock ? '<canvas class="clock-canvas" width="200" height="200"></canvas>' : ''}
      <div class="review-choices${longChoices(choices)}">
        ${choices.map((c) => `<button class="choice${isText ? ' text' : ''}" data-c="${escapeAttr(c)}">${escapeText(c)}</button>`).join('')}
      </div>`;
    body.querySelectorAll('.choice').forEach((btn) => {
      btn.onclick = () => this.answerReview(item, btn.dataset.c, btn, body);
    });
    if (item.clock) this.drawClock(body.querySelector('.clock-canvas'), item.clock);
    this.applyQuestionText(item, body.querySelector('.review-q'), 'review-q');
  }

  answerReview(item, value, btn, body) {
    const buttons = [...body.querySelectorAll('.choice')], right = buttons.find((b) => String(b.dataset.c) === String(item.answer));
    buttons.forEach((b) => (b.disabled = true));
    const next = () => { this.reviewPos++; this.renderReviewCard(); };
    if (String(value) === String(item.answer)) {
      btn.classList.add('correct');
      sfx.correct();
      this.reviewRight++; this.mission.hit('review'); this.mission.right(item.subject);
      // 맞히면 복습 목록에서 제거
      this.state.review = (this.state.review || []).filter((r) => r.key !== item.key);
      storage.save(this.state);
      setTimeout(next, 700);
      return;
    }
    // 틀리면 고른 답과 정답만 남기고, 왜 그런지 읽은 뒤 스스로 넘어간다
    btn.classList.add('wrong'); if (right) right.classList.add('correct');
    sfx.wrong();
    buttons.forEach((b) => { if (b !== btn && b !== right) b.remove(); });
    const ex = explainQuestion(item);
    body.insertAdjacentHTML('beforeend', `<div class="teach-explain review-why"><div class="teach-explain-title">${ex.title}</div>${ex.html}</div>`);
    this._reviewFoot(() => { sfx.tap(); try { window.speechSynthesis.cancel(); } catch {} stopUrl(); next(); });
    if (body.offsetHeight > innerHeight * 0.7) body.querySelector('.review-choices').scrollIntoView({ block: 'start' });   // 낮은 화면(가로)에서는 까닭이 보이게 올린다
    if (ex.speak && !sfx.isMuted()) this.speakTeach(ex.speak);
  }

  // 복습 창 맨 아래 단추: 평소에는 '닫기', 까닭을 읽을 때는 '다음 ▶'
  _reviewFoot(next) {
    const b = document.querySelector('#review-modal .close-btn'); if (!b) return;
    b.textContent = next ? '다음 ▶' : '닫기'; b.classList.toggle('next', !!next);
    b.onclick = next || (() => $('review-modal').classList.add('hidden'));
    b.disabled = !next; if (!next) setTimeout(() => { b.disabled = false; }, 450);   // '다음'을 두 번 눌러도 창이 닫히지 않게
  }

  // ---- 단계 종합 시험 ----------------------------------------------------
  startExam() {
    this.inExam = true;
    this.examQs = this.engine.examPool(EXAM_N);
    this.examPos = 0; this.examScore = 0;
    this.bag.closeCatch();
    $('transform-btn').classList.add('hidden');
    $('exam-modal').classList.remove('hidden');
    sfx.levelup();
    this.renderExamCard();
  }

  renderExamCard() {
    const body = $('exam-body');
    if (this.examPos >= this.examQs.length) {
      const passed = this.examScore >= EXAM_PASS;
      body.innerHTML = `<div class="exam-result ${passed ? 'pass' : 'fail'}">
        <div class="exam-big">${passed ? '🎉 합격! 🎉' : '💪 다시 도전!'}</div>
        <div>맞은 개수 <b>${this.examScore} / ${this.examQs.length}</b></div>
        <p>${passed ? '다음 단계로 올라가요!' : `조금 더 연습한 뒤 다시 시험 볼 수 있어요. (${EXAM_PASS}개 이상 맞히면 합격)`}</p>
        <button class="close-btn exam-ok">${passed ? '좋아!' : '연습하러 가기'}</button>
      </div>`;
      body.querySelector('.exam-ok').onclick = () => this.finishExam(passed);
      return;
    }
    const item = this.examQs[this.examPos];
    const choices = item.keep ? item.choices : shuffleArr([...item.choices]);
    const isText = typeof item.answer !== 'number';
    const isClock = item.kind === 'clock';
    body.innerHTML = `
      <div class="exam-progress">시험 ${this.examPos + 1} / ${this.examQs.length} · 맞은 개수 ${this.examScore}</div>
      <div class="review-q"></div>
      ${isClock ? '<canvas class="clock-canvas" width="200" height="200"></canvas>' : ''}
      <div class="review-choices${longChoices(choices)}">
        ${choices.map((c) => `<button class="choice${isText ? ' text' : ''}" data-c="${escapeAttr(c)}">${escapeText(c)}</button>`).join('')}
      </div>`;
    if (isClock) this.drawClock(body.querySelector('.clock-canvas'), item.clock);
    this.applyQuestionText(item, body.querySelector('.review-q'), 'review-q');
    body.querySelectorAll('.choice').forEach((btn) => {
      btn.onclick = () => this.answerExam(item, btn.dataset.c, btn, body);
    });
  }

  answerExam(item, value, btn, body) {
    const buttons = [...body.querySelectorAll('.choice')];
    buttons.forEach((b) => (b.disabled = true));
    const correct = String(value) === String(item.answer);
    if (correct) { btn.classList.add('correct'); sfx.correct(); this.examScore++; this.egg.warm(); this.mission.right(item.subjectTag || this.state.currentSubject); }
    else { btn.classList.add('wrong'); buttons.find((b) => String(b.dataset.c) === String(item.answer))?.classList.add('correct'); sfx.wrong(); }
    setTimeout(() => { this.examPos++; this.renderExamCard(); }, correct ? 650 : 1100);
  }

  finishExam(passed) {
    this.inExam = false;
    $('exam-modal').classList.add('hidden');
    if (passed) {
      const perfect = this.examScore >= this.examQs.length;
      const promoted = this.engine.passExam();
      sfx.levelup();
      this.showMessage(promoted ? `🎉 ${promoted.toLabel} 단계로!` : '🎉 마지막 단계 통과! 졸업 시험 준비!', '#ffd23f', 2400);
      this.scene.screenShake(0.3, 0.45);
      this._award({ examPassed: true, perfectExam: perfect });
      this._grantSticker(perfect ? 2 : 1);
      for (let i = 0; i < (perfect ? 2 : 1); i++) this.bag.roll(100, { lucky: perfect, side: 'center' });   // 합격 선물(만점이면 2개, 귀한 것이 더 잘)
    } else {
      this.engine.failExam();
      this.showMessage('조금 더 연습하고 다시 도전하자! 💪', '#ff9a8a', 2200);
    }
    this.refreshTop();
    storage.save(this.state);
    const foe = this.enemy;
    setTimeout(() => { if (this.enemy === foe) this.nextQuestion(); }, 1700);
  }

  // ---- UI 갱신 -----------------------------------------------------------
  // 내 공격의 연타 숫자. o: 공격 연출(scene.attack·joint)이 돌려준 것 + { type, fin, big }
  hits(foe, dmg, o) { return this.hud.combo(dmg, { ...o, rest: o.total - o.impact, was: foe.energy / foe.maxEnergy, now: Math.max(0, foe.energy - dmg) / foe.maxEnergy, live: () => this.enemy === foe }); }
  setEnemyEnergy(hurt) { this.hud.hp('enemy-energy', this.enemy ? this.enemy.energy / this.enemy.maxEnergy : 0, hurt); }

  // 남은 퀴즈 기회 표시(0에 가까우면 빨갛게 깜빡).
  setEnemyTurns() {
    const el = $('enemy-turns'); if (!el) return;
    if (!this.enemy || this.enemy.turnsLeft == null) { el.textContent = ''; el.classList.remove('low'); return; }
    el.textContent = `⏳ ${this.enemy.turnsLeft}`;
    el.classList.toggle('low', this.enemy.turnsLeft <= 2);
  }
  setAllyHP(hurt) { this.hud.hp('ally-hp', this.allyHP / 100, hurt); }

  setAllyXp() {
    const o = this.activeOwned();
    const el = $('ally-xp'), lab = $('ally-xp-label');
    if (!o) { if (el) el.style.width = '0%'; if (lab) lab.textContent = 'EXP'; return; }
    const need = this.xpNeeded(o.lv);
    if (el) el.style.width = Math.min(100, (o.xp / need) * 100) + '%';
    if (lab) lab.textContent = `EXP ${o.xp}/${need}`;
  }

  refreshTop() {
    this.state.trainerLevel = 1 + Math.floor(this.state.totalCorrect / 15);
    $('trainer-level').textContent = 'Lv.' + this.state.trainerLevel;
    $('caught-count').textContent = Object.values(this.state.dexCaught).reduce((a, c) => a + c, 0);
    if (this.engine) {
      const exam = this.engine.examWaiting && this.engine.examWaiting();
      $('stage-name').textContent = exam ? '📝 종합 시험!' : this.engine.currentSkill().label;
      $('stage-fill').style.width = this.engine.progress() * 100 + '%';
    }
    const sub = this.state.currentSubject;
    if (sub) { $('region-btn').textContent = '🗺️ ' + C.SUBJECTS.find((s) => s.key === sub).region; if (this.engine) this.league.top(); }
    this.exit.fit();
  }

  showMessage(text, color, dur = 1000) {
    const el = $('message-banner');
    el.textContent = text;
    el.style.color = color || '#fff';
    el.classList.add('show');
    clearTimeout(this._msgT);
    this._msgT = setTimeout(() => el.classList.remove('show'), dur);
  }

  // ---- 업적 / 스티커 / 토스트 -------------------------------------------
  // 누적·이벤트 업적을 점검하고, 새로 달성된 건 토스트 + 보상 스티커.
  _award(ctx) {
    const newly = checkAchievements(this.state, ctx || {});
    for (const a of newly) {
      this._enqueueToast({ icon: a.icon, title: '🏅 업적 달성!', name: a.title, color: '#ffd23f' });
      this._grantSticker(1.5, true); // 업적 보상 스티커(토스트는 업적만)
    }
    if (newly.length) { this.updateCollectionBadge(); storage.save(this.state); }
    return newly;
  }

  // 스티커 한 장 지급(가챠). luck>1이면 귀한 게 더 잘 나옴.
  _grantSticker(luck = 1, silent = false) {
    const s = drawSticker(Math.random, luck);
    addSticker(this.state, s.id);
    if (!silent) this._enqueueToast({ icon: s.emoji, title: '✨ 스티커 획득!', name: `${s.name} (${rarityLabel(s.rarity)})`, color: rarityColor(s.rarity) });
    // 스티커 수집으로 업적이 달성될 수 있음
    for (const a of checkAchievements(this.state, {})) this._enqueueToast({ icon: a.icon, title: '🏅 업적 달성!', name: a.title, color: '#ffd23f' });
    this.updateCollectionBadge();
    storage.save(this.state);
    return s;
  }

  _enqueueToast(t) { this._achQueue.push(t); if (!this._toastBusy) this._drainToasts(); }
  _drainToasts() {
    const t = this._achQueue.shift();
    if (!t) { this._toastBusy = false; return; }
    this._toastBusy = true;
    sfx.levelup();
    const el = document.createElement('div');
    el.className = 'ach-toast';
    el.style.setProperty('--ac', t.color || '#ffd23f');
    el.innerHTML = `<span class="ach-ic">${t.icon}</span><span class="ach-tx"><b>${escapeText(t.title)}</b><span>${escapeText(t.name)}</span></span>`;
    document.body.appendChild(el);
    requestAnimationFrame(() => el.classList.add('show'));
    setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 360); this._drainToasts(); }, 2100);
  }

  updateCollectionBadge() {
    const b = $('collection-badge'); if (!b) return;
    const unlocked = Object.keys(this.state.achievements || {}).length;
    const fresh = Math.max(0, unlocked - (this.state.achSeen || 0));
    if (fresh > 0) { b.textContent = fresh; b.classList.remove('hidden'); } else b.classList.add('hidden');
  }

  // ---- 컬렉션(업적 + 스티커) 모달 --------------------------------------
  openCollection() {
    sfx.tap();
    this.renderAchievements();
    this.renderStickers();
    this.switchCollectionTab(this._collTab || 'ach');
    this.state.achSeen = Object.keys(this.state.achievements || {}).length;
    this.updateCollectionBadge();
    storage.save(this.state);
    $('collection-modal').classList.remove('hidden');
  }

  switchCollectionTab(tab) {
    this._collTab = tab;
    const ta = $('tab-ach'), ts = $('tab-sticker');
    if (ta) ta.classList.toggle('active', tab === 'ach');
    if (ts) ts.classList.toggle('active', tab === 'sticker');
    const pa = $('coll-ach'), ps = $('coll-sticker');
    if (pa) pa.classList.toggle('hidden', tab !== 'ach');
    if (ps) ps.classList.toggle('hidden', tab !== 'sticker');
  }

  renderAchievements() {
    const wrap = $('coll-ach'); if (!wrap) return;
    const prog = achievementProgress(this.state);
    let html = `<div class="coll-progress">달성 <b>${prog.done}</b> / ${prog.total}</div><div class="ach-grid">`;
    for (const a of ACHIEVEMENTS) {
      const got = !!(this.state.achievements && this.state.achievements[a.id]);
      html += `<div class="ach-cell${got ? '' : ' locked'}">
        <div class="ach-cell-ic">${got ? a.icon : '🔒'}</div>
        <div class="ach-cell-t">${got ? escapeText(a.title) : '???'}</div>
        <div class="ach-cell-d">${got ? escapeText(a.desc) : '아직 잠겨 있어요'}</div>
      </div>`;
    }
    wrap.innerHTML = html + '</div>';
  }

  renderStickers() {
    const wrap = $('coll-sticker'); if (!wrap) return;
    const owned = this.state.stickers || {};
    const distinct = STICKERS.filter((s) => owned[s.id]).length;
    const total = Object.values(owned).reduce((a, c) => a + c, 0);
    let html = `<div class="coll-progress">모은 종류 <b>${distinct}</b> / ${STICKERS.length} · 총 ${total}장</div><div class="sticker-grid">`;
    for (const s of STICKERS) {
      const n = owned[s.id] || 0;
      html += `<div class="sticker-cell${n ? '' : ' locked'}" style="--rc:${rarityColor(s.rarity)}">
        <div class="sticker-em">${n ? s.emoji : '❔'}</div>
        <div class="sticker-nm">${n ? escapeText(s.name) : '???'}</div>
        ${n > 1 ? `<div class="sticker-x">×${n}</div>` : ''}
      </div>`;
    }
    wrap.innerHTML = html + '</div>';
  }

  // ---- 미니게임 ---------------------------------------------------------
  // 배틀 사이 약 35% 확률로 등장. 끝나면 경험치(+승리 시 스티커) 보상.
  maybeMiniGame(cb) {
    if (Math.random() < 0.35) this.startMiniGame(cb);
    else cb();
  }

  startMiniGame(cb) {
    const host = $('minigame-body'), modal = $('minigame-modal');
    if (!host || !modal) { cb(); return; }
    modal.classList.remove('hidden');
    playRandomMiniGame(host, { sfx, rng: Math.random })
      .then((res) => {
        modal.classList.add('hidden');
        if (res && res.xp) this.gainXp(res.xp);
        if (res && res.win) {
          this.showMessage(`🕹️ ${res.title} 성공! 경험치 +${res.xp}`, '#ffd23f', 1600);
          this._award({ minigameWin: true });
          this._grantSticker(1.2);
          this.bag.roll(FIND.minigame, { side: 'center' });
        }
        this.refreshTop();
        cb();
      })
      .catch((e) => { console.error('미니게임 오류(무시):', e); modal.classList.add('hidden'); cb(); });
  }

  // ---- 주간 리포트 지금 보내기 ------------------------------------------
  sendWeeklyNow() {
    sfx.tap();
    const out = $('report-out');
    if (out) out.classList.remove('hidden');
    if (!storage.syncOn()) { if (out) out.textContent = '먼저 아래 ☁️ NAS 동기화 설정에서 서버 주소를 연결해 주세요.\n(주간 리포트는 NAS 서버가 Claude로 분석해 발송해요.)'; return; }
    if (out) out.textContent = '📅 주간 리포트를 만드는 중이에요… 잠시만요.';
    storage.weeklyRun()
      .then((r) => {
        if (!out) return;
        if (r && r.sent) out.textContent = `✅ 주간 리포트 완료! (${r.count || 0}명 분석)\n${r.delivered ? '설정된 알림 채널(웹훅)으로 보냈어요.' : '서버에 저장했어요. 알림으로 받으려면 서버에 WEEKLY_WEBHOOK을 설정하세요.'}`;
        else if (r && r.error) out.textContent = '오류: ' + r.error;
        else out.textContent = '서버 응답을 받지 못했어요.';
      })
      .catch((code) => {
        if (!out) return;
        out.textContent = (code === 404) ? '🤖 NAS 서버를 최신으로 업데이트해 주세요.\n(server.js 교체 후 컨테이너 재시작)' : 'NAS 서버에 연결하지 못했어요. 주소·토큰·서버 실행을 확인해 주세요.';
      });
  }

  hideAllModals() {
    document.querySelectorAll('.modal').forEach((m) => m.classList.add('hidden'));
  }
}
