// 外殼：開機、固定步進迴圈、畫面切換、存檔。規則在 sim/，畫面在 view/，聲音在 audio/。
import { STEP, GEAR, KINDS, RELICS, chooseGear, createGame, drain, step } from './sim/index.js';
import { bury, buriable, finishRun as closeRun } from './sim/meta.js';
import { createView } from './view/index.js';
import { createAudio } from './audio/index.js';
import { createInput } from './input.js';
import { createSave } from './save.js';
import { createUI } from './ui/index.js';
import { ENDING, INTRO } from './ui/story.js';
import { createTutorial } from './ui/tutorial.js';
import { createLedger } from './ui/ledger.js';
import { deathReport } from './ui/tips.js';

const MAX_STEPS = 5;
const DEATH_WAIT = 0.4; // 倒下多久後跳出死亡畫面
const DPR = { high: 2, mid: 1.5, low: 1 };
const DEBUG = new URLSearchParams(location.search).has('debug');

const canvas = document.getElementById('stage');
const root = document.getElementById('ui');
const boot = document.getElementById('boot');
const nextFrame = () => new Promise((done) => {
  // 分頁在背景時不會有畫面更新，用計時器保底
  const id = setTimeout(done, 200);
  requestAnimationFrame(() => { clearTimeout(id); setTimeout(done, 0); });
});
async function progress(p, text) {
  boot.querySelector('b').style.width = `${p * 100}%`;
  boot.querySelector('span').textContent = text;
  await nextFrame();
}
function fatal(title, lines) {
  boot.classList.remove('gone');
  boot.innerHTML = `<strong>${title}</strong><span>${lines.join('<br>')}</span><button>重新載入</button>`;
  boot.querySelector('button').onclick = () => location.reload();
}

function storage() {
  try { return window.localStorage; } catch { return undefined; }
}

function hasWebGL() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!gl;
  } catch {
    return false;
  }
}

