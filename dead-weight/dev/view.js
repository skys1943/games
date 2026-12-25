// ?stage=ash|cage|gallows|firepit|well|block 走第一幕的場景；不給就是原本的刑場。
// 畫面預覽頁：?q=high|mid|low&menu=1&wave=3&boss=1。用真的規則層與簡單機器人跑。
import { createGame, step, drain, chooseGear } from '../src/sim/index.js';
import { makeCorpse, attach } from '../src/sim/corpses.js';
import { spawnEnemy } from '../src/sim/enemies.js';
import { createView } from '../src/view/index.js';

const P = new URLSearchParams(location.search);
const view = createView(document.getElementById('c'), { quality: P.get('q') || 'mid' });
const size = () => view.resize(innerWidth, innerHeight, devicePixelRatio);
size();
addEventListener('resize', size);
const g = createGame({ mode: P.has('stage') ? 'act1' : 'm0', stage: P.get('stage') || undefined, seed: +(P.get('seed') || 3), wave: +(P.get('wave') || 1), bossOnly: P.has('boss'), empty: P.has('line'), gear: (P.get('gear') || '').split(',').filter(Boolean) });
const menu = P.has('menu');
// ?line：六種敵人與頭目排排站，鏈上掛滿不同的死人
if (P.has('line')) {
  g.player.z = 2.5;
  for (const k of (P.get('chain') || 'spear,bloat,fire').split(',')) attach(g, makeCorpse(g, k, { x: 0, z: 0 }), { silent: true });
  const kinds = ['bone', 'spear', 'shield', 'archer', 'bloat', 'fire'];
  kinds.forEach((k, i) => Object.assign(spawnEnemy(g, k), { x: -7.5 + i * 2.6, z: -1.5, y: 0, a: 0.3, act: 'walk', actDur: 0 }));
  if (P.has('butcher')) Object.assign(spawnEnemy(g, 'butcher'), { x: 7.5, z: -1.5, y: 0, a: -0.4, act: 'walk', actDur: 0 });
}
let n = 0;

// 會繞圈、會掃、會扯的假玩家
function bot() {
  const p = g.player;
  let best = null, bd = 99;
  for (const e of g.enemies) {
    const d = Math.hypot(e.x - p.x, e.z - p.z);
    if (d < bd) { bd = d; best = e; }
  }
  const c = { mx: 0, mz: 0, ax: 0, az: 1, swing: false, yank: false, hurl: false };
  if (!best) { c.mx = Math.cos(n / 70); c.mz = Math.sin(n / 70); return c; }
  const dx = (best.x - p.x) / bd, dz = (best.z - p.z) / bd;
  c.ax = dx; c.az = dz;
  const s = bd > 4 ? 1 : bd < 2.4 ? -0.9 : 0;
  c.mx = dx * s - dz * 0.6 - p.x * 0.05;
  c.mz = dz * s + dx * 0.6 - p.z * 0.05;
  const l = Math.hypot(c.mx, c.mz);
  if (l > 1) { c.mx /= l; c.mz /= l; }
  c.swing = bd < 5.2;
  c.yank = p.yankReady && bd < 6 && n % 90 === 0;
  c.hurl = n % 700 === 699;
  return c;
}

const opt = { alpha: 1, menu, shake: +(P.get('shake') ?? 1), flash: true, numbers: true };
function frame(steps = 1, dt = steps / 60) {
  for (let i = 0; i < steps; i++) {
    n++;
    if (g.phase === 'choose') chooseGear(g, 0);
    if (P.has('god')) g.player.hp = g.player.hpMax;
    if (!menu) view.snapshot(g);
    if (!menu && !P.has('still')) step(g, window.__cmd ? window.__cmd(g, n) : bot());
  }
  if (P.has('still')) g.t += dt;
  view.render(g, menu ? [] : drain(g), dt, opt);
}
window.__v = { spawn: (k, o) => Object.assign(spawnEnemy(g, k), o), g, view, frame, opt, step: (cmd) => { view.snapshot(g); step(g, cmd || bot()); }, draw: (dt, alpha) => view.render(g, drain(g), dt, { ...opt, alpha }) };
if (!P.has('manual')) {
  let last = performance.now();
  const loop = (t) => {
    const s = Math.min(3, Math.round((t - last) / (1000 / 60)));
    if (s > 0) { frame(s); last = t; }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
window.__ready = true;
