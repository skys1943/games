// 畫面預覽：?fx=場面&t=秒&q=high|mid|low。不給 t 就即時播放並循環；&l 顯示 draw call。
// 用真的規則層擺場面，再把時間推到指定那一刻。
import { rise, spite } from '../src/sim/boons.js';
import { createGame, step, drain } from '../src/sim/index.js';
import { hurtPlayer as hurt } from '../src/sim/core.js';
import { createView } from '../src/view/index.js';
import { createCinema } from '../src/view/cinema.js';

const P = new URLSearchParams(location.search);
const view = createView(document.getElementById('c'), { quality: P.get('q') || 'high' });
const size = () => view.resize(innerWidth, innerHeight, devicePixelRatio);
size(); addEventListener('resize', size);
const IDLE = { mx: 0, mz: 0, tx: 0, tz: -4 };
const run = (g, n, c = {}) => { for (let i = 0; i < n; i++) step(g, { ...IDLE, ...c }); drain(g); };
let uid = 9000;
const foe = (g, kind, x, z, o = {}) => { const e = { id: uid++, kind, x, z, px: x, pz: z, y: 0, a: Math.atan2(g.player.x - x, g.player.z - z), hp: 90, hpMax: 90, r: 0.45, act: 'walk', actT: 0, actDur: 0, move: null, stun: 0, burn: 0, flash: 0, shieldUp: kind === 'shield', elite: false, name: null, scale: 1, kx: 0, kz: 0, cool: 9, side: 1, sp: 1, blockT: 0, bt: 0, ...o }; g.enemies.push(e); return e; };
const crowd = (g, hp = 400) => { for (const [k, x, z] of [['crawler', -3, -2.4], ['crawler', -1.4, -3.4], ['crawler', 0.4, -2.6], ['ghoul', 2.2, -3.4], ['crawler', 3.6, -1.6], ['ghoul', -4.6, -4], ['shield', 0.8, -5], ['shield', -2.4, -5.4], ['caster', 4.8, -6.4], ['crawler', -5, 0.6], ['crawler', 4.6, 2], ['crawler', -3.6, 3.4]]) foe(g, k, x, z, { hp, hpMax: hp }); };
const base = (o = {}) => { const g = createGame({ seed: 5, ...o }); run(g, 2); g.enemies.length = 0; if (g.queue) g.queue.length = 0; g.batchIn = 99; Object.assign(g.player, { x: 0, z: 0.5, px: 0, pz: 0.5 }); return g; };
const boss = (hp) => { const g = createGame({ seed: 5, at: 'boss' }); for (let i = 0; i < 400 && g.phase !== 'boss'; i++) step(g, IDLE); drain(g); Object.assign(g.player, { x: 0.5, z: 3.4, px: 0.5, pz: 3.4, inv: 99 }); if (hp) g.boss.hp = hp; return g; };
const move = (g, m) => { g.boss.q = [m]; g.boss.gap = 0; g.boss.act = 'walk'; };
// 場面：回傳 {g, cmd(第幾步)}
const S = {
  still: () => { const g = base(); crowd(g); return { g }; },
  empty: () => ({ g: base() }),
  menu: () => { const g = base(); g.enemies.length = 0; Object.assign(g.player, { x: 0.6, z: -1, px: 0.6, pz: -1, a: -0.35 }); return { g, menu: true, freeze: true }; },
  bolt: () => { const g = base(); crowd(g); return { g, cmd: (i) => ({ bolt: i === 1, tx: 0.4, tz: -2.6 }) }; },
  fork: () => { const g = base({ relics: ['fork'] }); crowd(g); return { g, cmd: (i) => ({ bolt: i === 1, tx: 0.4, tz: -2.6 }) }; },
  dash: () => { const g = base(); crowd(g); g.player.x = g.player.px = -4; return { g, cmd: (i) => ({ dash: i === 1, tx: 5, tz: -3.4 }) }; },
  firewall: () => { const g = base({ relics: ['boots', 'fork'] }); crowd(g); g.player.x = g.player.px = -4; return { g, cmd: (i) => ({ dash: i === 1, bolt: i === 60, tx: i < 30 ? 5 : -2, tz: i < 30 ? -2 : -4 }) }; },
  inferno: () => { const g = base({ relics: ['boots', 'hilt'] }); crowd(g); g.player.x = g.player.px = -3; return { g, cmd: (i) => ({ dash: i === 1 || i === 40, tx: 5, tz: -2.6, mz: i > 15 && i < 40 ? 1 : 0 }) }; },
  rain: () => { const g = base(); crowd(g); return { g, cmd: (i) => ({ rain: i === 1, tx: 0, tz: -4 }) }; },
  follow: () => { const g = base({ relics: ['cloak', 'rod'] }); crowd(g); return { g, cmd: (i) => ({ rain: i === 1, mx: 0.4 }) }; },
  fireball: () => { const g = base({ relics: ['cloak', 'boots'] }); crowd(g); return { g, cmd: (i) => ({ rain: i === 1, dash: i === 40, tx: 3, tz: -4 }) }; },
  raise: () => { const g = base({ relics: ['mask'] }); crowd(g); return { g, cmd: (i) => ({ raise: i === 1, tx: -0.5, tz: -2 }) }; },
  web: () => { const g = base({ relics: ['fork', 'rod', 'mask'] }); crowd(g); return { g, cmd: (i) => { if (i === 70 && g.thralls[0]) g.thralls[0].t = 99; return { raise: i === 1, tx: 0, tz: -2 }; } }; },
  toll: () => { const g = createGame({ seed: 5, names: ['toll'] }); run(g, 2); g.enemies.length = 0; g.queue && (g.queue.length = 0); g.batchIn = 99; Object.assign(g.player, { x: 0, z: 0.5, px: 0, pz: 0.5 }); for (let i = 0; i < 34; i++) { const a = i * 2.4, d = 1.8 + Math.sqrt(i) * 0.95; foe(g, i % 5 === 4 ? 'ghoul' : 'crawler', Math.cos(a) * d, 0.5 + Math.sin(a) * d, { hp: 30, hpMax: 30 }); } return { g, cmd: (i) => ({ name: i === 1 }) }; },
  slam: () => { const g = boss(); return { g, cmd: (i) => { if (i === 1) move(g, 'slam'); } }; },
  sweep: () => { const g = boss(); return { g, cmd: (i) => { if (i === 1) move(g, 'sweep'); } }; },
  rings: () => { const g = boss(); return { g, cmd: (i) => { if (i === 1) move(g, 'rings'); } }; },
  bells: () => { const g = boss(); return { g, cmd: (i) => { if (i === 1) move(g, 'bells'); } }; },
  dome: () => { const g = boss(); return { g, cmd: (i) => { if (i === 1) move(g, 'dome'); if (i === 148) { g.player.z = g.boss.z + 4.2; } return { dash: i === 150, tx: g.boss.x, tz: g.boss.z }; } }; },
  take: () => { const g = boss(); g.boss.hp = 1; return { g, cmd: (i) => { if (g.phase === 'take' && g.phaseT < 0.3) Object.assign(g.player, { x: g.boss.x - 0.3, z: g.boss.z + 3, px: g.boss.x - 0.3, pz: g.boss.z + 3 }); return { bolt: i % 20 === 1 && g.phase === 'boss', tx: g.boss?.x, tz: g.boss?.z, use: g.phase === 'take' && i % 10 === 0 }; } }; },
  // 護甲剝落：第 30 格把血降到剛過門檻；armorBoth 一口氣掉到底，兩批一起炸
  armor1: () => { const g = boss(); return { g, cmd: (i) => { if (i === 30) g.boss.hp = Math.floor(g.boss.hpMax * 0.66); } }; },
  armor2: () => { const g = boss(); g.boss.hp = Math.floor(g.boss.hpMax * 0.6); run(g, 2); return { g, cmd: (i) => { if (i === 30) g.boss.hp = Math.floor(g.boss.hpMax * 0.33); } }; },
  armorBoth: () => { const g = boss(); return { g, cmd: (i) => { if (i === 30) g.boss.hp = Math.floor(g.boss.hpMax * 0.33); } }; },
  armorDie: () => { const g = boss(); g.boss.hp = 40; run(g, 2); return { g, cmd: (i) => { if (i === 40) g.boss.hp = 1; if (g.phase === 'take' && g.phaseT < 0.3) stand(g, g.boss.x - 0.3, g.boss.z + 3); return { bolt: i > 40 && i % 20 === 1 && g.phase === 'boss', tx: g.boss?.x, tz: g.boss?.z, use: g.phase === 'take' && i % 10 === 0 }; } }; },
  drops: () => { const g = base(); ['fork', 'cloak', 'boots', 'rod', 'hilt', 'mask'].forEach((r, i) => g.drops.push({ id: uid++, relic: r, x: (i - 2.5) * 2.5, z: -2 + (i % 2) * 0.8, t: 0, near: i === 2 ? 0.6 : 0 })); return { g, freeze: true, tickDrops: true }; },
  curse: () => { const g = base(); foe(g, 'caster', -4, -5, { cool: 0, side: 1 }); foe(g, 'caster', 4, -5, { cool: 0.4 }); foe(g, 'ghoul', 2.6, -1.6, { cool: 0 }); foe(g, 'shield', -1.4, -1, { cool: 0 }); foe(g, 'ghoul', -5, 2, { elite: true, scale: 1.45, name: '啃名者', cool: 1 }); g.player.inv = 99; return { g }; },
};
let cur = null, n = 0;
const load = (k) => { cur = S[k](); n = 0; };
const opt = { alpha: 1, shake: +(P.get('shake') ?? 1), flash: true, numbers: true };
// 目前活著的粒子數，與這個場面的最高值
let PM = null, peak = 0; const at = []; /* at：有命中的格 */ const alive = () => { if (!PM) view.scene.traverse((o) => { if (o.geometry?.attributes?.aP && o.geometry.attributes.aQ) PM = o; }); return PM ? PM.geometry.instanceCount : 0; };
function tick(skip) {
  const { g } = cur; n += 1;
  const c = cur.cmd?.(n);
  if (cur.freeze) { g.t += 1 / 60; if (cur.tickDrops) for (const d of g.drops) d.t += 1 / 60; } else { step(g, { ...IDLE, ...c }); g.player.inv = Math.max(g.player.inv, 0.1); }
  if (cur.near) { const C = view.camera, o = C.lookAt; if (!C.__near) { C.__near = 1; C.lookAt = function (v) { if (window.__cur().near) { this.position.set(0.4, 2.1, 5.6); return o.call(this, 0.3, 1.15, 0); } return o.call(this, v); }; } }
  const ev = drain(g); if (ev.some((e) => e.type === 'hit')) at.push(n);
  view.render(g, ev, 1 / 60, { ...opt, ...cur.opt, menu: !!cur.menu, aim: cur.aim || null, skip }); peak = Math.max(peak, alive());
}
// 給截圖用：同一頁連續跳到多個場面
window.__seek = (k, t) => { if (cur?.k !== k || n / 60 > t) { load(k); cur.k = k; peak = 0; at.length = 0; } while (n < Math.round(t * 60) - 1) tick(true); tick(false); return { ...view.stats(), phase: cur.g.phase, n, parts: alive(), peak, at: at.slice(-9).join() }; };
window.__scenes = () => Object.keys(S); window.__view = view; window.__cur = () => cur;
view.ready.then(() => {
  const k = P.get('fx') || 'still';
  if (P.has('t')) window.__seek(k, +P.get('t'));
  else if (!P.has('wait')) { load(k); const loop = () => { tick(false); if (n > 420) load(k); if (P.has('l')) document.getElementById('l').textContent = JSON.stringify(view.stats()); requestAnimationFrame(loop); }; loop(); }
  window.__ready = true;
}, (e) => { window.__err = String(e && e.stack || e); });
// 真的打起來的樣子：四件裝備混戰
S.fight = () => { const g = createGame({ seed: 7, relics: ['boots', 'fork', 'rod', 'mask'], names: ['toll'], at: 2 }); g.player.hp = g.player.hpMax = 1e6; return { g, cmd: (i) => { let b = null, d = 99; for (const e of g.enemies) { const q = Math.hypot(e.x - g.player.x, e.z - g.player.z); if (q < d) { d = q; b = e; } } const p = g.player, a = i / 50; return { mx: Math.cos(a) * 0.8 - p.x * 0.08, mz: Math.sin(a) * 0.8 - p.z * 0.08, tx: b ? b.x : 0, tz: b ? b.z : -3, bolt: i % 8 === 0, dash: i % 97 === 0, rain: i % 130 === 60, raise: i % 200 === 30 }; } }; };
for (const [k, x, z] of [['cornerA', 14, 10], ['cornerB', -14, -10], ['cornerC', -14, 9.5]]) S[k] = () => { const g = base(); Object.assign(g.player, { x, z, px: x, pz: z }); crowd(g); return { g, cmd: () => ({ tx: x, tz: z }) }; };
// 量主角模型最低點：menu 用來確認劍尖與鞋底貼地
window.__heroLow = () => { let m = null; view.scene.getObjectByName('hero').traverse((o) => { if (o.isSkinnedMesh) m = o; }); const v = m.position.clone(), L = m.geometry.attributes._misc, out = {}; for (let i = 0; i < L.count; i++) { m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); const k = L.getX(i); if (!(out[k] <= v.y)) out[k] = +v.y.toFixed(3); } return out; };

