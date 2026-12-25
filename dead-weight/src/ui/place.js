// 名牌擺哪裡：夾在畫面內，並從按鈕與血條旁讓開。
/** x,y 是名牌左上角；zones 是不能壓到的矩形。strict 時真的沒地方放就回傳 null（寧可不顯示）。 */
export function clampTag(x, y, w, h, zones, area, strict = false) {
  const cx = (v) => Math.min(area.right - w, Math.max(area.left, v));
  const cy = (v) => Math.min(area.bottom - h, Math.max(area.top, v));
  const hit = (a, b) => zones.find((z) => a < z.right && a + w > z.left && b < z.bottom && b + h > z.top);
  x = cx(x);
  y = cy(y);
  if (!hit(x, y)) return { x, y };
  // 貼著每個障礙物的四邊試，挑離原位最近、又不壓到別人的
  let best = null;
  let far = Infinity;
  for (const z of zones) {
    for (const [a, b] of [[x, z.top - h - 1], [x, z.bottom + 1], [z.left - w - 1, y], [z.right + 1, y], [z.left - w - 1, z.top - h - 1], [z.right + 1, z.bottom + 1]]) {
      const px = cx(a);
      const py = cy(b);
      const d = Math.hypot(px - x, py - y);
      if (d < far && !hit(px, py)) {
        far = d;
        best = { x: px, y: py };
      }
    }
  }
  return best ?? (strict ? null : { x, y });
}
