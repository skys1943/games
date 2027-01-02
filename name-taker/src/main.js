// 外殼：開機、固定步進迴圈、畫面切換、存檔。規則在 sim/，畫面在 view/，聲音在 audio/。
import { RELICS, STEP, createGame, drain, step } from './sim/index.js';
import { createView } from './view/index.js';
import { createCinema } from './view/cinema.js';
import { createAudio } from './audio/index.js';
import bg from '../assets/bg.mp3';
import bossTheme from '../assets/boss.mp3';
import { createInput } from './input.js';
import { createSave } from './save.js';
import { createUI } from './ui/index.js';
import * as META from './meta.js';
import * as OATH from './oath.js';
import { createLessons } from './ui/lessons.js';
import { WORD_IDS, whole } from './story.js';
import { CALM } from './ui/hud.js';
import { TOMB_COUNT } from './ui/names.js';

const MAX_STEPS = 5;
const END_WAIT = { dead: 0.6, win: 1.8 }; // 倒下／清光之後多久跳出結算
const DPR = { high: 2, mid: 1.5, low: 1 };
const query = new URLSearchParams(location.search);

const canvas = document.getElementById('stage');
const root = document.getElementById('ui');
const boot = document.getElementById('boot');
const nextFrame = () => new Promise((done) => {
  const id = setTimeout(done, 200); // 分頁在背景時不會有畫面更新，用計時器保底
  requestAnimationFrame(() => { clearTimeout(id); setTimeout(done, 0); });
});
/** 載入進度 0..1：熔金裂紋往右燒，主視覺跟著變亮 */
function burn(p) {
  boot.style.setProperty('--p', p.toFixed(3));
  const bar = boot.querySelector('b');
  if (bar) bar.style.width = `${p * 100}%`;
}
async function progress(p, text) {
  burn(p);
  boot.querySelector('span').textContent = text;
  await nextFrame();
}
function fatal(title, lines) {
  boot.classList.remove('gone');
  boot.querySelector('.foot').innerHTML = `<strong>${title}</strong><span>${lines.join('<br>')}</span><button>重新載入</button>`;
  boot.querySelector('button').onclick = () => location.reload();
}
function storage() {
  try { return window.localStorage; } catch { return undefined; }
}
/** 有沒有 WebGL 2；soft＝瀏覽器沒用到顯示卡，靠處理器硬算，一定很卡。 */
function probeWebGL() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return { ok: false, soft: false };
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return { ok: true, soft: !navigator.webdriver /* 自動測試的機器本來就沒有顯示卡，照高畫質跑 */ && /swiftshader|llvmpipe|software|basic render/i.test(name) };
  } catch {
    return { ok: false, soft: false };
  }
}
/** ?words=pounce,hounds（或 all）：這一頁假裝聽過這幾句，&truth=1＝也看過真結局；不寫進存檔，見 main 開頭。
    ?at=boss&relics=boots,fork&names=toll、?at=3&room=pit、&core=solo：直接跳到某一段，測試用。 */
function fromQuery() {
  const at = query.get('at');
  if (!at) return null;
  const list = (k) => (query.get(k) ?? '').split(',').filter(Boolean);
  const opts = { at: /^\d+$/.test(at) ? Number(at) : at, relics: list('relics') };
  if (query.has('room')) opts.room = query.get('room');
  if (query.has('names')) opts.names = list('names');
  if (query.has('core')) opts.core = query.get('core');
  if (query.has('torn')) opts.torn = list('torn');
  if (query.has('wholes')) opts.wholes = list('wholes');
  if (query.has('whole')) opts.whole = query.get('whole') !== '0';
  if (query.has('omen')) opts.omen = query.get('omen');
  if (query.has('oath')) opts.oath = Number(query.get('oath')) || 0;
  if (query.has('seed')) opts.seed = Number(query.get('seed')) || 1;
  return opts;
}

