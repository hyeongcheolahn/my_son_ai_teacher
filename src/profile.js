// 프로필 선택/생성 화면.
// 여러 사용자(가족)가 각자 이름 + 이모지 아바타로 진행도를 따로 저장한다.
// NAS에 로그인한 기기에서는 다른 기기에서 만든 친구도 함께 보인다(맞추는 일은 cloud.js, 로그인 창은 account.js).
import * as storage from './storage.js';
import * as cloud from './cloud.js';
import { adminView, countOf, countText, linkView, openLogin, pickLine } from './account.js';
import { sfx } from './audio.js';

export const AVATARS = ['🦊', '🐱', '🐶', '🐰', '🐻', '🐼', '🐯', '🦁', '🐸', '🐵', '🦄', '🐲', '🐧', '🐢', '🦖', '🐙'];

let stylesInjected = false;
function injectStyles() {
  if (stylesInjected) return;
  stylesInjected = true;
  const style = document.createElement('style');
  style.textContent = `
    #profile-overlay{position:fixed;inset:0;z-index:9000;display:flex;
      align-items:center;justify-content:center;padding:20px;box-sizing:border-box;
      background:linear-gradient(160deg,#1b2a4a,#0d1530);
      font-family:system-ui,-apple-system,"Apple SD Gothic Neo",sans-serif;color:#fff;}
    #profile-overlay .pf-box{background:#fff;color:#1b2a4a;border-radius:22px;
      padding:26px 22px;width:min(92vw,420px);max-height:88vh;overflow-y:auto;
      text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.45);}
    #profile-overlay h1{font-size:21px;margin:0 0 4px;}
    #profile-overlay p.sub{font-size:14px;color:#667;margin:0 0 18px;}
    #profile-overlay .pf-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:12px;margin-bottom:14px;}
    #profile-overlay .pf-card{position:relative;background:#f1f5fc;border:2px solid #e2e9f5;
      border-radius:16px;padding:16px 8px;cursor:pointer;transition:.12s;}
    #profile-overlay .pf-card:active{transform:scale(.97);}
    #profile-overlay .pf-card .av{font-size:42px;line-height:1;}
    #profile-overlay .pf-card .nm{margin-top:8px;font-size:15px;font-weight:700;
      white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
    #profile-overlay .pf-card .ct{margin-top:3px;font-size:12px;line-height:1.35;color:#667;word-break:keep-all;}
    #profile-overlay .pf-card.wait{opacity:.6;pointer-events:none;} #profile-overlay .pf-card.wait .ct{color:#2f57d8;font-weight:700;}
    #profile-overlay .pf-note{margin:0 0 14px;padding:11px 12px;border-radius:14px;background:#fff6d6;color:#6b4b00;font-size:14px;line-height:1.5;word-break:keep-all;}
    #profile-overlay .pf-at{margin-top:12px;} #profile-overlay .pf-cloud{margin:4px 0 2px;padding:10px 12px;border-radius:14px;background:#eef3ff;color:#33466f;font-size:13.5px;line-height:1.5;word-break:keep-all;}
    #profile-overlay .pf-cloud.bad{background:#fff0e4;color:#7a3c00;} #profile-overlay .pf-cloud button{display:block;margin:7px auto 0;padding:8px 18px;border:none;border-radius:999px;background:#3b6cff;color:#fff;font-size:14px;font-weight:700;cursor:pointer;} #profile-overlay .pf-cloud button[data-cloud=link]{background:#fff;color:#2f57d8;box-shadow:0 1px 4px rgba(20,40,90,.18);}
    #profile-overlay .pf-cloud .pf-two{display:flex;gap:8px;margin-top:8px;} #profile-overlay .pf-cloud .pf-two button{flex:1;margin:0;padding:11px 6px;border-radius:12px;font-size:15px;} #profile-overlay .pf-cloud button.soft{background:#fff;color:#2f57d8;box-shadow:0 1px 4px rgba(20,40,90,.18);}
    #profile-overlay .pf-ic{font-size:46px;line-height:1.2;}
    #profile-overlay .pf-del{position:absolute;top:4px;right:6px;width:24px;height:24px;
      border:none;border-radius:50%;background:#ffd6dd;color:#c0263e;font-size:14px;
      line-height:24px;cursor:pointer;padding:0;}
    #profile-overlay .pf-add{background:#eaf7ee;border:2px dashed #9ad6ad;color:#1f7341;}
    #profile-overlay .pf-add .av{font-size:34px;}
    #profile-overlay .big-btn{width:100%;padding:15px;font-size:17px;font-weight:800;
      color:#fff;background:#3b6cff;border:none;border-radius:14px;cursor:pointer;margin-top:6px;}
    #profile-overlay .big-btn:disabled{background:#b9c6e3;}
    #profile-overlay .big-btn:active{transform:scale(.99);}
    #profile-overlay .name-input{width:100%;box-sizing:border-box;padding:14px;font-size:18px;
      text-align:center;border:2px solid #cdd6e6;border-radius:12px;outline:none;margin-bottom:16px;}
    #profile-overlay .name-input:focus{border-color:#3b6cff;}
    #profile-overlay .av-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:18px;}
    #profile-overlay .av-cell{font-size:30px;padding:10px 0;border:2px solid #e2e9f5;
      background:#f7f9fd;border-radius:14px;cursor:pointer;}
    #profile-overlay .av-cell.sel{border-color:#3b6cff;background:#e7eeff;transform:scale(1.05);}
    #profile-overlay .link{background:none;border:none;color:#2f57d8;font-size:14px;
      cursor:pointer;margin-top:12px;text-decoration:underline;}
  `;
  document.head.appendChild(style);
}

