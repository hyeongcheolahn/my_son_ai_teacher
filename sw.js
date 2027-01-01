// 아주 단순한 "네트워크 우선" 서비스워커.
// 목적: 휴대폰 브라우저가 옛 버전을 캐시해 새 기능이 안 보이는 문제를 막는다.
// 같은 출처(우리 앱)의 파일은 열 때마다 바뀌었는지 서버에 물어보고, 바뀐 것만 새로 받는다(그대로면 받아 둔 것을 쓴다).
// (앱은 어차피 온라인이 필요하므로 오프라인 캐시는 두지 않는다.)
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch { return; }
  if (url.origin !== self.location.origin) return; // CDN(three.js 등)은 그대로 둔다
  if (url.pathname.includes('/voice/')) return;    // 목소리 묶음은 이름에 내용이 들어 있어 바뀌지 않는다 → 받아 둔 것을 그대로 쓴다
  // cache:'no-cache' = 묻지 않고 옛것을 쓰는 일은 없고, 서버가 '그대로'라고 답하면(304) 다시 받지 않는다.
  e.respondWith(fetch(req, { cache: 'no-cache' }));
});