async function main() {
  await progress(0.1, '死人還記得你的名字');
  const gpu = probeWebGL();
  if (!gpu.ok) {
    fatal('畫面開不起來', ['這個瀏覽器沒有啟用 WebGL 2，遊戲畫不出 3D。', '請更新瀏覽器，或在瀏覽器設定裡打開「硬體加速」再試一次。']);
    return;
  }
  const save = createSave(storage());
  if (query.has('words')) save.pretend(query.get('words') === 'all' ? WORD_IDS : query.get('words').split(','), query.get('truth') === '1');
  const input = createInput(canvas);
  const audio = createAudio({ tracks: { bg, boss: bossTheme } });

  const idleGame = () => createGame({ seed: 7, names: save.data.carry });
  /** 刻碑刻開的裝備與「還沒撿過」的那幾件，從頭打與接著打都要帶。 */
  const carved = () => ({ gear: META.gearOf(save.data.meta), fresh: save.fresh?.() ?? [], unseen: save.unseen() });
  /** 破過三座墓，每座墓才有墓相；撕過菁英的名，才能整張撕下。 */
  const opened = () => ({ omen: save.data.oath.free ? 'roll' : null, lately: [...save.data.lately], whole: Object.keys(save.data.seen.torn ?? {}).length > 0 });
  let g = idleGame();
  let state = 'title'; // title | play | pause | swap | tear | dead | win | cine
  let acc = 0;
  let endT = 0;
  let killer = null;
  let inFinale = false;
  let lessons = null;
  let trip = { rooms: [], names: [], relics: new Set(), combos: new Set(), torn: new Set(), omens: new Set(), words: [] }; // 這一場走過的房間、第一次拿到的東西
  let jumped = false; // 測試跳段開場，不記分段紀錄
  let tally = META.createTally(); // 這一場賺的殘字
  /** 還沒入帳的殘字寫進存檔；中途離開也不會丟。 */
  const bank = () => { const n = tally.take(); if (n) save.earn(n); };
  let campAt = 0; // 從存點接著打時是第幾座墓，0＝從頭打
  let pending = []; // 還沒交給畫面的事件

  const api = {
    get game() { return g; },
    save,
    soft: gpu.soft,
    input,
    gesture: () => audio.unlock(),
    sound: (type) => audio.event({ type }, g),
    start: () => begin(),
    camp: () => fromCamp(),
    resume,
    pause: () => pause(),
    swap,
    tear,
    title: toTitle,
    truth: replayTruth,
    fullscreen,
    bring: (id) => save.bring(id),
    setting(name, value) {
      save.setting(name, value);
      applySettings(name);
    },
  };

  await progress(0.25, '磨利斬刀');
  const ui = createUI(root, api);

  /* ---------- 畫質 ---------- */
  const auto = { quality: gpu.soft ? 'low' : matchMedia('(pointer: coarse)').matches ? 'mid' : 'high', scale: 1, sum: 0, n: 0, slow: 0 };
  const pickQuality = () => (save.data.settings.quality === 'auto' ? auto.quality : save.data.settings.quality);
  let quality = pickQuality();
  let view;
  await progress(0.4, '點起火盆');
  try {
    view = createView(canvas, { quality });
    let p = 0.4;
    const creep = setInterval(() => {
      p += (0.92 - p) * 0.12;
      burn(p);
    }, 250);
    try { await view.ready; } finally { clearInterval(creep); }
  } catch (error) {
    console.warn(error);
    fatal('畫面開不起來', ['顯示卡沒有回應。', '關掉其他分頁再重新載入，通常就會好。']);
    return;
  }
  const cinema = createCinema(view);
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    pause();
  });
  canvas.addEventListener('webglcontextrestored', resize);

  function resize() {
    const scale = save.data.settings.quality === 'auto' ? auto.scale : 1;
    view.resize(innerWidth, innerHeight, Math.min(devicePixelRatio || 1, DPR[quality]) * scale);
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
  /** 連續兩段（各約 2 秒）平均低於 42 fps 就降一級；一段低於 24 fps 直接降到低。不自動升回去，免得忽上忽下。 */
  function watchSpeed(dt) {
    if (save.data.settings.quality !== 'auto' || state !== 'play' || dt > 0.5) return;
    auto.sum += dt;
    auto.n += 1;
    if (auto.sum < 2) return;
    const mean = auto.sum / auto.n;
    const awful = mean > 1 / 24;
    auto.slow = mean > 1 / 42 ? auto.slow + 1 : 0;
    auto.sum = auto.n = 0;
    if (auto.slow < 2 && !awful) return;
    auto.slow = 0;
    if (auto.quality !== 'low') {
      auto.quality = auto.quality === 'high' && !awful ? 'mid' : 'low';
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
    acc = 0;
  }
  /** 裝備滿了：停下來問要換掉哪一件。choice＝裝備 id、'heal'、'ink'、'back'。 */
  let asked = false; // 這一步碰到了，等事件處理完再開畫面
  function askSwap() {
    asked = false;
    if (!g.swap) return;
    setState('swap');
    ui.screens.show('swap', { relic: g.swap.relic });
  }
  /** 站到菁英的名牌前：停下來問要怎麼刻。choice＝{ id, drop } 或 'back'。 */
  let tearing = false;
  function askTear() {
    tearing = false;
    if (!g.tear) return;
    setState('tear');
    ui.screens.show('tear', { kind: g.tear.kind });
  }
  function tear(choice) {
    if (state !== 'tear') return;
    ui.screens.show(null);
    setState('play');
    advance({ ...IDLE, tear: choice });
  }
  function swap(choice) {
    if (state !== 'swap') return;
    ui.screens.show(null);
    setState('play');
    advance({ ...IDLE, swap: choice });
  }
  /* ---------- 過場 ---------- */
  let next = null; // 播完要做的事
  let queued = null; // 這一步發生的事要接著播哪一段
  let shown = 0; // 這一段播了幾秒，剛開始的按鍵不算跳過
  function playCine(id, then, more) {
    next = then;
    shown = 0;
    setState('cine');
    ui.cine.show(input.mode === 'touch');
    cinema.play(id, { g, ...more, onLine: ui.cine.line, onEvent: (e, scene) => audio.event(e, scene), onDone: () => {
      ui.cine.hide();
      const go = next;
      next = null;
      go?.();
    } });
  }
  function skipCine() {
    if (state === 'cine' && shown > 0.4) cinema.skip();
  }
  /** 原本的結局演完：九句都聽過、還沒看過真結局就接著演。跳過也算看過；沒演成（沒有這一段）不算。 */
  function afterEnd() {
    if (!whole(save.data.seen.words) || save.data.truth) return finish('win');
    playCine('truth', () => {
      if (shown > 0) save.sawTruth();
      finish('win');
    });
  }
  /** 圖錄裡再看一次：演完回到原來那一頁。 */
  function replayTruth() {
    if (!save.data.truth || state === 'cine' || state === 'play') return;
    const back = state;
    audio.unlock();
    playCine('truth', () => {
      setState(back);
      ui.screens.wake();
    });
  }
  /** 撕到名：第一次就聽到那個人的一句話。菁英的當場出現；王的等屍潮清完、門開了才出現。 */
  let saying = []; // 聽到了、還沒出字幕的
  function hear(id) {
    const n = save.hear(id);
    if (n === null) return;
    trip.words.push(id);
    if (id !== 'seize') saying.push({ id, n }); // 無名王那句在結局裡說
  }
  function speak() {
    if (!saying.length || !CALM.has(g.phase) || ui.hud.speaking) return;
    const { id, n } = saying.shift();
    ui.hud.word(id);
    audio.event({ type: 'word', n }, g);
  }
  /** 標題按下開始：第一次先演開場。 */
  function begin() {
    audio.unlock();
    if (manual || save.data.lessons.includes('cine-open')) {
      start();
      return;
    }
    save.lesson('cine-open');
    playCine('open', () => start());
  }
  /** 從存點接著打：帶著當時的裝備、名、時間與擊殺，血是滿的。 */
  function fromCamp() {
    const c = save.data.camp;
    if (!c) return begin();
    start({ at: c.tomb === 3 ? 9 : 6, relics: c.relics.filter((id) => RELICS[id]), names: c.names, ...(c.core ? { core: c.core } : null), ...(c.torn ? { torn: c.torn, wholes: c.wholes ?? [] } : null), start: c.start ?? null, oath: c.oath ?? 0, omen: opened().omen, boons: { ...META.boonsOf(save.data.meta), ...(c.revive ? { revive: 0 } : {}) } });
    g.player.revived = !!c.revive;
    Object.assign(g, { t: c.t, kills: c.kills, taken: [...c.taken], reward: 'any' });
    trip.before = c.kills; // 存點之前的擊殺，那時已經入帳
    jumped = false;
    campAt = c.tomb;
  }
  function start(opts = {}) {
    if (cinema.active) { // 測試直接開場時，過場讓路
      next = null;
      cinema.skip();
    }
    queued = null;
    asked = tearing = false;
    audio.unlock();
    bank(); // 按重新開始時，上一場的先入帳
    const { meta, oath } = save.data;
    g = createGame({ seed: (Date.now() ^ (Math.random() * 1e9)) >>> 0, names: [...save.data.carry], last: save.recent(), boons: META.boonsOf(meta), start: meta.start, oath: oath.on, ...carved(), ...opened(), ...(opts.at ? { omen: null } : null) /* 測試跳段：沒指定就不帶墓相，接著打的自己會給 */, ...opts });
    tally = META.createTally(OATH.oathRate(g.oath));
    save.begin();
    trip = { rooms: [], names: [], relics: new Set(), combos: new Set(), torn: new Set(), omens: new Set(), words: [], core: false };
    saying = [];
    jumped = !!opts.at;
    campAt = 0;
    pending = [];
    endT = 0;
    killer = null;
    inFinale = g.phase === 'finale';
    lessons = createLessons(save.data.lessons, save.lesson);
    ui.hud.reset();
    ui.screens.show(null);
    setState('play');
    audio.scene(g.boss ? 'boss' : 'battle', g);
  }
  function toTitle() {
    bank();
    save.write();
    g = idleGame();
    pending = [];
    ui.hud.reset();
    setState('title');
    ui.screens.show('title');
    audio.scene('title');
  }
  function pause() {
    if (state !== 'play' || g.phase === 'dead' || g.phase === 'win') return;
    setState('pause');
    ui.screens.show('pause');
  }
  function resume() {
    if (state !== 'pause') return;
    ui.screens.show(null);
    setState('play');
  }
  function fullscreen() {
    if (document.fullscreenElement) {
      document.exitFullscreen?.();
      return;
    }
    const el = document.documentElement;
    const ask = el.requestFullscreen ?? el.webkitRequestFullscreen;
    if (ask) Promise.resolve(ask.call(el)).catch(() => {});
    else alert('這個瀏覽器不支援全螢幕。iPhone 可以用「加入主畫面」。');
  }
  function finish(name) {
    const locked = !save.data.oath.free;
    const broke = save.finish({ kills: g.kills, wave: g.wave, time: g.t, win: name === 'win', tombs: TOMB_COUNT, timed: !campAt, oath: g.oath });
    const vow = name === 'win' ? { first: save.carved, opened: locked && save.data.oath.free } : {}; // first：這次新破第幾層；opened：第一次能刻墓誌
    bank();
    const gift = name === 'dead' ? save.mercy() : 0;
    setState(name);
    ui.screens.show(name, { g, by: killer, broke, finale: inFinale, trip, vow, earn: { sum: { ...tally.sum }, gift } });
    audio.scene(name);
    if (vow.first) audio.event({ type: 'oathLine' }, g);
  }
  const BUZZ = { hurt: 45, multi: 20, toll: 35, taken: 90, shieldBreak: 25, domeBreak: 60, copyBreak: 60, edictEnd: 70, loopBoom: 70, shelfFall: 25, seized: 90, takeBack: 70, steal: 40, stealBack: 45, fallHurt: 50, seizeCast: 35, bladeFly: 30, crackStone: 25, revive: 120, spite: 30, steleRise: 35, steleSlam: 110, wardBreak: 40, shellBreak: 60, sigilBoom: 30, flash: 20, oathEcho: 30, pounceWave: 40, grudgeCast: 25, boneBlast: 12 };
  function buzz(e) {
    const power = save.data.settings.shake;
    if (BUZZ[e.type] && power && input.mode === 'touch' && navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.(BUZZ[e.type] * power);
  }

  const loadout = () => save.carry([...g.player.relics, ...(g.player.core ? [g.player.core] : [])]);
  /** 推進一步，並處理這一步發生的事。回傳 false 代表這一格到此為止。 */
  function advance(cmd) {
    step(g, cmd);
    const events = drain(g);
    for (const e of events) {
      audio.event(e, g);
      buzz(e);
      tally.event(e);
      if (e.type === 'clear' || e.type === 'taken') bank();
      if (e.type === 'boss') audio.scene('boss', g);
      if (e.type === 'tomb') {
        audio.scene('battle', g);
        if (e.n === 3 && !jumped && !campAt) save.passTwo(g.t);
        if (!jumped && !manual && e.n !== campAt) queued = `tomb${e.n}`;
      }
      if (e.type === 'spawn') save.see('kinds', e.kind);
      if (e.type === 'room') {
        save.see('rooms', e.room);
        trip.rooms.push({ id: e.room, elite: !!g.room?.elite });
        inFinale = false;
        saying = [];
      }
      if (e.type === 'relic') {
        if (save.see('relics', e.id)) trip.relics.add(e.id);
        loadout();
      }
      if (e.type === 'core') {
        trip.core = save.see('cores', e.id);
        loadout();
      }
      if (e.type === 'swapAsk') asked = true;
      if (e.type === 'tearAsk') tearing = true;
      if (e.type === 'torn') {
        if (save.see('torn', e.id)) trip.torn.add(e.id);
        hear(e.id); // 會一起寫檔
      }
      if (e.type === 'omen') {
        if (save.see('omens', e.id)) trip.omens.add(e.id);
        save.walk(e.id);
      }
      if (e.type === 'combo' && save.see('combos', e.id)) trip.combos.add(e.id);
      if (e.type === 'taken') {
        save.take(e.id, g.t);
        trip.names.push(e.id);
        hear(e.id);
      }
      if (e.type === 'doors' && g.doors[0]?.tomb && !jumped) save.pitch({ tomb: g.doors[0].tomb, relics: g.player.relics, names: g.player.names, taken: g.taken, t: g.t, kills: g.kills, core: g.player.core, start: g.player.start, revive: g.player.revived, oath: g.oath, torn: g.player.torn, wholes: g.player.whole });
      if (e.type === 'finale') inFinale = true;
      if (e.type === 'dead') killer = e.by;
    }
    if (events.length) {
      pending.push(...events);
      ui.hud.events(events, g);
    }
    speak();
    const end = END_WAIT[g.phase];
    if (g.opening) { /* 開場挑陪葬品：上方自己有提示，教學句先不出來 */ } else if (end === undefined) lessons.update(g, events, STEP);
    else {
      endT += STEP;
      if (endT >= end) {
        if (g.phase === 'win' && !manual) queued = 'end';
        else finish(g.phase);
        return false;
      }
    }
    return true;
  }
  const IDLE = { mx: 0, mz: 0, tx: 0, tz: 1, bolt: false, dash: false, rain: false, raise: false, name: false, name2: false, roll: false, use: false };
  function run(count, cmd) {
    for (let i = 0; i < count; i++) {
      if (state !== 'play' || queued || asked || tearing) return;
      if (!advance(cmd ? { ...IDLE, ...cmd } : input.read(g, view))) return;
    }
  }

  /* ---------- 迴圈 ---------- */
  let last = performance.now();
  let frame = 0;
  let manual = false; // 測試用：時間只由 __nt.step 推進
  let covered = false; // 標題有主視覺蓋住，3D 只在開機時畫一次（先把材質備好），之後不畫，省電
  let still = false; // 測試用：只算鏡頭不繪製，沒有顯示卡的機器才跑得快

  function draw(dt) {
    const s = save.data.settings;
    const events = pending;
    pending = [];
    view.render(g, events, dt, { alpha: state === 'play' && !manual && !(g.freeze > 0) ? acc / STEP : 1, // 頓格時位置不動，再內插會前後抖
      menu: state === 'title', shake: s.shake, flash: s.flash, numbers: s.numbers, skip: still || covered, aim: state === 'play' ? input.aiming(g) : null });
  }
  function tick(now) {
    requestAnimationFrame(tick);
    const real = Math.max(0, (now - last) / 1000);
    const dt = Math.min(0.25, real);
    last = now;
    frame += 1;
    input.poll(now);
    if (state === 'play' && !manual) {
      watchSpeed(dt);
      acc += dt;
      const steps = Math.min(MAX_STEPS, Math.floor(acc / STEP + 1e-6));
      run(steps);
      acc = steps === MAX_STEPS ? 0 : Math.max(0, acc - steps * STEP);
    }
    if (asked && state === 'play') askSwap();
    if (tearing && state === 'play') askTear();
    if (queued) {
      const id = queued;
      queued = null;
      playCine(id, id === 'end' ? afterEnd : () => setState('play'), { seize: trip.words.includes('seize') });
    }
    if (state === 'cine') { // 照真實時間走，畫得再慢也準時結束
      shown += real;
      const s = save.data.settings;
      cinema.step(Math.min(real, 2), { shake: s.shake, flash: s.flash, skip: still });
      audio.update(g, dt);
      return;
    }
    // 暫停時畫面不動，偶爾重畫就好
    covered = state === 'title';
    const idle = state === 'pause' || state === 'swap' || state === 'tear';
    if (!idle || frame % 20 === 0) draw(idle ? 0 : Math.min(dt, 0.1));
    if (state !== 'title') ui.hud.update(g, view, state !== 'play' ? 0 : manual ? STEP : dt, { lessons, mode: input.mode });
    audio.update(g, dt);
  }

  /* ---------- 接線 ---------- */
  input.on('back', () => (state === 'cine' ? skipCine() : state === 'play' ? pause() : ui.screens.back()));
  input.on('nav', (x, y) => state !== 'cine' && ui.screens.nav(x, y));
  input.on('page', (d) => state !== 'cine' && ui.screens.page(d));
  input.on('confirm', () => (state === 'cine' ? skipCine() : ui.screens.confirm()));
  input.on('again', () => state !== 'cine' && ui.screens.again());
  input.on('blur', pause);
  addEventListener('resize', resize);
  addEventListener('pagehide', () => { bank(); save.write(); });
  document.addEventListener('visibilitychange', () => audio.mute(document.hidden));
  addEventListener('pointerdown', () => audio.unlock(), { passive: true });
  addEventListener('keydown', () => audio.unlock());
  addEventListener('keydown', (e) => { if (!e.repeat) skipCine(); });
  addEventListener('pointerdown', skipCine);

  window.__nt = {
    get g() { return g; },
    get state() { return state; },
    get quality() { return quality; },
    get manual() { return manual; },
    set manual(v) { manual = v; },
    get still() { return still; },
    set still(v) { still = v; },
    tombs: TOMB_COUNT,
    get lesson() { return lessons?.current ?? null; },
    view, audio, save, input, cinema, meta: META, oath: OATH,
    step: run,
    start,
  };

  applySettings();
  resize();
  const jump = fromQuery();
  if (jump) start(jump);
  else ui.screens.show('title');
  await progress(0.95, '王已經醒了');
  draw(0.016);
  await Promise.race([document.fonts?.ready, new Promise((done) => setTimeout(done, 1500))]);
  await progress(1, '王已經醒了');
  if (!jump) audio.scene('title');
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
