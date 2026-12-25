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
  // 一串珠子，墜著一顆放電的眼
  orb: l('M9 3c1 9 5 14 10 17M39 3c-1 9-5 14-10 17') + f('M5 7h6v6H5zM11 15h6v6h-6zM37 7h6v6h-6zM31 15h6v6h-6z') + '<circle class="c" cx="24" cy="32" r="10"/><path class="cut" d="M18 32l5-4 1 5 6-4"/>' + cl('M10 32H5M43 32h-5M14 42l-4 4M34 42l4 4'),
  // 套在前臂的銅管，管口噴出一柱雷
  beam: f('M3 30l16-16 13 13-16 16z') + '<path class="cut" d="M9 24l13 13M14 19l13 13"/>' + c('M29 8l6 3 10-9-6 13 6 3-12 9-3-7-7-3z') + l('M20 11l17 17'),
  // 肩甲，旁邊拖著一道空心的影
  echo: f('M3 34c0-14 7-23 19-25l5 8c-7 3-9 9-9 17z') + '<path class="cut" d="M8 31c1-9 5-14 12-17"/>' + '<path class="cl dash" d="M23 40c0-14 6-22 16-25l5 8c-5 3-7 9-7 17z"/>' + l('M3 41h16'),
  // 鐵鉤，鉤尖上滴血
  hook: l('M8 3v7M4 6h8') + f('M6 10h5v14c0 9 5 14 13 14s12-5 12-11l-7 3 9-14 7 13-4-1c0 9-7 16-17 16C13 44 6 36 6 25z') + c('M20 14c4 5 5 7 5 10a5 5 0 0 1-10 0c0-3 2-5 5-10z'),
  // 傾倒的壺，倒出來的是火浪
  wave: f('M3 12L17 3l12 15-13 9C7 27 2 20 3 12z') + '<path class="cut" d="M8 16l13-9"/>' + l('M17 3l7-1M7 23c-6-1-6-9-3-11') + c('M27 20c10 0 18 7 18 16 0 4-2 7-5 9 1-5-1-8-5-8 1 4-1 7-4 9 0-5-3-7-7-6 0 3-2 5-5 6-1-8 3-11 8-12 3-5 3-9 0-14z'),
  // 燒剩半圈的王冠
  crown: f('M4 38V16l9 8 6-16 5 13 5-13 6 16 9-8v22z') + '<path class="cut" d="M4 32h40"/>' + c('M13 21c-3-4-1-8 2-12 0 4 3 5 2 9zM35 21c3-4 1-8-2-12 0 4-3 5-2 9zM24 17c-3-5-2-10 1-15 0 6 4 8 1 15z') + cl('M9 44h30'),
  // 一根骨針，縫著一道裂口
  giant: f('M44 3l-3 11-22 23-4-4 23-22z') + '<path class="hole" d="M40 6l-4 4 2 1z"/>' + cl('M41 14c5 11-3 20-13 18S10 26 5 31s-1 12 6 12') + l('M4 11l20 8M8 6l-2 10M15 9l-2 10M22 12l-3 9'),
  // 鎖鏈末端扣著一縷魂
  leash: '<path class="l" d="M4 9l6-6 7 7-6 6zM15 20l6-6 7 7-6 6z"/>' + l('M12 12l8 8M24 24l5 5') + c('M29 27c8-2 15 3 15 10 0 5-3 8-6 8 1-3 0-5-2-5 0 3-2 5-5 5 1-3-1-5-3-5s-4 2-6 1c4-4 2-10 7-14z') + '<path class="hole" d="M33 33l4 1-2 3zM39 34l3 1-2 2z"/>',
  // 腳踝骨，釘著冰晶
  frost: f('M17 3h13l-2 7v17c1 5 11 5 14 9l-3 6H15l-3-9 5-7V10z') + '<path class="cut" d="M17 14h11M16 27h12"/>' + c('M3 22l7-8 3 9-4 10zM36 12l5-9 4 11-5 10zM4 45l3-8 5 8z'),
  // 掛著的一張空皮，臉是洞
  decoy: l('M24 1v5') + f('M17 6h14l2 9 12 5-3 7-9-2 3 20-7-4-5 5-5-5-7 4 3-20-9 2-3-7 12-5z') + '<path class="hole" d="M20 10h3v3h-3zM26 10h3v3h-3z"/><path class="cut" d="M24 19v18"/>' + cl('M20 23h8M20 28h8M20 33h8'),
};

