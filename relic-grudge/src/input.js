// 滑鼠鍵盤與觸控都轉成同一組指令（見 sim.js 的 idle）。
import { idle } from './sim.js'; import { OFF } from './view.js';
export function makeInput(stage, touchLayer, view, hooks) {
  const keys = new Set(), M = { x: 0, y: 0, l: false, onMob: false, tgt: 0, go: null, r: false }, once = { dodge: false, pot: [false, false], pick: 0, pickNear: false }, I = { touch: matchMedia('(pointer:coarse)').matches, labels: false, hover: 0 };
  const joy = { id: null, x: 0, y: 0, dx: 0, dy: 0 }, held = new Map(), pad = document.getElementById('joy'), nub = pad.firstElementChild;
  // 螢幕方向轉成地面方向
  const ground = (sx, sy) => ({ x: sx * OFF[1] + sy * OFF[0], z: -sx * OFF[0] + sy * OFF[1] });
  const mode = t => { if (I.touch === t) return; I.touch = t; document.body.classList.toggle('touch', t); };
  document.body.classList.toggle('touch', I.touch);
  const mobAt = (G, p) => { let b = null, bd = 1.3; for (const m of G.mobs) if (m.st !== 'dead') { const d = Math.hypot(m.x - p.x, m.z - p.z) - m.r; if (d < bd) { bd = d; b = m; } } return b; };
  let lastTouch = -9999; // 兩顆滑鼠鍵並用時，第二顆不會觸發 pointerdown，所以用 mouse 事件
  stage.addEventListener('mousedown', e => { if (performance.now() - lastTouch < 900) return; mode(false); M.x = e.clientX; M.y = e.clientY; if (e.button === 0) { M.l = true; M.fresh = true; } if (e.button === 2) { M.r = true; M.go = null; } });
  addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; if (e.movementX || e.movementY) mode(false); M.x = e.clientX; M.y = e.clientY; });
  addEventListener('mouseup', e => { if (e.button === 0) { M.l = false; M.tgt = 0; } if (e.button === 2) M.r = false; });
  addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('keydown', e => { if (/INPUT|TEXTAREA/.test(e.target.tagName)) return; if (['Space', 'AltLeft', 'AltRight', 'Tab'].includes(e.code)) e.preventDefault(); if (e.repeat) return; keys.add(e.code); if (hooks.key(e.code)) return; if (e.code === 'Space') once.dodge = true; if (e.code === 'Digit1') once.pot[0] = true; if (e.code === 'Digit2') once.pot[1] = true; });
  addEventListener('keyup', e => keys.delete(e.code)); 
  I.clear = () => { keys.clear(); M.l = M.r = false; M.go = null; M.tgt = 0; held.clear(); joy.id = null; joy.dx = joy.dy = 0; pad.classList.remove('on'); once.dodge = once.pickNear = false; once.pot = [false, false]; once.pick = 0; document.querySelectorAll('.tb.down').forEach(b => b.classList.remove('down')); };
  addEventListener('blur', I.clear);
  // ---------- 觸控 ----------
  addEventListener('touchstart', () => { lastTouch = performance.now(); mode(true); }, { passive: true }); addEventListener('touchend', () => { lastTouch = performance.now(); }, { passive: true });
  touchLayer.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse') return; e.preventDefault(); const b = e.target.closest('.tb');
    if (b) { b.setPointerCapture(e.pointerId); b.classList.add('down'); const a = b.dataset.act; if (a === 'dodge') once.dodge = true; else if (a === 'pot0') once.pot[0] = true; else if (a === 'pot1') once.pot[1] = true; else held.set(e.pointerId, { a, b, x: e.clientX, y: e.clientY, dx: 0, dy: 0, tap: true }); if (a === 'dodge' || a[0] === 'p') setTimeout(() => b.classList.remove('down'), 120); return; }
    if (joy.id === null && e.clientX < innerWidth * 0.5) { touchLayer.setPointerCapture(e.pointerId); Object.assign(joy, { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }); pad.style.left = e.clientX + 'px'; pad.style.top = e.clientY + 'px'; pad.classList.add('on'); }
  });
  touchLayer.addEventListener('pointermove', e => {
    if (e.pointerId === joy.id) { const R = 46; let dx = e.clientX - joy.x, dy = e.clientY - joy.y; const l = Math.hypot(dx, dy); if (l > R) { joy.x += dx * (1 - R / l) * 0.35; joy.y += dy * (1 - R / l) * 0.35; dx *= R / l; dy *= R / l; pad.style.left = joy.x + 'px'; pad.style.top = joy.y + 'px'; } joy.dx = dx / R; joy.dy = dy / R; nub.style.transform = `translate(${dx}px,${dy}px)`; }
    const h = held.get(e.pointerId); if (h) { h.dx = e.clientX - h.x; h.dy = e.clientY - h.y; }
  });
  const up = e => { if (e.pointerId === joy.id) { joy.id = null; joy.dx = joy.dy = 0; nub.style.transform = ''; pad.classList.remove('on'); } const h = held.get(e.pointerId); if (h) { h.b.classList.remove('down'); if (h.tap) tapped.add(h.a); held.delete(e.pointerId); } };
  const tapped = new Set(); // 點得很快、還沒輪到讀取就放開，也要算一次
  touchLayer.addEventListener('pointerup', up); touchLayer.addEventListener('pointercancel', up);
  // 滑鼠沒放開的話，撿完接著往游標走
  I.pick = id => { M.go = null; I.want = id; if (!I.touch) { M.l = true; M.fresh = M.onMob = false; M.tgt = 0; } }; I.pickNear = () => { once.pickNear = true; };
  I.read = G => {
    const c = idle(), p = G.p; c.dodge = once.dodge; c.pot = once.pot; c.pickNear = once.pickNear; once.dodge = once.pickNear = false; once.pot = [false, false];
    I.labels = keys.has('AltLeft') || keys.has('AltRight');
    if (I.touch) {
      const l = Math.hypot(joy.dx, joy.dy); if (l > 0.18) { c.mv = ground(joy.dx / l, joy.dy / l); const s = Math.min(1, l * 1.25); c.mv.x *= s; c.mv.z *= s; }
      const use = (a, h) => { if (a === 'atk') c.atk = true; else if (a[0] === 's') c.sk[+a[1]] = true; if (h && Math.hypot(h.dx, h.dy) > 20 && a !== 'atk') { const d = Math.hypot(h.dx, h.dy), g = ground(h.dx / d, h.dy / d); c.aim = { x: p.x + g.x * 7, z: p.z + g.z * 7 }; } };
      for (const h of held.values()) { use(h.a, h); h.tap = false; } for (const a of tapped) use(a); tapped.clear(); I.hover = 0;
    } else {
      const a = view.pick(M.x, M.y); c.aim = a; const m = a && mobAt(G, a); I.hover = m?.id ?? 0;
      c.sk = [M.r, keys.has('KeyQ'), keys.has('KeyW'), keys.has('KeyE')]; if (c.sk.some(Boolean)) { M.go = null; M.tgt = 0; }
      if (M.l && (M.fresh || !I.want)) {
        if (M.fresh) { M.fresh = false; M.onMob = !!m; M.go = null; I.want = 0; }
        if (keys.has('ShiftLeft') || keys.has('ShiftRight')) c.atk = true;
        else if (!M.onMob && m) c.tgt = m.id; // 從地面拖到怪身上也會攻擊，移開就繼續走
        else if (M.onMob) { const t = G.mobs.find(o => o.id === M.tgt && o.st !== 'dead'); if (!t) M.tgt = m?.id ?? 0; c.tgt = M.tgt; } else M.go = a;
      }
      if (c.sk[0] && a && Math.hypot(a.x - p.x, a.z - p.z) > 0.9) c.go = a; // 旋風斬邊轉邊往游標移動
      if (M.go) { c.go = M.go; if (Math.hypot(M.go.x - p.x, M.go.z - p.z) < 0.3) M.go = null; }
    }
    if (I.want && (c.mv || c.go || c.tgt || c.dodge)) I.want = 0; if (I.want && !G.drops.some(d => d.id === I.want)) I.want = 0; c.pick = I.want || 0; return c;
  };
  return I;
}
