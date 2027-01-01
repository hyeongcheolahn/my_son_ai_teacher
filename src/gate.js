// 간단한 비밀번호 잠금 화면.
// 가족만 들어오게 하기 위한 "가벼운" 보호 장치입니다.
// (소스를 분석하면 뚫을 수 있으므로 강력한 보안은 아니지만, 아이 학습 게임에는 충분합니다.)
//
// ▶ 비밀번호 바꾸는 법:
//   1) 브라우저에서 set-password.html 을 엽니다.
//   2) 원하는 비밀번호를 입력하면 해시값(긴 글자) 한 줄이 나옵니다.
//   3) 아래 PASSWORD_HASH 의 따옴표 안 값을 그 해시값으로 교체합니다.
//   4) 저장 후 커밋/푸시하면 끝.
// NAS 아이디로 로그인해도 열린다(관리자가 승인한 사람이므로). 회원가입을 신청하고 기다리는 것도 여기서 할 수 있다.
import { openLogin, opened } from './account.js';
import { esc } from './sheet.js';
import * as cloud from './cloud.js';

const PASSWORD_HASH = '3bd58b042ebdb4bd806aeb3647cd0641a45ad34f8a022c373d958d23d787c5a2';

const STORAGE_KEY = 'mpb_unlocked';

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// 잠금 해제될 때까지 기다리는 Promise 를 돌려준다. link: 다른 기기가 보낸 링크의 NAS 주소. 여기서 로그인했으면 true
export function requireUnlock(link = '') {
  // 이미 이 기기에서 올바른 비밀번호로 해제한 적이 있으면 통과.
  if (localStorage.getItem(STORAGE_KEY) === PASSWORD_HASH) {
    return Promise.resolve(false);
  }

  return new Promise((resolve) => {
    // 이 기기가 NAS 주소를 알면(링크로 열었거나 전에 로그인한 적이 있으면) 로그인이 먼저, 아니면 가족 비밀번호가 먼저
    const known = !!(link || cloud.lastUrl()), overlay = document.createElement('div'); overlay.id = 'gate-overlay';
    const family = `<div class="gate-pw"><p>${known ? '또는 가족 비밀번호로' : '가족 비밀번호를 입력해 주세요'}</p>
        <input id="gate-input" type="password" inputmode="numeric" autocomplete="off" placeholder="비밀번호" />
        <button id="gate-btn"${known ? ' class="soft"' : ''}>들어가기</button>
        <div id="gate-error" role="alert"></div></div>`, mine = `<div class="gate-id"><p>${known ? '내 아이디로 들어가요' : '또는 내 아이디로'}</p><div class="gate-two">
        <button id="gate-login" type="button"${known ? '' : ' class="soft"'}>로그인</button><button id="gate-join" type="button" class="soft">회원가입</button></div></div>`;
    overlay.innerHTML = `
      <div class="gate-box">
        <div class="gate-emoji">🔒</div>
        <h1>수학 포켓 배틀</h1>
        <div id="gate-wait"></div>
        ${known ? mine + family : family + mine}
      </div>`;

    const style = document.createElement('style');
    style.textContent = `
      #gate-overlay{position:fixed;inset:0;z-index:99999;display:flex;overflow-y:auto;box-sizing:border-box;padding:16px;
        background:linear-gradient(160deg,#1b2a4a,#0d1530);
        font-family:system-ui,-apple-system,"Apple SD Gothic Neo",sans-serif;}
      #gate-overlay .gate-box{margin:auto;box-sizing:border-box;background:#fff;border-radius:20px;padding:26px 26px 20px;
        width:min(100%,350px);text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.4);}
      #gate-overlay .gate-emoji{font-size:44px;line-height:1.2;margin-bottom:4px;}
      #gate-overlay h1{font-size:20px;margin:0 0 14px;color:#1b2a4a;}
      #gate-overlay p{font-size:14px;color:#56627c;margin:0 0 10px;}
      #gate-overlay .gate-id+.gate-pw,#gate-overlay .gate-pw+.gate-id{margin-top:16px;padding-top:14px;border-top:1.5px solid #e6ebf5;}
      #gate-overlay input{width:100%;box-sizing:border-box;padding:13px;font-size:18px;
        text-align:center;border:2px solid #cdd6e6;border-radius:12px;outline:none;
        letter-spacing:2px;margin-bottom:10px;}
      #gate-overlay input:focus{border-color:#3b6cff;}
      #gate-overlay button{width:100%;padding:14px 8px;font:inherit;font-size:17px;font-weight:700;
        color:#fff;background:#3b6cff;border:none;border-radius:12px;cursor:pointer;}
      #gate-overlay button.soft{background:#eaf0ff;color:#2f57d8;}
      #gate-overlay button:active{transform:scale(.98);}
      #gate-overlay .gate-two{display:flex;gap:8px;}
      #gate-overlay #gate-error{margin-top:10px;color:#c9203c;font-size:13.5px;} #gate-overlay #gate-error:empty{display:none;}
      #gate-overlay #gate-wait{margin:0 0 16px;padding:12px;border-radius:14px;background:#fff6d6;color:#6b4b00;font-size:14px;line-height:1.5;word-break:keep-all;} #gate-overlay #gate-wait:empty{display:none;}
      #gate-overlay #gate-wait button{margin-top:8px;padding:9px;font-size:14.5px;background:#fff;color:#6b4b00;}
    `;

    document.head.appendChild(style);
    document.body.appendChild(overlay);

    const input = overlay.querySelector('#gate-input');
    const btn = overlay.querySelector('#gate-btn');
    const errorEl = overlay.querySelector('#gate-error');
    if (!known) input.focus();

    async function tryUnlock() {
      const hash = await sha256(input.value);
      if (hash === PASSWORD_HASH) {
        open(false);
      } else {
        errorEl.textContent = '비밀번호가 달라요. 다시 시도해 주세요.';
        input.value = '';
        input.focus();
      }
    }

    btn.addEventListener('click', tryUnlock);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') tryUnlock();
    });

    function open(byLogin) {
      localStorage.setItem(STORAGE_KEY, PASSWORD_HASH);
      off();
      overlay.remove();
      style.remove();
      resolve(byLogin);
    }

    const login = (opt) => openLogin({ ...opt, onDone: (ok) => { if (ok) open(true); else wait(); } });
    // 가입을 신청해 둔 기기: 기다리는 중이라고 알려 주고, 승인되면 저절로 열린다
    const wait = () => { const w = cloud.pending(), el = overlay.querySelector('#gate-wait'); el.innerHTML = w ? `⏳ <b>${esc(w.id)}</b> 아이디의 가입 승인을 기다리고 있어요<button type="button">신청 보기</button>` : cloud.now.denied ? `📭 <b>${esc(cloud.now.denied)}</b> 아이디의 가입 신청이 받아들여지지 않았어요` : ''; if (w) el.querySelector('button').addEventListener('click', () => login({})); };
    const off = cloud.watchState(() => { if (opened()) return; if (cloud.now.joined) open(true); else wait(); });
    overlay.querySelector('#gate-login').addEventListener('click', () => login({ url: link })); overlay.querySelector('#gate-join').addEventListener('click', () => login({ url: link, kind: 'signup' }));
    wait(); if (cloud.pending()) cloud.checkWait(); if (link) login({ url: link });      // 다른 기기에서 보낸 링크: 바로 로그인 창을 연다
  });
}
