// 3D 포켓볼의 색과 무늬(가방에 나오는 그림은 itemart.js, 포획률은 items.js).
// top: 볼을 대표하는 색(날아갈 때의 빛 색이기도 하다), accent: 무늬 색, pat: 무늬 번호(gfx/creature.js의 BALL_F)
export const BALL_LOOK = {
  poke: { top: 0xee3b3b, accent: 0x888888, pat: 0 },
  great: { top: 0x2f6bd6, accent: 0xe03b3b, pat: 1 },
  ultra: { top: 0xf2b01e, accent: 0x222222, pat: 2 },
  master: { top: 0x7b3fd6, accent: 0xe85aa0, pat: 3 },
  quick: { top: 0x2f86e8, accent: 0xffd92e, pat: 4 },
  net: { top: 0x1aa5b6, accent: 0x0b2f3c, pat: 5 },
  timer: { top: 0xf0502f, accent: 0x20232c, pat: 6 },
  heal: { top: 0xff8fc0, accent: 0xffffff, pat: 7 },
};
export const ballLook = (id) => ({ id, ...(BALL_LOOK[id] || BALL_LOOK.poke) });
