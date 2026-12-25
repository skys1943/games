// 所有圖示都是手畫的 SVG。屍體是「倒掛在鉤子上的剪影」，一眼分得出掛的是誰。
const svg = (box, body, cls = '') => `<svg class="${cls}" viewBox="0 0 ${box}" aria-hidden="true">${body}</svg>`;

const HOOK = '<path class="iron" d="M24 0v7m0 0c7 0 7 9 0 9-3 0-5-2-5-4" fill="none" stroke-width="3"/>';
const HEAD = '<path d="M17 20c0-7 14-7 14 0 0 4-1 5-2 8l-2 3h-6l-2-3c-1-3-2-4-2-8z"/><path class="hole" d="M19.5 21.500l4 1-3 2.500zM28.5 21.500l-4 1 3 2.500z"/>';
const BODY = '<path d="M20 31l8 0 8 6-2 12-4 2-1 13-5-6-6 5 0-13-5-3-1-11z"/>';

const CORPSE = {
  bone: `${HEAD}<path d="M22 31h4v4l8-1-1 4-7 1 7 2-2 3-5-1v6l5 14-4 1-5-11-5 11-4-1 5-14v-6l-6 1-1-3 7-2-7-1-1-4 8 1z"/>`,
  spear: `${HEAD}${BODY}<path class="tool" d="M40 62L41 14l-3-1 4-11 4 11-3 1-1 48z"/>`,
  shield: `${HEAD}${BODY}<path class="tool" d="M8 32l16-3 14 4c0 14-5 23-15 29C13 55 8 46 8 32z"/><path class="hole" d="M22 34h3v7l7 1v3l-7-1v12h-3V44l-8 1v-3l8-1z"/>`,
  archer: `${HEAD}${BODY}<path class="tool line" d="M38 14c12 14 12 32 0 46M38 14v46" fill="none" stroke-width="2.6"/>`,
  bloat: `${HEAD}<path d="M20 30h8c13 3 16 13 14 22-3 9-10 12-18 12S9 61 6 52C4 43 7 33 20 30z"/><path class="hole" d="M15 45c5 3 12 3 18-1-5 6-13 7-18 1zM22 52l5-1-2 4z"/>`,
  fire: `${HEAD}${BODY}<path class="tool" d="M24 66c-15-2-17-14-10-22 0 5 2 6 4 7 0-9 5-12 7-19 3 7 9 10 9 20 2-1 3-3 3-6 6 9 1 19-13 20z"/>`,
  butcher: '<path d="M14 16c3-6 17-6 20 0l1 9 10 6 1 18-6 2-2 14-9-6-6 5-7-5-7 5-2-13-6-3 2-17 10-6z"/><path class="hole" d="M17 21l6 2-5 2zM31 21l-6 2 5 2zM19 30h10l-2 3h-6z"/><path class="tool" d="M41 65V30l-9-1c-2-7 0-13 2-16 4 4 8 4 13 3l1 16-4 0v33z"/>',
};
CORPSE.first = `${HEAD}${BODY}<path class="hole" d="M12 38l24 7v3L12 41zM12 47l22 6v3L12 50z"/>`;

const CRACKS = [
  '',
  '<path class="crack" d="M14 34l6 5-3 5 7 4"/>',
  '<path class="crack" d="M14 34l6 5-3 5 7 4M34 26l-6 9 5 5-6 8 3 9"/>',
  '<path class="crack wide" d="M12 34l8 5-3 5 8 4-3 10M35 25l-7 10 5 5-6 8 4 10M17 20l7 6 6-5"/>',
];

export function corpseIcon(kind, crack = 0) {
  return svg('48 68', HOOK + (CORPSE[kind] ?? CORPSE.bone) + CRACKS[crack], 'corpse');
}