// ── 五種房間、門、瞄準、新裝備 ──
const room = (id, o = {}) => { const g = base({ at: 2, room: id, ...o }); g.batch = 99; for (const p of g.arena.props) p.next = 99; return g; };
const prop = (g, k) => g.arena.props.filter((p) => p.kind === k);
for (const id of ['hall', 'pit', 'bells', 'hold', 'crypt']) {
  S[id] = () => { const g = room(id); if (id === 'hold') Object.assign(g.player, { z: 3, pz: 3 }); crowd(g); if (id === 'crypt') { prop(g, 'coffin').forEach((c, i) => { c.hp = [130, 60, 0, 100, 25, 130][i]; c.dead = c.hp <= 0; c.next = i === 0 ? 1 : 99; }); } return { g, cmd: (i) => ({ bolt: i === 34, tx: 1, tz: -3 }) }; };
  S[id + 'Fight'] = () => { const g = createGame({ seed: 7, relics: ['boots', 'fork', 'rod', 'mask'], at: 3, room: id }); g.player.hp = g.player.hpMax = 1e6; return { g, cmd: pilot(g) }; };
}
const pilot = (g) => (i) => { let b = null, d = 99; for (const e of g.enemies) { const q = Math.hypot(e.x - g.player.x, e.z - g.player.z); if (q < d) { d = q; b = e; } } const p = g.player, a = i / 50; return { mx: Math.cos(a) * 0.8 - p.x * 0.08, mz: Math.sin(a) * 0.8 - p.z * 0.08, tx: b ? b.x : 0, tz: b ? b.z : -3, bolt: i % 8 === 0, dash: i % 97 === 0, rain: i % 130 === 60, raise: i % 200 === 30 }; };
S.fallPit = () => { const g = room('pit'); Object.assign(g.player, { x: 3, z: 0, px: 3, pz: 0 }); for (let i = 0; i < 6; i++) foe(g, i % 3 ? 'crawler' : 'ghoul', 1.2 + i * 0.7, -1.8 - (i % 2) * 0.3, { hp: 900, hpMax: 900 }); return { g, cmd: (i) => { if (i === 10) for (const e of g.enemies) e.kz = -16; return { tx: 3, tz: -5 }; } }; };
S.bellHit = () => { const g = room('bells'); Object.assign(g.player, { x: -3, z: -2, px: -3, pz: -2 }); crowd(g); foe(g, 'ghoul', -6.8, -2.4); foe(g, 'crawler', -4.6, -5.6); return { g, cmd: (i) => ({ dash: i === 10, tx: -8, tz: -5 }) }; };
S.lampLow = () => { const g = room('hold'); crowd(g); Object.assign(g.player, { z: 3.4, pz: 3.4 }); prop(g, 'lamp')[0].hp = 90; return { g }; };
S.lampOut = () => { const g = room('hold'); crowd(g); Object.assign(g.player, { z: 3.4, pz: 3.4 }); return { g, cmd: (i) => { if (i === 5) { prop(g, 'lamp')[0].hp = 0; prop(g, 'lamp')[0].dead = true; g.room.dark = true; g.events.push({ type: 'lampOut', x: 0, z: 0 }); } return { bolt: i === 110, tx: 1, tz: -3 }; } }; };
S.coffin = () => { const g = room('crypt'); Object.assign(g.player, { x: 0, z: 0.6, px: 0, pz: 0.6 }); return { g, cmd: (i) => { const c = prop(g, 'coffin')[2]; if (i === 5) c.hp = 40; return { dash: i === 40, tx: 0, tz: -6 }; } }; };
const doorsOf = (a, b) => (g) => { g.doors = [a && { id: 1, x: -5, z: -10.2, near: 0.4, elite: false, ...a }, b && { id: 2, x: 5, z: -10.2, near: 0, elite: false, ...b }].filter(Boolean); };
S.doors = () => { const g = room('hall'); Object.assign(g.player, { x: -1, z: -6.4, px: -1, pz: -6.4 }); g.phase = 'door'; doorsOf({ room: 'pit', reward: 'bolt' }, { room: 'crypt', reward: 'rain', elite: true })(g); return { g, freeze: true }; };
S.doors2 = () => { const g = room('crypt'); Object.assign(g.player, { x: 1, z: -7.4, px: 1, pz: -7.4 }); g.phase = 'door'; doorsOf({ room: 'pit', reward: 'heal' }, { room: 'bells', reward: 'roll' })(g); return { g, freeze: true }; };
S.doorBoss = () => { const g = room('bells'); Object.assign(g.player, { x: 2, z: -7, px: 2, pz: -7 }); g.phase = 'door'; doorsOf(null, { room: 'boss', reward: null })(g); return { g, freeze: true }; };
S.enter = () => { const g = room('hall'); return { g, cmd: (i) => { if (i === 2) { g.phase = 'enter'; g.phaseT = 0; g.phaseDur = 0.9; g.next = { room: 'pit', reward: 'any' }; } } }; };
for (const [k, x, z, c] of [['bolt', 5, -3], ['dash', 5, -3], ['rain', 4, -3.5], ['raise', 4, -2.5], ['name', 0, 0], ['rain', 4, -3.5, true]]) S['aim_' + k + (c ? '_x' : '')] = () => { const g = base(); crowd(g); return { g, aim: { skill: k, x, z, cancel: !!c } }; };
const gear = (relics, cmd, o = {}, prep) => () => { const g = base({ relics }); crowd(g, o.hp || 400); if (o.x != null) g.player.x = g.player.px = o.x; prep?.(g); return { g, cmd: cmd(g) }; };
// 刻碑：未亡、記仇的人、縱火者
S.revive = () => { const g = base({ boons: { hp: 0, roll: 0, pick: false, revive: 30 } }); crowd(g); return { g, cmd: (i) => { if (i === 12) rise(g); return {}; } }; };
S.spite = () => { const g = base({ start: 'grudge' }); crowd(g); return { g, cmd: (i) => { if (i === 12) spite(g); return {}; } }; };
S.arson = () => { const g = base({ start: 'arson' }); crowd(g); return { g, cmd: (i) => ({ roll: i === 1, mx: 0.8, mz: -0.4 }) }; };
S.orb = gear(['orb'], () => (i) => ({ bolt: i === 1, tx: 0.4, tz: -2.6 }));
S.beam = gear(['beam', 'fork'], () => (i) => ({ bolt: i < 40, tx: -3, tz: -4 }), { x: 2 });
S.echo = gear(['echo', 'boots'], () => (i) => ({ dash: i === 1, tx: 5, tz: -3.4 }), { x: -4 });
S.hook = gear(['hook', 'frost'], () => (i) => ({ dash: i === 1, tx: 5, tz: -3.4 }), { x: -4 });
S.wave = gear(['wave', 'orb'], () => (i) => ({ rain: i === 1, tx: 1, tz: -6 }));
S.waveRing = gear(['wave', 'cloak'], () => (i) => ({ rain: i === 1, tx: 1, tz: -6 }));
S.crown = gear(['crown', 'hook'], () => (i) => ({ rain: i === 1, dash: i === 60, tx: 2, tz: -3 }));
S.giant = gear(['giant', 'rod'], () => (i) => ({ raise: i === 1, bolt: i === 100, tx: 0.5, tz: -2 }));
S.leash = gear(['leash', 'mask'], () => (i) => ({ raise: i === 1 || i === 70, tx: i < 40 ? -2 : 4, tz: i < 40 ? 0 : -3 }));
S.frost = gear(['frost'], () => (i) => ({ roll: i === 1 || i === 28, mx: 0.8, mz: -0.55, bolt: i === 62, tx: 2, tz: -2.6 }), { x: -4 });
S.decoy = gear(['decoy', 'mask'], () => (i) => ({ roll: i === 1, mx: 0.6, mz: 0.8, tx: 0, tz: -3 }));
S.relics2 = () => { const g = base(); ['orb', 'beam', 'echo', 'hook', 'wave', 'crown', 'giant', 'leash', 'frost', 'decoy'].forEach((r, i) => g.drops.push({ id: uid++, relic: r, x: (i % 5 - 2) * 2.6, z: i < 5 ? -3.4 : 0.2, t: 0, near: 0 })); g.player.z = g.player.pz = 3; return { g, freeze: true, tickDrops: true }; };
S.bossTop = () => { const g = boss(); return { g, cmd: (i) => { g.boss.x = g.boss.px = 0; g.boss.z = g.boss.pz = -9.4; g.player.x = g.player.px = 0.8; g.player.z = g.player.pz = -5.6; if (i === 1) move(g, 'slam'); } }; };
// 近看人物：把鏡頭壓低靠近
for (const [k, f] of [['nearCaster', (g) => { foe(g, 'caster', 0.9, 0.4, { cool: 9 }); foe(g, 'caster', -1.1, 0.2, { a: 2.6, cool: 9 }); }], ['nearGiant', (g) => { g.thralls.push({ id: 7, x: 1.2, z: 0, px: 1.2, pz: 0, a: 0.3, act: 'idle', actT: 0, actDur: 1, t: 1, dur: 9, giant: true, scale: 1.9 }); }], ['nearDecoy', (g) => { g.decoys = [{ id: 8, x: 1.2, z: 0.6, a: 0.3, t: 0.6, dur: 2 }]; }]]) S[k] = () => { const g = base(); f(g); return { g, freeze: true, near: true }; };
// 換房要多久（毫秒）：逐一切過五間，含上傳貼圖與第一次繪製
window.__roomMs = () => { const out = {}; for (const id of ['hall', 'pit', 'bells', 'hold', 'crypt', 'pit', 'hall']) { const g = room(id), t = performance.now(); view.render(g, [], 1 / 60, {}); view.renderer.getContext().readPixels(0, 0, 1, 1, 6408, 5121, new Uint8Array(4)); const a = performance.now(); view.render(g, [], 1 / 60, {}); view.renderer.getContext().readPixels(0, 0, 1, 1, 6408, 5121, new Uint8Array(4)); out[id + (out[id] ? '2' : '')] = [Math.round(a - t), Math.round(performance.now() - a)]; } return out; };