// 활성 프로필이 정해질 때까지 화면을 띄우고, 정해지면 resolve. link: 다른 기기가 보낸 링크의 NAS 주소(있으면 로그인 창부터 연다)
export function chooseProfile(link = '') {
  injectStyles();
  const overlay = document.createElement('div');
  overlay.id = 'profile-overlay';
  document.body.appendChild(overlay);

  return new Promise((resolve) => {
    let view = '', going = '', note = '';      // view: 지금 보이는 화면(select 고르기 / create 만들기 / wait 기다리기), going: 고른 친구, note: 알려 줄 말
    try { if (sessionStorage.getItem('cloud_open')) note = '☁️ 다른 기기에서 한 기록을 가져왔어요. 친구를 고르면 이어서 할 수 있어요!'; sessionStorage.removeItem('cloud_open'); } catch {}
    const off = cloud.watchState(() => { if (going) return; if (view !== 'create') renderSelect(); else { const at = overlay.querySelector('.pf-at'); if (at) { at.innerHTML = cloudBox(); wire(at); } } });      // 다른 기기의 기록이 도착하면 다시 그린다. 이름을 적는 중에는 아래의 로그인 줄만 바꾼다
    // 고른 친구로 시작한다. 다른 기기에서 한 기록을 아직 받는 중이면 잠깐 기다린다
    const finish = async (id) => {
      if (going) return; going = id; const card = overlay.querySelector(`.pf-card[data-id="${id}"]`), slow = setTimeout(() => { if (card) { card.classList.add('wait'); const ct = card.querySelector('.ct'); if (ct) ct.textContent = '☁️ 기록을 가져오는 중…'; } }, 250);
      const ok = await cloud.ready(id); clearTimeout(slow); going = '';
      if (!ok) { note = '⚠️ NAS에 연결되지 않아서 이 친구의 기록을 아직 가져오지 못했어요. 잠시 뒤에 다시 눌러 주세요.'; renderSelect(); return; }      // 빈 기록으로 시작하지 않는다
      off(); cloud.now.joined = ''; storage.setActiveProfile(id);
      overlay.remove();
      resolve();
    };
    const login = (url, kind) => openLogin({ url, kind, onDone: (ok) => { if (ok) { note = ''; renderSelect(); } else if (view === 'select') renderSelect(); else if (view === 'create' && cloud.pending()) renderSelect(); } });
    // NAS 로그인 줄: 로그인·회원가입 / 지금 상태 / 다시 해 보기 / 가입 신청 보기
    const WORD = { login: '다시 로그인', again: '다시 해 보기', link: '📱 다른 기기 연결하기', wait: '신청 보기', admin: '👑 계정 관리' };
    const cloudBox = () => { const [cls, text, act] = pickLine(); return `<div class="pf-cloud ${cls}">${view === 'create' && cloud.now.joined ? joined() : text}${act === 'join' ? '<div class="pf-two"><button data-cloud="login">로그인</button><button class="soft" data-cloud="signup">회원가입</button></div>' : act && view !== 'create' || act === 'wait' ? `<button data-cloud="${act}">${WORD[act]}</button>` : ''}</div>`; };
    const joined = () => `🎉 <b>${escapeHtml(cloud.now.joined)}</b> 아이디의 가입이 승인됐어요! 이제 어느 기기에서든 이어서 할 수 있어요.`;
    const acts = { login: () => login(), signup: () => login('', 'signup'), wait: () => login(), link: linkView, admin: () => adminView(), again: (b) => { b.disabled = true; b.textContent = '연결해 보는 중…'; cloud.start(15000).then(() => { if (view !== 'create') renderSelect(); }); } };
    const wire = (at = overlay) => at.querySelectorAll('[data-cloud]').forEach((b) => { b.addEventListener('click', () => { sfx.tap(); acts[b.dataset.cloud](b); }); });

    function renderSelect() {
      const profiles = storage.listProfiles();
      if (profiles.length === 0) { if (cloud.live() && !(cloud.now.ready && cloud.now.ok)) renderWait(); else renderCreate(true); return; }
      view = 'select'; if (cloud.now.joined) { note = joined(); cloud.now.joined = ''; } if (cloud.now.mixed) note = '☁️ 두 기기에서 따로 놀던 기록을 하나로 합쳤어요. 포켓몬은 모두 그대로 있어요!';
      const cards = profiles.map((p) => { const n = countOf(p.id); return `
        <div class="pf-card" data-id="${escapeHtml(p.id)}">
          <button class="pf-del" data-del="${escapeHtml(p.id)}" title="삭제">✕</button>
          <div class="av">${escapeHtml(p.avatar)}</div>
          <div class="nm">${escapeHtml(p.name)}</div>
          <div class="ct">${n ? countText(n) : p.far ? '☁️ NAS에 있어요' : '아직 시작 전'}</div>
        </div>`; }).join('');
      overlay.innerHTML = `
        <div class="pf-box">
          <h1>누구야? 👋</h1>
          <p class="sub">친구를 골라줘</p>
          ${note ? `<div class="pf-note">${note}</div>` : ''}
          <div class="pf-grid">
            ${cards}
            <div class="pf-card pf-add" data-add="1">
              <div class="av">➕</div>
              <div class="nm">새 친구</div>
            </div>
          </div>
          ${cloudBox()}
          <a class="link" href="recover.html" style="display:inline-block">💾 백업 파일 만들기 · 불러오기</a>
        </div>`;
      wire();
      overlay.querySelectorAll('.pf-card[data-id]').forEach((el) => {
        el.addEventListener('click', (e) => {
          if (e.target.closest('.pf-del')) return;
          sfx.tap();
          finish(el.dataset.id);
        });
      });
      overlay.querySelector('[data-add]').addEventListener('click', () => { sfx.tap(); renderCreate(false); });
      overlay.querySelectorAll('[data-del]').forEach((b) => {
        b.addEventListener('click', () => {
          const p = storage.listProfiles().find((x) => x.id === b.dataset.del);
          if (p && confirm(`'${p.name}' 친구를 삭제할까요?\n${cloud.me() ? '모든 기기에서 사라져요.\n(NAS에는 두 달 동안 남아 있어서 부모 보기 → 예전 기록에서 되살릴 수 있어요)' : '진행도가 모두 사라져요.'}`)) {
            storage.deleteProfile(b.dataset.del);
            renderSelect();
          }
        });
      });
    }

    // 로그인은 했는데 아직 NAS에서 친구들을 받지 못했다
    function renderWait() {
      view = 'wait'; const done = cloud.now.ready;
      overlay.innerHTML = `
        <div class="pf-box">
          <div class="pf-ic">☁️</div>
          <h1>${done ? 'NAS에 연결되지 않아요' : '기록을 가져오는 중이에요…'}</h1>
          <p class="sub">${done ? 'NAS가 켜져 있는지, 인터넷이 되는지 봐 주세요.' : '잠깐만 기다려 주세요.'}</p>
          ${done ? '<button class="big-btn" id="pf-again">다시 해 보기</button><button class="link" id="pf-new">새 친구로 시작하기</button>' : ''}
        </div>`;
      const on = (id, fn) => { const b = overlay.querySelector(id); if (b) b.addEventListener('click', () => { sfx.tap(); fn(b); }); };
      on('#pf-again', (b) => { b.disabled = true; b.textContent = '연결해 보는 중…'; cloud.start(15000).then(() => { if (view === 'wait') renderSelect(); }); }); on('#pf-new', () => renderCreate(false));
    }

    function renderCreate(first) {
      view = 'create'; let sel = AVATARS[0];
      const avCells = AVATARS.map((a) => `<button class="av-cell${a === sel ? ' sel' : ''}" data-av="${a}">${a}</button>`).join('');
      overlay.innerHTML = `
        <div class="pf-box">
          <h1>${first ? '환영해! 🎉' : '새 친구 만들기'}</h1>
          <p class="sub">이름을 알려줘</p>
          <input class="name-input" id="pf-name" type="text" maxlength="12" placeholder="이름 (예: 지호)" autocomplete="off" />
          <p class="sub" style="margin-bottom:8px">캐릭터를 골라줘</p>
          <div class="av-grid">${avCells}</div>
          <button class="big-btn" id="pf-start" disabled>시작! 🚀</button>
          ${first ? `<div class="pf-at">${cloudBox()}</div>` : ''}
          ${first ? '' : '<button class="link" id="pf-back">← 뒤로</button>'}
          ${first ? '<a class="link" href="recover.html" style="display:inline-block">🛟 예전 진행도가 사라졌나요? 백업 불러오기</a>' : ''}
        </div>`;
      wire(); const nameEl = overlay.querySelector('#pf-name');
      const startBtn = overlay.querySelector('#pf-start');
      const updateBtn = () => { startBtn.disabled = nameEl.value.trim().length === 0; };
      nameEl.addEventListener('input', updateBtn);
      overlay.querySelectorAll('[data-av]').forEach((b) => {
        b.addEventListener('click', () => {
          sel = b.dataset.av;
          overlay.querySelectorAll('.av-cell').forEach((c) => c.classList.toggle('sel', c === b));
        });
      });
      startBtn.addEventListener('click', () => {
        const name = nameEl.value.trim();
        if (!name) return;
        sfx.tap();
        const profile = storage.createProfile(name, sel);
        finish(profile.id);
      });
      const back = overlay.querySelector('#pf-back');
      if (back) back.addEventListener('click', () => { sfx.tap(); renderSelect(); });
      if (!link) nameEl.focus();
    }

    renderSelect(); if (link) login(link);      // 다른 기기가 보낸 링크로 열었다
  });
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}
