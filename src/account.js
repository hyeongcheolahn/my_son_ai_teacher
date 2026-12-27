// NAS 계정 화면: 로그인·계정 만들기, 부모 보기의 계정 칸, 다른 기기 연결(QR), 예전 기록으로 되돌리기, 배틀 화면의 알림. 기록을 맞추는 일은 cloud.js가 한다.
import * as cloud from './cloud.js';
import * as storage from './storage.js';
import { qrSvg } from './qr.js';
import { sfx } from './audio.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const host = (u) => String(u || '').replace(/^https?:\/\//, '');
export const countText = (d) => (d && (d.right || d.mons) ? `포켓몬 ${d.mons} · 맞힌 문제 ${d.right}` : '아직 시작 전');
export function countOf(pid) { const s = storage.readSave(pid); return s ? { right: s.data.totalCorrect || 0, mons: (s.data.owned || []).length } : null; }
const timeText = (t) => new Date(t).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' }), dayText = (t) => new Date(t).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' });
function ago(t) { const m = Math.floor((Date.now() - t) / 60000); return m < 1 ? '방금' : m < 60 ? `${m}분 전` : `${dayText(t)} ${timeText(t)}`; }

// 다른 기기가 보낸 링크(…/#nas=주소)로 열었으면 그 주소. 주소만 채워 주고, 로그인은 사람이 주소를 보고 한다
export function linkUrl() {
  if (!/[#&]nas=/.test(location.hash || '')) return ''; const u = addr(location.hash); try { window.history.replaceState(null, '', location.pathname + location.search); } catch { /* */ }
  return usable(u) && !(cloud.live() && u === storage.syncUrl()) ? u : '';
}
// 사람이 적은 주소. 연결 링크를 통째로 붙여 넣었으면 그 안의 NAS 주소
function addr(text) { const m = /[#&]nas=([^&\s]+)/.exec(text); try { return cloud.cleanUrl(m ? decodeURIComponent(m[1]) : text); } catch { return ''; } }
const usable = (u) => /^https:\/\//.test(u) || (/^http:\/\//.test(u) && location.protocol === 'http:');      // https 화면에서는 http 주소를 부를 수 없다

// ---- 창 -----------------------------------------------------------------------
let box = null, onClose = null;
function show(html, acts = {}, wide = false) {
  if (!box) { box = document.createElement('div'); box.id = 'acct'; document.body.appendChild(box); } box.innerHTML = `<div class="ac-box${wide ? ' wide' : ''}"><button type="button" class="ac-x" aria-label="닫기">✕</button>${html}</div>`;
  for (const [sel, fn] of Object.entries({ '.ac-x': close, '.ac-close': close, ...acts })) box.querySelectorAll(sel).forEach((el) => { el.onclick = (e) => { sfx.tap(); fn(el, e); }; }); return box.firstElementChild;
}
function close() { if (!box) return; box.remove(); box = null; const f = onClose; onClose = null; if (f) f(); }

// ---- 로그인 / 계정 만들기 / 비밀번호 새로 정하기 --------------------------------------------
const FORMS = {
  login: { title: '☁️ NAS 로그인', sub: '로그인하면 어느 기기에서든 이어서 할 수 있어요.', go: '로그인', wait: '로그인하는 중…' },
  signup: { title: '☁️ 계정 만들기', sub: '한 번만 만들면 돼요. 다른 기기에서는 로그인만 하세요.', go: '계정 만들기', wait: '만드는 중…', code: true, fresh: true },
  newpw: { title: '🔑 비밀번호 새로 정하기', sub: '새로 정하면 다른 기기에서는 다시 로그인해야 해요.', go: '새 비밀번호로 바꾸기', wait: '바꾸는 중…', code: true, fresh: true },
};
const CODE_HELP = '가입 코드는 NAS에 있어요: <b>File Station</b> → 학습 서버 폴더(docker/study) → <b>data</b> → <b>signup-code.txt</b>';
function why(e, url) {
  const open = `<a href="${esc(url)}/" target="_blank" rel="noopener">이 주소를 새 창으로 열어 보기</a>`;
  if (!(e instanceof cloud.Fail)) return '알 수 없는 문제가 생겼어요. 다시 해 주세요.';
  return e.code === 0 ? `NAS에 연결하지 못했어요. 주소가 맞는지, NAS의 학습 서버가 켜져 있는지 봐 주세요.<br>${open}<br><small>‘학습 서버가 켜져 있어요’가 보이면 다시 해 보세요.</small>`
    : e.code === -1 ? 'NAS에 있는 <b>server.js</b>가 예전 파일이에요. 새 파일로 바꾸고 다시 켠 다음 해 주세요.' : e.code === -2 ? `이 주소에는 학습 서버가 없는 것 같아요.<br>${open}` : e.code === -3 ? '이 기기에 저장할 수 없어요. 브라우저 설정에서 쿠키 차단을 꺼 주세요.' : e.code === -4 ? '아직 계정이 없어요. 먼저 계정을 만들어 주세요.' : esc(e.message || `서버가 거절했어요(${e.code}).`);
}
/** opt: { kind, url 채워 둘 주소, onDone(로그인했는지) 창이 닫힌 다음 } */
export function openLogin(opt = {}) {
  let kind = opt.kind || 'login', url = opt.url || cloud.lastUrl(), done = false; const was = cloud.me(), used = cloud.lastUrl(), other = !!opt.url && !!used && opt.url !== used, typed = { id: was ? was.id : '', pw: '', code: '' }; onClose = () => { if (opt.onDone) opt.onDone(done); };
  const draw = (err = '') => {
    const f = FORMS[kind], b = show(`<form class="ac-form"><h1>${f.title}</h1><p class="ac-sub">${f.sub}</p>${kind === 'newpw' ? '' : `<div class="ac-tabs"><button type="button" data-k="login" class="${kind === 'login' ? 'on' : ''}">로그인</button><button type="button" data-k="signup" class="${kind === 'signup' ? 'on' : ''}">계정 만들기</button></div>`}
      ${url && !opt.edit ? `<div class="ac-url"><span>🖥️ ${esc(host(url))}</span><button type="button" class="ac-edit">바꾸기</button></div>` : `<label>NAS 주소<input name="url" type="text" inputmode="url" value="${esc(url)}" placeholder="예: https://우리집.synology.me" autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="url" /></label>`}${other && !opt.edit ? `<p class="ac-warn">⚠️ 이 기기가 쓰던 주소(${esc(host(used))})와 달라요. 우리 집 NAS 주소가 맞는지 보고 로그인하세요.</p>` : ''}
      <label>아이디<input name="username" value="${esc(typed.id)}" maxlength="20" autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="username" /></label>
      <label>${kind === 'newpw' ? '새 비밀번호' : '비밀번호'}<span class="ac-pw"><input name="password" type="password" value="${esc(typed.pw)}" maxlength="100" autocapitalize="none" autocomplete="${f.fresh ? 'new-password' : 'current-password'}" placeholder="${f.fresh ? '여섯 글자 이상' : ''}" /><button type="button" class="ac-eye" aria-label="비밀번호 보기">👁</button></span></label>
      ${f.code ? `<label>가입 코드<input name="code" value="${esc(typed.code)}" inputmode="numeric" autocomplete="off" maxlength="12" placeholder="숫자 8자리" /></label><p class="ac-help">${CODE_HELP}</p>` : ''}
      <div class="ac-err" role="alert">${err}</div><button class="ac-go">${f.go}</button>${kind === 'login' ? '<button type="button" class="ac-link" data-k="newpw">비밀번호를 잊었어요</button>' : kind === 'newpw' ? '<button type="button" class="ac-link" data-k="login">← 로그인으로</button>' : ''}</form>`, {
      '[data-k]': (el) => { keepTyped(); kind = el.dataset.k; draw(); }, '.ac-edit': () => { keepTyped(); opt.edit = true; draw(); }, '.ac-eye': () => { const i = b.querySelector('[name=password]'); i.type = i.type === 'password' ? 'text' : 'password'; },
    });
    const form = b.querySelector('form'), val = (n) => (form.elements[n] ? form.elements[n].value : ''), keepTyped = () => { typed.id = val('username'); typed.pw = val('password'); if (f.code) typed.code = val('code'); if (form.elements.url) url = val('url'); };
    form.onsubmit = async (e) => {
      e.preventDefault(); keepTyped(); const at = addr(url), go = b.querySelector('.ac-go'), say = (t) => { b.querySelector('.ac-err').innerHTML = t; }; if (go.disabled) return;
      if (!at) return say('NAS 주소를 적어 주세요.'); if (!usable(at)) return say('주소가 <b>https://</b>로 시작해야 해요. http 주소는 휴대폰이 막아서 연결할 수 없어요.'); if (!typed.id.trim()) return say('아이디를 적어 주세요.'); if (!typed.pw) return say('비밀번호를 적어 주세요.'); if (f.code && typed.code.replace(/\D/g, '').length < 6) return say(`가입 코드를 적어 주세요.<br><small>${CODE_HELP}</small>`);
      go.disabled = true; go.textContent = f.wait; say(''); url = at; document.activeElement && document.activeElement.blur();
      try { const r = await cloud.enter(kind, at, { id: typed.id, pw: typed.pw, code: typed.code.replace(/\D/g, '') }); done = true; welcome(kind, r); } catch (x) { if (!box) return; if (x.code === -4) kind = 'signup'; if (x.code === 0 || x.code === -2) opt.edit = true; draw(why(x, at)); }
    };
    if (!err && !('ontouchstart' in window)) { const i = [...form.querySelectorAll('input')].find((x) => !x.value); if (i) i.focus(); }
  };
  draw();
}
// 로그인했다: 기록을 맞추고 무엇이 있는지 보여 준다
async function welcome(kind, r) {
  const wait = (t) => show(`<div class="ac-ic spin">☁️</div><h1>${t}</h1><p class="ac-sub">잠깐이면 돼요.</p>`), size = (p) => { const c = countOf(p.id); return c ? c.right + c.mons * 10 : 0; };
  const draw = (err = '') => {
    const l = storage.listProfiles(), far = cloud.others(), ok = cloud.now.ok !== false, same = l.filter((p) => l.some((x) => x !== p && x.name.trim() === p.name.trim())).sort((x, y) => size(y) - size(x)), two = ok && same.length > 1 && countOf(same[0].id) ? [same[0], same.find((p) => p !== same[0] && p.name.trim() === same[0].name.trim() && countOf(p.id))] : [];
    show(`<div class="ac-ic">🎉</div><h1>${kind === 'signup' ? '계정을 만들었어요!' : kind === 'newpw' ? '비밀번호를 바꿨어요!' : '로그인했어요!'}</h1>
      ${ok ? `<p class="ac-sub">이제 다른 기기에서도 <b>${esc(r.id)}</b> 아이디로 로그인하면<br>이어서 할 수 있어요.</p>` : '<p class="ac-sub">아직 기록을 다 맞추지 못했어요.<br>게임을 하는 동안 저절로 다시 해 볼게요.</p>'}
      ${r.found && r.found.length ? `<p class="ac-found">📦 NAS에 남아 있던 <b>예전 기록 ${r.found.length}개</b>를 찾았어요!</p>` : ''}
      ${l.length ? `<div class="ac-list">${l.map((p) => `<div><i>${esc(p.avatar)}</i><b>${esc(p.name)}</b><span>${countText(countOf(p.id))}</span></div>`).join('')}</div>` : '<p class="ac-help">아직 만든 친구가 없어요. 다음 화면에서 만들어 주세요.</p>'}
      ${two[1] ? `<p class="ac-help"><b>${esc(two[0].name)}</b> 친구가 둘이에요. 같은 아이라면 하나로 합칠 수 있어요. 포켓몬은 모두 모이고, 진도는 더 나아간 쪽이 남아요.</p>` : ''}${far.length ? `<p class="ac-found">📦 이 기기에 다른 계정으로 놀던 친구가 있어요: ${far.map((p) => `<b>${esc(p.avatar)} ${esc(p.name)}</b> (${countText(countOf(p.id))})`).join(', ')} <button type="button" class="ac-claim">이 계정으로 가져오기</button></p>` : ''}<div class="ac-err" role="alert">${err}</div>
      ${two[1] ? '<button class="ac-go ac-join">👥 하나로 합치기</button><button class="ac-go soft ac-close">따로 둘게요</button>' : '<button class="ac-go ac-close">좋아요 ▶</button>'}`, {
      '.ac-claim': async () => { wait('가져오는 중이에요…'); cloud.claim(); await cloud.start(20000); if (box) draw(); },
      '.ac-join': async () => { wait('하나로 합치는 중이에요…'); try { await cloud.join(two[1].id, two[0].id); if (box) draw(); } catch (e) { console.error(e); if (box) draw('지금은 합치지 못했어요. 나중에 부모 보기 → 예전 기록에서 다시 할 수 있어요.'); } },
    });
  };
  wait('기록을 맞추는 중이에요…'); await cloud.start(20000); if (box) draw();
}

// 친구 고르는 화면의 한 줄: [모양, 글, 단추(login 로그인 / again 다시 해 보기 / link 다른 기기 연결)]
export function pickLine() {
  const n = cloud.now, a = cloud.me(); if (!a) return ['', '', 'login']; if (a.out) return ['bad', '🔑 NAS 로그인이 풀렸어요.', 'login']; if (!n.ready) return ['', '☁️ 다른 기기에서 한 기록이 있는지 보는 중이에요…', ''];
  return n.ok === false ? ['bad', '⚠️ NAS에 연결되지 않아요. 이 기기에 있는 기록으로 할 수 있어요.', 'again'] : ['', `☁️ <b>${esc(a.id)}</b> · 어느 기기에서든 이어서 할 수 있어요`, 'link'];
}

// ---- 부모 보기의 계정 칸 ----------------------------------------------------------------
export function statusText() {
  const n = cloud.now; if (!cloud.me()) return ['', '지금은 이 기기에만 저장하고 있어요.']; if (cloud.me().out) return ['bad', '🔑 로그인이 풀렸어요. 다시 로그인해 주세요.'];
  if (n.ok === false) return ['bad', '⚠️ 지금은 NAS에 연결되지 않아요. 기록은 이 기기에 저장되고, 연결되면 저절로 올라가요.']; return cloud.waiting() ? ['', '⏳ NAS에 올리는 중이에요.'] : ['ok', `✅ NAS에 저장했어요${n.at ? ` · ${ago(n.at)}` : ''}`];
}
export function panel(el) {
  if (!el) return; const a = cloud.me(), [cls, text] = statusText(), old = storage.legacy(), out = a && a.out;
  el.innerHTML = !a ? `<h3>☁️ 다른 기기에서 이어 하기</h3><p>NAS에 로그인하면 아이폰, 아이패드 어디서든 이어서 할 수 있어요. 기록도 NAS에 따로 남아서 잃어버리지 않아요.</p>${old ? `<p class="ac-st">지금은 예전 방식(공용 토큰)으로 ${esc(host(storage.syncUrl()))}에 연결돼 있어요. 로그인으로 바꾸면 두 기기의 기록이 서로 덮어써지지 않아요.</p>` : ''}<button class="report-btn nav-full ai" data-a="login">로그인 / 계정 만들기</button>${old ? '<button class="ac-link" data-a="cut">예전 연결 끊기</button>' : ''}`
    : `<h3>☁️ ${esc(a.id)} <small>${esc(host(cloud.lastUrl()))}</small></h3><p class="ac-st ${cls}">${text}</p>${out ? '<button class="report-btn nav-full ai" data-a="login">다시 로그인</button>' : '<div class="report-btns"><button class="report-btn" data-a="link">📱 다른 기기 연결</button><button class="report-btn" data-a="back">🕘 예전 기록으로</button></div>'}<div class="ac-row">${out ? '' : `${cloud.now.ok === false ? '<button class="ac-link" data-a="addr">NAS 주소 바꾸기</button>' : ''}<button class="ac-link" data-a="pw">비밀번호 바꾸기</button>`}<button class="ac-link" data-a="out">로그아웃</button></div>`;
  const again = (ok) => { if (ok) location.reload(); else panel(el); }, acts = { login: () => openLogin({ onDone: again }), addr: () => openLogin({ edit: true, onDone: again }), pw: () => openLogin({ kind: 'newpw', onDone: again }), link: linkView, back: () => backView(storage.activeProfileId()), out: outView, cut: () => { if (confirm('예전 방식의 연결을 끊을까요?\n이 기기와 NAS에 있는 기록은 지워지지 않아요.')) { storage.setSync('', ''); panel(el); } } };
  el.querySelectorAll('[data-a]').forEach((b) => { b.onclick = () => { sfx.tap(); acts[b.dataset.a](); }; });
}
cloud.watchState(() => { const el = $('account-box'), m = $('parent-modal'); if (el && m && !m.classList.contains('hidden')) panel(el); chip(); });

// 다른 기기 연결: QR을 비추면 게임이 이 NAS 주소와 함께 열린다(비밀번호는 들어 있지 않다)
export function linkView() {
  const link = `${location.origin}${location.pathname.replace(/index\.html$/, '')}#nas=${encodeURIComponent(storage.syncUrl())}`; let qr = ''; try { qr = qrSvg(link); } catch { /* 주소가 너무 길면 링크만 */ }
  const b = show(`<h1>📱 다른 기기에서 이어 하기</h1>${qr ? `<div class="ac-qr">${qr}</div>` : ''}<ol class="ac-how">${qr ? '<li>다른 기기의 <b>카메라</b>로 이 QR을 비춰요.</li>' : '<li>아래 링크를 다른 기기로 보내서 열어요.</li>'}<li>열린 화면에서 아이디 <b>${esc(cloud.me().id)}</b>와 비밀번호를 넣어요.</li><li>친구를 고르면 하던 곳부터 이어져요!</li></ol><button class="ac-go ac-send">🔗 링크 보내기</button><p class="ac-help">QR과 링크에는 NAS 주소만 들어 있어요. 비밀번호는 들어 있지 않아요.</p>`, {
    '.ac-send': async (el) => { try { if (navigator.share) await navigator.share({ title: '수학 포켓 배틀', url: link }); else { await navigator.clipboard.writeText(link); el.textContent = '✅ 링크를 복사했어요'; } } catch (e) { if (!e || e.name !== 'AbortError') b.querySelector('.ac-help').innerHTML = `<input readonly value="${esc(link)}" onclick="this.select()" />`; } },
  });
}

// 예전 기록으로 되돌리기
const WHY = { merge: '합치기 전', mine: '합치기 전', back: '되돌리기 전', less: '줄어들기 전', gone: '지우기 전' };
async function backView(pid) {
  const p = storage.getActiveProfile(), load = '<p class="ac-help">NAS에서 불러오는 중이에요…</p>', b = show(`<h1>🕘 예전 기록으로 되돌리기</h1><p class="ac-sub">${esc(p.avatar)} <b>${esc(p.name)}</b> · 지금 ${countText(countOf(pid))}</p><div class="ac-old">${load}</div>`, {}, true), at = b.querySelector('.ac-old');
  try {
    const [l, gone] = await Promise.all([cloud.history(pid), cloud.removed()]), mates = storage.listProfiles().filter((x) => x.id !== pid && storage.readSave(x.id)); if (!box) return; let day = '';
    at.innerHTML = (l.length ? `<p class="ac-help">되돌려도 지금 기록은 따로 남아서, 언제든 다시 돌아올 수 있어요.</p>${[...l].reverse().filter((x, i, a) => !i || x.at < a[i - 1].at - 60000 || countText(x) !== countText(a[i - 1]) || x.lv !== a[i - 1].lv).slice(0, 80).map((x) => { const d = dayText(x.at), h = d !== day ? `<h3>${d}</h3>` : ''; day = d; return `${h}<div class="ac-ver"><div><b>${timeText(x.at)}</b> ${esc(x.dev)}${WHY[x.why] ? `<em>${WHY[x.why]}</em>` : ''}<span>${countText(x)}</span></div><button data-n="${esc(x.n)}">되돌리기</button></div>`; }).join('')}` : '<p class="ac-help">아직 따로 남겨 둔 기록이 없어요. 놀다 보면 한 시간마다 하나씩 저절로 남아요.</p>')
      + (gone.length ? `<h3>지운 친구</h3>${gone.map((g) => `<div class="ac-ver"><div><b>${esc(g.avatar)} ${esc(g.name)}</b><span>${dayText(g.at)}에 지웠어요</span></div><button data-g="${esc(g.id)}">되살리기</button></div>`).join('')}` : '')
      + (mates.length ? `<h3>다른 친구와 합치기</h3><p class="ac-help">한 아이의 기록이 둘로 나뉘어 있을 때만 쓰세요. 고른 친구의 포켓몬과 진도를 <b>${esc(p.name)}</b>에게 모두 모으고, 고른 친구는 지워요.</p>${mates.map((m) => `<div class="ac-ver"><div><b>${esc(m.avatar)} ${esc(m.name)}</b><span>${countText(countOf(m.id))}</span></div><button data-j="${esc(m.id)}">합치기</button></div>`).join('')}` : '');
    const run = async (el, fn) => { at.querySelectorAll('button').forEach((x) => { x.disabled = true; }); el.textContent = '잠시만요…'; try { await fn(); location.reload(); } catch (e) { console.error(e); at.insertAdjacentHTML('afterbegin', `<div class="ac-err">${why(e instanceof cloud.Fail ? e : new cloud.Fail(0), storage.syncUrl())}</div>`); el.textContent = '다시 해 보기'; at.querySelectorAll('button').forEach((x) => { x.disabled = false; }); } };
    at.querySelectorAll('[data-n]').forEach((el) => { el.onclick = () => { sfx.tap(); const x = l.find((y) => y.n === el.dataset.n); if (confirm(`${dayText(x.at)} ${timeText(x.at)}의 기록으로 되돌릴까요?\n${countText(x)}\n\n지금 기록도 남겨 두니 다시 돌아올 수 있어요.`)) run(el, () => cloud.back(pid, x.n)); }; });
    at.querySelectorAll('[data-j]').forEach((el) => { el.onclick = () => { sfx.tap(); const m = mates.find((y) => y.id === el.dataset.j); if (confirm(`‘${m.name}’(${countText(countOf(m.id))})의 기록을 ‘${p.name}’에게 합치고 ‘${m.name}’은 지울까요?\n\n지금 기록은 NAS에 따로 남겨 둬요.`)) run(el, () => cloud.join(m.id, pid)); }; });
    at.querySelectorAll('[data-g]').forEach((el) => { el.onclick = () => { sfx.tap(); const g = gone.find((y) => y.id === el.dataset.g); run(el, async () => { const h = await cloud.history(g.id); if (!h.length) throw new cloud.Fail(404, '남아 있는 기록이 없어요.'); await cloud.back(g.id, h[h.length - 1].n, { name: g.name, avatar: g.avatar }); }); }; });
  } catch (e) { if (box) at.innerHTML = `<div class="ac-err">${why(e, storage.syncUrl())}</div>`; }
}

function outView() {
  const b = show(`<h1>로그아웃할까요?</h1><p class="ac-sub">NAS에 있는 기록은 그대로 있어요. 다시 로그인하면 이어서 할 수 있어요.</p><label class="ac-check"><input type="checkbox" /> 이 기기에 있는 기록도 지우기<small>남의 기기에서 놀았을 때만 켜세요</small></label><div class="ac-err" role="alert"></div><button class="ac-go ac-out">로그아웃</button><button class="ac-link ac-close">취소</button>`, {
    '.ac-out': async (el) => { el.disabled = true; el.textContent = '마저 올리는 중…'; try { await cloud.logout(b.querySelector('input').checked); location.reload(); } catch { el.disabled = false; el.textContent = '로그아웃'; b.querySelector('.ac-err').textContent = '아직 NAS에 올리지 못한 기록이 있어서 지우지 않았어요. NAS에 연결된 다음 다시 해 주세요.'; } },
  });
}

// ---- 배틀 화면의 알림, 나가기 창의 한 줄 ------------------------------------------------------
export function chip() {
  const el = $('cloud-chip'); if (!el || el.dataset.busy) return; el.classList.toggle('hidden', !(cloud.now.news && window.__game)); if (!cloud.now.news) return; el.innerHTML = '☁️ <span>다른 기기에서 한 기록이 있어요! <b>눌러서 합치기</b></span><b class="short">다른 기기 기록 합치기</b>';
  el.onclick = async () => { sfx.tap(); el.dataset.busy = '1'; el.textContent = '☁️ 합치는 중이에요…'; let ok = false; try { ok = await cloud.open(); } catch { /* 연결 안 됨 */ } if (ok) return; delete el.dataset.busy; el.textContent = '☁️ 지금은 NAS에 연결되지 않아요. 조금 뒤에 다시 눌러 주세요.'; setTimeout(chip, 5000); };
}
let turn = 0;
export async function exitLine(el) {
  if (!el) return; const me = ++turn, put = (cls, t) => { if (me === turn) { el.className = cls; el.textContent = t; } }; if (!cloud.me()) return put('hidden', ''); if (!cloud.live()) return put('bad', '🔑 NAS 로그인이 풀렸어요. 부모 보기에서 다시 로그인해 주세요.');
  put('', '☁️ NAS에도 저장하는 중이에요…'); const ok = await cloud.flush(); put(ok ? 'ok' : 'bad', ok ? '☁️ NAS에도 저장했어요. 어디서든 이어져요!' : cloud.me() && cloud.me().out ? '🔑 NAS 로그인이 풀렸어요. 부모 보기에서 다시 로그인해 주세요.' : '☁️ 지금은 NAS에 연결되지 않아요. 이 기기에는 저장됐고, 다음에 이 기기에서 열면 저절로 올라가요.');
}