// ── 第二座墓：用真的規則層擺；欄位沒有就自己塞 ──
const crowd2 = (g, hp = 400) => { for (const [k, x, z] of [['inkling', -3, -2.4], ['inkling', -1.4, -3.4], ['inkling', 0.6, -2.6], ['ghoul', 2.2, -3.4], ['inkling', 3.6, -1.6], ['ghoul', -4.6, -4], ['shield', 0.8, -5], ['shield', -2.4, -5.4], ['binder', 4.8, -5.8], ['inkling', -5, 0.6], ['inkling', 4.6, 2], ['inkling', -3.6, 3.4], ['caster', -6.4, -6]]) foe(g, k, x, z, { hp, hpMax: hp }); };
const room2 = (id, o = {}) => { const g = base({ at: { flood: 6, shelves: 7 }[id] || 8, room: id, ...o }); g.batch = 99; for (const p of g.arena.props) p.next = 99; return g; };
const link2 = (g) => { const L = g.enemies.filter((e) => e.kind === 'shield'), b = g.enemies.find((e) => e.kind === 'binder'); if (L.length > 1 && b && g.links) { [L[0].link, L[1].link] = [L[1].id, L[0].id]; g.links.push({ id: 900, a: L[0].id, b: L[1].id, by: b.id, x1: L[0].x, z1: L[0].z, x2: L[1].x, z2: L[1].z, x: 0, z: 0, t: 0, dur: 12 }); } };
for (const id of ['flood', 'shelves', 'crypt', 'pit', 'hold']) S[id + '2'] = () => { const g = room2(id); if (id === 'hold' || id === 'flood') Object.assign(g.player, { z: 2.4, pz: 2.4 }); crowd2(g); link2(g); g.inks?.push({ id: 5, x: 1.8, z: 0.2, r: 1.1, t: 0, dur: 8 }); return { g, cmd: (i) => ({ bolt: i === 34, tx: 1, tz: -3 }) }; };
S.deep = () => { const g = room2('flood'); Object.assign(g.player, { x: -4.6, z: 1.4, px: -4.6, pz: 1.4 }); crowd2(g); g.water.next = 0.05; return { g, cmd: (i) => ({ bolt: i === 130, tx: -1.4, tz: -3.4, mx: i < 60 ? -0.5 : 0, mz: i < 60 ? 0.9 : 0 }) }; };
S.shelfFall = () => { const g = room2('shelves'); Object.assign(g.player, { x: -5.8, z: -1, px: -5.8, pz: -1 }); crowd2(g); g.arena.props[1].burn = 0; return { g, cmd: (i) => { if (i === 4) { g.arena.props[2].burn = 0.02; g.arena.props[4].burn = 0.02; } return { dash: i === 10, tx: 4, tz: -4.6 }; } }; };
S.shelfBurn = () => { const g = room2('shelves'); crowd2(g); g.arena.props[1].burn = 0.02; g.arena.props[4].burn = 0.02; return { g }; };
const boss2 = (o = {}) => { const g = createGame({ seed: 5, at: 'boss2', names: ['toll', 'edict'], ...o }); for (let i = 0; i < 400 && g.phase !== 'boss'; i++) step(g, IDLE); drain(g); Object.assign(g.player, { x: 0.6, z: 3.2, px: 0.6, pz: 3.2, inv: 99 }); g.boss.hp = g.boss.hpMax = 1e6; return g; };
const act2 = (m, prep, cmd) => () => { const g = boss2(); prep?.(g); return { g, cmd: (i) => { if (i === 1) { g.boss.q = [m]; g.boss.gap = 0; g.boss.act = 'walk'; } return cmd?.(i, g) || {}; } }; };
const walk = (i) => { const a = i / 34; return { mx: Math.cos(a), mz: Math.sin(a) * 0.8, tx: 0, tz: -4 }; };
S.quill = act2('quill'); S.inscribe = act2('inscribe', null, walk); S.scrolls = act2('scrolls'); S.tide = act2('tide'); S.erase = act2('erase', (g) => { g.boss.phase = 2; g.boss.hp = 0.6e6; });
const log = (k) => (g) => { for (let i = 0; i < 6; i++) g.player.log?.push({ skill: k, t: g.t - 1 }); };
for (const k of ['bolt', 'rain', 'dash', 'raise', 'name']) S['copy_' + k] = act2('copy', log(k));
S.copyBreak = act2('copy', log('bolt'), (i, g) => ({ dash: i === 70, tx: g.boss.x, tz: g.boss.z }));
S.edict = () => { const g = room2('shelves', { names: ['toll', 'edict'] }); g.arena.props.length = 4; Object.assign(g.player, { x: -5.5, z: 1.4, px: -5.5, pz: 1.4 }); crowd2(g, 60); for (let i = 0; i < 16; i++) foe(g, 'inkling', -5 + i * 0.75, -0.6 + (i % 3) * 1.5, { hp: 30, hpMax: 30 }); const slot = g.player.cd.name2?.id === 'edict' ? 'name2' : 'name'; return { g, cmd: (i) => { const u = i / 60; return { [slot]: i === 1 || i === 205, mx: 1, mz: Math.sin(u * 2.2) * 0.9, tx: 6, tz: 0 }; } }; };
S.take2 = () => { const g = boss2({ names: ['toll'] }); g.boss.hp = 1; return { g, cmd: (i) => { if (g.phase === 'take' && g.phaseT < 0.3) Object.assign(g.player, { x: g.boss.x - 0.3, z: g.boss.z + 3, px: g.boss.x - 0.3, pz: g.boss.z + 3 }); return { bolt: i % 20 === 1 && g.phase === 'boss', tx: g.boss?.x, tz: g.boss?.z, use: g.phase === 'take' && i % 10 === 0 }; } }; };
S.relics3 = () => { const g = base(); ['tongue', 'pall', 'loop', 'margin', 'nail', 'moon', 'coal', 'bind'].forEach((r, i) => g.drops.push({ id: uid++, relic: r, x: (i % 4 - 1.5) * 2.6, z: i < 4 ? -3.4 : 0.2, t: 0, near: 0 })); g.player.z = g.player.pz = 3; return { g, freeze: true, tickDrops: true }; };
S.moon = gear(['moon'], () => (i) => ({ dash: i === 1, tx: 2, tz: -3 }), { x: -3 });
S.coal = gear(['coal'], () => (i) => ({ rain: i === 1, tx: 0, tz: -3 }), { hp: 30 });
S.bind = gear(['bind'], () => (i) => ({ raise: i === 1, tx: 0, tz: -2 }));
S.fight2 = () => { const g = createGame({ seed: 7, relics: ['boots', 'fork', 'rod', 'mask'], names: ['toll', 'edict'], at: 7, room: 'flood' }); g.player.hp = g.player.hpMax = 1e6; return { g, cmd: pilot(g) }; };
S.bossFight2 = () => { const g = boss2({ relics: ['boots', 'fork', 'rod', 'mask'] }); return { g, cmd: pilot(g) }; };
S.inkA = () => { const g = room2('flood'); foe(g, 'inkling', 0.9, 0.4); foe(g, 'binder', -1.1, 0.2, { a: 0.6 }); return { g, freeze: true, near: true }; };

