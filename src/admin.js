// 계정 관리(관리자): 가입 신청 승인·거절, 계정마다 새 비밀번호·로그아웃·지우기, NAS 프로그램의 새 판 확인. 그리고 누구나 쓰는 '로그인한 기기'와 '비밀번호 바꾸기'.
// 서버에 묻는 일은 cloud.js, 창은 sheet.js.
import * as cloud from './cloud.js';
import * as storage from './storage.js';
import { ago, close, countText, dayAgo, dayText, esc, secret, show, still, whenClosed, why } from './sheet.js';

// 아이가 쓰는 기기에도 관리자로 로그인되어 있을 수 있다 → 들어올 때마다 비밀번호를 한 번 더 묻고, 창을 닫거나 10분 동안 안 만지면 잊는다(서버도 15분이면 잊는다)
const IDLE = 10 * 60e3, EVERY = 10e3; let pass = '', idle = 0;
const stay = () => { clearTimeout(idle); idle = setTimeout(() => { if (pass) close(); }, IDLE); };
const say = (b, t) => { const e = b.querySelector('.ac-err'); e.innerHTML = t; if (t) e.scrollIntoView({ block: 'nearest' }); };
const desk = !('ontouchstart' in window);      // 키보드가 저절로 올라와 화면을 가리지 않는 기기

export function adminView(err = '') {
  pass = ''; clearTimeout(idle); whenClosed(() => { pass = ''; clearTimeout(idle); });
  const b = show(`<form class="ac-form"><div class="ac-ic">👑</div><h1>계정 관리</h1><p class="ac-sub">아이가 쓰는 기기일 수 있어서, 비밀번호를 한 번 더 확인해요.</p><input name="username" autocomplete="username" value="${esc(cloud.me().id)}" hidden />
    ${secret('비밀번호', 'password', 'current-password')}<div class="ac-err" role="alert">${err}</div><button class="ac-go">들어가기</button></form>`), form = b.querySelector('form'); if (desk) form.elements.password.focus();
  form.onsubmit = async (e) => {
    e.preventDefault(); const go = b.querySelector('.ac-go'), pw = form.elements.password.value; if (go.disabled) return; if (!pw) return say(b, '비밀번호를 적어 주세요.'); go.disabled = true; go.textContent = '확인하는 중…'; say(b, ''); const here = still();
    try { const r = await cloud.admin('open', { pw }); if (here()) { pass = r.pass; board(r); } } catch (x) { if (here()) { go.disabled = false; go.textContent = '들어가기'; say(b, why(x, storage.syncUrl())); } }
  };
}

