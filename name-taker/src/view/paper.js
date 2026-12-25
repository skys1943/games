// 經卷的紙：直行的仿字筆畫、欄線、水漬與吸墨。人物與場景共用同一張，不依賴字型。
import { rng } from './stage-mats.js';

/** 畫一張可以四方連續的經紙；ink 墨色濃度、rows 每行字數 */
export function paperCanvas(S = 512, { cols = 9, rows = 12, seed = 11, ink = 0.8, red = 0.05 } = {}) {
  const c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d', { willReadFrequently: true }), r = rng(seed), W = S / cols, H = S / rows;
  x.fillStyle = '#cfc6a6'; x.fillRect(0, 0, S, S);
  const wrap = (fn) => { for (const ox of [0, -S, S]) for (const oy of [0, -S, S]) { x.save(); x.translate(ox, oy); fn(); x.restore(); } };
  // 水漬：一圈圈深色的邊
  for (let i = 0; i < 15; i++) { const px = r() * S, py = r() * S, R = (0.05 + r() * 0.16) * S, a = 0.1 + r() * 0.16; wrap(() => { const g = x.createRadialGradient(px, py, R * 0.2, px, py, R); g.addColorStop(0, `rgba(74,84,66,${a * 0.6})`); g.addColorStop(0.86, `rgba(70,74,54,${a})`); g.addColorStop(0.95, `rgba(46,48,36,${a * 1.5})`); g.addColorStop(1, 'rgba(60,60,40,0)'); x.fillStyle = g; x.fillRect(px - R, py - R, R * 2, R * 2); }); }
  x.strokeStyle = 'rgba(70,44,34,.4)'; x.lineWidth = Math.max(1, S / 420); for (let i = 0; i < cols; i++) { x.beginPath(); x.moveTo(i * W + 0.5, 0); x.lineTo(i * W + 0.5, S); x.stroke(); }
  // 仿字：每格幾筆橫豎撇捺，粗細有變化
  x.lineCap = 'round';
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    if (r() < 0.07) continue;
    const cx = (i + 0.5) * W, cy = (j + 0.5) * H, k = Math.min(W, H) * 0.37, isRed = r() < red;
    x.strokeStyle = isRed ? 'rgba(150,22,14,.95)' : `rgba(14,18,19,${ink * (0.7 + r() * 0.35)})`;
    const line = (x0, y0, x1, y1, w) => { x.lineWidth = w * k * 0.27; x.beginPath(); x.moveTo(cx + x0 * k, cy + y0 * k); x.quadraticCurveTo(cx + (x0 + x1) / 2 * k + (r() - 0.5) * k * 0.3, cy + (y0 + y1) / 2 * k + (r() - 0.5) * k * 0.2, cx + x1 * k, cy + y1 * k); x.stroke(); };
    const n = 1 + Math.floor(r() * 3); for (let q = 0; q < n; q++) { const y = -0.8 + (q + r() * 0.5) * 1.6 / n; line(-0.8 + r() * 0.4, y, 0.8 - r() * 0.4, y - 0.08, 0.7 + r() * 0.3); }
    if (r() < 0.8) line((r() - 0.5) * 0.7, -0.95, (r() - 0.5) * 0.5, 0.95, 1.1);
    if (r() < 0.65) line(0, 0, -0.85, 0.9, 0.9); if (r() < 0.65) line(0.05, 0, 0.9, 0.85, 1.2); if (r() < 0.4) line(-0.75, -0.6, -0.75, 0.6, 0.9); if (r() < 0.4) line(0.75, -0.6, 0.72, 0.65, 0.9);
  }
  // 墨暈開
  for (let i = 0; i < 9; i++) { const px = r() * S, py = r() * S, R = (0.015 + r() * 0.06) * S; wrap(() => { const g = x.createRadialGradient(px, py, 0, px, py, R); g.addColorStop(0, 'rgba(12,18,20,.75)'); g.addColorStop(0.6, 'rgba(12,18,20,.4)'); g.addColorStop(1, 'rgba(12,18,20,0)'); x.fillStyle = g; x.fillRect(px - R, py - R, R * 2, R * 2); }); }
  return c;
}
