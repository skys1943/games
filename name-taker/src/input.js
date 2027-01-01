// 操作：鍵鼠、觸控、手把，全部整理成同一份 cmd。招式鈕的長相在 ui/hud.js，這裡只管手指。
import { autoAim, clampTo } from './ui/aim.js';

const MOVE = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const KEYS = { KeyQ: 'rain', KeyE: 'raise', KeyR: 'name', Space: 'roll', KeyF: 'use' };
const ALSO = { use: 'name2' }; // F 與 LB 身兼兩職：附近有東西就撿，沒有就放第二個名（由規則判斷）
const PAD = { 0: 'roll', 1: 'name', 2: 'rain', 3: 'raise', 4: 'use', 5: 'dash', 6: 'dash' }; // A B X Y LB RB LT；RT 是鏈雷
const ONCE = ['dash', 'rain', 'raise', 'name', 'name2', 'roll', 'use'];
const STICK = 52; // 搖桿推到底的像素
const DRAG = 24; // 拖超過這個距離才算指定落點；拖出去又回到這麼近＝取消
const PULL = 76; // 再拖這麼多像素＝最遠落點
const DEAD = 0.22; // 手把死區
export const REACH = { bolt: 9, dash: 6.5, rain: 9, raise: 7, name: 8, name2: 8 };
const LEASH = 12; // 牽魂索再按：亡僕撲得比較遠