const kid = (k) => `<li>${esc(k.avatar)} <b>${esc(k.name)}</b> <span>${k.at ? `${countText(k)} · ${dayAgo(k.at)}` : '아직 시작 전'}</span></li>`;
// r: 서버가 준 목록, note: 방금 한 일, more: 단추를 펼쳐 둔 계정
function board(r, note = '', more = '') {
  stay(); const on = (op, x) => `data-op="${op}" data-uid="${esc(x.uid)}"`;
  const b = show(`<h1>👑 계정 관리</h1><div class="ac-note" role="status">${note}</div><div class="ac-err" role="alert"></div><div class="ac-old">
    <h3>가입 신청${r.asks.length ? ` <em class="ac-n">${r.asks.length}</em>` : ''}</h3>${r.asks.length ? r.asks.map((a) => `<div class="ac-card"><p><b>${esc(a.id)}</b>${a.note ? ` <q>${esc(a.note)}</q>` : ''}<span>${esc(a.dev || '다른 기기')}에서 ${ago(a.at)}에 신청</span></p><div class="ac-two"><button ${on('no', a)}>거절</button><button class="on" ${on('yes', a)}>승인</button></div></div>`).join('') : '<p class="ac-help">기다리는 신청이 없어요. 누가 신청하면 <b>부모님</b> 단추에 빨간 숫자가 떠요.</p>'}
    <h3>계정 ${r.list.length}개</h3>${r.list.map((a) => `<div class="ac-card${a.own ? '' : ' more'}"><p><b>${esc(a.id)}</b>${a.own ? ' <em>👑 관리자</em>' : ''}${a.note ? ` <q>${esc(a.note)}</q>` : ''}<span>${a.devs ? `마지막으로 쓴 날 ${dayAgo(a.seen)} · 로그인한 기기 ${a.devs}대` : '로그인한 기기가 없어요'}</span></p>${a.own ? '' : `<button class="ac-more" data-more="${esc(a.uid)}" aria-expanded="${a.uid === more}">관리</button>`}
      <ul>${a.kids.length ? a.kids.map(kid).join('') : '<li><span>아직 만든 친구가 없어요</span></li>'}</ul>${!a.own && a.uid === more ? `<div class="ac-acts"><button ${on('pw', a)}>🔑 새 비밀번호 정하기</button><button ${on('out', a)}>💻 모든 기기에서 로그아웃</button><button class="bad" ${on('del', a)}>🗑️ 계정 지우기</button></div>` : ''}</div>`).join('')}
    <h3>NAS 프로그램</h3><div class="ac-ver"><div><b>${cloud.me().v || 3}.${r.build}판</b><span>${r.auto ? '새 판이 나오면 저절로 바꿔요' : '저절로 바꾸기를 꺼 두었어요'}</span></div><button data-op="update">지금 확인</button></div></div><button class="ac-go soft ac-close">닫기</button>`, {
    '[data-more]': (el) => board(r, '', more === el.dataset.more ? '' : el.dataset.more), '[data-op]': (el) => act(el.dataset.op, [...r.asks, ...r.list].find((x) => x.uid === el.dataset.uid), el),
  }, true), here = still(); b.onpointerdown = stay; if (more) { const o = b.querySelector('.ac-acts'); if (o) o.scrollIntoView({ block: 'nearest' }); }
  // 열어 둔 동안 새 신청이 오면 보인다
  const same = (x) => JSON.stringify([x.asks, x.list]), old = same(r), poll = () => setTimeout(async () => { if (!here() || b.querySelector('button:disabled')) return here() && poll(); if (!document.hidden) try { const n = await cloud.admin('list', { pass }); if (here() && same(n) !== old && !b.querySelector('button:disabled')) { const at = b.parentNode.scrollTop; board(n, '', more); const p = document.getElementById('acct'); if (p) p.scrollTop = at; return; } } catch (e) { if (here() && e.code === 403) return adminView(esc(e.message)); } if (here()) poll(); }, EVERY); poll();

  async function act(op, x, el) {
    if (op === 'pw') return newPw(r, x); if (op === 'del' && !confirm(`‘${x.id}’ 계정을 지울까요?\n\n이 아이디로는 더 로그인할 수 없어요.\n기록은 없애지 않고 NAS의 data/gone 폴더에 남겨 둬요.`)) return; if (op === 'out' && !confirm(`‘${x.id}’ 아이디로 로그인한 기기를 모두 로그아웃할까요?\n\n기록은 그대로 있고, 비밀번호를 넣으면 다시 쓸 수 있어요.`)) return; if (op === 'no' && !confirm(`‘${x.id}’의 가입 신청을 거절할까요?`)) return;
    const word = el.textContent; b.querySelectorAll('button:not(.ac-x):not(.ac-close)').forEach((k) => { k.disabled = true; }); el.textContent = '잠시만요…'; say(b, '');
    try {
      const n = await cloud.admin(op, { pass, ...(x ? { uid: x.uid } : {}) }); if (!here()) return; const id = x ? `<b>${esc(x.id)}</b>` : '';
      if (op !== 'update') return board(n, { yes: `✅ ${id} 아이디의 가입을 승인했어요. 기다리던 기기는 저절로 로그인돼요.`, no: `${id} 아이디의 신청을 거절했어요.`, out: `✅ ${id} 아이디를 모든 기기에서 로그아웃했어요.`, del: `${id} 계정을 지웠어요. 기록은 NAS에 남아 있어요.` }[op]);
      board({ ...r, build: n.build || r.build }, n.state === 'new' ? '✅ 새 판으로 바꿨어요. 잠깐 연결이 끊겼다가 저절로 돌아와요.' : n.state === 'same' ? '✅ 지금 쓰는 것이 가장 새 판이에요.' : `⚠️ ${esc(n.why || '새 판을 확인하지 못했어요.')}`, more);
    } catch (e) { if (!here()) return; if (e.code === 403) return adminView(esc(e.message)); b.querySelectorAll('button').forEach((k) => { k.disabled = false; }); el.textContent = word; say(b, why(e, storage.syncUrl())); }
  }
}
// 비밀번호를 잊은 사람에게 새로 정해 준다
function newPw(r, x) {
  stay(); const b = show(`<form class="ac-form"><h1>🔑 <b>${esc(x.id)}</b>의 새 비밀번호</h1><p class="ac-sub">정한 비밀번호를 그 사람에게 알려 주세요.<br>로그인한 다음 스스로 바꿀 수 있어요.</p><label>새 비밀번호<input name="new" type="text" maxlength="100" autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="off" placeholder="여섯 글자 이상" /></label><p class="ac-help">지금 로그인한 기기는 모두 로그아웃돼요. 기록은 그대로 있어요.</p><div class="ac-err" role="alert"></div><button class="ac-go">새 비밀번호로 정하기</button><button type="button" class="ac-link ac-back">← 돌아가기</button></form>`, { '.ac-back': () => board(r, '', x.uid) }), form = b.querySelector('form'), here = still(); b.onpointerdown = stay; form.elements.new.focus();
  form.onsubmit = async (e) => {
    e.preventDefault(); const go = b.querySelector('.ac-go'), pw = form.elements.new.value; if (go.disabled) return; if (pw.length < 6) return say(b, '비밀번호는 여섯 글자 이상으로 정해 주세요.'); go.disabled = true; say(b, '');
    try { const n = await cloud.admin('pw', { pass, uid: x.uid, pw }); if (here()) board(n, `✅ <b>${esc(x.id)}</b> 아이디의 비밀번호를 새로 정했어요.`); } catch (q) { if (!here()) return; if (q.code === 403) return adminView(esc(q.message)); go.disabled = false; say(b, why(q, storage.syncUrl())); }
  };
}

