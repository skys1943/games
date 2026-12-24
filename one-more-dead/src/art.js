// 所有圖都在這裡用程式畫好（離屏畫布），戰場每幀只貼圖。
// 單位座標：腳底 (0,0)，人高約 100，臉朝右。
export const CELL = { x: -84, y: -198, w: 190, h: 210 };
// 兵種小圖示（24×24 線條），HUD 與軍旗共用
export const GLYPHS = { spear: 'M4 20 16 8M14 4h6v6h-4l-2-2z', horse: 'M6 21c0-5 3-6 3-9L6 13l-2-3 6-5 1-3 3 3c4 2 6 7 5 16', bow: 'M7 3c13 3 13 15 0 18zM3 12h15M15 9l3 3-3 3' };
const TAU = Math.PI * 2;
export function canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }
export function rng(s) { return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// 兩端粗細不同的肢體
function limb(c, ax, ay, bx, by, wa, wb) {
  const a = Math.atan2(by - ay, bx - ax), s = Math.sin(a), k = Math.cos(a);
  c.beginPath(); c.moveTo(ax - s * wa, ay + k * wa); c.lineTo(bx - s * wb, by + k * wb); c.arc(bx, by, wb, a + Math.PI / 2, a - Math.PI / 2, true); c.lineTo(ax + s * wa, ay - k * wa); c.arc(ax, ay, wa, a - Math.PI / 2, a + Math.PI / 2, true); c.fill();
}
function poly(c, p) { c.beginPath(); p.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); c.fill(); }
function leg(c, hx, hy, a, bend, w = 1) {
  const kx = hx + Math.sin(a) * 25, ky = hy + Math.cos(a) * 25, b = a - bend, fx = kx + Math.sin(b) * 24, fy = ky + Math.cos(b) * 24;
  limb(c, hx, hy, kx, ky, 4.6 * w, 3 * w); limb(c, kx, ky, fx, fy, 2.9 * w, 1.7 * w); poly(c, [[fx - 2.5, fy - 2], [fx + 2, fy - 2.5], [fx + 8, fy + 1.5], [fx - 3, fy + 1.8]]);
}
const WALK = [[.42, .1, -.38, .3], [.15, .05, -.1, .55], [-.38, .3, .42, .1], [-.1, .55, .15, .05]];
function cape(c, sway, len = 1) {
  c.beginPath(); c.moveTo(6, -83); c.quadraticCurveTo(-9, -84, -11, -72); c.quadraticCurveTo(-15 - sway, -48, -19 - sway * 2, -22 * (2 - len));
  const b = -14 * (2 - len); c.lineTo(-15 - sway * 1.6, b - 8); c.lineTo(-13 - sway * 1.4, b + 2); c.lineTo(-8 - sway, b - 11); c.lineTo(-5 - sway, b - 1); c.lineTo(-1, b - 14); c.lineTo(3, b - 9); c.quadraticCurveTo(8, -55, 8, -76); c.closePath(); c.fill();
}
function torso(c) { poly(c, [[-8, -81], [1, -85], [9, -80], [9, -66], [6, -52], [8, -40], [3, -34], [-2, -39], [-7, -33], [-7, -52], [-9, -68]]); }
function spearman(c, f) {
  const atk = f === 5, w = f > 0 && f < 5 ? WALK[f - 1] : atk ? [.6, .25, -.5, .1] : [.16, .06, -.14, .04], lean = atk ? .2 : f ? .05 : 0;
  leg(c, -2, -48, w[2], w[3]); leg(c, 2, -48, w[0], w[1]);
  c.save(); c.translate(0, -48); c.rotate(lean); c.translate(0, 48);
  cape(c, f ? 5 : 1, 1); torso(c);
  // 盔：尖頂護鼻盔加鎖子甲護頸
  limb(c, 2, -82, 4, -88, 3.4, 3.2); c.beginPath(); c.ellipse(4.5, -91, 5.2, 6.6, .1, 0, TAU); c.fill(); poly(c, [[-2, -91], [0, -99], [4.5, -107], [9, -98], [11, -91]]); poly(c, [[-2, -92], [-5, -80], [4, -80], [3, -90]]); poly(c, [[-3, -92.5], [12, -92.5], [12, -90.6], [-3, -90.6]]);
  if (atk) { limb(c, 5, -77, 20, -70, 3.4, 2.4); limb(c, 20, -70, 36, -73, 2.4, 1.8); limb(c, -26, -66, 78, -77, 1.1, 1.0); poly(c, [[76, -80], [98, -79.5], [77, -73.5]]); }
  else { limb(c, 7, -77, 14, -64, 3.4, 2.5); limb(c, 14, -64, 20, -73, 2.4, 1.8); limb(c, 15, -4, 23, -140, 1.1, 1.0); poly(c, [[19.8, -139], [24.4, -164], [26.6, -138.6]]); poly(c, [[18, -136], [28, -135.4], [28, -133.6], [18, -134.4]]); poly(c, [[23, -132], [9, -127], [13, -121], [6, -115], [22, -118]]); }
  // 鳶盾
  c.save(); c.translate(atk ? 14 : -5, -58); c.rotate(atk ? .1 : .06); c.beginPath(); c.moveTo(-9, -15); c.quadraticCurveTo(0, -21, 9, -15); c.quadraticCurveTo(9, 6, 0, 27); c.quadraticCurveTo(-9, 6, -9, -15); c.fill(); c.restore();
  c.restore(); return [7.6 + (atk ? 9 : f ? 2.5 : 0), -89 + (atk ? 1.5 : 0)];
}
function bowman(c, f) {
  const atk = f === 5, w = f > 0 && f < 5 ? WALK[f - 1] : atk ? [.42, .05, -.36, .05] : [.2, .08, -.12, .04];
  leg(c, -2, -48, w[2], w[3], .92); leg(c, 2, -48, w[0], w[1], .92);
  c.save(); c.translate(0, -48); c.rotate(atk ? -.05 : f ? .07 : .02); c.translate(0, 48);
  // 箭袋
  limb(c, -9, -52, -17, -84, 3.2, 3.9); for (const i of [-1, 0, 1]) { const x = -18.5 + i * 2.3, y = -91 + Math.abs(i) * 1.5; limb(c, x + 1.5, -82, x, y, .6, .6); poly(c, [[x - .9, y + 3], [x - 1.7, y - 3], [x + .6, y - 4.5], [x + 1.1, y + 2]]); }
  cape(c, f ? 6 : 2, .84); torso(c);
  // 兜帽
  c.beginPath(); c.moveTo(-9, -78); c.quadraticCurveTo(-8, -97, 1, -101); c.quadraticCurveTo(5, -106, 1, -108); c.quadraticCurveTo(13, -104, 12, -92); c.lineTo(10, -84); c.lineTo(8, -77); c.closePath(); c.fill();
  const bx = atk ? 32 : 22, by = -76 + (atk ? 0 : 14), r = atk ? 0 : .12;
  if (atk) { limb(c, 6, -78, 31, -77, 3, 1.8); limb(c, -4, -78, -12, -72, 3, 2.3); limb(c, -12, -72, 3, -80, 2.3, 1.7); limb(c, 0, -80.5, 46, -79, .8, .8); poly(c, [[44, -82], [54, -79], [44, -76]]); }
  else { limb(c, 7, -77, 12, -63, 3, 2.3); limb(c, 12, -63, 22, -61, 2.3, 1.8); }
  c.save(); c.translate(bx, by); c.rotate(r); c.lineWidth = 2.5; c.lineCap = 'round'; c.beginPath(); c.moveTo(-9, -47); c.quadraticCurveTo(-3, -41, 1, -24); c.quadraticCurveTo(5, 0, 1, 24); c.quadraticCurveTo(-3, 41, -9, 47); c.stroke(); c.lineWidth = .8; c.beginPath(); c.moveTo(-9, -47); c.lineTo(atk ? -29 : -9, atk ? -4 : 0); c.lineTo(-9, 47); c.stroke(); c.restore();
  c.restore(); return [8 + (f && !atk ? 2 : 0), -92];
}
const GALLOP = [[.75, -.5, -.7, .55], [.25, .2, -.2, -.35], [-.45, .85, .55, -.5], [.1, .6, .2, .1]];
function horseLeg(c, x, y, a, front) { const kx = x + Math.sin(a) * 26, ky = y + Math.cos(a) * 26, b = a + (front ? -.35 : .12) - Math.abs(a) * .55, fx = kx + Math.sin(b) * 28, fy = Math.min(-1, ky + Math.cos(b) * 28); limb(c, x, y, kx, ky, front ? 5 : 6.6, 2.5); limb(c, kx, ky, fx, fy, 2.3, 1.6); poly(c, [[fx - 2.4, fy - 2], [fx + 2.4, fy - 2.5], [fx + 5, fy + 2], [fx - 3, fy + 2]]); }
function horseman(c, f, king) {
  const atk = f === 5, g = f > 0 && f < 5 ? GALLOP[f - 1] : atk ? [1, .7, -.5, -.25] : [.1, -.06, .1, -.14], up = atk ? -.13 : 0;
  c.save(); c.translate(-26, -50); c.rotate(up); c.translate(26, 50);
  horseLeg(c, -31, -54, g[2]); horseLeg(c, 25, -52, g[1], 1); horseLeg(c, -27, -54, g[3]); horseLeg(c, 28, -52, g[0], 1);
  // 馬身
  c.beginPath(); c.moveTo(-40, -62); c.bezierCurveTo(-41, -76, -28, -80, -14, -76); c.bezierCurveTo(-2, -73, 10, -75, 20, -80); c.bezierCurveTo(30, -87, 36, -98, 41, -108); c.lineTo(43, -118); c.lineTo(47, -110); c.bezierCurveTo(53, -107, 60, -95, 66, -88); c.bezierCurveTo(68, -84, 65, -80, 61, -81); c.bezierCurveTo(55, -85, 51, -88, 48, -90); c.bezierCurveTo(45, -78, 41, -66, 37, -57); c.bezierCurveTo(31, -45, 18, -45, 6, -47); c.bezierCurveTo(-8, -52, -18, -52, -26, -47); c.bezierCurveTo(-36, -46, -40, -53, -40, -62); c.fill();
  // 鬃、尾、破馬衣
  c.beginPath(); c.moveTo(43, -112); for (let i = 0; i < 6; i++) c.lineTo(34 - i * 4.5 - (i % 2 ? 0 : 7), -106 + i * 6); c.lineTo(22, -76); c.lineTo(40, -98); c.fill();
  c.beginPath(); c.moveTo(-38, -72); c.quadraticCurveTo(-52, -72, -57 - (f ? 9 : 0), -48 - (f ? 9 : 0)); c.lineTo(-59 - (f ? 12 : 0), -28 - (f ? 14 : 0)); c.lineTo(-52, -36); c.lineTo(-49, -26); c.quadraticCurveTo(-46, -52, -36, -60); c.fill();
  poly(c, [[-37, -72], [-10, -76], [22, -78], [35, -64], [33, -36], [28, -44], [24, -32], [18, -46], [10, -42], [2, -48], [-9, -40], [-15, -47], [-22, -34], [-28, -43], [-35, -34], [-39, -56]]);
  // 騎士
  limb(c, -2, -76, 9, -60, 5, 3.4); limb(c, 9, -60, 5, -40, 3.2, 2); poly(c, [[2, -41], [13, -39], [13, -36.5], [2, -37]]);
  c.save(); c.translate(-3, -26); if (king) { c.translate(0, -8); c.scale(1.14, 1.14); }
  const s = f ? 9 : 3; c.beginPath(); c.moveTo(5, -84); c.quadraticCurveTo(-9, -86, -12, -72); c.quadraticCurveTo(-20 - s, -58, -30 - s * 1.6, -38); c.lineTo(-25 - s, -40); c.lineTo(-24 - s, -28); c.lineTo(-16, -40); c.lineTo(-10, -32); c.lineTo(6, -48); c.closePath(); c.fill();
  torso(c); limb(c, 2, -82, 4, -88, 3.4, 3.2); c.beginPath(); c.ellipse(4.5, -91, 5.4, 6.8, .1, 0, TAU); c.fill(); poly(c, [[-2, -88], [-2, -97], [4, -100], [11, -96], [12, -87], [6, -83]]);
  if (king) poly(c, [[-4, -95], [-7, -112], [-1.5, -103], [1, -119], [4.5, -104], [9, -119], [10.5, -103], [16, -111], [12.5, -95]]);
  else { c.beginPath(); c.moveTo(3, -98); c.quadraticCurveTo(-2, -112, -13, -106); c.quadraticCurveTo(-8, -104, -9, -96); c.quadraticCurveTo(-4, -102, 1, -96); c.fill(); }
  limb(c, 6, -77, 15, -67, 3.4, 2.4); limb(c, 15, -67, 22, -72, 2.4, 1.9);
  if (atk) { limb(c, -22, -66, 84, -70, 1.3, 1.1); poly(c, [[82, -73], [104, -70], [82, -67]]); } else if (king) { limb(c, 21, -70, 33, -118, 1.7, 2.6); poly(c, [[30, -118], [36, -148], [39, -115]]); poly(c, [[17, -77], [30, -74], [29, -71], [17, -73]]); }
  else { limb(c, 14, -48, 38, -134, 1.2, 1.1); poly(c, [[35, -133], [44, -152], [40.8, -131]]); poly(c, [[37, -129], [22, -130], [26, -123], [18, -119], [33, -113]]); }
  c.restore(); c.restore();
  const px = 4.7, py = -115; return king ? (atk ? [-6.9, -142] : [5, -139]) : atk ? [-3.7, -118.5] : [px, py];
}
const DRAW = { spear: spearman, bow: bowman, horse: horseman, king: (c, f) => horseman(c, f, true) };