// 房型：門牌、目標條、結算的路線都用這一組
const ROOM = {
  hall: f('M5 8h38v5H5zM9 15h8v24H9zM31 15h8v24h-8zM5 41h38v4H5z') + l('M24 18v18'),
  pit: f('M2 14h14l-3 10 4 8-5 13H2zM46 14H32l3 10-4 8 5 13h10z') + cl('M13 14c5 5 17 5 22 0') + l('M10 9c8 7 20 7 28 0M18 14v4M24 15v5M30 14v4'),
  bells: l('M4 4h40M14 4v6M34 4v6') + f('M14 9c-6 3-7 8-7 14l-3 5h20l-3-5c0-6-1-11-7-14z') + c('M34 15c-6 3-7 8-7 14l-3 5h20l-3-5c0-6-1-11-7-14z') + f('M12 30h5v3h-5zM32 36h5v3h-5z') + l('M34 4v11'),
  hold: l('M24 2v6M14 8h20') + f('M13 38h22l4 7H9z') + l('M15 12v24M33 12v24') + c('M24 36c-6-1-8-7-4-12 0 3 1 4 2 4 0-6 1-9 3-14 1 6 6 8 6 14 0 5-3 8-7 8z'),
  crypt: f('M16 3h16l8 11-6 31H14L8 14z') + '<path class="cut" d="M24 10v24M17 18h14"/>' + cl('M5 34l-3 6M43 34l3 6M10 45H3M38 45h7'),
  boss: c(BELL) + f('M4 14l7 4-3-9zM44 14l-7 4 3-9zM20 39h8c0 6-8 6-8 0z') + '<path class="hole" d="M16 20l7 3-2 5-4-2zM32 20l-7 3 2 5 4-2z"/>',
};
const REWARD = {
  heal: c('M24 3c9 12 14 19 14 27a14 14 0 0 1-28 0c0-8 5-15 14-27z') + '<path class="cut" d="M24 21v16M16 29h16" style="stroke-width:4"/>',
  any: f('M3 13h13v20l-6.5 6L3 33zM17.5 7h13v26L24 40l-6.5-7zM32 13h13v20l-6.5 6-6.5-6z') + '<path class="cut" d="M21 19c0-5 6-5 6-1 0 3-3 3-3 7M24 28v3"/>',
};

const SIGN = {
  use: f('M8 28l5-3 5 5V10h5v14l2-1V8h5v15l2-1V11h5v13l2-1v14l-6 9H20z'),
  pause: f('M13 9h8v30h-8zM27 9h8v30h-8z'),
  elite: f('M24 3c11 0 17 7 17 16 0 6-3 9-6 11v7H13v-7c-3-2-6-5-6-11C7 10 13 3 24 3z') + '<path class="hole" d="M13 18l9 3-3 7-6-3zM35 18l-9 3 3 7 6-3zM24 28l3 5h-6z"/>' + l('M17 38v7M24 38v7M31 38v7'),
  full: l('M7 17V7h10M31 7h10v10M41 31v10H31M17 41H7V31'),
};

export const skillIcon = (id) => svg(SKILL[id] ?? SKILL.empty, `s-${id}`);
export const nameIcon = (name) => skillIcon(name && SKILL[name] ? name : name ? 'toll' : 'empty');
export const relicIcon = (id) => svg(RELIC[id] ?? RELIC.mask, `r-${id}`);
/** 共鳴：兩件裝備扣在一起，一左上一右下。 */
export const comboIcon = (id) => {
  const [a, b] = id.split('+');
  const half = (r, at) => `<g class="r-${r}" transform="${at} scale(.6)">${RELIC[r] ?? RELIC.mask}</g>`;
  return `<svg class="ico duo" viewBox="0 0 48 48" aria-hidden="true"><path class="link" d="M34 6h8v8M14 42H6v-8"/>${half(a, 'translate(-1 -1)')}${half(b, 'translate(20 20)')}</svg>`;
};
export const roomIcon = (id) => svg(ROOM[id] ?? ROOM.hall, `m-${id}`);
/** 獎賞：改哪一招就用那一招的圖示。 */
export const rewardIcon = (id) => (REWARD[id] ? svg(REWARD[id], `w-${id}`) : skillIcon(id));
export const sign = (id) => svg(SIGN[id]);
export const NAIL = '<svg viewBox="0 0 12 12" class="nail" aria-hidden="true"><path d="M6 0l6 6-6 6-6-6z"/></svg>';
