// 계정 화면들(account.js, admin.js)이 함께 쓰는 것: 흰 창 하나 띄우기·닫기, 비밀번호 칸, 때와 개수를 말로 적기, 안 된 까닭을 말로 적기
import { Fail } from './cloud.js';
import { sfx } from './audio.js';

export const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const host = (u) => String(u || '').replace(/^https?:\/\//, '');
export const countText = (d) => (d && (d.right || d.mons) ? `포켓몬 ${d.mons} · 맞힌 문제 ${d.right}` : '아직 시작 전');
export const timeText = (t) => new Date(t).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' }), dayText = (t) => new Date(t).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' });
export function ago(t) { const m = Math.floor((Date.now() - t) / 60000); return m < 1 ? '방금' : m < 60 ? `${m}분 전` : `${dayText(t)} ${timeText(t)}`; }
// 날만 아는 것(로그인한 기기를 마지막으로 쓴 날)
export function dayAgo(t) { const day = (x) => new Date(new Date(x).toDateString()).getTime(), n = Math.round((day(Date.now()) - day(t)) / 864e5); return n < 1 ? '오늘' : n < 2 ? '어제' : n < 7 ? `${n}일 전` : dayText(t); }

// 비밀번호 칸. 👁를 누르면 적은 것이 보인다
export const secret = (label, name, auto, hint = '', value = '') => `<label>${label}<span class="ac-pw"><input name="${name}" type="password" value="${esc(value)}" maxlength="100" autocapitalize="none" autocomplete="${auto}" placeholder="${hint}" /><button type="button" class="ac-eye" aria-label="비밀번호 보기">👁</button></span></label>`;
const peek = (el) => { const i = el.previousElementSibling; i.type = i.type === 'password' ? 'text' : 'password'; };

// 안 된 까닭. url: 부른 주소
export function why(e, url) {
  const at = e.url || url || '', open = at ? `<br><a href="${esc(at)}/" target="_blank" rel="noopener">이 주소를 새 창으로 열어 보기</a>` : '', names = (e.tried || []).map((u) => esc(host(u))).join('<br>');
  if (!(e instanceof Fail)) { console.error(e); return '알 수 없는 문제가 생겼어요. 다시 해 주세요.'; }
  return e.code === 0 ? `NAS에 연결하지 못했어요. 주소가 맞는지, NAS가 켜져 있는지 봐 주세요.${names ? `<br><small>찾아본 주소<br>${names}</small>` : ''}${open}`
    : e.code === -1 ? 'NAS에 있는 <b>server.js</b>가 예전 파일이에요. 새 파일로 바꾸고 다시 켠 다음 해 주세요.' : e.code === -2 ? `<b>${esc(host(at))}</b>에는 닿았는데, 학습 서버가 아니라 <b>다른 프로그램</b>이 대답했어요.<br>학습 서버의 주소는 보통 <b>study.</b>로 시작해요. 그 주소를 아직 만들지 않았으면 설치 안내의 ‘주소 만들기’를 봐 주세요.${open}`
      : e.code === -3 ? '이 기기에 저장할 수 없어요. 브라우저 설정에서 쿠키 차단을 꺼 주세요.' : e.code === -4 ? '아직 계정이 없어요. 먼저 계정을 만들어 주세요.' : esc(e.message || `서버가 거절했어요(${e.code}).`);
}

// 창은 하나뿐이다. 다시 부르면 내용만 바뀐다
let box = null, after = null, turn = 0;
/** acts: { '고를 것': 눌렀을 때 할 일(누른 것, 사건) }. ✕와 .ac-close는 저절로 닫고, 👁는 비밀번호를 보여 준다 */
export function show(html, acts = {}, wide = false) {
  if (!box) { box = document.createElement('div'); box.id = 'acct'; document.body.appendChild(box); } turn++; box.innerHTML = `<div class="ac-box${wide ? ' wide' : ''}"><button type="button" class="ac-x" aria-label="닫기">✕</button>${html}</div>`; box.scrollTop = 0;
  for (const [sel, fn] of Object.entries({ '.ac-x': close, '.ac-close': close, '.ac-eye': peek, ...acts })) box.querySelectorAll(sel).forEach((el) => { el.onclick = (e) => { sfx.tap(); fn(el, e); }; }); return box.firstElementChild;
}
export function close() { if (!box) return; box.remove(); box = null; turn++; const f = after; after = null; if (f) f(); }
export const opened = () => !!box;
export const whenClosed = (f) => { after = f; };      // 창이 닫힌 다음 한 번
// 지금 보이는 내용이 그대로인지 나중에 물어볼 수 있는 것(기다리는 사이에 닫았거나 다른 화면으로 갔으면 false)
export const still = () => { const t = turn; return () => !!box && t === turn; };
