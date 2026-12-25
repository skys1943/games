// 圖示全部手繪 SVG，同一筆觸：48 格、2.6 粗的刻線（.l）、實心鑿面（.f）、一塊招式色（.c）。
const svg = (body, cls = '') => `<svg class="ico ${cls}" viewBox="0 0 48 48" aria-hidden="true">${body}</svg>`;
const l = (d) => `<path class="l" d="${d}"/>`;
const f = (d) => `<path class="f" d="${d}"/>`;
const c = (d) => `<path class="c" d="${d}"/>`;
const cl = (d) => `<path class="cl" d="${d}"/>`;

const BELL = 'M24 7c-2 0-3 1-3 3-6 2-9 8-9 15v8l-4 5h32l-4-5v-8c0-7-3-13-9-15 0-2-1-3-3-3z';

const SKILL = {
  // 一道雷，頭尾各扣著一節鏈環
  bolt: c('M29 3L13 26h9l-5 19 19-25h-10z') + l('M5 13a5 5 0 1 0 7-5M43 35a5 5 0 1 0-7 5'),
  // 一彎刀光，從左下斬到右上
  dash: f('M4 42C20 40 36 28 44 4c-4 14-16 25-30 30z') + l('M4 28h11M8 20h13M15 12h12'),
  // 三朵火往下砸，地上一圈
  rain: c('M24 34c-7-1-9-8-4-13 0 3 1 4 2 4 0-6 2-9 5-13 1 6 6 8 6 14 0 5-4 8-9 8z') + c('M10 24c-4-2-4-6-1-9 1-3 2-5 4-8 1 5 4 7 3 12-1 4-3 5-6 5zM38 20c-4-1-5-5-2-8 1-3 2-5 3-8 2 4 5 6 4 11 0 4-2 5-5 5z') + l('M5 39c4 6 34 6 38 0'),
  // 從土裡伸出來的手骨
  raise: f('M17 40l-2-12-6-7 3-3 5 5-3-13 4-1 4 12V6h4l1 15 4-12 4 1-3 14 4-4 3 3-7 10-3 7z') + cl('M3 41h42M8 45h9M30 45h10'),
  // 縮成一團打滾
  roll: f('M20 16a9 9 0 1 0 9 9c0-3-2-4-4-3-1 4-7 4-7-1 0-2 1-3 2-5z') + l('M24 6a18 18 0 1 1-17 12') + f('M23 0l9 6-9 7z'),
  // 還沒有名字：一塊刻痕被鑿空的骨牌
  empty: '<path class="l dash" d="M13 6h22v29l-11 8-11-8z"/>' + l('M20 16l8 10M28 16l-8 10'),
  toll: c(BELL) + `<path class="cut" d="M13 28h22M18 14l3 8"/>` + f('M20 39h8c0 6-8 6-8 0z') + cl('M6 14c-3 4-3 9-1 13M42 14c3 4 3 9 1 13'),
};

const RELIC = {
  // 戒圈上吐出一條分岔的舌頭
  fork: '<circle class="l" cx="24" cy="32" r="12"/><circle class="l thin" cx="24" cy="32" r="8"/>' + c('M21 21c0-6 1-8-1-11L14 3l8 4 2 5 2-5 8-4-6 7c-2 3-1 5-1 11z'),
  // 披風，下襬燒著
  cloak: f('M18 6h12l3 5c6 6 8 14 8 21H7c0-7 2-15 8-21z') + '<path class="cut" d="M24 12v20M16 18l-3 14M32 18l3 14"/>' + c('M7 34h34c0 5-3 9-7 11 1-3 0-5-2-7-1 3-3 5-6 7-3-2-4-5-4-8-3 2-5 4-5 8-5-1-10-6-10-11z'),
  // 長靴踩著火
  boots: f('M15 4h14v18c1 4 13 4 14 11v3H15z') + '<path class="cut" d="M15 11h14M15 30h27"/>' + c('M3 45c2-3 2-6 6-9 0 3 2 4 3 6l4-4c1 2 3 3 4 5l4-5c1 2 3 3 4 5l5-5 3 5 4-3c1 2 2 3 4 5z'),
  // 一根釘，雷打在釘頭
  rod: f('M17 17h14v5h-4l-1 18-2 6-2-6-1-18h-4z') + c('M28 1l-9 8h5l-3 6 10-8h-5z') + cl('M10 22l-6 4M38 22l6 4M11 14L5 11M37 14l6-3'),
  // 劍柄，旁邊一個折返的箭頭
  hilt: f('M21 3h6v4h-1v13h9v5H13v-5h9V7h-1zM20 27h8v14l-4 5-4-5z') + cl('M33 32c8 0 10-4 10-10s-3-9-8-9') + c('M36 7v12l-7-6z'),
  // 面具，裂了一道，眼睛是空的
  mask: f('M9 7c10-4 20-4 30 0 1 16-3 29-15 38C12 36 8 23 9 7z') + '<path class="hole" d="M14 18l8 3-2 5-5-2zM34 18l-8 3 2 5 5-2zM19 34h10l-5 3z"/>' + cl('M30 5l-4 7 4 4-5 6'),
};

const SIGN = {
  use: f('M8 28l5-3 5 5V10h5v14l2-1V8h5v15l2-1V11h5v13l2-1v14l-6 9H20z'),
  pause: f('M13 9h8v30h-8zM27 9h8v30h-8z'),
  full: l('M7 17V7h10M31 7h10v10M41 31v10H31M17 41H7V31'),
};

export const skillIcon = (id) => svg(SKILL[id] ?? SKILL.empty, `s-${id}`);
export const nameIcon = (name) => skillIcon(name && SKILL[name] ? name : name ? 'toll' : 'empty');
export const relicIcon = (id) => svg(RELIC[id] ?? RELIC.mask, `r-${id}`);
export const sign = (id) => svg(SIGN[id]);
export const NAIL = '<svg viewBox="0 0 12 12" class="nail" aria-hidden="true"><path d="M6 0l6 6-6 6-6-6z"/></svg>';
