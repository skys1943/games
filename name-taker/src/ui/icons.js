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
  // 一支筆，身後拖著一行會炸的字
  edict: f('M44 3L28 12 17 28l-3 8 8-4 15-12z') + '<path class="cut" d="M40 7L20 30"/>' + c('M14 36c-1 4-4 5-8 5 3-2 3-6 5-8z') + cl('M4 46h7M16 44h9M30 41h6M40 36h5') + l('M31 28l9 3M35 23l8 1'),
  // 一隻手抓住一塊名，四周繞著撕下來的刃
  seize: c('M17 12h14v14l-7 7-7-7z') + '<path class="cut" d="M21 16l6 7M27 16l-6 7"/>' + f('M8 27l4-3 6 8h12l6-8 4 3-6 13-3 7H17l-3-7z') + cl('M5 20C5 10 11 4 19 3M43 20C43 10 37 4 29 3') + f('M1 17l8 1-5 7zM47 17l-8 1 5 7z'),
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
  // 鐘舌：一條鏈墜著銅舌
  tongue: l('M24 2v5M21 7h6v6h-6zM21 13h6v6h-6z') + f('M20 20h8l2 12h-12z') + c('M24 30c8 0 11 4 11 8s-4 7-11 7-11-3-11-7 3-8 11-8z') + cl('M9 28c-3 4-3 10 0 14M39 28c3 4 3 10 0 14'),
  // 蒙著臉的喪布，繫著細鐘
  pall: f('M12 5c8-4 16-4 24 0l4 26c-3 3-5 1-7 5-3 4-5 1-8 6-4-5-6-2-9-6-2-4-5-2-8-5z') + '<path class="cut" d="M18 9l-3 23M24 8v28M30 9l3 23"/>' + c('M13 14h22l1 6H12z'),
  // 筆畫成封口的圈
  loop: '<path class="cl dash" d="M36 12A17 17 0 1 0 41 27"/>' + f('M45 2L34 10l-6 11 11-6z') + c('M24 18l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z'),
  // 夾在頁緣的書籤，上面有一點硃砂
  margin: f('M7 5h26l8 8v30H7z') + '<path class="cut" d="M13 13h14M13 20h20M13 27h20M13 34h12"/>' + c('M31 3h9v22l-4.5-5-4.5 5z'),
  // 穿過喉環的長釘
  nail: '<ellipse class="l" cx="24" cy="27" rx="16" ry="8"/>' + f('M17 3h14v6h-4l-2 34-1 3-1-3-2-34h-4z') + c('M27 26c5 1 9 4 8 9-1 3-5 3-6 0-1-3 1-5-2-9z') + cl('M11 12l-6-3M37 12l6-3'),
  // 缺了一口的月牙刃
  moon: f('M31 3C15 5 6 16 9 29c2 9 11 15 21 14-9-4-14-10-14-18l5-2-3-5c2-7 6-12 13-15z') + cl('M34 10c-6 5-8 9-8 14s3 10 8 13M42 14c-4 3-6 6-6 10s2 7 6 10'),
  // 束口的袋，漏出三粒火種
  coal: f('M16 4h16l-3 7c9 6 12 14 8 22H11C7 25 10 17 19 11z') + '<path class="cut" d="M17 12h14"/>' + c('M10 36c4 1 5 7 0 9-5-2-4-7 0-9zM24 35c5 2 6 8 0 11-6-3-5-9 0-11zM38 36c4 1 5 7 0 9-5-2-4-7 0-9z'),
  // 兩隻手腕繫著同一條線
  bind: f('M3 6l12 2 5 9-6 6-9-6zM45 42l-12-2-5-9 6-6 9 6z') + c('M13 17l4-3 3 5-4 4zM35 31l-4 3-3-5 4-4z') + cl('M18 20c9-9 15-2 9 3s-7 9 4 7'),
};