// side：0 我方（青綠眼）、1 敵方（暗紅眼）、2 屍體（無眼光）、3 剛站起來（魂火照亮）、4 卡片圖示、5／6 我方第二排與更後排（隔著夜霧，較亮）
const RIM = ['#aab6c6', '#c26a4c', '#a08d95', '#6dffdc', '#ffc49a', '#a3b4c8', '#9fb2c6'], EYE = ['#5dffd8', '#ff5a32', null, '#5dffd8', '#ffb060', '#5dffd8', '#5dffd8'], BODY = ['#10141b', '#160c0f', '#1c171e', '#0f4a42', '#a34a38', '#28303d', '#434b59'];
function sprite(type, side, f, px) {
  const k = px / 100, w = CELL.w * k, h = CELL.h * k, sil = canvas(w, h), s = sil.getContext('2d');
  s.scale(k, k); s.translate(-CELL.x, -CELL.y); s.fillStyle = s.strokeStyle = '#000'; const eye = DRAW[type](s, f);
  const tint = (col, col2) => { const t = canvas(w, h), g = t.getContext('2d'); g.drawImage(sil, 0, 0); g.globalCompositeOperation = 'source-in'; if (col2) { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, col); q.addColorStop(1, col2); g.fillStyle = q; } else g.fillStyle = col; g.fillRect(0, 0, w, h); return t; };
  const out = canvas(w, h), o = out.getContext('2d'), d = Math.max(.6, px / 100), rim = tint(RIM[side], side > 2 ? RIM[side] : 'rgba(60,52,68,.6)');
  o.globalAlpha = .8; o.drawImage(rim, d * .9, -d * .9); o.globalAlpha = 1; o.drawImage(rim, -d * .4, -d * .8);
  o.drawImage(tint(BODY[side], side === 4 ? '#55211f' : side === 3 ? '#07211f' : side === 5 ? '#141821' : side === 6 ? '#2a2f3b' : '#050508'), 0, 0);
  if (EYE[side]) { const x = (eye[0] - CELL.x) * k, y = (eye[1] - CELL.y) * k, r = 11 * k, g = o.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, EYE[side] + 'cc'); g.addColorStop(.3, EYE[side] + '55'); g.addColorStop(1, EYE[side] + '00'); o.fillStyle = g; o.fillRect(x - r, y - r, r * 2, r * 2); o.fillStyle = side ? '#ffc08a' : '#e4fff7'; o.beginPath(); o.ellipse(x, y, 2.3 * k, 1.35 * k, 0, 0, TAU); o.fill(); }
  return out;
}
export function makeSprites(maxPx) {
  const sizes = [maxPx, maxPx / 2, maxPx / 4].map(v => Math.max(12, Math.round(v))), cache = new Map();
  return { sizes, get(type, side, f, px) { const l = px > sizes[1] * 1.05 ? 0 : px > sizes[2] * 1.05 ? 1 : 2, k = type + side + f + l; let v = cache.get(k); if (!v) cache.set(k, v = sprite(type, side, f, sizes[l])); return v; }, warm() { for (const t of ['spear', 'horse', 'bow']) for (const s of [0, 1]) for (let f = 0; f < 6; f++) this.get(t, s, f, sizes[1]); } };
}

