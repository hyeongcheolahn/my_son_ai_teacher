import { Game } from './game.js';
import { requireUnlock } from './gate.js';
import { chooseProfile } from './profile.js';
import { isIOSBrowserTab } from './exit.js';
import { chip, linkUrl } from './account.js';
import * as cloud from './cloud.js';
import * as storage from './storage.js';

// 브라우저가 쥐고 있던 옛 index.html에 새 파일들이 섞이면 화면이 깨질 수 있다 → 번호가 다르면 한 번만 새로 받아 다시 연다(index.html의 data-v와 함께 올린다)
const V = '36'; let again = false;
try { if (document.documentElement.dataset.v !== V && sessionStorage.getItem('page') !== V) { sessionStorage.setItem('page', V); again = true; } } catch { /* 저장소를 못 쓰면 그대로 연다 */ }
if (again) fetch(location.pathname, { cache: 'reload' }).catch(() => {}).then(() => location.reload());

// 여기까지 왔으면 파일을 모두 받았다: 시작 단추를 켠다
const go = document.getElementById('start-btn'); if (go && !again) { go.disabled = false; go.textContent = '모험 시작!'; const slow = document.querySelector('.slow-tip'); if (slow) slow.remove(); }

// 항상 최신 버전을 받도록 서비스워커 등록(캐시로 옛 버전이 남는 문제 방지)
if ('serviceWorker' in navigator) {
  try { navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {}); } catch {}
}

// 브라우저에 "이 사이트 데이터는 지우지 말아 달라"고 요청(지원하는 브라우저에서만 효과, 실패해도 무해).
try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch {}

// 다른 창이나 복구 도구가 더 나중에 저장했으면, 다시 보게 된 이 창은 옛 기록이다 → 옛 기록으로 덮어쓰기 전에 새로 연다.
const reopen = () => { if (!document.hidden && window.__game && storage.outdated()) { storage.shut(); location.reload(); } };
document.addEventListener('visibilitychange', reopen);
window.addEventListener('pageshow', reopen);
window.addEventListener('storage', reopen);          // 창 두 개를 나란히 볼 때: 다른 창이 저장하는 순간 알아챈다

window.addEventListener('DOMContentLoaded', () => {
  if (again) return; const link = linkUrl();         // 다른 기기가 보낸 QR·링크로 열었으면 그 NAS 주소
  requireUnlock(link).then(async (used) => {
    storage.migrateLegacy();      // 예전 단일 세이브 → 기본 프로필로 이전(최초 1회)
    if (cloud.me()) cloud.start().catch(() => {});      // 로그인한 기기: 다른 기기에서 한 기록을 가져온다(친구를 고르는 동안 뒤에서)
    else { if (cloud.pending()) cloud.checkWait().then((s) => { if (s === 'ok') cloud.start().catch(() => {}); }); try { await storage.pullAll(); } catch {} }      // 가입을 신청해 둔 기기: 그 사이 승인됐는지. 예전 방식(공용 토큰)으로 연결한 기기: 기록 받기(실패해도 오프라인 진행)
    storage.testSync().catch(() => {}); // 서버 기능(AI·음성) 사용 가능 여부 확인(캐시)
    chooseProfile(used ? '' : link).then(() => {  // 이름 + 캐릭터 선택/생성
      // 사파리 창으로 쓰면 한동안 안 썼을 때 저장 데이터가 지워질 수 있어 설치 안내를 띄운다. NAS에 로그인했으면 지워져도 돌아오므로 필요 없다
      try { if (isIOSBrowserTab() && !cloud.live()) document.getElementById('ios-tip')?.classList.remove('hidden'); } catch {}
      cloud.play(storage.activeProfileId());      // 이제부터 이 친구의 기록은 게임이 쥔다(뒤에서 바꾸지 않는다)
      window.__game = new Game(); cloud.setBusy(() => window.__game.exit.flying); chip();
    });
  });
});
