// 휴대폰 기본 목소리(브라우저의 음성 합성). 사람 목소리(voice.js)로 읽을 수 없을 때 쓴다
const ko = (lang) => !/^en/i.test(lang || 'ko');
export const canPhone = () => typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';

// 있는 목소리 가운데 가장 자연스러운 것: 고품질·프리미엄 → 신경망 목소리 → 보통. 로봇 같은 목소리와 장난 목소리는 쓰지 않는다
const ODD = /eloquence|novelty|speech\.synthesis\.voice|espeak|(^|[ (])(eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley|albert|bad news|bahh|bells|boing|bubbles|cellos|fred|good news|jester|junior|kathy|organ|ralph|superstar|trinoids|whisper|wobble|zarvox)(?=$|[ (.])/i;
const LIKE = { ko: [/yuna|유나/i, /sora|소라|jian|지안|suhyun|수현|sunhi|선히|heami|seoyeon|jimin|yujin/i, /google/i], en: [/samantha|사만다|ava|allison|zoe|jenny|aria|ana\b/i, /google us|susan|karen|moira/i, /google/i] };
export function best(list, lang) {
  const code = ko(lang) ? 'ko' : 'en', worth = (v) => {
    const id = `${v.voiceURI || ''} ${v.name || ''}`; if (ODD.test(id)) return 0; let n = 1; if (/premium|프리미엄/i.test(id)) n += 60; else if (/enhanced|고품질|향상/i.test(id)) n += 50; else if (/natural|neural|online/i.test(id)) n += 45;
    const k = LIKE[code].findIndex((re) => re.test(id)); if (k >= 0) n += 12 - k * 3; if (code === 'en' && /^en[-_]US/i.test(v.lang)) n += 6; if (v.default) n += 1; return n;
  }, same = [...(list || [])].filter((v) => String(v.lang || '').toLowerCase().startsWith(code)); return same.sort((a, b) => worth(b) - worth(a))[0] || null;
}
const pick = (lang) => { try { return best(window.speechSynthesis.getVoices(), lang); } catch { return null; } };
// 어떤 브라우저는 처음 물을 때 목소리 목록이 비어 있다 → 미리 깨워 둔다
if (canPhone()) { try { window.speechSynthesis.getVoices(); window.speechSynthesis.onvoiceschanged = () => {}; } catch { /* 목록이 없는 기기 */ } }

export function phoneSay(text, lang = 'ko-KR') {
  if (!canPhone() || !text) return;
  try {
    window.speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(String(text)), v = pick(lang); u.lang = ko(lang) ? 'ko-KR' : 'en-US'; u.rate = ko(lang) ? 0.95 : 0.88; u.pitch = 1; if (v) u.voice = v; window.speechSynthesis.speak(u);
  } catch { /* 소리가 없는 기기 */ }
}
export function phoneHush() { try { window.speechSynthesis.cancel(); } catch { /* 소리가 없는 기기 */ } }
// 아이폰은 처음 한 번 손으로 누른 순간에 소리를 내야 그 뒤로도 읽을 수 있다
export function phoneWake() { try { if (canPhone()) window.speechSynthesis.speak(new SpeechSynthesisUtterance(' ')); } catch { /* 소리가 없는 기기 */ } }