// 遠處的人海：一條預先畫好的密集剪影
export function crowdStrip(side, px, w, seed) {
  const r = rng(seed), h = px * 1.75, c = canvas(w, h), g = c.getContext('2d'), set = makeSprites(px * 2), n = Math.round(w / (px * .2));
  for (let row = 0; row < 3; row++) for (let i = 0; i < n / 2; i++) { const t = r() < .5 ? 'spear' : r() < .5 ? 'bow' : 'horse', s = px * (.72 + row * .12) / 100, im = set.get(t, side, 0, px * 2), x = (i + r()) / (n / 2) * w, y = h - px * .3 + row * px * .12; g.save(); g.translate(x, y); if (r() < .5) g.scale(-1, 1); g.drawImage(im, CELL.x * s, CELL.y * s, CELL.w * s, CELL.h * s); g.restore(); }
  g.globalCompositeOperation = 'destination-in'; const q = g.createLinearGradient(0, 0, w, 0); q.addColorStop(0, '#0000'); q.addColorStop(.1, '#000'); q.addColorStop(.9, '#000'); q.addColorStop(1, '#0000'); g.fillStyle = q; g.fillRect(0, 0, w, h); return c;
}

export function flameFrames(col = [70, 255, 208], n = 8) {
  const out = []; for (let i = 0; i < n; i++) {
    const c = canvas(64, 128), g = c.getContext('2d'), a = i / n * TAU; g.globalCompositeOperation = 'lighter';
    const glow = g.createRadialGradient(32, 98, 0, 32, 98, 30); glow.addColorStop(0, `rgba(${col},.42)`); glow.addColorStop(1, `rgba(${col},0)`); g.fillStyle = glow; g.fillRect(0, 0, 64, 128);
    for (const [wd, ht, al] of [[13, 98, .3], [8.5, 74, .5], [4.6, 46, .85]]) { const sx = Math.sin(a) * 6, sy = Math.sin(a + 2) * 5, q = g.createLinearGradient(0, 118, 0, 118 - ht); q.addColorStop(0, `rgba(${wd < 5 ? '235,255,249' : col},${al})`); q.addColorStop(.55, `rgba(${col},${al * .7})`); q.addColorStop(1, `rgba(${col},0)`); g.fillStyle = q; g.beginPath(); g.moveTo(32, 118); g.bezierCurveTo(32 - wd * 1.7, 110, 32 - wd + sy, 118 - ht * .5, 32 + sx, 118 - ht); g.bezierCurveTo(32 + wd * .5 + sx * .3, 118 - ht * .55, 32 + wd * 1.7 + sy * .4, 112, 32, 118); g.fill(); }
    out.push(c);
  } return out;
}
export function dot(rgb, s = 32) { const c = canvas(s, s), g = c.getContext('2d'), q = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); q.addColorStop(0, `rgba(${rgb},1)`); q.addColorStop(.25, `rgba(${rgb},.55)`); q.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = q; g.fillRect(0, 0, s, s); return c; }
// 柔軟不規則的霧與雲
export function mist(w, h, rgb, a, seed) { const r = rng(seed), c = canvas(w, h), g = c.getContext('2d'); for (let i = 0; i < 46; i++) { const rx = w * (.07 + r() * .13), ry = h * (.14 + r() * .2), x = rx + r() * (w - rx * 2), y = ry + r() * (h - ry * 2); g.save(); g.translate(x, y); g.scale(rx, ry); const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, `rgba(${rgb},${a * (.4 + r() * .6)})`); q.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); g.restore(); } return c; }

