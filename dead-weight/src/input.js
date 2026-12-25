// 操作：鍵鼠、觸控、手把，全部整理成同一份 cmd。
const MOVE = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const PICK = { Digit1: 0, Digit2: 1, Digit3: 2, Numpad1: 0, Numpad2: 1, Numpad3: 2 };
const STICK = 52; // 搖桿推到底的像素
const FAR = 90; // 再拖這麼多像素＝最遠落點
const REACH = 10; // 滑鼠離玩家這麼遠（公尺）＝最遠落點
const DRAG = 16; // 拖超過這個距離才算指定方向
const DEAD = 0.22; // 手把死區

const unit = (x, z) => {
  const l = Math.hypot(x, z);
  return l > 1e-4 ? [x / l, z / l] : null;
};

export function createInput(canvas, root) {
  const handlers = {};
  const emit = (name, ...args) => (handlers[name] ?? []).forEach((fn) => fn(...args));
  const keys = new Set();
  const mouse = { x: innerWidth / 2, y: innerHeight / 2, down: false, seen: false };
  let mode = matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse';
  let playing = false;
  // 點一下可能比一格還短：先記著，讀走才清掉
  const tapped = { swing: false, yank: false, hurl: false, use: false };
  let tapAim = null;
  let tapFar; // 放開那一刻拖了多遠
  let swinging = false; // 上一步有沒有按著掃
  let padButtons = [];
  let padNav = 0;
  // 現在實際按著的東西（不管在哪個畫面）；三選一要等全部放開
  const held = new Set();
  let quietAt = 0;
  let pressAt = 0;
  const press = (id) => {
    held.add(id);
    pressAt = performance.now();
  };
  const lift = (id) => {
    if (held.delete(id)) quietAt = performance.now();
  };

  /* ---------- 觸控元件 ---------- */
  const box = document.createElement('div');
  box.id = 'touch';
  box.innerHTML = `
    <div id="stick"><b></b></div>
    <div class="act sweep" data-act="swing"><i></i><span>掃</span></div>
    <div class="act yank" data-act="yank"><i></i><em></em><span>扯</span></div>
    <div class="act hurl" data-act="hurl"><i></i><span>擲</span></div>
    <div class="act take" data-act="use" hidden><i></i><span>拿</span></div>`;
  root.append(box);
  const stickEl = box.querySelector('#stick');
  const knob = stickEl.querySelector('b');
  const stick = { id: null, x0: 0, y0: 0, x: 0, y: 0 };
  const hold = {}; // act → {id, x0, y0, at, aim}

  function setMode(next) {
    if (mode === next) return;
    mode = next;
    emit('mode', next);
  }

  function placeStick(x, y, live) {
    stickEl.style.transform = `translate(${x}px,${y}px)`;
    stickEl.classList.toggle('on', live);
  }
  function restStick() {
    stick.id = null;
    stick.x = stick.y = 0;
    knob.style.transform = '';
    stickEl.style.transform = '';
    stickEl.classList.remove('on');
  }

  function releaseAct(name, el) {
    delete hold[name];
    el.classList.remove('down', 'aim');
  }

  addEventListener('pointerdown', (e) => press(`p${e.pointerId}`), true);
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, (e) => lift(`p${e.pointerId}`), true);
  addEventListener('keydown', (e) => press(e.code), true);
  addEventListener('keyup', (e) => lift(e.code), true);
  addEventListener('blur', () => held.clear());

  function reset() {
    keys.clear();
    mouse.down = false;
    tapped.swing = tapped.yank = tapped.hurl = tapped.use = false;
    tapAim = null;
    restStick();
    box.querySelectorAll('.act').forEach((el) => releaseAct(el.dataset.act, el));
  }

  /* ---------- 指標 ---------- */
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') {
      setMode('mouse');
      Object.assign(mouse, { x: e.clientX, y: e.clientY, seen: true });
      if (!playing) return;
      if (e.button === 0) mouse.down = tapped.swing = true;
      if (e.button === 2) tapped.hurl = true;
      return;
    }
    setMode('touch');
    if (!playing || stick.id !== null || e.clientX > innerWidth * 0.5) return;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* 指標已經離開 */ }
    Object.assign(stick, { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: 0, y: 0 });
    placeStick(e.clientX, e.clientY, true);
  });
  // 左右鍵同時按時，第二顆鍵不會再送 pointerdown，要另外聽 mousedown
  canvas.addEventListener('mousedown', (e) => {
    if (!playing || mode !== 'mouse') return;
    if (e.button === 0) mouse.down = tapped.swing = true;
    if (e.button === 2) tapped.hurl = true;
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
      dx = (dx / l) * STICK;
      dy = (dy / l) * STICK;
      placeStick(stick.x0, stick.y0, true);
    }
    stick.x = dx / STICK;
    stick.y = dy / STICK;
    knob.style.transform = `translate(${dx}px,${dy}px)`;
  });
  const drop = (e) => {
    if (e.pointerId === stick.id) restStick();
  };
  addEventListener('pointerup', drop);
  addEventListener('pointercancel', drop);
  addEventListener('contextmenu', (e) => e.preventDefault());

  box.querySelectorAll('.act').forEach((el) => {
    const name = el.dataset.act;
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (e.pointerType !== 'mouse') setMode('touch');
      if (!playing || hold[name]) return;
      try { el.setPointerCapture(e.pointerId); } catch { /* 指標已經離開 */ }
      hold[name] = { id: e.pointerId, x0: e.clientX, y0: e.clientY, at: performance.now(), aim: null };
      el.classList.add('down');
      if (name !== 'hurl') tapped[name] = true;
    });
    el.addEventListener('pointermove', (e) => {
      const h = hold[name];
      if (!h || h.id !== e.pointerId || name === 'yank' || name === 'use') return;
      const dx = e.clientX - h.x0;
      const dy = e.clientY - h.y0;
      if (Math.hypot(dx, dy) > DRAG) {
        h.aim = unit(dx, dy);
        h.far = Math.min(1, (Math.hypot(dx, dy) - DRAG) / FAR);
        el.classList.add('aim');
        el.style.setProperty('--aim', `${Math.atan2(dy, dx)}rad`);
      }
    });
    const up = (e) => {
      const h = hold[name];
      if (!h || h.id !== e.pointerId) return;
      if (e.type === 'pointerup' && name === 'hurl') {
        tapped.hurl = true;
        tapAim = h.aim ?? 'auto';
        tapFar = h.far;
      }
      if (name === 'swing') {
        // 放開的那一步還要記得拖的方向，掄圓才會往那邊甩
        tapAim = h.aim ?? 'auto';
        tapFar = h.far;
      }
      releaseAct(name, el);
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  });

  /* ---------- 鍵盤 ---------- */
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const { code } = e;
    if (code === 'Escape' || code === 'KeyP') {
      if (!e.repeat) emit('back');
      return;
    }
    if (code === 'Tab') {
      e.preventDefault();
      if (!e.repeat) emit('kit');
      return;
    }
    if (!playing && !e.repeat) emit('any');
    if (code === 'KeyF') {
      if (!e.repeat) emit('fullscreen');
      return;
    }
    if (playing) {
      if (code in MOVE) {
        keys.add(code);
        e.preventDefault();
      }
      if (code === 'Space') {
        e.preventDefault();
        if (!e.repeat) tapped.yank = true;
      }
      if (code === 'KeyE' && !e.repeat) tapped.use = true;
      return;
    }
    if (code in PICK && !e.repeat) emit('pick', PICK[code]);
    if (code in MOVE) {
      e.preventDefault();
      emit('nav', ...MOVE[code]);
    }
    if (code === 'Space' || code === 'Enter' || code === 'NumpadEnter') {
      e.preventDefault();
      if (!e.repeat) emit('confirm');
    }
  });
  addEventListener('keyup', (e) => {
    keys.delete(e.code);
    if (e.code === 'Space') e.preventDefault(); // 別讓放開空白鍵又觸發一次按鈕
  });
  addEventListener('blur', () => {
    reset();
    emit('blur');
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      reset();
      emit('blur');
    }
  });

  /* ---------- 手把 ---------- */
  function readPad() {
    const pad = [...(navigator.getGamepads?.() ?? [])].find((p) => p?.connected);
    if (!pad) return null;
    const down = pad.buttons.map((b) => b.pressed || b.value > 0.4);
    if (down.some(Boolean)) press('pad');
    else lift('pad');
    const edge = (i) => down[i] && !padButtons[i];
    const axis = (i) => (Math.abs(pad.axes[i] ?? 0) > DEAD ? pad.axes[i] : 0);
    const out = { lx: axis(0), ly: axis(1), rx: axis(2), ry: axis(3), down, edge: down.map((_, i) => edge(i)) };
    if (out.edge.some(Boolean) || out.lx || out.ly || out.rx || out.ry) setMode('pad');
    return out;
  }

  /** 每個畫面更新呼叫一次；選單操作也從這裡來。 */
  function poll(now) {
    const pad = readPad();
    if (!pad) return;
    if (!playing && pad.edge.some(Boolean)) emit('any');
    if (pad.edge[9]) emit('back');
    if (pad.edge[8]) emit('kit');
    if (playing) {
      if (pad.edge[0]) tapped.yank = true;
      if (pad.edge[1] || pad.edge[5]) tapped.hurl = true;
      if (pad.edge[3]) tapped.use = true;
      if (pad.edge[2] || pad.edge[7]) tapped.swing = true;
    } else {
      if (pad.edge[0]) emit('confirm');
      if (pad.edge[1]) emit('back');
      const dx = pad.down[14] ? -1 : pad.down[15] ? 1 : Math.abs(pad.lx) > 0.6 ? Math.sign(pad.lx) : 0;
      const dy = pad.down[12] ? -1 : pad.down[13] ? 1 : Math.abs(pad.ly) > 0.6 ? Math.sign(pad.ly) : 0;
      if (!dx && !dy) padNav = 0;
      else if (now > padNav) {
        emit('nav', dx, dx ? 0 : dy);
        padNav = now + (padNav ? 160 : 380);
      }
    }
    padButtons = pad.down;
    poll.pad = pad;
  }

  function nearest(g) {
    let best = null;
    let far = Infinity;
    for (const e of g.enemies) {
      if (e.act === 'spawn') continue;
      const d = Math.hypot(e.x - g.player.x, e.z - g.player.z);
      if (d < far) {
        far = d;
        best = e;
      }
    }
    return best && unit(best.x - g.player.x, best.z - g.player.z);
  }

  /** 讀走一份指令。扯與擲只會出現一次。 */
  function read(g, view) {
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
    const pad = mode === 'pad' ? poll.pad : null;
    if (pad) {
      mx += pad.lx;
      mz += pad.ly;
    }
    const l = Math.hypot(mx, mz);
    if (l > 1) {
      mx /= l;
      mz /= l;
    }

    const facing = [Math.sin(g.player.a), Math.cos(g.player.a)];
    let aim = null;
    let far; // 沒指定遠近就不給，由規則照蓄力決定
    let swing = tapped.swing;
    if (mode === 'mouse') {
      swing ||= mouse.down;
      const at = mouse.seen && view.pick(mouse.x, mouse.y);
      aim = at && unit(at.x - g.player.x, at.z - g.player.z);
      if (at) far = Math.min(1, Math.hypot(at.x - g.player.x, at.z - g.player.z) / REACH);
    } else if (mode === 'touch') {
      const h = hold.swing;
      // 如實反映按住：點一下是掃，按住由規則算成掄圓
      if (h) {
        swing = true;
        aim = h.aim;
        far = h.far;
      }
      if (hold.hurl?.aim && !swing) aim = hold.hurl.aim;
      if (tapAim && tapAim !== 'auto') {
        aim = tapAim;
        far = tapFar;
      }
    } else if (pad) {
      swing ||= pad.down[2] || pad.down[7];
      aim = unit(pad.rx, pad.ry);
      if (aim) far = Math.min(1, Math.hypot(pad.rx, pad.ry));
    }
    aim ??= (mode !== 'mouse' && nearest(g)) || unit(mx, mz) || facing;

    // 放開又馬上按下、中間沒有任何一步讀到：補一步「放開」，規則才看得出是重新按
    const again = tapped.swing && swinging;
    if (again) swing = false;
    swinging = swing;
    const cmd = { mx, mz, ax: aim[0], az: aim[1], ar: far, swing, yank: tapped.yank, hurl: tapped.hurl, use: tapped.use };
    tapped.yank = tapped.hurl = tapped.use = false;
    if (!again) {
      tapped.swing = false;
      tapAim = null;
    }
    return cmd;
  }

  return {
    get mode() { return mode; },
    get cursor() { return mouse; },
    /** 手完全放開多久了（毫秒）；還按著就是 0。放開的訊號偶爾會漏，三秒沒新動靜就當作放開，免得卡住。 */
    get quiet() {
      const now = performance.now();
      return held.size && now - pressAt < 3000 ? 0 : now - quietAt;
    },
    read,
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
