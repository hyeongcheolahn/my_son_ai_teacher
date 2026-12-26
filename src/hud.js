// 전투 화면 위에 겹치는 HTML 연출(3D 장면은 scene.js).
//  - 화면 배치: 공격·등장·포획 동안에는 문제창을 내려 전투를 화면 가득 보여 준다
//  - 체력바(뒤따라 줄어드는 흰 막대, 남은 양에 따른 색), 피해 숫자, 필살기 컷인
import { TYPE_COLORS } from './creatures.js';
import { FACES_RIGHT, artUrl } from './data/dex.js';

const $ = (id) => document.getElementById(id);
const artOf = (def) => (def.formArt != null ? def.formArt : def.id);

export class BattleHud {
  constructor(scene) {
    this.scene = scene; this.app = $('app'); this.quiz = $('quiz'); this.top = $('topbar'); this.mode = '';
    const again = () => this.layout(); window.addEventListener('resize', again);
    if (window.ResizeObserver) { const ro = new ResizeObserver(again); ro.observe(this.quiz); ro.observe(this.top); }
    this.show('battle');
  }

  // 화면 모드: 'quiz' 문제 풀기 / 'battle' 전투만 크게 / 'catch' 전투 + 포켓볼 버튼. delay(ms) 뒤에 바뀐다.
  show(mode, delay = 0) {
    clearTimeout(this._modeT);
    if (delay > 0) { this._modeT = setTimeout(() => this.show(mode), delay); return; }
    this.mode = mode; if (this.onMode) this.onMode(mode); this.app.classList.toggle('cine', mode !== 'quiz'); this.app.classList.toggle('catching', mode === 'catch'); this.layout();
  }

  // 상단바·문제창 크기를 재서 CSS와 3D 카메라에 알려 준다(전투가 항상 빈 곳 한가운데에 오게).
  layout() {
    const H = this.app.clientHeight, top = Math.round(this.top.offsetHeight), q = Math.round(this.quiz.offsetHeight); if (!H) return;
    this.app.style.setProperty('--top-h', top + 'px'); this.app.style.setProperty('--quiz-h', q + 'px');
    this.app.classList.toggle('tight', this.mode === 'quiz' && H - q - top < 185);            // 시계·따라쓰기처럼 키 큰 문제: 체력바를 얇게
    const bottom = this.mode === 'quiz' ? H - q : this.mode === 'catch' ? H - 96 : H - 62;
    const foe = this.mode === 'quiz' ? $('enemy-panel') : null;
    this.scene.setSafeArea(top, Math.max(top + 150, bottom), foe ? { x: foe.offsetLeft, y: foe.offsetTop + foe.offsetHeight } : null);
  }

  // ---- 체력바 ---------------------------------------------------------------
  // hurt: 맞아서 줄어든 경우(흰 막대가 뒤늦게 따라오고 패널이 흔들린다)
  hp(barId, ratio, hurt = false) {
    const bar = $(barId); if (!bar) return; const r = Math.max(0, Math.min(1, ratio)), w = r * 100 + '%', box = bar.parentNode, panel = bar.closest('.mon-panel');
    box.classList.toggle('snap', !hurt); bar.style.width = w; bar.dataset.lv = r > 0.5 ? 'hi' : r > 0.2 ? 'mid' : 'low'; const g = box.querySelector('.ghost'); if (g) g.style.width = w;
    if (hurt && panel) { panel.classList.remove('hit'); void panel.offsetWidth; panel.classList.add('hit'); }
  }
  // 패널 테두리를 그 포켓몬의 타입 색으로
  tint(panelId, type) { const p = $(panelId); if (p) p.style.setProperty('--tc', TYPE_COLORS[type] || '#9fb3e0'); }

  // ---- 피해 숫자 -------------------------------------------------------------
  damage(side, amount, eff = 1) {
    const at = this.scene.screenPos(side); if (!at) return; const el = document.createElement('div');
    el.className = 'dmg' + (side === 'ally' ? ' me' : '') + (eff >= 2 ? ' big' : eff <= 0.5 ? ' weak' : ''); el.textContent = '-' + Math.max(1, Math.round(amount));
    el.style.left = Math.max(56, Math.min(this.app.clientWidth - 56, at.x)) + 'px'; el.style.top = Math.max(this.top.offsetHeight + 26, at.y) + 'px';
    this.app.appendChild(el); setTimeout(() => el.remove(), 1150);
  }

  // ---- 필살기 컷인 -----------------------------------------------------------
  // 출전 포켓몬이 바뀔 때 그림을 미리 받아 둔다(필살기 순간에 빈 띠가 나오지 않게).
  setAlly(def) {
    if (def) $('ally-panel').classList.toggle('long', def.name.length > 7);
    const img = $('cut-art'); if (!img || !def) return; const a = artOf(def), url = artUrl(a); img.classList.toggle('flip', FACES_RIGHT.has(a));
    if (url && img.getAttribute('src') !== url) { img.style.visibility = 'hidden'; img.onload = () => { img.style.visibility = ''; }; img.src = url; }
  }
  // 컷인을 재생하고, 공격을 시작하면 좋은 시점(ms)을 돌려준다.
  cutIn(who, name, type) {
    const el = $('cutin'); if (!el) return 0; el.style.setProperty('--c', TYPE_COLORS[type] || '#ffb347'); $('cut-who').textContent = who; $('cut-name').textContent = name + '!';
    el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); clearTimeout(this._cutT); this._cutT = setTimeout(() => el.classList.remove('on'), 1050); return 560;
  }
}
