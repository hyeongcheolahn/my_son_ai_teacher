// NAS 계정 화면: 우리 집 NAS 찾기, 로그인·회원가입, 승인 기다리기, 부모 보기의 계정 칸, 다른 기기 연결(QR), 예전 기록으로 되돌리기, 배틀 화면의 알림.
// 기록을 맞추는 일은 cloud.js가, 관리자가 하는 일과 비밀번호·기기 목록은 admin.js가 한다.
import * as cloud from './cloud.js';
import * as storage from './storage.js';
import { adminView, deviceView, pwView } from './admin.js';
import { qrSvg } from './qr.js';
import { sfx } from './audio.js';
import { ago, close, countText, dayText, esc, host, opened, secret, show, still, timeText, whenClosed, why } from './sheet.js';

export { adminView, countText, opened };
const $ = (id) => document.getElementById(id);
export function countOf(pid) { const s = storage.readSave(pid); return s ? { right: s.data.totalCorrect || 0, mons: (s.data.owned || []).length } : null; }

// 다른 기기가 보낸 링크(…/#nas=주소)로 열었으면 그 주소. 주소만 채워 주고, 로그인은 사람이 주소를 보고 한다.
// NAS를 막 설치한 사람의 링크에는 첫 계정을 만들 때 쓰는 가입 코드(&code=숫자)도 들어 있을 수 있다
let given = '';
export function linkUrl() {
  if (!/[#&]nas=/.test(location.hash || '')) return ''; const u = addr(location.hash), c = /[#&]code=([\d-]{6,12})/.exec(location.hash); if (c) given = c[1]; try { window.history.replaceState(null, '', location.pathname + location.search); } catch { /* */ }
  return usable(u) && !(cloud.live() && u === storage.syncUrl()) ? u : '';
}
// 사람이 적은 주소. 연결 링크를 통째로 붙여 넣었으면 그 안의 NAS 주소
function addr(text) { const m = /[#&]nas=([^&\s]+)/.exec(text); try { return cloud.cleanUrl(m ? decodeURIComponent(m[1]) : text); } catch { return ''; } }
const usable = (u) => /^https:\/\//.test(u) || (/^http:\/\//.test(u) && location.protocol === 'http:');      // https 화면에서는 http 주소를 부를 수 없다

// ---- 로그인 / 회원가입 / 비밀번호 새로 정하기 --------------------------------------------
const CODE_HELP = 'NAS에 설치할 때 정한 숫자 8자리예요. 잊었으면 NAS의 <b>File Station</b> → 학습 서버 폴더(docker/study) → <b>data</b> → <b>signup-code.txt</b>에 있어요.';
const FORMS = {
  login: () => ({ title: '로그인', sub: '로그인하면 어느 기기에서든 이어서 할 수 있어요.', go: '로그인', wait: '로그인하는 중…' }),
  signup: (h) => (h.first ? { title: '👑 관리자 계정 만들기', sub: '이 NAS의 첫 계정이에요. 처음 만든 사람이 관리자가 되어, 다른 사람의 가입 신청을 승인해요.', go: '관리자 계정 만들기', wait: '만드는 중…', code: true, fresh: true, alone: true }
    : h.v >= 3 ? { title: '회원가입', sub: '신청하면 관리자가 승인한 다음부터 쓸 수 있어요.', go: '가입 신청하기', wait: '신청하는 중…', fresh: true, ask: true }
      : { title: '회원가입', sub: '한 번만 만들면 돼요. 다른 기기에서는 로그인만 하세요.', go: '계정 만들기', wait: '만드는 중…', code: true, fresh: true }),
  newpw: () => ({ title: '🔑 비밀번호 새로 정하기', sub: '새로 정하면 다른 기기에서는 다시 로그인해야 해요.', go: '새 비밀번호로 바꾸기', wait: '바꾸는 중…', code: true, fresh: true, alone: true }),
};
/** opt: { kind login·signup·newpw, url 채워 둘 주소, edit 주소부터 고치기, onDone(로그인했는지) 창이 닫힌 다음 } */
export function openLogin(opt = {}) {
  let kind = opt.kind || 'login', text = opt.url || cloud.lastUrl(), at = '', h = null, withCode = !!given; const was = cloud.me(), used = cloud.lastUrl(), other = !!opt.url && !!used && opt.url !== used, typed = { id: was ? was.id : '', pw: '', pw2: '', code: given, note: '' }, done = { ok: false };
  whenClosed(() => { if (opt.onDone) opt.onDone(done.ok); });
  // 먼저 NAS를 찾는다: 주소를 알면 바로, 모르면 물어본다
  const ask = (err = '') => {
    const b = show(`<form class="ac-form"><div class="ac-ic">🖥️</div><h1>우리 집 NAS 찾기</h1><p class="ac-sub">주소는 한 번만 적으면 이 기기가 기억해요.</p>
      <label>NAS 주소<input name="url" type="text" inputmode="url" value="${esc(text)}" placeholder="예: mynas.synology.me" autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="url" /></label>
      <div class="ac-err" role="alert">${err}</div><button class="ac-go">찾기</button><p class="ac-help">💡 <b>mynas</b>.synology.me라면 <b>mynas</b>만 적어도 찾아요.<br>먼저 로그인한 기기가 있으면, 그 기기의 ‘부모 보기 → 다른 기기 연결’에 나오는 <b>QR을 카메라로 비추는 것</b>이 가장 쉬워요.</p></form>`);
    const form = b.querySelector('form'), input = form.elements.url, say = (t) => { b.querySelector('.ac-err').innerHTML = t; }; if (!err && !text && !('ontouchstart' in window)) input.focus();
    form.onsubmit = (e) => { e.preventDefault(); text = input.value; const l = cloud.places(addr(text)); if (!l.length) return say('NAS 주소를 적어 주세요.'); if (!l.some(usable)) return say('주소가 <b>https://</b>로 시작해야 해요. 휴대폰이 집 안 주소(http)는 막아서 연결할 수 없어요.'); sfx.tap(); input.blur(); look(); };
  };
  const look = async () => {
    show('<div class="ac-late"><div class="ac-ic spin">🔎</div><h1>NAS를 찾는 중이에요…</h1><p class="ac-sub">잠깐이면 돼요.</p></div>'); const here = still();
    try { const r = await cloud.find(addr(text)); if (!here()) return; at = r.url; h = r.h; if (h.first) kind = 'signup'; draw(); } catch (e) { if (here()) ask(why(e, addr(text))); }
  };
  const draw = (err = '') => {
    const f = FORMS[kind](h), code = f.code || (f.ask && withCode), field = (label, name, more, v = typed[name]) => `<label>${label}<input name="${name}" value="${esc(v)}" autocapitalize="none" autocorrect="off" spellcheck="false" ${more} /></label>`;
    const b = show(`<form class="ac-form"><h1>${f.title}</h1><p class="ac-sub">${f.sub}</p>${f.alone ? '' : `<div class="ac-tabs"><button type="button" data-k="login" class="${kind === 'login' ? 'on' : ''}">로그인</button><button type="button" data-k="signup" class="${kind === 'signup' ? 'on' : ''}">회원가입</button></div>`}
      <div class="ac-url"><span>🖥️ ${esc(host(at))}</span><button type="button" class="ac-edit">바꾸기</button></div>${other ? `<p class="ac-warn">⚠️ 이 기기가 쓰던 주소(${esc(host(used))})와 달라요. 우리 집 NAS 주소가 맞는지 보고 ${kind === 'login' ? '로그인' : '진행'}하세요.</p>` : ''}
      ${field('아이디', 'username', `maxlength="20" autocomplete="username" placeholder="${f.fresh && kind === 'signup' ? '두 글자 이상' : ''}"`, typed.id)}
      ${secret(kind === 'newpw' ? '새 비밀번호' : '비밀번호', 'password', f.fresh ? 'new-password' : 'current-password', f.fresh ? '여섯 글자 이상' : '', typed.pw)}${f.fresh ? secret('비밀번호 한 번 더', 'password2', 'new-password', '', typed.pw2) : ''}
      ${code ? `${field('가입 코드', 'code', 'inputmode="numeric" autocomplete="off" maxlength="12" placeholder="숫자 8자리"')}<p class="ac-help">${CODE_HELP}</p>` : ''}${f.ask && !code ? field('누구인지 한마디 <small>(안 적어도 돼요)</small>', 'note', 'maxlength="40" autocomplete="off" placeholder="예: 지호 이모예요"') : ''}
      <div class="ac-err" role="alert">${err}</div><button class="ac-go">${f.ask && code ? '계정 만들기' : f.go}</button>
      ${f.ask ? `<button type="button" class="ac-link ac-code">${code ? '가입 코드 없이 신청하기' : '가입 코드가 있어요'}</button><p class="ac-help">관리자는 이 계정에 있는 아이의 이름과 진도를 볼 수 있어요.</p>` : ''}${kind === 'login' ? '<button type="button" class="ac-link ac-lost">비밀번호를 잊었어요</button>' : kind === 'newpw' ? '<button type="button" class="ac-link" data-k="login">← 로그인으로</button>' : ''}</form>`, {
      '[data-k]': (el) => { keep(); kind = el.dataset.k; draw(); }, '.ac-edit': () => { keep(); text = at; ask(); }, '.ac-lost': () => { keep(); if (h.v >= 3) lost(); else { kind = 'newpw'; draw(); } }, '.ac-code': () => { keep(); withCode = !withCode; draw(); },
    });
    const form = b.querySelector('form'), val = (n) => (form.elements[n] ? form.elements[n].value : undefined), keep = () => { typed.id = val('username'); typed.pw = val('password'); typed.pw2 = val('password2') ?? ''; typed.code = val('code') ?? typed.code; typed.note = val('note') ?? typed.note; }, say = (t) => { b.querySelector('.ac-err').innerHTML = t; b.querySelector('.ac-err').scrollIntoView({ block: 'nearest' }); };
    form.onsubmit = async (e) => {
      e.preventDefault(); keep(); const go = b.querySelector('.ac-go'), num = typed.code.replace(/\D/g, ''); if (go.disabled) return;
      if (!typed.id.trim()) return say('아이디를 적어 주세요.'); if (!typed.pw) return say('비밀번호를 적어 주세요.'); if (f.fresh && typed.pw.length < 6) return say('비밀번호는 여섯 글자 이상으로 정해 주세요.'); if (f.fresh && typed.pw !== typed.pw2) return say('두 비밀번호가 서로 달라요. 👁를 누르면 보면서 적을 수 있어요.'); if (code && num.length < 6) return say('가입 코드를 적어 주세요.');
      go.disabled = true; go.textContent = f.wait; say(''); sfx.tap(); if (document.activeElement) document.activeElement.blur(); const here = still();
      try { const r = await cloud.enter(kind, at, { id: typed.id, pw: typed.pw, code: code ? num : '', note: typed.note.trim(), h }); if (r.wait) { if (opened()) waitView(done, () => { kind = 'login'; draw(); }); return; } given = ''; done.ok = true; welcome(kind, r); } catch (x) { if (!here()) return; if (x.code === 0) { text = at; return ask(why(x, at)); } draw(why(x, at)); }
    };
    if (!err && !('ontouchstart' in window)) { const i = [...form.querySelectorAll('input')].find((x) => !x.value); if (i) i.focus(); }
  };
  const lost = () => show('<div class="ac-ic">🔑</div><h1>비밀번호를 잊었어요</h1><p class="ac-help"><b>관리자에게 말해 주세요.</b><br>관리자는 ‘부모 보기 → 계정 관리’에서 새 비밀번호를 정해 줄 수 있어요. 기록은 그대로 있어요.</p><p class="ac-help"><b>내가 관리자라면</b><br>NAS에 설치할 때 정한 가입 코드로 새 비밀번호를 정할 수 있어요.</p><button class="ac-go ac-new">가입 코드로 새로 정하기</button><button class="ac-link ac-back">← 로그인으로</button>', { '.ac-new': () => { kind = 'newpw'; typed.pw = typed.pw2 = ''; draw(); }, '.ac-back': () => draw() });
  const begin = () => { if (text && !opt.edit) look(); else ask(); }; if (cloud.pending() && !opt.url && kind !== 'newpw') waitView(done, () => { kind = 'login'; begin(); }); else begin();
}
// 신청하고 기다리는 화면. 승인되면 저절로 로그인된 화면으로 넘어간다. login: 다른 아이디로 로그인하러 가기
function waitView(done, login) {
  const w = cloud.pending(); if (!w) return close(); let alone = false;
  const b = show(`<div class="ac-ic">⏳</div><h1>승인을 기다리고 있어요</h1><p class="ac-sub"><b>${esc(w.id)}</b> 아이디로 가입을 신청했어요.<br>관리자가 승인하면 저절로 로그인돼요.</p><ol class="ac-how"><li>관리자에게 신청했다고 알려 주세요.</li><li>관리자가 자기 기기에서 게임을 열고 <b>부모 보기 → 계정 관리</b>에서 승인해요.</li></ol><p class="ac-help">이 창을 닫아도 괜찮아요. 승인된 다음 게임을 열면 로그인돼 있어요.</p><div class="ac-err" role="alert"></div><button class="ac-go ac-close">알겠어요</button><div class="ac-row"><button class="ac-link ac-other">다른 아이디로 로그인</button><button class="ac-link ac-stop">신청 취소하기</button></div>`, {
    '.ac-other': login, '.ac-stop': async (el) => {
      if (!alone && !confirm(`‘${w.id}’ 아이디의 가입 신청을 취소할까요?`)) return; el.disabled = true; const here = still();
      try { await cloud.stopWait(alone); if (here()) close(); } catch { if (!here()) return; alone = true; el.disabled = false; el.textContent = '그래도 이 기기에서 취소하기'; b.querySelector('.ac-err').textContent = '지금은 NAS에 연결되지 않아요. 조금 뒤에 다시 하거나, 이 기기에서만 취소할 수 있어요.'; }
    },
  }), here = still();
  const poll = async () => {
    if (!here()) return; const s = document.hidden ? 'wait' : await cloud.checkWait(); if (!here()) return;
    if (s === 'ok') { done.ok = true; cloud.now.joined = ''; return welcome('ask', { id: cloud.me().id, own: cloud.me().own }); }
    if (s === 'no' || s === 'gone') return show(`<div class="ac-ic">📭</div><h1>${s === 'no' ? '신청이 받아들여지지 않았어요' : '신청이 남아 있지 않아요'}</h1><p class="ac-sub">${s === 'no' ? '관리자에게 물어보고, 필요하면 다시 신청해 주세요.' : '시간이 많이 지났거나 취소된 신청이에요. 다시 신청해 주세요.'}</p><button class="ac-go ac-close">알겠어요</button>`);
    setTimeout(poll, 4000);
  };
  poll();
}
// 로그인했다: 기록을 맞추고 무엇이 있는지 보여 준다
async function welcome(kind, r) {
  const wait = (t) => show(`<div class="ac-ic spin">☁️</div><h1>${t}</h1><p class="ac-sub">잠깐이면 돼요.</p>`), size = (p) => { const c = countOf(p.id); return c ? c.right + c.mons * 10 : 0; };
  const draw = (err = '') => {
    const l = storage.listProfiles(), far = cloud.others(), ok = cloud.now.ok !== false, same = l.filter((p) => l.some((x) => x !== p && x.name.trim() === p.name.trim())).sort((x, y) => size(y) - size(x)), two = ok && same.length > 1 && countOf(same[0].id) ? [same[0], same.find((p) => p !== same[0] && p.name.trim() === same[0].name.trim() && countOf(p.id))] : [];
    show(`<div class="ac-ic">🎉</div><h1>${{ signup: '계정을 만들었어요!', newpw: '비밀번호를 바꿨어요!', ask: '가입이 승인됐어요!' }[kind] || '로그인했어요!'}</h1>
      ${ok ? `<p class="ac-sub">이제 다른 기기에서도 <b>${esc(r.id)}</b> 아이디로 로그인하면<br>이어서 할 수 있어요.</p>` : '<p class="ac-sub">아직 기록을 다 맞추지 못했어요.<br>게임을 하는 동안 저절로 다시 해 볼게요.</p>'}${kind === 'signup' && r.own ? '<p class="ac-help">👑 <b>관리자가 됐어요.</b> 다른 사람이 가입을 신청하면 <b>부모 보기 → 계정 관리</b>에서 승인할 수 있어요.</p>' : ''}
      ${r.found && r.found.length ? `<p class="ac-found">📦 NAS에 남아 있던 <b>예전 기록 ${r.found.length}개</b>를 찾았어요!</p>` : ''}
      ${l.length ? `<div class="ac-list">${l.map((p) => `<div><i>${esc(p.avatar)}</i><b>${esc(p.name)}</b><span>${countText(countOf(p.id))}</span></div>`).join('')}</div>` : '<p class="ac-help">아직 만든 친구가 없어요. 다음 화면에서 만들어 주세요.</p>'}
      ${two[1] ? `<p class="ac-help"><b>${esc(two[0].name)}</b> 친구가 둘이에요. 같은 아이라면 하나로 합칠 수 있어요. 포켓몬은 모두 모이고, 진도는 더 나아간 쪽이 남아요.</p>` : ''}${far.length ? `<p class="ac-found">📦 이 기기에 다른 계정으로 놀던 친구가 있어요: ${far.map((p) => `<b>${esc(p.avatar)} ${esc(p.name)}</b> (${countText(countOf(p.id))})`).join(', ')} <button type="button" class="ac-claim">이 계정으로 가져오기</button></p>` : ''}<div class="ac-err" role="alert">${err}</div>
      ${two[1] ? '<button class="ac-go ac-join">👥 하나로 합치기</button><button class="ac-go soft ac-close">따로 둘게요</button>' : '<button class="ac-go ac-close">좋아요 ▶</button>'}`, {
      '.ac-claim': async () => { wait('가져오는 중이에요…'); cloud.claim(); await cloud.start(20000); if (opened()) draw(); },
      '.ac-join': async () => { wait('하나로 합치는 중이에요…'); try { await cloud.join(two[1].id, two[0].id); if (opened()) draw(); } catch (e) { console.error(e); if (opened()) draw('지금은 합치지 못했어요. 나중에 부모 보기 → 예전 기록에서 다시 할 수 있어요.'); } },
    });
  };
  wait('기록을 맞추는 중이에요…'); await cloud.start(20000); if (opened()) draw();
}

// 친구 고르는 화면의 한 줄: [모양, 글, 단추(join 로그인과 회원가입 / login 다시 로그인 / again 다시 해 보기 / link 다른 기기 연결 / wait 신청 보기 / admin 계정 관리)]
export function pickLine() {
  const n = cloud.now, a = cloud.me(), w = cloud.pending(); if (w) return ['', `⏳ <b>${esc(w.id)}</b> 아이디의 가입 승인을 기다리고 있어요`, 'wait']; if (!a) return ['', n.denied ? `📭 <b>${esc(n.denied)}</b> 아이디의 가입 신청이 받아들여지지 않았어요` : '☁️ 로그인하면 <b>다른 기기에서도</b> 이어서 할 수 있어요', 'join']; if (a.out) return ['bad', '🔑 NAS 로그인이 풀렸어요.', 'login']; if (!n.ready) return ['', '☁️ 다른 기기에서 한 기록이 있는지 보는 중이에요…', ''];
  return n.ok === false ? ['bad', '⚠️ NAS에 연결되지 않아요. 이 기기에 있는 기록으로 할 수 있어요.', 'again'] : n.asks ? ['', `🔔 가입 신청이 <b>${n.asks}건</b> 왔어요`, 'admin'] : ['', `☁️ <b>${esc(a.id)}</b> · 어느 기기에서든 이어서 할 수 있어요`, 'link'];
}

// ---- 부모 보기의 계정 칸 ----------------------------------------------------------------
export function statusText() {
  const n = cloud.now; if (!cloud.me()) return ['', '지금은 이 기기에만 저장하고 있어요.']; if (cloud.me().out) return ['bad', '🔑 로그인이 풀렸어요. 다시 로그인해 주세요.'];
  if (n.ok === false) return ['bad', '⚠️ 지금은 NAS에 연결되지 않아요. 기록은 이 기기에 저장되고, 연결되면 저절로 올라가요.']; return cloud.waiting() ? ['', '⏳ NAS에 올리는 중이에요.'] : ['ok', `✅ NAS에 저장했어요${n.at ? ` · ${ago(n.at)}` : ''}`];
}
export function panel(el) {
  if (!el) return; const a = cloud.me(), w = cloud.pending(), [cls, text] = statusText(), old = storage.legacy(), out = a && a.out, v2 = cloud.old2(), boss = a && !out && (cloud.now.own || a.own), n = cloud.now.asks, btn = (k, t) => `<button class="report-btn" data-a="${k}">${t}</button>`, link = (k, t) => `<button class="ac-link" data-a="${k}">${t}</button>`;
  el.innerHTML = w ? `<h3>⏳ 가입 승인을 기다리고 있어요</h3><p><b>${esc(w.id)}</b> 아이디로 신청했어요. 관리자가 승인하면 저절로 로그인돼요. 그동안 한 것은 이 기기에 저장돼요.</p>${btn('wait', '신청 보기').replace('report-btn', 'report-btn nav-full')}`
    : !a ? `<h3>☁️ 로그인</h3><p>로그인하면 아이폰, 아이패드 어디서든 이어서 할 수 있어요. 기록도 NAS에 따로 남아서 잃어버리지 않아요.</p>${old ? `<p class="ac-st">지금은 예전 방식(공용 토큰)으로 ${esc(host(storage.syncUrl()))}에 연결돼 있어요. 로그인으로 바꾸면 두 기기의 기록이 서로 덮어써지지 않아요.</p>` : ''}<div class="report-btns"><button class="report-btn ai" data-a="login">로그인</button><button class="report-btn" data-a="signup">회원가입</button></div>${old ? `<div class="ac-row">${link('cut', '예전 연결 끊기')}</div>` : ''}`
      : `<h3>☁️ ${esc(a.id)}${boss ? ' <em>👑 관리자</em>' : ''} <small>${esc(host(cloud.lastUrl()))}</small></h3><p class="ac-st ${cls}">${text}</p>${out ? '<button class="report-btn nav-full ai" data-a="login">다시 로그인</button>'
        : `${boss ? `<button class="report-btn nav-full${n ? ' ai' : ''}" data-a="admin">👑 계정 관리${n ? `<em class="ac-n">가입 신청 ${n}</em>` : ''}</button>` : ''}<div class="report-btns">${btn('link', '📱 다른 기기 연결')}${btn('back', '🕘 예전 기록으로')}</div>${v2 ? '' : `<div class="report-btns">${btn('keys', '💻 로그인한 기기')}${btn('pw', '🔑 비밀번호 바꾸기')}</div>`}`}<div class="ac-row">${!out && cloud.now.ok === false ? link('addr', 'NAS 주소 바꾸기') : ''}${!out && v2 ? link('pw', '비밀번호 바꾸기') : ''}${link('out', '로그아웃')}</div>`;
  const again = (ok) => { if (ok) location.reload(); else panel(el); }, acts = { login: () => openLogin({ onDone: again }), signup: () => openLogin({ kind: 'signup', onDone: again }), wait: () => openLogin({ onDone: again }), addr: () => openLogin({ edit: true, onDone: again }), pw: () => (v2 ? openLogin({ kind: 'newpw', onDone: again }) : pwView(() => openLogin({ kind: 'newpw', onDone: again }))), admin: () => adminView(), keys: deviceView, link: linkView, back: () => backView(storage.activeProfileId()), out: outView, cut: () => { if (confirm('예전 방식의 연결을 끊을까요?\n이 기기와 NAS에 있는 기록은 지워지지 않아요.')) { storage.setSync('', ''); panel(el); } } };
  el.querySelectorAll('[data-a]').forEach((b) => { b.onclick = () => { sfx.tap(); acts[b.dataset.a](); }; });
}
// 상태가 바뀔 때마다: 부모 보기의 칸, 배틀 화면의 알림, '부모님' 단추의 빨간 점(기다리는 가입 신청 수. 점은 styles.css가 그린다)
cloud.watchState(() => {
  const el = $('account-box'), m = $('parent-modal'), n = cloud.now.own && cloud.live() ? cloud.now.asks : 0, top = document.documentElement; if (el && m && !m.classList.contains('hidden')) panel(el); chip(); if (n) { top.style.setProperty('--asks', `"${n}"`); top.dataset.asks = n; } else delete top.dataset.asks;
});

// 다른 기기 연결: QR을 비추면 게임이 이 NAS 주소와 함께 열린다(비밀번호는 들어 있지 않다)
export function linkView() {
  const link = `${location.origin}${location.pathname.replace(/index\.html$/, '')}#nas=${encodeURIComponent(storage.syncUrl())}`; let qr = ''; try { qr = qrSvg(link); } catch { /* 주소가 너무 길면 링크만 */ }
  const b = show(`<h1>📱 다른 기기에서 이어 하기</h1>${qr ? `<div class="ac-qr">${qr}</div>` : ''}<ol class="ac-how">${qr ? '<li>다른 기기의 <b>카메라</b>로 이 QR을 비춰요.</li>' : '<li>아래 링크를 다른 기기로 보내서 열어요.</li>'}<li>열린 화면에서 아이디 <b>${esc(cloud.me().id)}</b>와 비밀번호를 넣으면 하던 곳부터 이어져요!</li></ol>${cloud.old2() ? '' : '<p class="ac-help">👨‍👩‍👧 <b>다른 사람</b>에게는 이 링크를 보내고, <b>회원가입</b>을 신청하라고 해 주세요. 관리자가 승인하면 자기 계정으로 쓸 수 있어요.</p>'}<button class="ac-go ac-send">🔗 링크 보내기</button><p class="ac-help ac-only">QR과 링크에는 NAS 주소만 들어 있어요. 비밀번호는 들어 있지 않아요.</p>`, {
    '.ac-send': async (el) => { try { if (navigator.share) await navigator.share({ title: '수학 포켓 배틀', url: link }); else { await navigator.clipboard.writeText(link); el.textContent = '✅ 링크를 복사했어요'; } } catch (e) { if (!e || e.name !== 'AbortError') b.querySelector('.ac-only').innerHTML = `<input readonly value="${esc(link)}" onclick="this.select()" />`; } },
  });
}

// 예전 기록으로 되돌리기
const WHY = { merge: '합치기 전', mine: '합치기 전', back: '되돌리기 전', less: '줄어들기 전', gone: '지우기 전' };
async function backView(pid) {
  const p = storage.getActiveProfile(), load = '<p class="ac-help">NAS에서 불러오는 중이에요…</p>', b = show(`<h1>🕘 예전 기록으로 되돌리기</h1><p class="ac-sub">${esc(p.avatar)} <b>${esc(p.name)}</b> · 지금 ${countText(countOf(pid))}</p><div class="ac-old">${load}</div>`, {}, true), at = b.querySelector('.ac-old');
  try {
    const [l, gone] = await Promise.all([cloud.history(pid), cloud.removed()]), mates = storage.listProfiles().filter((x) => x.id !== pid && storage.readSave(x.id)); if (!opened()) return; let day = '';
    at.innerHTML = (l.length ? `<p class="ac-help">되돌려도 지금 기록은 따로 남아서, 언제든 다시 돌아올 수 있어요.</p>${[...l].reverse().filter((x, i, a) => !i || x.at < a[i - 1].at - 60000 || countText(x) !== countText(a[i - 1]) || x.lv !== a[i - 1].lv).slice(0, 80).map((x) => { const d = dayText(x.at), h = d !== day ? `<h3>${d}</h3>` : ''; day = d; return `${h}<div class="ac-ver"><div><b>${timeText(x.at)}</b> ${esc(x.dev)}${WHY[x.why] ? `<em>${WHY[x.why]}</em>` : ''}<span>${countText(x)}</span></div><button data-n="${esc(x.n)}">되돌리기</button></div>`; }).join('')}` : '<p class="ac-help">아직 따로 남겨 둔 기록이 없어요. 놀다 보면 한 시간마다 하나씩 저절로 남아요.</p>')
      + (gone.length ? `<h3>지운 친구</h3>${gone.map((g) => `<div class="ac-ver"><div><b>${esc(g.avatar)} ${esc(g.name)}</b><span>${dayText(g.at)}에 지웠어요</span></div><button data-g="${esc(g.id)}">되살리기</button></div>`).join('')}` : '')
      + (mates.length ? `<h3>다른 친구와 합치기</h3><p class="ac-help">한 아이의 기록이 둘로 나뉘어 있을 때만 쓰세요. 고른 친구의 포켓몬과 진도를 <b>${esc(p.name)}</b>에게 모두 모으고, 고른 친구는 지워요.</p>${mates.map((m) => `<div class="ac-ver"><div><b>${esc(m.avatar)} ${esc(m.name)}</b><span>${countText(countOf(m.id))}</span></div><button data-j="${esc(m.id)}">합치기</button></div>`).join('')}` : '');
    const run = async (el, fn) => { at.querySelectorAll('button').forEach((x) => { x.disabled = true; }); el.textContent = '잠시만요…'; try { await fn(); location.reload(); } catch (e) { console.error(e); at.insertAdjacentHTML('afterbegin', `<div class="ac-err">${why(e instanceof cloud.Fail ? e : new cloud.Fail(0), storage.syncUrl())}</div>`); el.textContent = '다시 해 보기'; at.querySelectorAll('button').forEach((x) => { x.disabled = false; }); } };
    at.querySelectorAll('[data-n]').forEach((el) => { el.onclick = () => { sfx.tap(); const x = l.find((y) => y.n === el.dataset.n); if (confirm(`${dayText(x.at)} ${timeText(x.at)}의 기록으로 되돌릴까요?\n${countText(x)}\n\n지금 기록도 남겨 두니 다시 돌아올 수 있어요.`)) run(el, () => cloud.back(pid, x.n)); }; });
    at.querySelectorAll('[data-j]').forEach((el) => { el.onclick = () => { sfx.tap(); const m = mates.find((y) => y.id === el.dataset.j); if (confirm(`‘${m.name}’(${countText(countOf(m.id))})의 기록을 ‘${p.name}’에게 합치고 ‘${m.name}’은 지울까요?\n\n지금 기록은 NAS에 따로 남겨 둬요.`)) run(el, () => cloud.join(m.id, pid)); }; });
    at.querySelectorAll('[data-g]').forEach((el) => { el.onclick = () => { sfx.tap(); const g = gone.find((y) => y.id === el.dataset.g); run(el, async () => { const h = await cloud.history(g.id); if (!h.length) throw new cloud.Fail(404, '남아 있는 기록이 없어요.'); await cloud.back(g.id, h[h.length - 1].n, { name: g.name, avatar: g.avatar }); }); }; });
  } catch (e) { if (opened()) at.innerHTML = `<div class="ac-err">${why(e, storage.syncUrl())}</div>`; }
}

function outView() {
  const b = show(`<h1>로그아웃할까요?</h1><p class="ac-sub">NAS에 있는 기록은 그대로 있어요. 다시 로그인하면 이어서 할 수 있어요.</p><label class="ac-check"><input type="checkbox" /> 이 기기에 있는 기록도 지우기<small>남의 기기에서 놀았을 때만 켜세요</small></label><div class="ac-err" role="alert"></div><button class="ac-go ac-out">로그아웃</button><button class="ac-link ac-close">취소</button>`, {
    '.ac-out': async (el) => { el.disabled = true; el.textContent = '마저 올리는 중…'; try { await cloud.logout(b.querySelector('input').checked); location.reload(); } catch { el.disabled = false; el.textContent = '로그아웃'; b.querySelector('.ac-err').textContent = '아직 NAS에 올리지 못한 기록이 있어서 지우지 않았어요. NAS에 연결된 다음 다시 해 주세요.'; } },
  });
}

// ---- 배틀 화면의 알림, 나가기 창의 한 줄 ------------------------------------------------------
export function chip() {
  const el = $('cloud-chip'); if (!el || el.dataset.busy) return; if (cloud.now.joined && window.__game && !opened()) { const id = cloud.now.joined; cloud.now.joined = ''; el.dataset.busy = '1'; el.classList.remove('hidden'); el.innerHTML = `🎉 <span><b>${esc(id)}</b> 아이디의 가입이 승인됐어요! 이제 NAS에도 저장돼요.</span><b class="short">가입이 승인됐어요!</b>`; el.onclick = null; setTimeout(() => { delete el.dataset.busy; chip(); }, 7000); return; }
  el.classList.toggle('hidden', !(cloud.now.news && window.__game)); if (!cloud.now.news) return; el.innerHTML = '☁️ <span>다른 기기에서 한 기록이 있어요! <b>눌러서 합치기</b></span><b class="short">다른 기기 기록 합치기</b>';
  el.onclick = async () => { sfx.tap(); el.dataset.busy = '1'; el.textContent = '☁️ 합치는 중이에요…'; let ok = false; try { ok = await cloud.open(); } catch { /* 연결 안 됨 */ } if (ok) return; delete el.dataset.busy; el.textContent = '☁️ 지금은 NAS에 연결되지 않아요. 조금 뒤에 다시 눌러 주세요.'; setTimeout(chip, 5000); };
}
let turn = 0;
export async function exitLine(el) {
  if (!el) return; const me = ++turn, put = (cls, t) => { if (me === turn) { el.className = cls; el.textContent = t; } }; if (!cloud.me()) return put('hidden', ''); if (!cloud.live()) return put('bad', '🔑 NAS 로그인이 풀렸어요. 부모 보기에서 다시 로그인해 주세요.');
  put('', '☁️ NAS에도 저장하는 중이에요…'); const ok = await cloud.flush(); put(ok ? 'ok' : 'bad', ok ? '☁️ NAS에도 저장했어요. 어디서든 이어져요!' : cloud.me() && cloud.me().out ? '🔑 NAS 로그인이 풀렸어요. 부모 보기에서 다시 로그인해 주세요.' : '☁️ 지금은 NAS에 연결되지 않아요. 이 기기에는 저장됐고, 다음에 이 기기에서 열면 저절로 올라가요.');
}