function moon(px) {
  const c = canvas(px * 2.6, px * 2.6), g = c.getContext('2d'), m = px * 1.3, R = px / 2, r = rng(7);
  let q = g.createRadialGradient(m, m, R * .9, m, m, m); q.addColorStop(0, 'rgba(226,74,50,.5)'); q.addColorStop(.3, 'rgba(180,44,38,.2)'); q.addColorStop(1, 'rgba(150,30,34,0)'); g.fillStyle = q; g.fillRect(0, 0, m * 2, m * 2);
  g.save(); g.beginPath(); g.arc(m, m, R, 0, TAU); g.clip(); q = g.createRadialGradient(m - R * .3, m - R * .35, 0, m, m, R * 1.15); q.addColorStop(0, '#f0a37c'); q.addColorStop(.45, '#d25a41'); q.addColorStop(1, '#6d1a20'); g.fillStyle = q; g.fillRect(0, 0, m * 2, m * 2);
  for (let i = 0; i < 60; i++) { const a = r() * TAU, d = Math.sqrt(r()) * R * .95, s = R * (.03 + r() * r() * .3), x = m + Math.cos(a) * d, y = m + Math.sin(a) * d; q = g.createRadialGradient(x, y, 0, x, y, s); const al = .06 + r() * .17; q.addColorStop(0, `rgba(74,14,20,${al})`); q.addColorStop(.75, `rgba(74,14,20,${al * .8})`); q.addColorStop(1, 'rgba(74,14,20,0)'); g.fillStyle = q; g.beginPath(); g.ellipse(x, y, s * 1.3, s, a, 0, TAU); g.fill(); }
  g.restore(); return c;
}
function tree(c, r, x, y, h, lean) { // 枯樹：遞迴細枝
  c.lineCap = 'round'; const go = (x, y, a, l, w, n) => { const mx = x + Math.cos(a) * l * .5 + (r() - .5) * l * .16, my = y + Math.sin(a) * l * .5, ex = x + Math.cos(a + (r() - .5) * .3) * l, ey = y + Math.sin(a) * l; c.lineWidth = w; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(mx, my, ex, ey); c.stroke(); if (n) { const k = n > 3 ? 2 : 2 + (r() < .5); for (let i = 0; i < k; i++) go(ex, ey, a + (i / (k - 1) - .5) * (1 + r() * .7) + (r() - .5) * .3, l * (.6 + r() * .2), w * .58, n - 1); } };
  go(x, y, -Math.PI / 2 + lean, h * .36, h * .055, 5); poly(c, [[x - h * .05, y + 3], [x - h * .024, y - h * .1], [x + h * .024, y - h * .1], [x + h * .06, y + 3]]);
}
function tower(c, x, y, w, h, roof) { c.fillRect(x - w / 2, y - h, w, h + 2); c.fillRect(x - w * .62, y - h, w * 1.24, w * .32); if (roof) poly(c, [[x - w * .66, y - h], [x, y - h - w * roof], [x + w * .66, y - h]]); else for (let i = 0; i < 4; i++) c.fillRect(x - w * .62 + i * w * .35, y - h - w * .2, w * .19, w * .22); }
function castle(k) { // k＝高度像素；回傳圖、火把位置、旗桿位置
  const w = k * 2.4, c = canvas(w, k), g = c.getContext('2d'), m = w / 2, b = k, u = k / 100; g.fillStyle = '#170b12';
  poly(g, [[0, b], [w * .12, b - 9 * u], [w * .27, b - 21 * u], [m, b - 29 * u], [w * .74, b - 21 * u], [w * .9, b - 8 * u], [w, b]]);
  const T = [[0, 9, 68, 3], [-13, 7, 56, 2.6], [13, 6.4, 60, 3], [-25, 8, 42, 2.1], [25, 7, 45, 2.6], [-39, 7, 34, 1.9], [39, 8, 33, 0], [-55, 6, 25, 2], [55, 6, 24, 1.8], [6, 4, 76, 3.2], [-6.5, 3.6, 71, 3.2], [-71, 6, 15, 0], [72, 5, 15, 1.6]], fire = [], flag = [];
  for (const [x, tw, h, rf] of T) { tower(g, m + x * u, b - 6 * u, tw * u, h * u * .92, rf); const top = b - 6 * u - h * u * .92 - (rf ? tw * u * rf : tw * u * .2); flag.push([m + x * u, top]); for (let i = 0; i < 3; i++) if (h * .92 * (.3 + i * .25) > 16) fire.push([m + (x + (i % 2 ? .22 : -.2) * tw) * u, b - 6 * u - h * u * .92 * (.36 + i * .25)]); }
  g.fillRect(m - 58 * u, b - 24 * u, 116 * u, 24 * u); for (let i = 0; i < 30; i++) g.fillRect(m + (-58 + i * 4) * u, b - 26.4 * u, 2.3 * u, 3 * u);
  for (let i = 0; i < 20; i++) fire.push([m + (-55 + i * 5.8) * u, b - 20 * u + (i % 3) * 3 * u]);
  // 迎月邊緣
  const e = canvas(w, k), q = e.getContext('2d'); q.drawImage(c, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = '#d0604a'; q.fillRect(0, 0, w, k); const o = canvas(w, k), z = o.getContext('2d'); z.globalAlpha = .75; z.drawImage(e, 0, -1); z.globalAlpha = 1; z.drawImage(c, 0, .4); z.globalCompositeOperation = 'source-atop'; const l = z.createLinearGradient(0, b - 40 * u, 0, b); l.addColorStop(0, 'rgba(112,44,50,0)'); l.addColorStop(1, 'rgba(112,48,56,.5)'); z.fillStyle = l; z.fillRect(0, 0, w, k);
  z.globalCompositeOperation = 'source-over'; z.fillStyle = '#050305'; z.beginPath(); z.moveTo(m - 5 * u, b); z.lineTo(m - 5 * u, b - 10 * u); z.quadraticCurveTo(m, b - 18 * u, m + 5 * u, b - 10 * u); z.lineTo(m + 5 * u, b); z.fill();
  const r = rng(5); const ord = a => a.map(v => [r(), v]).sort((p, q) => p[0] - q[0]).map(v => v[1]); return { img: o, w, h: k, fire: ord(fire), flag: ord(flag) };
}
function rimmed(w, h, body, rim, paint) { const c = canvas(w, h), g = c.getContext('2d'); g.fillStyle = g.strokeStyle = '#000'; paint(g); const mk = col => { const t = canvas(w, h), q = t.getContext('2d'); q.drawImage(c, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = col; q.fillRect(0, 0, w, h); return t; }, o = canvas(w, h), z = o.getContext('2d'); z.globalAlpha = .6; z.drawImage(mk(rim), 0, -1.3); z.globalAlpha = 1; z.drawImage(mk(body), 0, 0); return o; }
function grave(c, r, x, y, s) { c.save(); c.translate(x, y); c.rotate((r() - .5) * .3); const t = r(); if (t < .4) { c.beginPath(); c.moveTo(-s * .3, 2); c.lineTo(-s * .3, -s * .6); c.arc(0, -s * .6, s * .3, Math.PI, 0); c.lineTo(s * .3, 2); c.fill(); } else if (t < .75) { c.fillRect(-s * .08, -s * 1.1, s * .16, s * 1.12); c.fillRect(-s * .34, -s * .82, s * .68, s * .15); } else { c.fillRect(-s * .045, -s * 1.15, s * .07, s * 1.17); poly(c, [[-s * .3, -s * .9], [s * .28, -s * .84], [s * .27, -s * .74], [-s * .3, -s * .8]]); } c.restore(); }

// 整個場景的靜態層，尺寸改變時才重畫。所有座標都是裝置像素
export function makeScene(W, H, f, dpr) {
  const { x: fx, y: fy, w: fw, h: fh, horizon: hz } = f, P = Math.round(24 * dpr), r = rng(11), cx = fx + fw / 2, S = {};
  let c = canvas(W, H), g = c.getContext('2d'), q = g.createLinearGradient(0, 0, 0, hz); q.addColorStop(0, '#0a0913'); q.addColorStop(.45, '#24121f'); q.addColorStop(.8, '#57222b'); q.addColorStop(1, '#8a3f39'); g.fillStyle = q; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(255,220,200,${r() * .4})`; const s = dpr * (.5 + r() * .7); g.fillRect(r() * W, r() * hz * .6, s, s); }
  const sky = hz - fy, mp = Math.min(sky * 1.1, fw * .5), mo = moon(mp), my = hz - sky * .56; S.moonX = cx + fw * .1; g.drawImage(mo, S.moonX - mo.width / 2, my - mo.height / 2);
  // 橫過月面的薄雲
  for (const [y, a, k] of [[.1, .5, 1.3], [.34, .55, 1], [-.32, .35, .9]]) { const cl = mist(Math.min(W, fw * 1.5), mp * .2, '32,14,24', a, 20 + k * 9); g.drawImage(cl, cx - cl.width / 2 + (k - 1) * fw * .6, my + mp * y); }
  S.sky = c;
  // 遠：山稜、枯林、王城
  c = canvas(W + P * 2, hz + 4 * dpr); g = c.getContext('2d'); g.fillStyle = '#43202c'; const far = [[0, hz + 9]]; for (let i = 0; i <= 40; i++) far.push([i / 40 * (W + P * 2), hz - sky * (.1 + .13 * Math.abs(Math.sin(i * .55 + 1)) + r() * .035)]); far.push([W + P * 2, hz + 9]); poly(g, far);
  g.fillStyle = g.strokeStyle = '#2c1520'; for (let i = 0; i < 16 * Math.max(1, W / H * 1.4); i++) { const x = r() * (W + P * 2), off = Math.abs(x - P - cx) / fw; if (off > .3) tree(g, r, x, hz + 2, sky * (.18 + r() * .16), (r() - .5) * .3); }
  S.far = c; S.castle = castle(Math.min(sky * .82, fw * .42)); S.castleX = cx;
  // 地面：霧光地平線、向王城收束的路
  c = canvas(W, H - hz + 8); g = c.getContext('2d'); const gh = H - hz, fb = fy + fh - hz; q = g.createLinearGradient(0, 0, 0, gh); q.addColorStop(0, '#7d3c3a'); q.addColorStop(Math.min(.9, fb / gh * .22), '#4e2f38'); q.addColorStop(Math.min(.94, fb / gh * .6), '#322835'); q.addColorStop(Math.min(.97, fb / gh), '#1b1822'); q.addColorStop(1, '#0a090e'); g.fillStyle = q; g.fillRect(0, 0, W, gh + 9);
  q = g.createLinearGradient(0, 0, 0, fb); q.addColorStop(0, 'rgba(226,128,94,.085)'); q.addColorStop(.6, 'rgba(150,108,110,.03)'); q.addColorStop(1, 'rgba(120,96,110,0)'); g.fillStyle = q; for (let i = 1; i <= 9; i++) { const e = fw * i / 9; g.beginPath(); g.moveTo(cx - e * .02, 0); g.bezierCurveTo(cx - e * .08, fb * .22, cx - e * .03, fb * .4, cx - e * .36, fb * 1.1); g.lineTo(cx + e * .36, fb * 1.1); g.bezierCurveTo(cx + e * .18, fb * .42, cx + e * .04, fb * .22, cx + e * .02, 0); g.fill(); }
  for (let i = 0; i < 900; i++) { const d = Math.pow(r(), .7), y = d * gh, l = (2 + r() * 16) * dpr * (.25 + d); g.fillStyle = r() < .6 ? `rgba(8,6,12,${.1 + r() * .24})` : `rgba(196,150,146,${r() * .085})`; g.fillRect(r() * W, y, l, Math.max(1, l * .08)); }
  g.strokeStyle = 'rgba(9,7,12,.6)'; g.lineWidth = dpr * .8; for (let i = 0; i < 240; i++) { const d = .12 + r() * .88, x = r() * W, y = d * fb, l = (4 + r() * 7) * dpr * d; g.beginPath(); for (let k = -1; k < 2; k++) { g.moveTo(x, y); g.lineTo(x + k * l * .45, y - l); } g.stroke(); } S.ground = c;
  // 中：殘塔、枯樹、墓碑，讓開中間
  const mh = Math.round(fh * .8), base = mh * .8; S.midY = hz + fb * .2 - base;
  S.mid = rimmed(W + P * 2, mh, '#1a1018', '#a4514a', g => { const rr = rng(31), L = P + fx, R = P + fx + fw, u = Math.min(fh, fw) / 100, tx = L + 7 * u; tower(g, tx, base, 9 * u, 38 * u, 0); poly(g, [[tx - 5.6 * u, base - 40 * u], [tx - 3 * u, base - 46 * u], [tx - 1 * u, base - 39 * u], [tx + 6 * u, base - 36 * u], [tx + 5 * u, base - 30 * u]]); g.fillRect(tx, base - 13 * u, 15 * u, 13 * u); poly(g, [[tx + 14 * u, base], [tx + 14 * u, base - 18 * u], [tx + 17 * u, base - 13 * u], [tx + 20 * u, base]]); tree(g, rr, R - 5 * u, base, 46 * u, -.2); if (fw > fh * 1.2) { tree(g, rr, L + 38 * u, base, 30 * u, .15); tree(g, rr, R - 32 * u, base - 2 * u, 27 * u, -.1); tower(g, R - 50 * u, base, 5 * u, 17 * u, 0); } for (let i = 0; i < 26; i++) { const x = rr() * (W + P * 2), o = Math.abs(x - P - cx) / fw; if (o > .22) grave(g, rr, x, base + rr() * 6 * u, (3 + rr() * 3) * u); } });
  // 近：兩側的大枯樹與墓碑
  const nh = Math.round(fh * 1.05), nb = nh * .97; S.nearY = fy + fh * 1.0 - nb;
  S.near = rimmed(W + P * 2, nh, '#07060a', '#59454f', g => { const rr = rng(77), L = P + fx, R = P + fx + fw, u = Math.min(fh, fw) / 100; tree(g, rr, L - (fw > fh * 1.2 ? 1 : 13) * u, nb, 88 * u, -.16); if (fw > fh * 1.2) { tree(g, rr, R + 1 * u, nb, 82 * u, .14); grave(g, rr, R - 12 * u, nb, 13 * u); grave(g, rr, L + 14 * u, nb, 12 * u); } grave(g, rr, L + 5 * u, nb, 11 * u); grave(g, rr, R - 4 * u, nb, 12 * u); });
  S.P = P; S.fogA = mist(Math.min(1400, W * 1.5), fh * .24, '190,104,92', .16, 3); S.fogB = mist(Math.min(1400, W * 1.6), fh * .3, '112,96,120', .13, 4);
  c = canvas(W / 4, H / 4); g = c.getContext('2d'); q = g.createRadialGradient(W / 8, H / 8, Math.min(W, H) * .1, W / 8, H / 8, Math.hypot(W, H) / 7.4); q.addColorStop(0, '#0000'); q.addColorStop(1, 'rgba(4,3,8,.62)'); g.fillStyle = q; g.fillRect(0, 0, W, H); S.vig = c; return S;
}

// DOM 用的兵種圖示：直接用同一套剪影轉成圖片
export function iconURL(type, side) { const s = sprite(type, side, 0, 96), c = canvas(150, 150), g = c.getContext('2d'); const k = type === 'horse' ? .78 : .84; g.translate(type === 'horse' ? 72 : 68, 146); g.scale(k, k); g.drawImage(s, CELL.x * .96, CELL.y * .96); return c.toDataURL(); }

// 遺物圖示（48×48 SVG）。m＝暗沉金屬或骨頭的主體，d＝凹處，l＝刻線，e＝會發光的那一點；配色在 index.html 的 .ri
const RI = {
  furnace: '<path class="m" d="M7 44V24C7 12 13 5 24 5s17 7 17 19v20z"/><path class="l" d="M7 26h6m22 0h6M8 17h7m18 0h7M15 9l3 5m15-5-3 5M24 5v6M7 35h6m22 0h6"/><path class="d" d="M13 44V29c0-7 4-11 11-11s11 4 11 11v15z"/><path class="f" d="M24 21c1 6 7 8 7 15a7 7 0 0 1-14 1c0-5 3-6 3-10 2 1 3 2 4 4 1-3 1-6 0-10z"/><path class="e" d="M24 32c2 3 3 4 3 7a3 3 0 0 1-6 0c0-2 2-3 3-7z"/>',
  solo: '<path class="l w" d="M12 3v43"/><path class="m" d="M12 6c9-4 15 4 29 0l-4 7 4 5-6 4 5 7c-6 3-10 0-14-1l-3 4-3-5c-3-1-5 0-8 1z"/><path class="f" d="M25 10c3 3 6 5 6 9a5 5 0 0 1-11 0c0-3 2-3 2-6l2 3c1-2 1-4 1-6z"/><path class="m" d="m12 1 3 4-3 3-3-3z"/>',
  spite: '<path class="l w" d="M31 3C17 9 15 17 24 24s7 15-7 21"/><path class="m" d="m25 3 9 3-2 5-9-2zM17 10l9 3-2 6-9-3zM15 19l10 1 1 6-9 1zM22 28l9-3 1 6-8 3zM21 36l9 0-2 6-9-2z"/><path class="m" d="m34 5 9-2-7 7zM26 14l13-2-12 6zM27 21l15 2-15 3zM32 28l11 6-12-1zM29 38l9 6-11-3z"/><path class="f" d="m14 12-8-3 8 7zM14 21l-9 3 11 1zM21 32l-10 4 10 0z"/>',
  pact: '<path class="m" d="M10 6c10 3 18-3 28 0-3 8 2 14 0 22-1 6 1 8 0 11-10-3-18 4-28 0 2-10-2-20 0-33z"/><path class="l" d="M16 14c6 1 10-2 16 0M16 20c5 1 9-2 15 0M16 26c3 1 5-1 8 0"/><path class="b" d="M30 24a6 6 0 0 1 6 6c0 3-2 5-3 6v7c0 3-3 3-3 0v-6c-3 0-6-3-6-7s3-6 6-6z"/><path class="b" d="M36 34c2 2 2 5 1 6s-3 0-2-2z"/><path class="l" d="m27 28 6 5m0-5-6 5"/>',
  coffin: '<path class="m" d="M17 3h14l8 13-6 29H15L9 16z"/><path class="d" d="M19 7h10l6 10-5 24H18l-5-24z"/><path class="f" d="M22 12h4v6h5v4h-5v13h-4V22h-5v-4h5z"/><path class="l" d="m9 16 4 1m26-1-4 1M15 45l3-4m15 4-3-4"/>',
  crown: '<path class="m" d="m5 8 10 9 9-14 9 14 10-9-4 21H9z"/><path class="d" d="M9 29h30l-2 13H11z"/><path class="t" d="m9 29 4 9 4-9 3 11 4-11 4 11 3-11 4 9 4-9zM12 44l3-6 3 6 3-7 3 7 3-7 3 7 3-6 3 6z"/><path class="b" d="M24 15c2 3 3 4 3 6a3 3 0 0 1-6 0c0-2 2-3 3-6z"/>',
  nail: '<path class="m" d="M4 23c0-4 9-7 20-7s20 3 20 7l-3 11c-5 3-29 3-34 0z"/><path class="d" d="M10 23c0-2 6-3 14-3s14 1 14 3-6 3-14 3-14-1-14-3z"/><path class="m" d="M14 2h20l-2 6h-3l-2 28-3 10-3-10-2-28h-3z"/><path class="l" d="M15 6h18M24 10v24"/><path class="b" d="M31 32c2 4 4 6 4 8a4 4 0 0 1-8 0c0-2 2-4 4-8z"/>',
  oath: '<path class="m" d="m5 4 7 2 22 27-4 4L7 12zM43 4l-7 2-22 27 4 4 23-25z"/><path class="m" d="m27 39 11-9 2 3-5 4 6 7-3 2-6-6-3 3zM21 39 10 30l-2 3 5 4-6 7 3 2 6-6 3 3z"/><path class="f" d="m17 17 7-3 7 3-1 5 1 4-7 3-7-3 1-4z"/><path class="l" d="m17 20 14 3M18 25l12-7"/>',
  banners: '<path class="l w" d="M8 46V14M24 46V4M40 46V14"/><path class="f" d="m8 14 13 2-4 5 4 6-13 1z"/><path class="m" d="m24 3 17 3-5 5 5 6-17 2z"/><path class="b" d="m40 18-13 2 4 5-4 6 13 1z"/><path class="m" d="m8 32 11 2-3 4 3 4-11 0zM24 28l0 0M40 35l-10 2 3 3-3 4 10 0z"/>',
  shovel: '<path class="l w" d="M34 6 21 25"/><path class="m" d="m29 1 11 7-2 4-12-7zM15 19l14 9-6 9c-3 5-8 8-15 8 0-6 0-10 2-15z"/><path class="l" d="m19 27-7 12"/><path class="d" d="M20 46c3-7 7-6 10-9 4-1 6 2 9 4 3 1 5 3 6 5z"/><path class="t" d="M30 45a4 4 0 1 1 8 0z"/><path class="e" d="M32 42h1.500v2H32zM35 42h1.500v2H35z"/>',
  tricolor: '<path class="m" d="M4 30c12 7 28 7 40 0v10c-12 7-28 7-40 0z"/><path class="l" d="M4 34c12 7 28 7 40 0"/><path class="b" d="m10 7 6 13-3 11-7-4z"/><path class="e" d="m24 2 6 14-6 17-6-17z"/><path class="f" d="m38 7-6 13 3 11 7-4z"/><path class="d" d="M21 37h6v5h-6z"/>',
  knife: '<path class="m" d="M44 3C28 5 17 15 14 27l7 6C33 28 42 17 44 3z"/><path class="l" d="M39 8C28 12 21 20 18 29"/><path class="d" d="m9 25 14 13-3 3L6 28z"/><path class="m" d="m13 33 4 4-9 9-5-5z"/><path class="b" d="M37 27c2 3 3 5 3 7a3 3 0 0 1-6 0c0-2 2-4 3-7z"/>'
};
export const relicSVG = id => `<svg class="ri" viewBox="0 0 48 48" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${RI[id] || RI.coffin}</svg>`;