// ── 第三座墓：無面墓 ──
const crowd3 = (g, hp = 400) => { for (const [k, x, z, o] of [['crawler', -3, -2.4], ['crawler', -1.4, -3.4], ['crawler', 1.6, -2.6], ['ghoul', 3.2, -3.4], ['crawler', 4.6, -1.6], ['ghoul', -4.6, -4], ['shield', 2.8, -5.4], ['caster', -6.4, -6], ['crawler', -5, 0.6], ['crawler', 5.6, 2], ['statue', -2.4, -6.2, { stone: 0 }], ['statue', 5.4, -5, { stone: 0 }], ['thief', 6.6, 0.4, { cool: 9 }]]) foe(g, k, x, z, { hp, hpMax: hp, ...o }); };
const room3 = (id, o = {}) => { const g = base({ at: { mirror: 9, crumble: 10 }[id] || 11, room: id, names: ['toll', 'seize'], ...o }); g.batch = 99; for (const p of g.arena.props) p.next = 99; return g; };
for (const id of ['mirror', 'crumble', 'crypt', 'pit', 'hold', 'bells']) S[id + '3'] = () => { const g = room3(id); Object.assign(g.player, { x: id === 'mirror' ? 3.2 : 0, z: 2.2, px: id === 'mirror' ? 3.2 : 0, pz: 2.2 }); crowd3(g); if (id === 'mirror') { foe(g, 'shield', -5, -0.6, { veiled: true, hp: 400, hpMax: 400 }); foe(g, 'caster', 6, -4.4, { veiled: true, hp: 400, hpMax: 400 }); } return { g, cmd: (i) => ({ bolt: i === 34, tx: 4, tz: -3 }) }; };
S.empty3 = () => ({ g: room3('mirror') });
S.mirrorCast = () => { const g = room3('mirror'); Object.assign(g.player, { x: 4, z: 2, px: 4, pz: 2 }); crowd3(g); foe(g, 'shield', -4, -2, { veiled: true, hp: 400, hpMax: 400 }); return { g, cmd: (i) => ({ bolt: i === 10, dash: i === 40, rain: i === 70, name: i === 120, tx: 4, tz: -2.4 }) }; };
S.tiles = () => { const g = room3('crumble'); Object.assign(g.player, { x: 0, z: 0, px: 0, pz: 0 }); crowd3(g); g.tileT = 0.1; return { g, cmd: () => ({ mx: 0, mz: 0 }) }; };
S.stone = () => { const g = room3('hall'); foe(g, 'statue', -1.6, -3, { hp: 900, hpMax: 900 }); foe(g, 'statue', 1.6, -3.4, { hp: 900, hpMax: 900 }); foe(g, 'statue', 3.6, 3.6, { hp: 900, hpMax: 900 }); return { g, cmd: (i) => ({ dash: i === 60, tx: -1.6, tz: -4 }) }; };
S.thief = () => { const g = room3('hall'); foe(g, 'thief', 1.6, -3.2, { cool: 0, hp: 400, hpMax: 400 }); g.player.inv = 0; return { g, cmd: (i) => { if (i > 90) for (const e of g.enemies) if (i === 150) e.hp = 1; return { bolt: i > 150 && i % 10 === 0, tx: g.enemies[0]?.x ?? 0, tz: g.enemies[0]?.z ?? -3 }; } }; };
S.seize = () => { const g = room3('hall'); for (let i = 0; i < 12; i++) foe(g, i % 4 === 3 ? 'ghoul' : 'crawler', -3 + (i % 6) * 1.2, -2 - (i > 5 ? 1.8 : 0), { hp: 30, hpMax: 30 }); for (let i = 0; i < 5; i++) foe(g, 'shield', -3 + i * 1.6, -7.4, { hp: 60, hpMax: 60 }); return { g, cmd: (i) => ({ name2: i === 4 || i === 100, tx: 0, tz: -6 }) }; };
const boss3 = (o = {}) => { const g = createGame({ seed: 5, at: 'boss3', names: ['toll', 'edict'], ...o }); for (let i = 0; i < 400 && g.phase !== 'boss'; i++) step(g, IDLE); drain(g); Object.assign(g.player, { x: 0.6, z: 2.6, px: 0.6, pz: 2.6 }); g.boss.hp = g.boss.hpMax = 1e6; return g; };
const act3 = (m, prep, cmd) => () => { const g = boss3(); prep?.(g); return { g, cmd: (i) => { g.player.hp = 100; if (i === 1) { g.boss.q = [m]; g.boss.gap = 0; g.boss.act = 'walk'; } return cmd?.(i, g) || { tx: g.boss.x, tz: g.boss.z }; } }; };
for (const m of ['lunge', 'flurry', 'seize', 'banner', 'blank']) S['n_' + m] = act3(m);
for (const k of ['toll', 'edict', 'seize']) S['held_' + k] = act3('held', (g) => { const p = g.player; g.boss.held = k; g.boss.heldHp = 1e6; p.robbed = { slot: 'name', id: k }; });
S.takeBack = act3('held', (g) => { Object.assign(g.player, { x: 0.4, z: -2.6, px: 0.4, pz: -2.6 }); g.boss.held = 'toll'; g.boss.heldHp = 1e6; g.player.robbed = { slot: 'name', id: 'toll' }; }, (i, g) => ({ dash: i === 40, bolt: i === 14, tx: g.boss.x, tz: g.boss.z - 1 }));
S.take3 = () => { const g = boss3(); g.boss.hp = 1; return { g, cmd: (i) => { if (g.phase === 'take' && g.phaseT < 0.3) Object.assign(g.player, { x: g.boss.x - 0.3, z: g.boss.z + 3, px: g.boss.x - 0.3, pz: g.boss.z + 3 }); return { bolt: i % 20 === 1 && g.phase === 'boss', tx: g.boss?.x, tz: g.boss?.z, use: g.phase === 'take' && i % 10 === 0 }; } }; };
S.fight3 = () => { const g = createGame({ seed: 7, relics: ['boots', 'fork', 'rod', 'mask'], names: ['toll', 'seize'], at: 10, room: 'crumble' }); g.player.hp = g.player.hpMax = 1e6; return { g, cmd: pilot(g) }; };
S.bossFight3 = () => { const g = boss3({ relics: ['boots', 'fork', 'rod', 'mask'] }); return { g, cmd: pilot(g) }; };
S.near3 = () => { const g = room3('mirror'); foe(g, 'statue', 0.9, 0.4); foe(g, 'thief', -1.1, 0.2, { a: 0.6 }); return { g, freeze: true, near: true }; };
S.north3 = () => { const g = room3('mirror'); Object.assign(g.player, { x: -4, z: -7, px: -4, pz: -7 }); return { g, cmd: () => ({ tx: -4, tz: -10 }) }; };
S.side3 = () => { const g = room3('crypt'); Object.assign(g.player, { x: 12, z: 1, px: 12, pz: 1 }); return { g, cmd: () => ({ tx: 14, tz: 1 }) }; };
S.loot = () => { const g = room3('hall'); const e = foe(g, 'thief', 3, -1.4, { loot: true, hp: 60, hpMax: 60, cool: 9 }); g.player.stolen = { skill: 'bolt', t: 0, dur: 8, by: e.id }; return { g, cmd: (i) => { if (i === 50) e.hp = 1; return { dash: i === 60, tx: e.x, tz: e.z }; } }; };
// 過場：__cine(id, 秒) 推到那一刻並繪製
const cinema = createCinema(view); let ck = null, ct = 0;
window.__cine = (id, t) => { if (ck !== id || ct > t || !cinema.active) { cinema.skip(); cinema.play(id, { onLine: (x) => { window.__line = x; } }); ck = id; ct = 0; cinema.step(0, { skip: true }); } while (ct < t - 1e-6) { const d = Math.min(1 / 30, t - ct); ct += d; if (!cinema.step(d, { skip: ct < t - 1e-6 })) return 'done'; } return { line: window.__line, ...view.stats() }; };

