// 介面用的筆刷與殘紙：開場時用畫布畫一次，當成 CSS 變數給各處當底圖。
function random(seed) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

/** 一筆乾刷：一根根筆毛，頭實尾枯。 */
function stroke(color, seed, { w = 640, h = 128, dry = 0.5 } = {}) {
  const [c, x] = canvas(w, h);
  const r = random(seed);
  const hairs = 90;
  x.strokeStyle = color;
  x.lineCap = 'round';
  const phase = r() * 6;
  for (let i = 0; i < hairs; i++) {
    const p = i / (hairs - 1);
    const edge = 1 - Math.abs(p * 2 - 1);
    const y0 = h * (0.1 + p * 0.8);
    const start = w * (0.015 + (1 - edge) * 0.03 + r() * 0.03);
    const end = w * (0.985 - (1 - edge) * 0.05 - r() * r() * 0.22 * dry);
    x.lineWidth = 1.4 + r() * 2.6;
    x.globalAlpha = 0.72 + r() * 0.28;
    x.beginPath();
    let pen = false;
    for (let s = 0; s <= 40; s++) {
      const q = s / 40;
      const px = start + (end - start) * q;
      const py = y0 + Math.sin(q * 3.4 + phase) * h * 0.035 + Math.sin(q * 17 + i) * 0.7;
      const gap = q > 0.62 && r() < (q - 0.62) * dry * 1.5;
      if (gap || !pen) x.moveTo(px, py);
      else x.lineTo(px, py);
      pen = !gap;
    }
    x.stroke();
  }
  return `url(${c.toDataURL('image/png')})`;
}

/** 掛牌：燒過邊的骨白殘紙。 */
function paper(seed) {
  const w = 360;
  const h = 440;
  const [c, x] = canvas(w, h);
  const r = random(seed);
  const pad = 12;
  const pts = [];
  const side = (x0, y0, x1, y1, n) => {
    for (let i = 0; i < n; i++) {
      const p = i / n;
      pts.push([x0 + (x1 - x0) * p + (r() - 0.5) * 9, y0 + (y1 - y0) * p + (r() - 0.5) * 9]);
    }
  };
  side(pad, pad, w - pad, pad, 26);
  side(w - pad, pad, w - pad, h - pad, 32);
  side(w - pad, h - pad, pad, h - pad, 26);
  side(pad, h - pad, pad, pad, 32);
  const outline = () => {
    x.beginPath();
    pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b)));
    x.closePath();
  };
  outline();
  const g = x.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#d9d2c2');
  g.addColorStop(0.6, '#c6bda9');
  g.addColorStop(1, '#978b77');
  x.fillStyle = g;
  x.fill();
  x.save();
  x.clip();
  for (let i = 0; i < 900; i++) {
    x.globalAlpha = r() * 0.1;
    x.fillStyle = r() < 0.6 ? '#3a2c20' : '#fff6e2';
    x.fillRect(r() * w, r() * h, 1 + r() * 26, 1 + r() * 1.6);
  }
  for (const [width, alpha] of [[44, 0.1], [24, 0.2], [11, 0.4], [5, 0.85]]) {
    x.globalAlpha = alpha;
    x.lineWidth = width;
    x.strokeStyle = '#150e0a';
    outline();
    x.stroke();
  }
  x.restore();
  return `url(${c.toDataURL('image/png')})`;
}

/** 標題左側那一大片墨：讓字在任何場景上都讀得到。 */
function wash() {
  const w = 720;
  const h = 480;
  const [c, x] = canvas(w, h);
  const r = random(5);
  x.lineCap = 'round';
  for (let i = 0; i < 210; i++) {
    const p = i / 209;
    const y = h * p;
    const end = w * (0.66 + Math.sin(p * 5 + 0.6) * 0.07 + (r() - 0.5) * 0.3);
    const g = x.createLinearGradient(0, 0, end, 0);
    g.addColorStop(0, 'rgba(14,11,10,.92)');
    g.addColorStop(0.6, 'rgba(14,11,10,.78)');
    g.addColorStop(1, 'rgba(14,11,10,.08)');
    x.strokeStyle = g;
    x.lineWidth = 2 + r() * 4;
    x.beginPath();
    x.moveTo(-10, y);
    x.quadraticCurveTo(w * 0.4, y - 26, end, y + 8);
    x.stroke();
  }
  return `url(${c.toDataURL('image/png')})`;
}

export function paint(root) {
  const set = (name, value) => root.style.setProperty(name, value);
  set('--ink', stroke('#14100e', 3));
  set('--ink2', stroke('#14100e', 11, { dry: 0.9 }));
  set('--red', stroke('#b5300f', 7));
  set('--hot', stroke('#e8541c', 7));
  set('--bone', stroke('#d6cfbf', 21));
  set('--paper1', paper(1));
  set('--paper2', paper(8));
  set('--paper3', paper(15));
  set('--wash', wash());
}