async function main() {
  await progress(0.15, '把鏈子拖出來');
  if (!hasWebGL()) {
    fatal('畫面開不起來', ['這個瀏覽器沒有啟用 WebGL 2，遊戲畫不出 3D。', '請更新瀏覽器，或在瀏覽器設定裡打開「硬體加速」再試一次。']);
    return;
  }
  const save = createSave(storage());
  const input = createInput(canvas, root);

  let g = createGame({ seed: 7 });
  let state = 'title'; // title | story | play | choose | pause | dead | win
  let resumeTo = 'play';
  let tutorial = createTutorial(save.data.tutorial, () => {});
  let quality = 'high';
  let acc = 0;
  let deadT = 0;
  let ledger = createLedger();
  let grave = { before: null, list: [] }; // 這趟結束時可以留下的人
  let endHandled = false;
  let bossSound = false;
  let pending = []; // 還沒交給畫面的事件

  const audio = createAudio();
  let ui = null;
  const api = {
    save,
    input,
    data: { GEAR, KINDS, RELICS },
    /** 換畫面時決定底圖：標題清楚，標題底下的頁、開場與勝利用調暗的，戰鬥與死亡讓出 3D。 */
    backdrop() {
      const now = ui?.screens.current;
      ui?.key.show(now === 'title' ? 'title' : state === 'title' || state === 'story' || state === 'win' ? 'dim' : 'off');
    },
    gesture: () => audio.unlock(),
    sound: (type) => audio.event({ type }, g),
    /** 有場景的正式模式；規則還沒接上時是五波模式，墓窖與重數先不顯示。 */
    get campaign() { return !!g.stage; },
    get g() { return g; },
    start: begin,
    restart: () => start(),
    kit() {
      if (state === 'play') pause('kit');
    },
    heat: (n) => save.meta({ heat: n }),
    /** 結算時選誰留下；null＝維持原本那具。 */
    bury(i) {
      save.meta({ crypt: i === null ? grave.before : grave.list[i] });
    },
    resume,
    pause: () => pause(),
    title: toTitle,
    fullscreen,
    setting(name, value) {
      save.setting(name, value);
      applySettings(name);
    },
    pick(i) {
      if (g.phase !== 'choose') return;
      const id = g.offer[i];
      chooseGear(g, i);
      save.see('gear', id);
      save.write();
      setState('play');
      audio.scene(bossSound ? 'boss' : 'battle');
      ui.screens.show(null);
    },
  };

  await progress(0.35, '磨鉤子');
  ui = createUI(root, api);
  await progress(0.55, '點火');

  /* ---------- 畫質 ---------- */
  const touchy = matchMedia('(pointer: coarse)').matches;
  const auto = { quality: touchy ? 'mid' : 'high', scale: 1, sum: 0, n: 0, slow: 0 };
  const pickQuality = () => (save.data.settings.quality === 'auto' ? auto.quality : save.data.settings.quality);
  quality = pickQuality();
  let view;
  try {
    view = createView(canvas, { quality });
  } catch (error) {
    console.warn(error);
    fatal('畫面開不起來', ['顯示卡沒有回應。', '關掉其他分頁再重新載入，通常就會好。']);
    return;
  }
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    pause();
  });
  canvas.addEventListener('webglcontextrestored', resize);

  function resize() {
    const w = innerWidth;
    const h = innerHeight;
    const scale = save.data.settings.quality === 'auto' ? auto.scale : 1;
    // 標題蓋著主視覺，3D 只是在後面暖機，用很小的畫布就好
    if (state === 'title') view.resize(160, 90, 1);
    else view.resize(w, h, Math.min(devicePixelRatio || 1, DPR[quality]) * scale);
    const portrait = input.mode === 'touch' && h > w;
    document.body.classList.toggle('portrait', portrait);
    if (portrait) pause();
  }
  function applySettings(changed) {
    const s = save.data.settings;
    audio.setVolumes({ master: s.master, music: s.music, sfx: s.sfx });
    if (changed === 'quality' && s.quality === 'auto') Object.assign(auto, { scale: 1, slow: 0, sum: 0, n: 0 });
    const next = pickQuality();
    if (next !== quality) {
      quality = next;
      view.setQuality(next);
      resize();
    } else if (changed === 'quality') resize();
  }
  /** 連續兩段（各約 2 秒）平均低於 42 fps 就降一級，不自動升回去，免得忽上忽下。 */
  function watchSpeed(dt) {
    if (save.data.settings.quality !== 'auto' || state !== 'play' || dt > 0.5) return;
    auto.sum += dt;
    auto.n += 1;
    if (auto.sum < 2) return;
    auto.slow = auto.sum / auto.n > 1 / 42 ? auto.slow + 1 : 0;
    auto.sum = auto.n = 0;
    if (auto.slow < 2) return;
    auto.slow = 0;
    if (auto.quality !== 'low') {
      auto.quality = auto.quality === 'high' ? 'mid' : 'low';
      applySettings();
    } else if (auto.scale > 0.6) {
      auto.scale = 0.6;
      resize();
    }
  }

  /* ---------- 狀態 ---------- */
  function setState(next) {
    state = next;
    input.setPlaying(next === 'play');
    audio.pause(next === 'pause');
    api.backdrop();
    acc = 0;
  }
  /** 第一次按開始先放開場三句，之後直接進場。 */
  function begin() {
    if (save.data.story.intro) {
      start();
      return;
    }
    audio.unlock();
    setState('story');
    ui.screens.show('story', { lines: INTRO, done() { save.intro(); start(); } });
  }
  function start(opts = {}) {
    audio.unlock();
    const { heat, crypt } = save.data.meta;
    g = createGame({ seed: (Date.now() ^ (Math.random() * 1e9)) >>> 0, difficulty: heat, crypt, ...opts });
    pending = [];
    endHandled = false;
    bossSound = false;
    deadT = 0;
    ledger = createLedger();
    tutorial = createTutorial(save.data.tutorial, (learned, done) => save.tutorial(learned, done));
    ui.hud.reset();
    ui.screens.show(null);
    setState('play');
    audio.scene('battle');
    resize();
  }
  function toTitle() {
    save.write();
    warm = WARM; // 玩過一場就不用再暖機
    g = createGame({ seed: 7 });
    pending = [];
    ui.hud.reset();
    setState('title');
    ui.screens.show('title');
    resize();
    audio.scene('title');
  }
  function pause(page = 'pause') {
    if (state !== 'play') return;
    resumeTo = state;
    setState('pause');
    ui.screens.show(page);
  }
  function resume() {
    if (state !== 'pause' || document.body.classList.contains('portrait')) return;
    setState(resumeTo);
    ui.screens.show(null);
  }
  function fullscreen() {
    const doc = document;
    const el = doc.documentElement;
    if (doc.fullscreenElement) {
      doc.exitFullscreen?.();
      return;
    }
    const ask = el.requestFullscreen ?? el.webkitRequestFullscreen;
    if (!ask) {
      ui.hud.note('這個瀏覽器不支援全螢幕');
      return;
    }
    Promise.resolve(ask.call(el)).then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
  }
  const stats = () => ({ kills: g.kills, hit: g.bestHit, wave: g.stage ? 0 : g.wave, stage: g.stage?.name, time: g.t, win: g.phase === 'win' });

  /** 第一局什麼都是新紀錄，不用特別標。 */
  function finishRun() {
    const first = save.data.best.runs === 0;
    const broke = save.finish(stats());
    return first ? [] : broke;
  }
  /** 墓窖與重數。詞綴在這裡就擲好，玩家看得到自己選的是什麼。 */
  function settle(win) {
    if (!g.stage) return {};
    const level = g.stage.level ?? 1;
    const { meta, opened } = closeRun(save.data.meta, { win });
    save.meta(meta);
    grave = { before: meta.crypt, list: buriable(g.corpses).map((c) => bury(Math.random, c, { level })) };
    return { grave, opened };
  }

  function buzz(e) {
    const power = save.data.settings.shake;
    if (!power || input.mode !== 'touch' || !navigator.vibrate) return;
    const ms = { hurt: 45, slam: 30, multi: 25, burst: 25, cut: 70, bossFall: 90 }[e.type];
    if (ms) navigator.vibrate(ms * power);
  }
  function remember(e) {
    if (e.type === 'die' || e.type === 'hook') save.see('kinds', e.kind);
    if (e.type === 'hook' && e.relic) save.see('relics', e.relic);
    if (e.type === 'equip' && e.gear?.relic) save.see('gear', e.gear.relic);
  }

  /** 推進一步，並處理這一步發生的事。回傳 false 代表這一格到此為止。 */
  function advance(cmd) {
    view.snapshot(g);
    ledger.before(g);
    step(g, cmd);
    const events = drain(g);
    ledger.after(g, events);
    for (const e of events) {
      audio.event(e, g);
      buzz(e);
      remember(e);
      if (e.type === 'stage') view.wipe?.(e);
      if (e.type === 'boss') {
        bossSound = true;
        audio.scene('boss');
      }
    }
    if (events.length) {
      pending.push(...events);
      ui.hud.events(events);
    }
    if (g.phase === 'play') tutorial.update(g, events, STEP);

    if (g.phase === 'choose' && state === 'play') {
      setState('choose');
      ui.screens.show('choose', { offer: g.offer });
      return false;
    }
    if (g.phase === 'dead') {
      deadT += STEP;
      if (deadT >= DEATH_WAIT && !endHandled) {
        endHandled = true;
        const log = ledger.summary();
        const report = deathReport(log.killer.by, { runs: save.data.best.runs, doing: log.doing }, KINDS);
        const broke = finishRun();
        setState('dead');
        ui.screens.show('dead', { ...settle(false), report, stats: stats(), broke, ledger: log });
        audio.scene('dead');
        return false;
      }
    }
    if (g.phase === 'win' && !endHandled) {
      endHandled = true;
      const broke = finishRun();
      const result = { ...settle(true), stats: stats(), broke, corpses: g.corpses, ledger: ledger.summary() };
      setState('win');
      audio.scene('win');
      ui.screens.show('story', { lines: ENDING, done: () => ui.screens.show('win', result) });
      return false;
    }
    return true;
  }

  function run(count) {
    for (let i = 0; i < count; i++) {
      if (state !== 'play') return;
      if (!advance(input.read(g, view))) return;
    }
  }

  /* ---------- 標題暖機 ---------- */
  // 標題不畫 3D。只在剛開的時候，用小畫布在主視覺後面把模型建好、著色器編好，按開始才不會卡。
  const WARM = 130;
  let warm = 0;
  function warmUp(dt) {
    if (warm >= WARM) return;
    warm += 1;
    // 前段走 view 的標題流程（它會一格補一個模型，再背景編譯）；最後幾格真的畫第一處
    if (warm < WARM - 3) draw(dt);
    else view.render(g, [], dt, { alpha: 1, menu: false, shake: 0, flash: false, numbers: false });
  }

  /* ---------- 迴圈 ---------- */
  const debug = DEBUG && document.body.appendChild(Object.assign(document.createElement('div'), { id: 'debug' }));
  const meter = { t: 0, n: 0, sim: 0 };
  let last = performance.now();
  let frame = 0;
  const idle = { mx: 0, mz: 0, ax: 0, az: 1, swing: false, yank: false, hurl: false, use: false };

  function draw(dt) {
    const s = save.data.settings;
    view.render(g, pending, dt, {
      alpha: state === 'play' || state === 'dead' ? acc / STEP : 1,
      menu: state === 'title',
      shake: s.shake,
      flash: s.flash,
      numbers: s.numbers,
    });
    pending = [];
  }
  function tick(now) {
    requestAnimationFrame(tick);
    const dt = Math.min(0.25, Math.max(0, (now - last) / 1000));
    last = now;
    frame += 1;
    input.poll(now);
    ui.screens.tick();
    if (state === 'play') {
      watchSpeed(dt);
      acc += dt;
      const steps = Math.min(MAX_STEPS, Math.floor(acc / STEP + 1e-6));
      const t0 = performance.now();
      run(steps);
      meter.sim += performance.now() - t0;
      acc = steps === MAX_STEPS ? 0 : Math.max(0, acc - steps * STEP);
    } else if (state === 'dead') {
      // 死亡畫面後面的世界繼續動，但不再處理結果；照時間走，高更新率的螢幕不會變快
      acc = Math.min(acc + dt, MAX_STEPS * STEP);
      for (; acc >= STEP; acc -= STEP) {
        view.snapshot(g);
        step(g, idle);
        for (const e of drain(g)) pending.push(e);
      }
    }
    // 暫停時畫面不動，偶爾重畫就好
    if (state === 'title') {
      ui.key.update(now / 1000, input.cursor);
      warmUp(Math.min(dt, 0.1));
    } else if (state !== 'story' && state !== 'win' && (state !== 'pause' || frame % 20 === 0)) draw(state === 'pause' ? 0 : Math.min(dt, 0.1));
    if (state !== 'title') {
      ui.hud.update(g, view, state === 'play' ? dt : 0);
      ui.hud.lesson(tutorial, g);
    }
    audio.update(g, dt);
    if (debug) {
      meter.t += dt;
      meter.n += 1;
      if (meter.t > 0.5) {
        const s = view.stats();
        debug.textContent = `${Math.round(meter.n / meter.t)} fps  sim ${(meter.sim / meter.n).toFixed(2)}ms  draw ${s.calls}  tri ${s.tris}  ${quality}×${auto.scale}  敵 ${g.enemies.length}`;
        meter.t = meter.n = meter.sim = 0;
      }
    }
  }

  /* ---------- 接線 ---------- */
  input.on('back', () => {
    if (state === 'play') pause();
    else ui.screens.back();
  });
  input.on('any', () => ui.screens.any());
  input.on('kit', () => {
    if (state === 'play') api.kit();
    else if (ui.screens.current === 'kit') resume();
  });
  input.on('nav', (x, y) => ui.screens.nav(x, y));
  input.on('confirm', () => ui.screens.confirm());
  input.on('pick', (i) => ui.screens.pick(i));
  input.on('fullscreen', fullscreen);
  input.on('blur', () => pause());
  input.on('mode', resize);
  addEventListener('resize', resize);
  addEventListener('pagehide', () => save.write());
  addEventListener('pointerdown', () => audio.unlock(), { passive: true });
  addEventListener('keydown', () => audio.unlock());

  window.__dw = {
    get g() { return g; },
    get state() { return state; },
    get quality() { return quality; },
    view, audio, save, input, ui,
    gear: GEAR,
    step: run,
    start,
  };

  await progress(0.8, '掛上第一個人');
  applySettings();
  resize();
  ui.screens.show('title');
  await Promise.race([document.fonts?.ready, new Promise((done) => setTimeout(done, 1500))]);
  await progress(1, '走吧');
  audio.scene('title');
  boot.classList.add('gone');
  requestAnimationFrame((t) => {
    last = t;
    tick(t);
  });
}

main().catch((error) => {
  console.error(error);
  fatal('開場出了錯', ['重新載入一次。還是不行的話，換個瀏覽器試試。']);
});