// ── 打擊感：四招的命中與擊殺。hit＝血厚只看命中，kill＝一下就死，ten＝同時十個（tenK 為擊殺）──
const put = (g, L, hp) => L.forEach(([k, x, z, o]) => foe(g, k, x, z, { hp, hpMax: hp, ...o }));
const PAIR = [['ghoul', 0.2, -1.6], ['crawler', 1.9, -2.5], ['shield', 3.6, -1.7]];
const TEN = Array.from({ length: 10 }, (_, i) => [i % 4 === 2 ? 'ghoul' : i % 5 === 4 ? 'shield' : 'crawler', -2.6 + i * 0.55, -1.5 + (i % 2 ? 0.75 : -0.75) * (i % 3 ? 1 : 0.5)]);
const PACK = Array.from({ length: 10 }, (_, i) => { const a = i * 2.4, d = 0.7 + Math.sqrt(i) * 0.62; return [i % 4 === 2 ? 'ghoul' : i % 5 === 4 ? 'shield' : 'crawler', 0.6 + Math.cos(a) * d, -2.4 + Math.sin(a) * d * 0.8]; });
const stand = (g, x, z) => Object.assign(g.player, { x, z, px: x, pz: z });
for (const [t, hp] of [['hit', 900], ['kill', 6]]) {
  S[t + 'Bolt'] = () => { const g = base(); put(g, PAIR.map(([k, x, z]) => [k === 'shield' ? 'ghoul' : k, x, z]), hp); return { g, cmd: (i) => ({ bolt: i === 5, tx: 0.2, tz: -1.6 }) }; };
  S[t + 'Dash'] = () => { const g = base(); stand(g, -3, 0.4); put(g, [['ghoul', -0.6, -0.8], ['crawler', 1.2, -1.2], ['shield', 2.6, -2, { shieldUp: hp > 99 }]], hp); return { g, cmd: (i) => ({ dash: i === 5, tx: 3.4, tz: -2 }) }; };
  S[t + 'Rain'] = () => { const g = base(); put(g, PAIR.map(([k, x, z]) => [k, x, z, { cool: 99, stun: 9, act: 'stun', actDur: 9 }]), hp); return { g, cmd: (i) => ({ rain: i === 5, tx: 1.8, tz: -2 }) }; };
  S[t + 'Fire'] = () => { const g = base({ relics: ['cloak', 'boots'] }); stand(g, -3, 0.6); put(g, [['ghoul', 3.1, -1.2], ['crawler', 4.4, -0.4], ['crawler', 2.6, 0.8], ['ghoul', 4.4, 1.2]], hp * 9); return { g, cmd: (i) => ({ rain: i === 5, dash: i === 40, tx: 3, tz: 0 }) }; };
  S[t + 'Claw'] = () => { const g = base(); put(g, [['ghoul', 0.6, -2.4], ['crawler', 1.8, -1.8], ['ghoul', 2.6, -2.8]], hp); return { g, cmd: (i) => ({ raise: i === 5, tx: 1.4, tz: -1 }) }; };
  S[t + 'Blast'] = () => { const g = base({ relics: ['mask'] }); put(g, [['ghoul', 0.6, -2.4], ['crawler', 1.8, -1.4], ['ghoul', 2.8, -2.2]], hp); g.thralls.push({ id: 70, x: 1.6, z: -2, px: 1.6, pz: -2, a: 0, act: 'idle', actT: 0, actDur: 0, t: 9.8, dur: 10, hp: 30, cool: 9, scale: 1, leap: null }); return { g }; };
}
for (const [t, hp] of [['ten', 900], ['tenK', 6]]) {
  S[t + 'Bolt'] = () => { const g = base({ relics: ['fork', 'rod'] }); put(g, PACK.map(([k, x, z]) => [k === 'shield' ? 'ghoul' : k, x, z]), hp); g.thralls.push({ id: 71, x: 0.6, z: -1.7, px: 0.6, pz: -1.7, a: 0, act: 'idle', actT: 0, actDur: 0, t: 1, dur: 10, hp: 30, cool: 9, scale: 1, leap: null }); return { g, cmd: (i) => ({ bolt: i === 5, tx: 0.6, tz: -2.4 }) }; };
  S[t + 'Dash'] = () => { const g = base(); stand(g, -3.6, -1.5); put(g, TEN.map(([k, x, z]) => [k, x, z, { shieldUp: false }]), hp); return { g, cmd: (i) => ({ dash: i === 5, tx: 5, tz: -1.5 }) }; };
  S[t + 'Rain'] = () => { const g = base(); put(g, PACK.map(([k, x, z]) => [k, x, z, { stun: 9, act: 'stun', actDur: 9 }]), hp); return { g, cmd: (i) => ({ rain: i === 5, tx: 0.6, tz: -2.4 }) }; };
  S[t + 'Toll'] = () => { const g = createGame({ seed: 5, names: ['toll'] }); run(g, 2); g.enemies.length = 0; g.queue && (g.queue.length = 0); g.batchIn = 99; stand(g, 0, 0.5); put(g, Array.from({ length: 10 }, (_, i) => { const a = i * 0.63 + 0.3; return [i % 4 === 2 ? 'ghoul' : i % 5 === 4 ? 'shield' : 'crawler', Math.cos(a) * 1.9, 0.3 + Math.sin(a) * 1.7]; }), hp); return { g, cmd: (i) => ({ name: i === 1 }) }; };
}
// 斬進正在預警的人群：預警要看得清楚
S.hitWarn = () => { const g = base(); stand(g, -3, 0.4); put(g, [['ghoul', -0.6, -0.8], ['crawler', 0.6, -1.4], ['shield', 2.4, -2.6, { cool: 0 }], ['ghoul', 3.4, -0.4, { cool: 0 }], ['caster', 4.6, -5, { cool: 0 }]], 900); return { g, cmd: (i) => ({ dash: i === 40, tx: 3.4, tz: -2 }) }; };
// 設定全關：震動 0、閃光關
for (const k of ['tenDash', 'tenBolt', 'tenToll', 'killDash', 'hitBolt', 'killBlast']) S[k + 'Off'] = () => ({ ...S[k](), opt: { shake: 0, flash: false } });