// 이 계정으로 로그인한 기기들
export async function deviceView() {
  const draw = (l, err = '') => {
    const rest = l.filter((k) => !k.me).length, b = show(`<h1>💻 로그인한 기기</h1><p class="ac-sub"><b>${esc(cloud.me().id)}</b> 아이디로 로그인한 기기예요.</p><div class="ac-old">${l.map((k) => `<div class="ac-ver"><div><b>${esc(k.dev || '다른 기기')}</b>${k.me ? ' <em>이 기기</em>' : ''}<span>마지막으로 쓴 날 ${dayAgo(k.seen)} · ${dayText(k.at)}에 로그인</span></div>${k.me ? '' : `<button data-out="${esc(k.k)}">로그아웃</button>`}</div>`).join('')}</div><div class="ac-err" role="alert">${err}</div><p class="ac-help">모르는 기기가 있으면 로그아웃시키고 <b>비밀번호를 바꿔</b> 주세요.</p>${rest > 1 ? '<button class="ac-go soft" data-out="rest">이 기기만 남기고 모두 로그아웃</button>' : ''}`, {
      '[data-out]': async (el) => { if (el.dataset.out === 'rest' && !confirm('이 기기만 남기고 모두 로그아웃할까요?')) return; const here = still(); b.querySelectorAll('[data-out]').forEach((k) => { k.disabled = true; }); el.textContent = '잠시만요…'; try { const r = await cloud.keys(el.dataset.out); if (here()) draw(r.list); } catch (e) { if (here()) draw(l, why(e, storage.syncUrl())); } },
    }, true);
  };
  show('<h1>💻 로그인한 기기</h1><p class="ac-help">NAS에서 불러오는 중이에요…</p>', {}, true); const here = still(); try { const r = await cloud.keys(); if (here()) draw(r.list); } catch (e) { if (here()) show(`<h1>💻 로그인한 기기</h1><div class="ac-err">${why(e, storage.syncUrl())}</div><button class="ac-go ac-close">닫기</button>`, {}, true); }
}

// 지금 비밀번호를 넣고 새로 바꾼다. forgot: 지금 비밀번호를 모를 때
export function pwView(forgot) {
  const b = show(`<form class="ac-form"><h1>🔑 비밀번호 바꾸기</h1><p class="ac-sub">바꾸면 다른 기기에서는 다시 로그인해야 해요.</p><input name="username" autocomplete="username" value="${esc(cloud.me().id)}" hidden />${secret('지금 비밀번호', 'old', 'current-password')}${secret('새 비밀번호', 'password', 'new-password', '여섯 글자 이상')}${secret('새 비밀번호 한 번 더', 'password2', 'new-password')}<div class="ac-err" role="alert"></div><button class="ac-go">바꾸기</button><button type="button" class="ac-link ac-lost">지금 비밀번호를 잊었어요</button></form>`, { '.ac-lost': () => forgot() }), form = b.querySelector('form'), here = still(), v = (n) => form.elements[n].value; if (desk) form.elements.old.focus();
  form.onsubmit = async (e) => {
    e.preventDefault(); const go = b.querySelector('.ac-go'); if (go.disabled) return; if (!v('old')) return say(b, '지금 비밀번호를 적어 주세요.'); if (v('password').length < 6) return say(b, '새 비밀번호는 여섯 글자 이상으로 정해 주세요.'); if (v('password') !== v('password2')) return say(b, '새 비밀번호 두 개가 서로 달라요. 👁를 누르면 보면서 적을 수 있어요.'); go.disabled = true; go.textContent = '바꾸는 중…'; say(b, '');
    try { await cloud.changePw(v('old'), v('password')); if (here()) show('<div class="ac-ic">✅</div><h1>비밀번호를 바꿨어요</h1><p class="ac-sub">다른 기기에서는 새 비밀번호로 다시 로그인해 주세요.</p><button class="ac-go ac-close">알겠어요</button>'); } catch (x) { if (here()) { go.disabled = false; go.textContent = '바꾸기'; say(b, why(x, storage.syncUrl())); } }
  };
}