/* 小圖示：只畫他身上最顯眼的那一樣，縮到 30 像素也分得出來 */
const EMBLEM = {
  bone: '<path d="M16 4c-9 0-13 5-12 12 0 4 3 5 4 7l1 6h14l1-6c1-2 4-3 4-7C29 9 25 4 16 4z"/><path class="hole" d="M8 14l6 1-1 5-5-1zM24 14l-6 1 1 5 5-1zM16 20l2 4h-4zM12 26h2v4h-2zM18 26h2v4h-2z"/>',
  spear: '<path d="M2 30L19 13l-3-3L31 1l-9 15-3-3L6 33z"/>',
  shield: '<path d="M3 5l13-4 13 4c1 13-3 21-13 27C6 26 2 18 3 5z"/><path class="hole" d="M14.5 7h3v7h7v3h-7v10h-3V17h-7v-3h7z"/>',
  archer: '<path d="M8 1c18 5 18 25 0 30l-1-3c12-5 12-19 0-24z"/><path d="M8 2v28" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M1 14.5h22v-4l8 5.5-8 5.5v-4H1z"/>',
  bloat: '<path d="M12 1h8l1 6c8 2 11 8 10 14-1 8-8 11-15 11S2 29 1 21C0 15 3 9 11 7z"/><path class="hole" d="M7 17c5 4 13 4 18 0-3 9-15 9-18 0zM11 24l3 0-1 5zM18 24l3 0-1 5z"/>',
  fire: '<path d="M15 32C4 31 2 21 8 14c0 4 1 5 3 6C11 12 15 9 16 0c7 6 7 11 7 16 2-1 3-3 3-5 6 10 1 21-11 21z"/><path class="hole" d="M15 30c-5-1-5-6-1-10 0 3 1 4 3 5 1-2 1-3 1-5 5 5 2 10-3 10z"/>',
  butcher: '<path d="M13 32V11C8 15 4 15 1 13 3 9 3 5 1 1c5 2 9 2 12 1V0h5v2c3 1 7 1 12-1-2 4-2 8 0 12-3 2-7 2-12-2v21z"/>',
  first: '<path d="M16 2a8 8 0 0 1 5 14l8 5-2 11H5L3 21l8-5a8 8 0 0 1 5-14z"/><path class="hole" d="M8 8l17 3v3L8 11zM5 22l22 4v3L5 25z"/>',
};
export const emblem = (kind) => svg('32 33', EMBLEM[kind] ?? EMBLEM.bone, 'emblem');
export const kindOf = (c) => (c.forever && c.kind === 'bone' ? 'first' : c.kind);

const RELIC = {
  gate: '<path d="M6 4h20v3l-2 0v10l-16 7V7H6z"/>',
  spear: '<path d="M4 27L20 11l-2-3 10-5-5 10-3-2L6 29z"/>',
  scythe: '<path d="M8 29L15 8C9 6 5 9 2 14 3 5 14 0 27 6l-1 3-8-1-7 21z"/>',
};
/** 名器 id 由規則檔決定，用名字裡的字認圖。 */
export function relicIcon(id = '', name = '') {
  const s = `${id} ${name}`;
  const key = /鐮|scy|sick|回魂|return|soul/i.test(s) ? 'scythe' : /槍|spear|ember|燃/i.test(s) ? 'spear' : 'gate';
  return svg('32 32', RELIC[key], 'relic');
}

