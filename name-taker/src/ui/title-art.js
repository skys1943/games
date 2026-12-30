// 標題主視覺：一張圖＋兩層發光（火、手上的金光）＋飄火星，滑鼠移動時有一點視差。圖由 tools/title_art.py 產生。
import art from './title.webp';
import fire from './title-fire.webp';
import gold from './title-gold.webp';

const SPARKS = 46;
const COLORS = ['#ffb35a', '#ff8a3c', '#ffd48a'];

export function createTitleArt() {
  const el = document.createElement('div');
  el.className = 'art';
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = `<div class="pic"><img src="${art}" alt=""><img class="fire" src="${fire}" alt=""><img class="gold" src="${gold}" alt=""></div><canvas></canvas><div class="shade"></div>`;
  const pic = el.querySelector('.pic');
  const canvas = el.querySelector('canvas');
  const pen = canvas.getContext('2d');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let on = false;
  let raf = 0;
  let last = 0;
  let W = 0;
  let H = 0;
  let aimX = 0; // 滑鼠位置，-1～1
  let aimY = 0;
  let x = 0;
  let y = 0;

  const spark = (s, anywhere) => {
    s.x = 0.15 + Math.random() * 0.9;
    s.y = anywhere ? Math.random() : 1.03;
    s.depth = 0.35 + Math.random() ** 2; // 越大越近：越大顆、越快、視差越多
    s.color = COLORS[Math.floor(Math.random() * COLORS.length)];
    s.sway = Math.random() * 6.28;
    s.top = Math.random() * 0.55; // 飄到這個高度就熄掉
    return s;
  };
  const sparks = Array.from({ length: SPARKS }, () => spark({}, true));

  function resize() {
    const d = Math.min(devicePixelRatio || 1, 1.5);
    W = el.clientWidth;
    H = el.clientHeight;
    canvas.width = Math.round(W * d);
    canvas.height = Math.round(H * d);
    pen.setTransform(d, 0, 0, d, 0, 0);
  }
  function paint(t, dt) {
    x += (aimX - x) * Math.min(1, dt * 3);
    y += (aimY - y) * Math.min(1, dt * 3);
    pic.style.transform = `translate(${(-x * 9).toFixed(2)}px, ${(-y * 5).toFixed(2)}px) scale(1.02)`;
    pen.clearRect(0, 0, W, H);
    pen.globalCompositeOperation = 'lighter';
    for (const s of sparks) {
      s.y -= dt * (0.035 + 0.075 * s.depth);
      s.x -= dt * 0.022 * s.depth;
      const left = s.y - s.top;
      if (left < 0 || s.x < -0.03) spark(s, false);
      const px = s.x * W + Math.sin(t * 0.9 + s.sway) * 13 * s.depth - x * 26 * s.depth;
      const py = s.y * H - y * 14 * s.depth;
      const r = 0.7 + 1.5 * s.depth;
      const a = Math.max(0, Math.min(1, left * 5)) * (0.55 + 0.35 * Math.sin(t * 5 + s.sway * 3));
      pen.fillStyle = s.color;
      pen.globalAlpha = a * 0.16;
      pen.beginPath();
      pen.arc(px, py, r * 3.2, 0, 6.3);
      pen.fill();
      pen.globalAlpha = a;
      pen.beginPath();
      pen.arc(px, py, r, 0, 6.3);
      pen.fill();
    }
  }
  function tick(now) {
    raf = requestAnimationFrame(tick);
    if (document.body.dataset.cine) return; // 開場過場時整層藏著，不用畫
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    paint(now / 1000, dt);
  }
  function wake() {
    cancelAnimationFrame(raf);
    raf = 0;
    if (!on) return;
    resize();
    if (calm.matches) {
      aimX = aimY = x = y = 0;
      paint(0, 0);
    } else {
      last = performance.now();
      raf = requestAnimationFrame(tick);
    }
  }
  addEventListener('resize', () => on && wake());
  calm.addEventListener?.('change', wake);
  addEventListener('pointermove', (e) => {
    if (!on || e.pointerType !== 'mouse' || calm.matches) return;
    aimX = (e.clientX / innerWidth) * 2 - 1;
    aimY = (e.clientY / innerHeight) * 2 - 1;
  }, { passive: true });

  return {
    el,
    /** flicker＝設定裡的「閃光」；關掉時火光不閃，火星照飄。 */
    show(next, flicker) {
      el.classList.toggle('steady', !flicker);
      if (next === on) return;
      on = next;
      el.classList.toggle('on', on);
      wake();
    },
  };
}