// 站在預警裡：看腳下的圈還找不找得到
for (const [k, mk] of [['inWarn', () => room('crypt')], ['inWarn2', () => room2('flood')]]) S[k] = () => { const g = mk(); Object.assign(g.player, { x: 0, z: 1, px: 0, pz: 1 }); (k === 'inWarn' ? crowd : crowd2)(g); for (const [i, w] of [{ shape: 'circle', x: 0.4, z: 0.6, r: 1.9 }, { shape: 'line', x: -3, z: -2.4, a: 0.75, len: 6, w: 1.1 }, { shape: 'circle', x: 1.8, z: 1.6, r: 1.6 }].entries()) g.warns.push({ id: 9900 + i, a: 0, arc: 0, len: 0, w: 0, r: 0, owner: 0, t: 0, dur: 2, ...w }); return { g }; };

// ── 立碑與第三批裝備（規則 stele.js、gear3.js）──
{
const sg = (relics = [], o = {}) => { const g = base({ relics, names: ['stele', ...(o.names ?? [])], ...o.opt }); stand(g, -2.2, 1.6); return g; };
const line = (g, hp = 400) => put(g, [['crawler', 2.4, -0.6], ['ghoul', 3.5, -1.2], ['shield', 4.4, -0.3], ['crawler', 5.1, -1.5], ['crawler', 3.1, 0.3], ['ghoul', 6, -0.6], ['caster', 6.5, -2.4]], hp);
S.stele = () => { const g = sg(); line(g, 110); return { g, cmd: (i) => ({ name: i === 2 || i === 90, tx: i < 60 ? 0.6 : 7, tz: i < 60 ? 0.2 : -1.2 }) }; };
S.steleLeft = () => { const g = sg(); stand(g, 3, 1.6); put(g, [['crawler', -2.4, -2.6], ['ghoul', -3.5, -3.2], ['shield', -4.4, -3.3], ['crawler', -1, -1.5]], 110); return { g, cmd: (i) => ({ name: i === 2 || i === 90, tx: i < 60 ? 1 : -6, tz: i < 60 ? 0.2 : -3.8 }) }; };
S.steleBlock = () => { const g = sg(); line(g, 400); return { g, cmd: (i) => { if (i > 40 && i % 12 === 0) g.shots.push({ id: 9000 + i, x: 6, z: -1, px: 6, pz: -1, vx: -9, vz: 2, t: 0, dur: 3, r: 0.3, dmg: 1, y: 1.1 }); return { name: i === 2, tx: 0.6, tz: 0.2 }; } }; };
S.steleBolt = () => { const g = sg(); line(g, 400); return { g, cmd: (i) => ({ name: i === 2, bolt: i === 50, tx: 0.6, tz: 0.2 }) }; };
S.steleFoe = () => { const g = boss3({ names: ['stele'] }); return { g, cmd: (i) => { if (i === 1) { Object.assign(g.player, { x: 1, z: 3, px: 1, pz: 3 }); g.player.robbed = { slot: 'name', id: 'stele' }; g.boss.held = 'stele'; g.boss.heldT = 9; move(g, 'held'); } } }; };
S.ward = () => { const g = sg(['ward']); line(g, 900); g.player.ward = 1; return { g, cmd: (i) => { if (i === 50) { g.player.inv = 0; hurt(g, 10, 'bite', 0, 0); } } }; };
S.shell = () => { const g = sg(['shell', 'cloak']); stand(g, 1, 0.6); line(g, 900); return { g, cmd: (i) => { if (i === 90) { g.player.inv = 0; hurt(g, 10, 'bite', 0, 0); } return { rain: i === 2, tx: 1.2, tz: 0.4 }; } }; };
S.sigil = () => { const g = sg(['sigil', 'fork']); line(g, 900); return { g, cmd: (i) => ({ dash: i === 2, bolt: i === 70, tx: 6, tz: -0.8 }) }; };
S.hunger = () => { const g = sg(['hunger']); line(g, 30); return { g, cmd: (i) => ({ rain: i === 2, tx: 4, tz: -0.6 }) }; };
S.choir = () => { const g = sg(['choir', 'rod']); line(g, 900); return { g, cmd: (i) => ({ raise: i === 2, bolt: i === 130, tx: i < 30 ? -0.5 : 5, tz: i < 30 ? 0.5 : -0.8 }) }; };
S.flash = () => { const g = sg(['flash', 'ward']); line(g, 900); return { g, cmd: (i) => { if (i === 14) hurt(g, 10, 'bite', 0, 0); return { roll: i === 8, mx: i < 30 ? 1 : 0, tx: 5, tz: -1 }; } }; };
S.maw = () => { const g = base({ relics: ['maw', 'return'], names: ['seize'] }); stand(g, 0, 0); put(g, Array.from({ length: 13 }, (_, i) => [i % 3 ? 'crawler' : 'ghoul', Math.cos(i * 0.9) * (2.5 + i * 0.3), Math.sin(i * 0.9) * (2.5 + i * 0.25)]), 90); return { g, cmd: (i) => ({ name: i === 2 || i === 60, tx: 6, tz: -2 }) }; };
S.popShots = () => { const g = sg(); line(g, 900); return { g, cmd: (i) => { if (i === 30) for (let k = 0; k < 4; k++) g.shots.push({ id: 9100 + k, x: 0.4 + k, z: 0.9 - k * 0.5, px: 0.4 + k, pz: 0.9 - k * 0.5, vx: -2, vz: 1, t: 0.1, dur: 3, r: 0.3, dmg: 1, y: 1.1 }); return { bolt: i === 36, tx: 3.4, tz: -1.1 }; } }; };
S.relics3 = () => { const g = base(); ['ward', 'shell', 'sigil', 'hunger', 'choir', 'flash', 'maw', 'return'].forEach((r, i) => g.drops.push({ id: uid++, relic: r, x: (i % 4 - 1.5) * 2.5, z: -2.4 + Math.floor(i / 4) * 2.8, t: 0, near: 0 })); stand(g, 0, 4); return { g, freeze: true, tickDrops: true }; };
S.scrollBurn = () => { const g = boss2({}); return { g, cmd: (i) => { if (i === 1) move(g, 'scrolls'); const p = g.player; return { rain: i === 2, tx: p.x - 2, tz: p.z }; } }; };
S.tideDry = () => { const g = boss2({}); return { g, cmd: (i) => { if (i === 1) move(g, 'tide'); const p = g.player; return { rain: i % 80 === 2, tx: p.x, tz: p.z }; } }; };
}