export function createInput(canvas) {
  const handlers = {};
  const emit = (name, ...args) => (handlers[name] ?? []).forEach((fn) => fn(...args));
  const keys = new Set();
  const mouse = { x: innerWidth / 2, y: innerHeight / 2, down: false, seen: false };
  const coarse = matchMedia('(pointer: coarse)').matches;
  let mode = coarse ? 'touch' : 'mouse';
  let playing = false;
  const tapped = {}; // 點一下可能比一格還短：先記著，讀走才清掉
  let released = null; // 觸控放開的那一招：{name, aim}
  let padButtons = [];
  let padNow = null;
  let padNav = 0;
  const stick = { id: null, x0: 0, y0: 0, x: 0, y: 0 };
  const hold = {}; // 招 → {id, x0, y0, aim:null|{x,z 0..1}, cancel}

  const stickEl = document.createElement('div');
  stickEl.id = 'stick';
  stickEl.innerHTML = '<b></b>';
  const knob = stickEl.firstChild;

  function setMode(next) {
    if (mode === next) return;
    mode = next;
    emit('mode', next);
  }
  function placeStick(x, y) {
    stickEl.style.transform = `translate(${x}px,${y}px)`;
    stickEl.classList.add('on');
  }
  function restStick() {
    stick.id = null;
    stick.x = stick.y = 0;
    knob.style.transform = stickEl.style.transform = '';
    stickEl.classList.remove('on');
  }
  function reset() {
    keys.clear();
    mouse.down = false;
    for (const k in tapped) delete tapped[k];
    released = null;
    restStick();
    for (const name in hold) {
      hold[name].el.classList.remove('down', 'aim', 'cancel');
      delete hold[name];
    }
  }

  /* ---------- 滑鼠與搖桿 ---------- */
  /** 按鍵或手把：F／LB 一次記兩個意思。 */
  const tap = (name) => {
    tapped[name] = true;
    if (ALSO[name]) tapped[ALSO[name]] = true;
  };
  const press = (button) => {
    if (button === 0) mouse.down = tapped.bolt = true;
    if (button === 2) tapped.dash = true;
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') {
      setMode('mouse');
      Object.assign(mouse, { x: e.clientX, y: e.clientY, seen: true });
      return; // 按鍵看 mousedown：左右鍵同時按時，第二顆不會再送 pointerdown
    }
    setMode('touch');
    if (!playing || stick.id !== null || e.clientX > innerWidth * 0.5) return;
    Object.assign(stick, { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: 0, y: 0 });
    placeStick(e.clientX, e.clientY);
    try { canvas.setPointerCapture(e.pointerId); } catch { /* 指標已經離開 */ }
  });
  canvas.addEventListener('mousedown', (e) => {
    if (playing && mode === 'mouse') press(e.button);
  });
  addEventListener('mouseup', (e) => {
    if (e.button === 0) mouse.down = false;
  });
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') {
      if (e.movementX || e.movementY) setMode('mouse');
      Object.assign(mouse, { x: e.clientX, y: e.clientY, seen: true });
      return;
    }
    if (e.pointerId !== stick.id) return;
    let dx = e.clientX - stick.x0;
    let dy = e.clientY - stick.y0;
    const l = Math.hypot(dx, dy);
    if (l > STICK) {
      // 拖過頭時底座跟著走，回拉立刻有反應
      stick.x0 += dx - (dx / l) * STICK;
      stick.y0 += dy - (dy / l) * STICK;
      dx *= STICK / l;
      dy *= STICK / l;
      placeStick(stick.x0, stick.y0);
    }
    stick.x = dx / STICK;
    stick.y = dy / STICK;
    knob.style.transform = `translate(${dx}px,${dy}px)`;
  });
  const liftStick = (e) => {
    if (e.pointerId === stick.id) restStick();
  };
  addEventListener('pointerup', liftStick);
  addEventListener('pointercancel', liftStick);
  addEventListener('contextmenu', (e) => e.preventDefault());

  /* ---------- 觸控招式鈕 ---------- */
  function bindSlot(el) {
    const name = el.dataset.act;
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (e.pointerType !== 'mouse') setMode('touch');
      if (!playing || hold[name]) return;
      hold[name] = { id: e.pointerId, x0: e.clientX, y0: e.clientY, aim: null, cancel: false, el };
      el.classList.add('down');
      // 翻滾、撿、鏈雷按下就動；要瞄準的放開才放
      if (name === 'roll' || name === 'use' || name === 'bolt') tapped[name] = true;
      try { el.setPointerCapture(e.pointerId); } catch { /* 指標已經離開 */ }
    });
    el.addEventListener('pointermove', (e) => {
      const h = hold[name];
      if (!h || h.id !== e.pointerId || !(name in REACH)) return;
      const dx = e.clientX - h.x0;
      const dy = e.clientY - h.y0;
      const l = Math.hypot(dx, dy);
      if (l < DRAG && !h.aim) return;
      if (l < DRAG) {
        // 回到鈕上：鏈雷已經在放了，改回自動瞄準；其他招放開就不施放
        if (name === 'bolt') h.aim = null;
        else h.cancel = true;
      } else {
        const far = Math.min(1, Math.max(0.05, (l - DRAG) / PULL));
        h.aim = { x: (dx / l) * far, z: (dy / l) * far };
        h.cancel = false;
      }
      el.classList.toggle('aim', !!h.aim && !h.cancel);
      el.classList.toggle('cancel', h.cancel);
      if (l < DRAG) return;
      el.style.setProperty('--aim', `${Math.atan2(dy, dx)}rad`);
    });
    const up = (e) => {
      const h = hold[name];
      if (!h || h.id !== e.pointerId) return;
      if (e.type === 'pointerup' && ONCE.includes(name) && name in REACH && !h.cancel) {
        tapped[name] = true;
        released = { name, aim: h.aim };
      }
      // 吞雷管是放開才射，所以放開那一刻的方向也要留著
      if (e.type === 'pointerup' && name === 'bolt' && (tapped.bolt || h.aim)) released = { name, aim: h.aim };
      delete hold[name];
      el.classList.remove('down', 'aim', 'cancel');
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  }

  /* ---------- 鍵盤 ---------- */
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const { code } = e;
    if (code === 'Escape' || code === 'KeyP') {
      if (!e.repeat) emit('back');
      return;
    }
    if (playing) {
      if (code in MOVE) keys.add(code);
      else if (code in KEYS) {
        if (!e.repeat) tap(KEYS[code]);
      } else return;
      if (mode === 'pad') setMode('mouse');
      e.preventDefault();
      return;
    }
    if (code in MOVE) {
      e.preventDefault();
      emit('nav', ...MOVE[code]);
    }
    if (code === 'Space' || code === 'Enter' || code === 'NumpadEnter') {
      e.preventDefault();
      if (!e.repeat) emit('confirm');
    }
    if (code === 'KeyR' && !e.repeat) emit('again');
    if ((code === 'KeyQ' || code === 'KeyE') && !e.repeat) emit('page', code === 'KeyQ' ? -1 : 1);
  });
  addEventListener('keyup', (e) => {
    keys.delete(e.code);
    if (e.code === 'Space') e.preventDefault(); // 別讓放開空白鍵又觸發一次按鈕
  });
  const leave = () => {
    reset();
    emit('blur');
  };
  addEventListener('blur', leave);
  document.addEventListener('visibilitychange', () => document.hidden && leave());
  // 手機轉方向：版面整個換掉，先停下來
  matchMedia('(orientation: portrait)').addEventListener?.('change', () => mode === 'touch' && leave());

  /* ---------- 手把 ---------- */
  /** 每個畫面更新呼叫一次；選單操作也從這裡來。 */
  function poll(now) {
    const raw = [...(navigator.getGamepads?.() ?? [])].find((p) => p?.connected);
    if (!raw) {
      padNow = null;
      return;
    }
    const down = raw.buttons.map((b) => b.pressed || b.value > 0.4);
    const edge = down.map((d, i) => d && !padButtons[i]);
    padButtons = down;
    const axis = (i) => (Math.abs(raw.axes[i] ?? 0) > DEAD ? raw.axes[i] : 0);
    padNow = { lx: axis(0), ly: axis(1), rx: axis(2), ry: axis(3), down };
    if (edge.some(Boolean) || padNow.lx || padNow.ly || padNow.rx || padNow.ry) setMode('pad');
    if (edge[9]) emit('back');
    if (playing) {
      for (const i in PAD) if (edge[i]) tap(PAD[i]);
      if (edge[7]) tapped.bolt = true;
      return;
    }
    if (edge[0]) emit('confirm');
    if (edge[1]) emit('back');
    if (edge[4] || edge[5]) emit('page', edge[4] ? -1 : 1);
    const dx = down[14] ? -1 : down[15] ? 1 : Math.abs(padNow.lx) > 0.6 ? Math.sign(padNow.lx) : 0;
    const dy = down[12] ? -1 : down[13] ? 1 : Math.abs(padNow.ly) > 0.6 ? Math.sign(padNow.ly) : 0;
    if (!dx && !dy) padNav = 0;
    else if (now > padNav) {
      emit('nav', dx, dx ? 0 : dy);
      padNav = now + (padNav ? 160 : 380);
    }
  }

  /** 拖曳量換成地面座標。鏈雷與斬行只看方向，拖多遠都一樣；換成咒圈、撲咬之後要選落點，拖多遠就落多遠。 */
  function landing(g, name, aim) {
    const p = g.player;
    const spot = p.torn?.includes(name === 'bolt' ? 'brand' : 'pounce');
    const k = (name === 'bolt' || name === 'dash') && !spot ? REACH[name] / Math.hypot(aim.x, aim.z)
      : name === 'raise' && p.cd.raise?.again > 0 ? LEASH : REACH[name];
    return clampTo(g.arena, { x: p.x + aim.x * k, z: p.z + aim.z * k });
  }
  const DRAGGED = ['name', 'name2', 'rain', 'raise', 'dash', 'bolt'];
  /** 正在拖哪一招、會落在哪，給畫面畫在地上；沒在拖就是 null。 */
  function aiming(g) {
    const skill = playing && mode === 'touch' ? DRAGGED.find((k) => hold[k]?.aim) : null;
    return skill ? { skill, ...landing(g, skill, hold[skill].aim), cancel: hold[skill].cancel } : null;
  }

  /** 讀走一份指令；除了 bolt，其餘只會出現一次。 */
  function read(g, view) {
    const p = g.player;
    let mx = 0;
    let mz = 0;
    for (const code of keys) {
      mx += MOVE[code][0];
      mz += MOVE[code][1];
    }
    if (stick.id !== null) {
      mx += stick.x;
      mz += stick.y;
    }
    const pad = mode === 'pad' ? padNow : null;
    if (pad) {
      mx += pad.lx;
      mz += pad.ly;
    }
    const l = Math.hypot(mx, mz);
    if (l > 1) {
      mx /= l;
      mz /= l;
    }

    const move = l > 0.1 ? { x: mx, z: mz } : null;
    const once = ONCE.find((k) => tapped[k] && k in REACH && (k !== 'name2' || p.cd.name2?.id));
    let bolt = !!tapped.bolt;
    let at = null;
    if (mode === 'mouse') {
      bolt ||= mouse.down;
      at = mouse.seen ? view.pick(mouse.x, mouse.y) : null;
    } else if (mode === 'touch') {
      bolt ||= !!hold.bolt;
      // 剛放開的招優先，其次是正在拖的招（落點要看得到），最後才是鏈雷
      const drag = DRAGGED.find((k) => hold[k]?.aim && !hold[k].cancel);
      const name = released?.name ?? drag;
      const aim = released ? released.aim : drag && hold[drag].aim;
      if (aim) at = landing(g, name, aim);
    } else if (pad) {
      bolt ||= pad.down[7];
      if (pad.rx || pad.ry) {
        const r = REACH[once ?? 'bolt'];
        at = { x: p.x + pad.rx * r, z: p.z + pad.ry * r };
      }
    }
    at ??= autoAim(g, once ?? 'bolt', move);
    at = clampTo(g.arena, at);

    const cmd = { mx, mz, tx: at.x, tz: at.z, bolt };
    for (const k of ONCE) cmd[k] = !!tapped[k];
    for (const k in tapped) delete tapped[k];
    released = null;
    return cmd;
  }

  return {
    stickEl,
    get mode() { return mode; },
    get touching() { return Object.keys(hold); },
    bindSlot,
    read,
    aiming,
    poll,
    reset,
    setPlaying(on) {
      if (playing === on) return;
      playing = on;
      reset();
    },
    on(name, fn) {
      (handlers[name] ??= []).push(fn);
    },
  };
}