const link = (x, y, r = 0) => `<ellipse cx="${x}" cy="${y}" rx="7" ry="10" transform="rotate(${r} ${x} ${y})"/>`;
const edge = (x, y, r = 0) => `<path d="M${x} ${y - 9}v18" transform="rotate(${r} ${x} ${y})"/>`;
const HOOKLINE = 'M40 8v16c0 6 14 8 14 24 0 12-8 18-17 18-8 0-14-6-14-13';
const GEAR = {
  barb: `<g class="ln">${link(16, 16, -45)}${edge(27, 27, -45)}${link(40, 40, -45)}${edge(52, 52, -45)}${link(64, 64, -45)}</g><path d="M22 6l4 10 4-6zM6 24l10 2-5 5zM48 26l3 12 5-7zM28 50l12-1-6 6zM70 46l0 12 6-5zM52 72l12-1-7 7z"/>`,
  hot: `<g class="ln">${link(16, 24, -70)}${edge(30, 29, -70)}${link(44, 34, -70)}${edge(57, 39, -70)}${link(70, 44, -70)}</g><path class="hot" d="M20 74c-8-6-5-15 1-21 0 5 3 6 5 7 0-9 6-12 8-20 6 8 6 13 5 19 3-1 4-4 4-7 8 9 6 18-3 22zM54 74c-6-5-4-11 1-15 1 3 2 4 4 4 0-5 3-8 5-11 5 8 8 16 1 22z"/>`,
  long: `<g class="ln">${link(12, 14, -60)}${edge(23, 20, -70)}${link(36, 23, -85)}${edge(48, 25, -75)}${link(60, 31, -50)}${edge(66, 42, 0)}${link(60, 53, 45)}${edge(48, 59, 70)}${link(35, 61, 90)}${edge(22, 63, 80)}${link(11, 69, 50)}</g>`,
  fresh: `<path class="ln thick" d="${HOOKLINE}"/><path d="M16 50l7-13 6 14z"/><path class="hot" d="M58 48c6 9 10 13 10 19a10 10 0 0 1-20 0c0-6 5-11 10-19z"/>`,
  back: `<path class="ln thick" d="${HOOKLINE}"/><path d="M16 50l7-13 6 14z"/><path class="ln" d="M66 60c10-18 2-40-18-46"/><path d="M52 5l-9 8 11 6z"/>`,
  greed: `<path class="ln thick" d="M40 4v14M40 18c0 8 16 9 16 24 0 10-7 16-15 16M40 18c0 8-16 9-16 24 0 10 7 16 15 16"/><path d="M36 50l10 7-9 8zM12 40l11-8 5 14zM68 40l-11-8-5 14z"/><path class="hot" d="M40 66l3 6 7-1-5 5 1 4H34l1-4-5-5 7 1z"/>`,
  coffin: '<path d="M28 4h24l12 20-9 52H25L16 24z"/><path class="hole" d="M31 10h18l8 15-7 45H30l-7-45z"/><path d="M38 20h4v10h9v4h-9v22h-4V34h-9v-4h9z"/>',
  twin: `<path class="ln thick" d="M27 40a11 11 0 1 1-22 0 11 11 0 0 1 22 0zM75 40a11 11 0 1 1-22 0 11 11 0 0 1 22 0z"/><g class="ln">${edge(33, 40, 90)}${edge(47, 40, 90)}${link(40, 40, 90)}</g><path d="M40 4l8 14H32zM40 76l8-14H32z"/>`,
  light: '<path d="M18 22c-8-2-8-13 0-14 1-7 12-6 12 2l22 24 0 0c0 0 0 0 0 0l12 12c8-1 10 9 3 12 1 8-10 10-13 3L28 34c-5 2-10-3-10-12z"/><path class="ln" d="M58 8c-10 6-14 12-14 20M70 20c-8 1-14 5-18 11M14 66c8-1 14-6 18-13"/>',
};
/** 依名稱配圖，規則檔換 id 也不會掉圖。 */
export function gearIcon(id = '', name = '', slot = '') {
  const table = [['倒刺', 'barb'], ['燒紅', 'hot'], ['長鏈', 'long'], ['收屍', 'fresh'], ['回手', 'back'], ['貪', 'greed'], ['空棺', 'coffin'], ['雙頭', 'twin'], ['輕骨', 'light']];
  const hit = table.find(([word]) => name.includes(word)) ?? table.find(([, art]) => art === id);
  const fallback = { chain: 'long', hook: 'fresh', shackle: 'twin' }[slot] ?? 'long';
  return svg('80 80', GEAR[hit ? hit[1] : fallback], 'gear-icon');
}

/** 手腕上的一節鐵環：正面環與側面環交錯。 */
export function ringIcon(i) {
  return i % 2
    ? svg('14 34', '<path class="ring" d="M7 7v20" stroke-width="6"/>')
    : svg('26 34', '<ellipse class="ring" cx="13" cy="17" rx="9" ry="11" stroke-width="5.5"/>');
}

export const SHACKLE = svg('46 46', '<path class="ring" d="M23 6a17 17 0 1 0 .1 0z" stroke-width="7"/><path class="rivet" d="M18 0h10v11H18zM19 36h8v9h-8z"/>');
export const EMPTY_HOOK = svg('48 68', '<path class="iron" d="M24 0v14c0 5 10 7 10 17 0 7-5 11-11 11-5 0-9-4-9-9" fill="none" stroke-width="3.5"/><path class="tip" d="M10 35l4-9 5 9z"/>', 'corpse none');
export const PAUSE = svg('40 40', '<path d="M11 7l6-1 0 27-6 1zM24 6l6 1-1 26-6 1z"/>');
export const FULL = svg('40 40', '<path d="M5 5h12l-1 4-5 0 7 7-3 3-7-7 0 5-3 1zM35 35H23l1-4 5 0-7-7 3-3 7 7 0-5 3-1z"/>');
export const TURN = svg('120 120', '<path class="ln" d="M42 14h36v64H42z" stroke-dasharray="7 6"/><path d="M20 72h72l1 36-74 1z"/><path class="hole" d="M28 78h54v24H28z"/><path class="ln hotln" d="M88 26c14 4 20 16 17 30"/><path class="hot" d="M96 54l9 12 7-13z"/>');
