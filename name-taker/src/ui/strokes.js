// 名牌上的筆畫：把 story.js 的中心線描成毛筆的樣子（起筆斜壓、中段收細、轉折頓一下、收筆回鋒，撇與鉤出鋒）。
// 圖錄大牌、字幕小牌、結算、門牌與撕名卡的記號都用這一份。純字串，不碰 DOM。
import { STROKES, WORD_IDS } from '../story.js';

const n1 = (v) => Math.round(v * 10) / 10;
const poly = (pts) => {
  let area = 0;
  pts.forEach(([x, y], i) => { const [u, v] = pts[(i + 1) % pts.length]; area += x * v - u * y; });
  const list = area < 0 ? [...pts].reverse() : pts; // 各塊轉向要一致，疊在一起才不會挖出洞
  const mid = (i) => { const [x, y] = list[i % list.length]; const [u, v] = list[(i + 1) % list.length]; return `${n1((x + u) / 2)} ${n1((y + v) / 2)}`; };
  return `M${mid(0)}${list.map((_, i) => `Q${list[(i + 1) % list.length].map(n1).join(' ')} ${mid(i + 1)}`).join('')}Z`; // 過每段中點的曲線，邊才是順的
};
/** 一個斜壓下去的筆頭：長軸朝 a 的橢圓。 */
const press = (x, y, long, wide, a) => poly(Array.from({ length: 14 }, (_, i) => {
  const t = (i / 14) * Math.PI * 2;
  const u = Math.cos(t) * long;
  const v = Math.sin(t) * wide;
  return [x + u * Math.cos(a) - v * Math.sin(a), y + u * Math.sin(a) + v * Math.cos(a)];
}));

/** 一筆的外形。 */
function shape(id) {
  const { w, p } = STROKES[id];
  const half = w * 0.62; // 中段會收細，粗的地方要壓得夠重
  const out = [];
  let seed = [...id].reduce((s, c) => s * 31 + c.charCodeAt(0), 7) >>> 0;
  const rough = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32 - 0.5; }; // 邊緣的毛，每一筆固定一種
  const soft = (k) => { // 彎得不多，不是轉折，不用頓
    const a = Math.atan2(p[k][1] - p[k - 1][1], p[k][0] - p[k - 1][0]);
    const b = Math.atan2(p[k + 1][1] - p[k][1], p[k + 1][0] - p[k][0]);
    return Math.abs(Math.sin((b - a) / 2)) < 0.38;
  };
  for (let k = 1; k < p.length; k++) {
    const [ax, ay] = p[k - 1];
    const [bx, by] = p[k];
    const len = Math.hypot(bx - ax, by - ay);
    const dx = (bx - ax) / len;
    const dy = (by - ay) / len;
    const end = k === p.length - 1;
    const sharp = end && dx < -0.25; // 往左去的最後一段：撇、鉤，越走越細
    const flat = Math.abs(dx) > Math.abs(dy); // 橫畫比直畫細
    const body = half * (flat ? 0.56 : 0.78);
    const from = k === 1 ? half * 0.8 : soft(k - 1) ? half * 0.8 : half * 0.98;
    const to = sharp ? 0.25 : end ? half * (flat ? 0.82 : 0.66) : soft(k) ? half * 0.8 : half * 0.9;
    const sides = [[], []];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const waist = sharp ? 1 - t ** 1.7 : Math.abs(2 * t - 1) ** 1.5;
      const r = sharp ? to + (from - to) * waist : body + ((t < 0.5 ? from : to) - body) * waist;
      const bow = Math.sin(Math.PI * t) * len * (sharp && len > 20 ? 0.05 : flat ? -0.014 : 0.012); // 不是拿尺畫的
      for (const s of [0, 1]) {
        const d = (s ? -1 : 1) * (r + rough() * half * 0.07) + bow;
        sides[s].push([ax + dx * len * t - dy * d, ay + dy * len * t + dx * d]);
      }
    }
    out.push(poly([...sides[0], ...sides[1].reverse()]));
    if (k === 1) out.push(press(ax + dx * 0.6, ay + dy * 0.6, half * 1.22, half * 0.72, 0.8)); // 起筆：筆尖從左上壓下來
    if (!end) out.push(soft(k) ? press(bx, by, half * 0.8, half * 0.8, 0) : press(bx, by, half * 1.25, half * 0.86, 0.95)); // 轉折：頓一下再走
    else if (!sharp) out.push(flat ? press(bx - dx * 1.5, by - dy * 1.5 + half * 0.14, half * 1.22, half * 0.76, 0.7) : press(bx - dx * 2, by - dy * 2, half * 1.15, half * 0.66, 1.75));
  }
  return out.join('');
}
const SHAPE = Object.fromEntries(WORD_IDS.map((id) => [id, shape(id)]));

/** 聽過的筆畫疊成一組；fresh＝剛亮起的那一筆。還沒有的不畫。 */
const inked = (ids, fresh) => WORD_IDS.filter((id) => ids.includes(id) || id === fresh)
  .map((id) => `<path class="ink${id === fresh ? ' fresh' : ''}" data-stroke="${id}" d="${SHAPE[id]}"/>`).join('');

/** 名牌：一塊掛著繩的牌，上面是已經有的筆畫。 */
export const namePlate = (ids = [], fresh = null) => `<svg class="nameplate" viewBox="-14 -34 128 150" aria-hidden="true">
  <path class="cord" d="M50-14C38-22 34-30 22-34M50-14C62-22 66-30 78-34"/>
  <path class="tagface" d="M-1-3L9-13H91L101-3V101L89 112H11L-1 101Z"/><path class="tagline" d="M4-1L11-8H89L96-1V99L87 107H13L4 99Z"/>
  <circle class="eyelet" cx="50" cy="-3" r="4.6"/>${inked(ids, fresh)}</svg>`;

/** 說過的話：逗號句號之後才換行，不把詞拆成兩半。 */
export const spoken = (line) => `「${line}」`.match(/[^，。、]+[，。、]*」?/g).map((s) => `<span>${s}</span>`).join('');

/** 單獨一筆，放大到填滿：門牌、撕名卡、圖錄的格子用。 */
export function strokeIcon(id, cls = '') {
  const { p } = STROKES[id];
  const xs = p.map((o) => o[0]);
  const ys = p.map((o) => o[1]);
  const size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 34) + 16;
  const x = (Math.max(...xs) + Math.min(...xs) - size) / 2;
  const y = (Math.max(...ys) + Math.min(...ys) - size) / 2;
  return `<svg class="ico stroke ${cls}" viewBox="${n1(x)} ${n1(y)} ${n1(size)} ${n1(size)}" aria-hidden="true"><path class="ink" d="${SHAPE[id]}"/></svg>`;
}