// ── 第四批裝備：用真規則擺 ──
const g4 = (relics, cmd, { hp = 400, x = 0, z = 0.5, names, who, prep } = {}) => () => { const g = base({ relics, ...(names && { names }) }); stand(g, x, z); if (who) put(g, who, hp); else crowd(g, hp); prep?.(g); return { g, cmd: cmd(g) }; };
const thr = (g, n, o = {}) => { for (let i = 0; i < n; i++) { const a = i / n * 6.283; g.thralls.push({ id: 700 + i, x: g.player.x + Math.cos(a) * 1.6, z: g.player.z + Math.sin(a) * 1.6, px: g.player.x + Math.cos(a) * 1.6, pz: g.player.z + Math.sin(a) * 1.6, a: 0, act: 'idle', actT: 0, actDur: 0, t: 0.4, dur: 10, hp: 30, cool: 0, scale: 1, leap: null, ...o }); } };
const bones4 = (g, L) => { for (const [x, z] of L) g.corpses.push({ id: uid++, kind: 'ghoul', x, z, a: 0, t: 1, dur: 8, dx: 0, dz: 0, power: 1, scale: 1 }); };
const shots4 = (g, n, d = 6) => { for (let i = 0; i < n; i++) { const a = i / n * 6.283, x = g.player.x + Math.cos(a) * d, z = g.player.z + Math.sin(a) * d; g.shots.push({ id: uid++, x, z, px: x, pz: z, vx: -Math.cos(a) * 6, vz: -Math.sin(a) * 6, r: 0.25, t: 0, dur: 3, dmg: 1, y: 1.1 }); } };
const LINE4 = [['ghoul', 1.6, -0.8], ['ghoul', 1.2, 0.1], ['crawler', 2.1, -0.1], ['ghoul', 6.4, -2.6], ['crawler', 7.4, -3.6], ['shield', 8, -2]];
S.g4recoil = g4(['recoil'], () => (i) => ({ bolt: i === 5, tx: 1.6, tz: -1.2, mz: i > 5 ? 1 : 0, mx: i > 5 ? -1 : 0 }));
S.g4recoilFork = g4(['recoil', 'fork'], () => (i) => ({ bolt: i === 5, tx: 0.4, tz: -2.6 }));
S.g4seam = g4(['seam'], (g) => (i) => (i === 74 && (g.player.cd.dash.t = 0), i < 40 ? { dash: i === 5, tx: 5, tz: -4 } : i < 75 ? { mx: -0.1, mz: 1 } : { dash: i === 76, tx: -4, tz: -5 }), { x: -4, z: 0.4 });
S.g4seamFire = g4(['seam', 'boots', 'echo'], (g) => (i) => (i === 94 && (g.player.cd.dash.t = 0), i < 60 ? { dash: i === 5, tx: 5, tz: -4 } : i < 95 ? { mx: -0.1, mz: 1 } : { dash: i === 96, tx: -4, tz: -5 }), { x: -4, z: 0.4 });
S.g4coffin = g4(['coffin'], () => (i) => ({ rain: i === 5, tx: 1.2, tz: -3.2 }));
S.g4coffinMask = g4(['coffin', 'mask', 'crown'], () => (i) => ({ rain: i === 5, tx: 1.2, tz: -3.2 }));
S.g4vigil = g4(['vigil', 'rod'], () => (i) => ({ mx: Math.cos(i / 30) * 0.6, mz: Math.sin(i / 30) * 0.6, bolt: i === 80, tx: 1, tz: -3 }), { prep: (g) => { thr(g, 4); shots4(g, 5); } });
S.g4vigilSing = g4(['vigil', 'choir', 'giant'], () => () => ({ tx: 1, tz: -3 }), { prep: (g) => { thr(g, 3); thr(g, 1, { id: 790, giant: true, scale: 1.9 }); } });
S.g4ram = g4(['ram'], () => (i) => ({ roll: i === 5, mx: 1, mz: -0.5 }), { who: LINE4 });
S.g4ramIce = g4(['ram', 'frost', 'hook'], () => (i) => ({ dash: i === 5, roll: i === 60, mx: i > 40 ? -1 : 0, mz: i > 40 ? 0.3 : 0, tx: 5, tz: -2.6 }), { who: LINE4 });
S.g4grave = g4(['grave', 'coal'], () => (i) => ({ roll: i === 5, mx: 1, mz: -0.4 }), { x: -2, prep: (g) => bones4(g, [[-0.8, 0], [0.4, -0.5], [1.4, -0.9], [2.2, -1.4]]) });
S.g4graveMany = g4(['grave'], () => (i) => { if (i === 8) for (let k = 0; k < 12; k++) cur.g.events.push({ type: 'boneBurst', id: k, x: -3 + (k % 4) * 2, z: -4 + Math.floor(k / 4) * 1.8, r: 2.4 }); return {}; });
S.g4domino = g4(['domino'], () => (i) => ({ name: i === 5 || (i > 5 && i % 12 === 0), tx: i < 30 ? -3.6 : 14, tz: -0.6 }), { names: ['stele'], x: -5, z: 0.6, who: [['crawler', -1, -1], ['ghoul', 1, -0.6], ['crawler', 2.4, -1.4], ['ghoul', 4.4, -0.4], ['shield', 6, -1], ['crawler', 8, 0], ['ghoul', 9.4, -0.6], ['crawler', -0.4, 1.4]], hp: 80 });
S.g4ledger = g4(['ledger', 'domino', 'recoil'], (g) => (i) => { if (i === 30) for (let k = 0; k < 6; k++) { const s = g.steles[0]; if (s) g.shots.push({ id: uid++, x: s.x + 2 + k * 0.4, z: s.z - 0.3, px: s.x + 2, pz: s.z, vx: -9, vz: 0, r: 0.25, t: 0, dur: 3, dmg: 1, y: 1.1 }); } return { name: i === 5 || i === 90, tx: 1.5, tz: -2.6 }; }, { names: ['stele'] });
S.relics4 = () => { const g = base(); ['recoil', 'seam', 'coffin', 'vigil', 'ram', 'grave', 'domino', 'ledger'].forEach((r, i) => g.drops.push({ id: uid++, relic: r, x: (i % 4 - 1.5) * 2.6, z: i < 4 ? -3.4 : 0.2, t: 0, near: 0 })); g.player.z = g.player.pz = 3; return { g, freeze: true, tickDrops: true }; };
S.g4plain = g4([], () => (i) => ({ rain: i === 5, tx: 1.2, tz: -3.2 })); S.g4plainRoll = g4([], () => (i) => ({ roll: i === 5, mx: 1, mz: -0.4 }), { x: -2, prep: (g) => bones4(g, [[-0.8, 0], [0.4, -0.5], [1.4, -0.9], [2.2, -1.4]]) });
