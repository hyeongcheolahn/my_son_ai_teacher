import { Game } from './game.js';
import { requireUnlock } from './gate.js';
import { chooseProfile } from './profile.js';
import { isIOSBrowserTab } from './exit.js';
import * as storage from './storage.js';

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
  // 사파리 창으로 쓰면 한동안 안 썼을 때 저장 데이터가 지워질 수 있어 설치 안내를 띄운다.
  try { if (isIOSBrowserTab()) document.getElementById('ios-tip')?.classList.remove('hidden'); } catch {}
  requireUnlock().then(async () => {
    storage.migrateLegacy();      // 예전 단일 세이브 → 기본 프로필로 이전(최초 1회)
    try { await storage.pullAll(); } catch {} // NAS 동기화(설정돼 있으면) — 실패해도 오프라인 진행
    storage.testSync().catch(() => {}); // 서버 기능(AI·음성) 사용 가능 여부 확인(캐시)
    chooseProfile().then(() => {  // 이름 + 캐릭터 선택/생성
      window.__game = new Game();
    });
  });
});
