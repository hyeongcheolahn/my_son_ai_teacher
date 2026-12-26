// 저장하고 나가기(🚪): 바로 저장하고, 정말 저장됐는지 확인한 다음 '이제 닫아도 돼요'를 보여 준다.
// 웹에서는 게임이 스스로 창을 닫을 수 없어 닫는 것은 사람이 한다. 게임은 창 뒤에서 기다리므로 잘못 눌렀으면 그대로 이어서 하면 된다.
import { josa } from './creatures.js';
import { FACES_RIGHT, artUrl } from './data/dex.js';
import { dayKey } from './analytics.js';
import { sfx, stopUrl } from './audio.js';
import * as storage from './storage.js';

const $ = (id) => document.getElementById(id);
const hush = () => { try { window.speechSynthesis.cancel(); } catch {} stopUrl(); };

// 아이폰/아이패드에서 '홈 화면 앱'이 아니라 브라우저 창으로 쓰는 중인지. 둘은 저장 공간이 따로다.
export function isIOSBrowserTab() {
  const ua = navigator.userAgent || '';
  const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = window.navigator.standalone === true ||
    (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
  return ios && !standalone;
}
// 다른 앱 안에서 열린 창(크롬, 카카오톡 …)도 사파리와 저장 공간이 다르다
const isSafari = () => isIOSBrowserTab() && !/CriOS|FxiOS|EdgiOS|KAKAOTALK|NAVER|Line\/|Instagram|FBA[NV]/i.test(navigator.userAgent || '');

export class Exit {
  constructor(game) {
    this.g = game; this.t0 = 0;
    this.wait = null;             // 창이 떠 있는 동안 미뤄 둔 일(다음 문제, 다음 배틀)
    const on = (id, fn) => { const el = $(id); if (el) el.onclick = fn; };
    on('exit-btn', () => this.open());
    on('exit-stay', () => this.stay());
    on('exit-home', () => { sfx.tap(); location.reload(); });
    let w = 0; const row = document.querySelector('.stage-info'); if (row && window.ResizeObserver) new ResizeObserver(() => { if (w !== (w = row.clientWidth)) this.fit(); }).observe(row);
  }
  // 위쪽 막대가 좁거나 단계 이름이 길면 단추 글자를 줄여 한 줄에 맞춘다
  fit() {
    const row = document.querySelector('.stage-info'), l = $('exit-label'); if (!row || !l) return; const w = (e) => e.getBoundingClientRect().width; row.classList.add('fit');
    for (const [t, small] of [[' 저장·나가기', false], [' 나가기', false], [' 나가기', true], ['', true]]) { l.textContent = t; row.classList.toggle('small', small); if (w(l.parentNode) + w(row.querySelector('.stage-mid')) < w(row) - 1) break; }
    row.classList.remove('fit');
  }
  get isOpen() { const m = $('exit-modal'); return !!m && !m.classList.contains('hidden'); }

  open() {
    const g = this.g; if (this.isOpen || !g.engine) return; if (g.enemy) delete g.enemy.tries;
    this.t0 = performance.now(); this.wait = null; hush(); sfx.mood('quiz'); $('exit-modal').classList.remove('hidden');
    if (this.draw()) { sfx.cue('save'); if (!sfx.isMuted()) g.speakTeach('저장했어! 이제 꺼도 돼. 다음에 또 만나!'); }
  }
  stay() {
    const g = this.g, fn = this.wait; if (!this.isOpen) return; sfx.tap(); hush(); this.wait = null; $('exit-modal').classList.add('hidden'); sfx.mood(g.hud.mode);
    if (fn) fn(); else if (!g.locked) g.qStart += performance.now() - this.t0;                       // 쉬는 동안은 문제 푼 시간에 넣지 않는다
  }
  // 창이 떠 있으면 fn을 미뤄 두고 true. 뒤에서 다음 문제나 미니게임이 혼자 시작되지 않게 한다.
  hold(fn) { if (!this.isOpen) return false; this.wait = fn; this.draw(); return true; }
  later(fn) { if (!this.hold(fn)) fn(); }
  // 배틀이 한 걸음 나아갔다: 저장하고, 창이 떠 있으면 글도 맞춘다
  note() { if (this.isOpen) this.draw(); else storage.saveLocal(this.g.state); }

  // 저장하고 결과를 그린다. 저장됐으면 true
  draw() {
    const g = this.g, s = g.state, ok = storage.saveNow(s), me = g.activeDef(), o = g.activeOwned(), b = s.battle[s.currentSubject], f = b && g.enemy, who = b ? g.keep.who(s.currentSubject) : '';
    const today = dayKey(), n = (s.log || []).filter((x) => x.correct && dayKey(x.t) === today).length, got = Object.values(s.dexCaught).reduce((a, c) => a + c, 0), safari = isSafari();
    const mon = (d, lv, right) => { const a = d.formArt != null ? d.formArt : d.id; return `<div><img src="${artUrl(a)}" alt=""${FACES_RIGHT.has(a) !== right ? ' class="flip"' : ''} /><b>${d.name}</b><span>Lv.${lv}</span></div>`; };   // 서로 마주 본다
    $('exit-title').textContent = ok ? '✅ 저장했어요!' : '⚠️ 저장하지 못했어요';
    $('exit-msg').textContent = ok ? `이제 ${safari ? '사파리를' : '게임을'} 닫아도 돼요.` : '아직 닫지 말고 어른에게 보여 주세요.';
    $('exit-mons').innerHTML = (me ? mon(me, o.lv, true) : '') + (f ? `<i>⚔️</i>${mon(f.def, f.lv, false)}` : '');
    $('exit-next').innerHTML = !ok ? '' : !b ? '다음에 열면 새 포켓몬이 나타나요!' : b.match ? `다음에 열면 <b>${who}</b>${josa(who, '과', '와').slice(who.length)} 하던 대결부터 이어져요!`
      : b.energy <= 0 ? `다음에 열면 <b>${who}</b>${josa(who, '을', '를').slice(who.length)} 잡는 것부터 이어져요!` : `다음에 열면 <b>${who}</b>${josa(who, '과', '와').slice(who.length)} 싸우던 곳부터 이어져요!`;
    $('exit-stat').innerHTML = `${n ? `<span>오늘 맞힌 문제 <b>${n}</b></span>` : ''}<span>잡은 포켓몬 <b>${got}</b></span>`;
    $('exit-tip').textContent = !ok ? `${safari ? '사파리' : '브라우저'} 설정에서 ‘쿠키 차단’이 켜져 있거나 저장 공간이 가득 차면 저장할 수 없어요.` : safari ? '다음에도 사파리에서 열어 주세요. 홈 화면 아이콘은 저장 공간이 달라요.' : '';
    return ok;
  }
}
