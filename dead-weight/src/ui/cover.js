// 主視覺怎麼裁：填滿畫面，但鐵面具、燒紅的手銬與鏈子一定要在畫面裡。純函式，Node 可測。

/** ratio＝寬／高；keep＝一定要留在畫面內的範圍（0～1）；prefer＝兜帽到腳，放得下就一起留。 */
export const ART = {
  wide: { ratio: 16 / 9, keep: { left: 0.775, top: 0.325, right: 0.95, bottom: 0.985 }, prefer: { left: 0.57, top: 0.215, right: 0.955, bottom: 1 } },
  tall: { ratio: 9 / 16, keep: { left: 0.625, top: 0.51, right: 0.875, bottom: 0.795 }, prefer: { left: 0.45, top: 0.445, right: 0.98, bottom: 0.93 } },
};
export const artFor = (w, h) => (h > w ? 'tall' : 'wide');

/** 一個方向的位置：圖長 size、畫面長 view，讓 [a,b] 盡量置中，但不露出圖外。 */
function slide(size, view, keep, prefer) {
  const least = view - size; // 最多往負方向推這麼多
  const clamp = (v) => Math.min(0, Math.max(least, v));
  const span = (box) => (box[1] - box[0]) * size;
  const box = span(prefer) <= view ? prefer : keep;
  let at = clamp(view / 2 - ((box[0] + box[1]) / 2) * size);
  // 最後再確認一次 keep 完整
  at = Math.min(at, view - keep[1] * size);
  at = Math.max(at, -keep[0] * size);
  return clamp(at);
}

/**
 * 回傳圖在畫面上的位置 {x, y, w, h}（像素）。
 * 畫面扁到放不下時（例如 32:9），改成依高度縮小、靠右放，左邊露出的深色底由樣式漸層接上。
 */
export function placeArt(viewW, viewH, kind = artFor(viewW, viewH)) {
  const { ratio, keep, prefer } = ART[kind];
  let w = Math.max(viewW, viewH * ratio);
  const most = viewH / (keep.bottom - keep.top) * ratio;
  w = Math.min(w, most);
  const h = w / ratio;
  return {
    w,
    h,
    x: w < viewW ? viewW - w : slide(w, viewW, [keep.left, keep.right], [prefer.left, prefer.right]),
    y: slide(h, viewH, [keep.top, keep.bottom], [prefer.top, prefer.bottom]),
  };
}

export const MAX_SHIFT = 6; // 人物相對背景最多移這麼多像素，再多鏈子會和屍體的手脫開
/** 背景與人物這一刻各移多少像素。mx,my＝滑鼠位置 -1～1。 */
export function drift(t, mx = 0, my = 0) {
  const cap = (v) => Math.max(-1, Math.min(1, v));
  const px = cap(mx);
  const py = cap(my);
  return {
    back: { x: -px * 1.6, y: -py * 0.9 },
    figure: { x: px * 1.6 + Math.sin(t * 0.55) * 0.9, y: py * 0.7 + Math.sin(t * 1.15) * 1.5 },
  };
}