// 房型：門牌、目標條、結算的路線都用這一組
const ROOM = {
  hall: f('M5 8h38v5H5zM9 15h8v24H9zM31 15h8v24h-8zM5 41h38v4H5z') + l('M24 18v18'),
  pit: f('M2 14h14l-3 10 4 8-5 13H2zM46 14H32l3 10-4 8 5 13h10z') + cl('M13 14c5 5 17 5 22 0') + l('M10 9c8 7 20 7 28 0M18 14v4M24 15v5M30 14v4'),
  bells: l('M4 4h40M14 4v6M34 4v6') + f('M14 9c-6 3-7 8-7 14l-3 5h20l-3-5c0-6-1-11-7-14z') + c('M34 15c-6 3-7 8-7 14l-3 5h20l-3-5c0-6-1-11-7-14z') + f('M12 30h5v3h-5zM32 36h5v3h-5z') + l('M34 4v11'),
  hold: l('M24 2v6M14 8h20') + f('M13 38h22l4 7H9z') + l('M15 12v24M33 12v24') + c('M24 36c-6-1-8-7-4-12 0 3 1 4 2 4 0-6 1-9 3-14 1 6 6 8 6 14 0 5-3 8-7 8z'),
  crypt: f('M16 3h16l8 11-6 31H14L8 14z') + '<path class="cut" d="M24 10v24M17 18h14"/>' + cl('M5 34l-3 6M43 34l3 6M10 45H3M38 45h7'),
  boss: c(BELL) + f('M4 14l7 4-3-9zM44 14l-7 4 3-9zM20 39h8c0 6-8 6-8 0z') + '<path class="hole" d="M16 20l7 3-2 5-4-2zM32 20l-7 3 2 5 4-2z"/>',
  // 書堆露出水面
  flood: f('M13 17h22v5H13zM10 23h27v5H10zM15 11h17v5H15z') + '<path class="cut" d="M17 17v5M33 23v5M19 11v5"/>' + c('M2 33c5-5 9-5 14 0s10 5 15 0 10-4 15 0v12H2z') + cl('M6 39c4-3 7-3 11 0M27 41c4-3 8-3 12 0'),
  // 中間一道光，左邊是你，右邊是倒影
  mirror: '<path class="cl" d="M24 2v44"/>' + f('M12 6a5 5 0 1 0 .1 0zM6 18h12l3 13-4 1v13H8V32l-5-1z') + '<path class="l dash" d="M36 6a5 5 0 1 0 .1 0zM30 18h12l3 13-5 1v13h-9V32l-4-1z"/>',
  // 一塊一塊往下掉的地板
  crumble: f('M3 6h13v11H3zM18 6h13v11H18zM3 19h13v11H3z') + '<path class="cut" d="M9 6l2 5-3 6M20 13l5-2 6 3"/>' + f('M35 11l11 3-4 9-10-4zM21 24l11 4-5 9-10-5zM37 30l8 5-5 7-8-5z') + cl('M39 26v2M23 40v5M11 34v7M34 44v2'),
  // 沒有臉的人，胸前掛著撕來的名牌
  boss3: f('M24 2c8 0 11 6 10 13l-4 8H18l-4-8C13 8 16 2 24 2zM15 24h18l11 21H4z') + '<path class="hole" d="M18 9h12l-1 8-5 4-5-4z"/>' + c('M11 30h7v8l-3.5 3-3.5-3zM21 27h7v9l-3.5 3-3.5-3zM31 31h7v8l-3.5 3-3.5-3z'),
  // 兩座書架，一座正在倒
  shelves: f('M4 4h16v40H4z') + '<path class="cut" d="M4 17h16M4 30h16M9 4v13M14 17v13M9 30v14"/>' + f('M27 12l14-7 6 13-16 25-6-6z') + '<path class="cut" d="M31 20l12 5"/>' + cl('M23 8l-1 7M25 45h18'),
  boss2: f('M17 3h14l3 14-10 8-10-8z') + '<path class="hole" d="M18 11l5 2-2 4-3-2zM30 11l-5 2 2 4 3-2z"/>' + f('M14 22l10 7 10-7 4 22-6-4-4 6-4-5-4 5-4-6-6 4z') + l('M12 24L2 8M36 24L46 8M12 30L1 28M36 30l11-2') + c('M2 8l-1-6 4 4zM46 8l1-6-4 4z'),
};
// 敵人：圖錄用的半身像，看輪廓就認得出是誰
const HEAD = (x, y, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})"><path class="f" d="M12 0c8 0 12 5 12 11 0 4-2 7-4 8v5H4v-5c-2-1-4-4-4-8C0 5 4 0 12 0z"/><path class="hole" d="M5 10l5 2-2 4-4-1zM19 10l-5 2 2 4 4-1z"/></g>`;
const KIND = {
  // 貼地爬，一隻手往前抓
  crawler: HEAD(3, 14, 0.85) + f('M20 26c10-6 20-4 25 6l-3 10h-6l1-8-9 1-3 9h-6l1-9-8 1z') + l('M12 36l-8 6M4 42l-2-5M4 42l5 2'),
  // 蹲著，嘴裂到耳邊
  ghoul: f('M10 8L6 1l9 4c6-3 12-3 18 0l9-4-4 7c4 7 3 15-3 19l7 18h-9l-4-10h-10l-4 10H6l7-18C7 23 6 15 10 8z') + '<path class="hole" d="M14 12l7 3-3 4-5-2zM34 12l-7 3 3 4 5-2zM13 22h22l-5 6H18z"/>' + '<path class="l thin" d="M17 22l2 4 2-4 3 4 3-4 2 4 2-4"/>',
  // 半張臉躲在一面大盾後面
  shield: HEAD(12, 0, 1) + f('M4 17h32v14c0 8-8 13-16 16C12 44 4 39 4 31z') + '<path class="cut" d="M20 18v27M5 28h30"/>' + '<path class="l" d="M43 6v38M39 12l4-7 4 7"/>',
  // 兜帽與一圈咒
  caster: f('M22 3c9 1 14 9 14 18l6 24H4l6-24C10 12 14 3 22 3z') + '<path class="hole" d="M16 14c0-5 14-5 14 0l-2 9h-10z"/>' + '<circle class="cl" cx="38" cy="10" r="7"/>' + c('M38 6l2 4-2 4-2-4zM19 16h3v2h-3zM25 16h3v2h-3z'),
  // 滴著墨的小人
  inkling: f('M24 6c8 0 12 6 12 13 0 5-1 8-3 11l4 12c-3 4-5 0-6-3-1 5-5 6-6 1-1 6-6 6-7 0-2 4-6 3-5-1l2-10c-2-3-3-6-3-10 0-7 4-13 12-13z') + '<path class="hole" d="M18 17h4v5h-4zM27 17h4v5h-4z"/>' + c('M9 39c3 0 4 6 0 7-4-1-3-7 0-7zM41 37c3 0 4 7 0 8-4-1-3-8 0-8zM24 1l2 4h-4z'),
  // 低頭的僧，手裡一根針一條線
  binder: f('M20 4c7 0 11 5 11 12l8 29H4l6-29C10 8 14 4 20 4z') + '<path class="hole" d="M14 14h13l-2 7h-9z"/>' + '<path class="cl" d="M44 4L32 28M32 28c-6 8-14-2-20 6s6 9 14 6"/>' + '<path class="cut" d="M14 27l15 3"/>',
  bellking: ROOM.boss,
  scribe: ROOM.boss2,
  // 沒有臉的石像，裂了一道
  statue: f('M24 2c8 0 11 6 10 13-1 5-4 8-6 9l12 5v10H8V29l12-5c-2-1-5-4-6-9C13 8 16 2 24 2zM5 41h38v5H5z') + '<path class="cut" d="M26 3l-3 8 5 5-5 7M14 32l6 6M34 30l-4 8"/>',
  // 細長的影子，懷裡抱著一塊名
  thief: f('M28 2c6 0 8 4 7 9l-3 6 7 29-7-3-4 4-5-5-6 4-6-3 9-25c-2-3-1-6 0-9 1-4 4-7 8-7z') + '<path class="hole" d="M25 8h3v3h-3zM31 8h3v3h-3z"/>' + c('M4 17h13v13l-6.5 6L4 30z') + '<path class="cut" d="M8 21l5 5M13 21l-5 5"/>' + l('M22 20l-6 4M25 25l-9 4'),
  nameless: ROOM.boss3,
};
const REWARD = {
  heal: c('M24 3c9 12 14 19 14 27a14 14 0 0 1-28 0c0-8 5-15 14-27z') + '<path class="cut" d="M24 21v16M16 29h16" style="stroke-width:4"/>',
  any: f('M3 13h13v20l-6.5 6L3 33zM17.5 7h13v26L24 40l-6.5-7zM32 13h13v20l-6.5 6-6.5-6z') + '<path class="cut" d="M21 19c0-5 6-5 6-1 0 3-3 3-3 7M24 28v3"/>',
};

const SIGN = {
  use: f('M8 28l5-3 5 5V10h5v14l2-1V8h5v15l2-1V11h5v13l2-1v14l-6 9H20z'),
  steal: c('M14 3h20v24l-10 9-10-9z') + '<path class="cut" d="M19 11l10 11M29 11L19 22"/>' + l('M3 45l7-13M45 45l-7-13M10 32l4 8M38 32l-4 8'),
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
export const kindIcon = (id) => svg(KIND[id] ?? KIND.crawler, `k-${id}`);
export const roomIcon = (id) => svg(ROOM[id] ?? ROOM.hall, `m-${id}`);
/** 獎賞：改哪一招就用那一招的圖示。 */
export const rewardIcon = (id) => (REWARD[id] ? svg(REWARD[id], `w-${id}`) : skillIcon(id));
export const sign = (id) => svg(SIGN[id]);
export const NAIL = '<svg viewBox="0 0 12 12" class="nail" aria-hidden="true"><path d="M6 0l6 6-6 6-6-6z"/></svg>';
