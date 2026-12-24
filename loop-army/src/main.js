// 流程、輸入、HUD，以及把 sim 的狀態畫出來。
import * as THREE from 'three';
import { createSim, step, getStage, ROUND, LEAD, HZ, F, CD, MAX_ROUNDS, SHIELD_R, ringRadius, ringAlive, PYLON_AT, TWIN_WINDOW, UPGRADES, costOf, shardsFor } from './sim.js';
import { camera, composer, bosses, setStage, CAP, bossShield, pylons, warns, body, disc, doomMarks, put, hide, burst, drawParts, COL, D } from './world.js';
import { initAudio, toggleMute, sfx } from './audio.js';

const $ = id => document.getElementById(id);
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// mode: title | play | rewind | shop | winning | replay | panel
const KEY = 'loop-army-v2';
const readSave = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
// 只存升級、碎片與打到第幾隻王；軍隊本來就是每隻王從頭累積
const writeSave = () => { try { localStorage.setItem(KEY, JSON.stringify({ shards, up, level })); } catch { /* 無痕模式等情況就不存 */ } };
let up = {}, shards = 0, level = 0, stage = getStage(0), hpTest; // hpTest 只給自動測試用
const opts = o => ({ stage, up, ...(hpTest ? { hp: hpTest } : {}), ...o });
let mode = 'title', sim = createSim([], opts()), recs = [], saves = 0, roundSaves = 0, shopAge = 0;
setStage(stage);
let acc = 0, shake = 0, slow = 0, hist = [], rew = 0, orbit = 0, paused = false, hold = 0, deadFor = 0;
const keys = {}, mouse = new THREE.Vector2(0, 0.3);
let down = false, tapDodge = false, tapShield = false;
const camPos = new THREE.Vector3(0, 19, 31), camLook = new THREE.Vector3(), v3 = new THREE.Vector3(), c3 = new THREE.Color(), WHITE = new THREE.Color(0xffffff);

// ---------- 流程 ----------
const seen = new Set();
function toast(text, cls = '', once) {
  if (once) { if (seen.has(once)) return; seen.add(once); }
  const e = document.createElement('div'); e.className = 'toast ' + cls; e.textContent = text; $('toasts').appendChild(e);
  while ($('toasts').children.length > 3) $('toasts').firstChild.remove();
  setTimeout(() => e.remove(), cls === 'big' ? 5200 : 2600);
}
function startRound() {
  sim = createSim(recs, opts()); mode = 'play'; roundSaves = 0; pops.length = 0; acc = 0; hist = []; hold = deadFor = 0; tapDodge = tapShield = false;
  $('panel').hidden = $('shop').hidden = true; $('hud').hidden = false; $('round').textContent = recs.length + 1;
  drawMarks();
  if (!recs.length && stage.kind === 'twins') toast('雙子王：兩隻要在 5 秒內一起倒下，只倒一隻會復活。把自己分成兩隊。', 'big');
  if (recs.length === 1) toast('過去的你回來了，但他會死在紅圈裡。倒數結束時，站旁邊開護盾救他。', 'big', 'r2');
  if (recs.length === 2) toast('被救的自己會覺醒：無敵、傷害三倍。故意去死再回來救，也是一種打法。', 'big', 'r3');
  if (recs.length === 4 && stage.pylons) toast('護盾塔升起後，王幾乎不會受傷。派不同的自己去拆不同的塔。', 'big', 'r5');
}
function endRound(reason) {
  if (reason) sim.player.rec.end = reason;
  if (sim.player.rec.n > 20) recs.push(sim.player.rec);
  earn();
  if (recs.length >= MAX_ROUNDS) { mode = 'panel'; panel('時間耗盡', `${MAX_ROUNDS} 個你都沒能打倒${stage.name}。升級會保留，軍隊重新累積。`, '再挑戰一次', () => gotoStage(level)); return; }
  mode = 'rewind'; rew = 1; sfx.rewind();
}
let lastEarn = 0;
function earn() { lastEarn = shardsFor(sim, roundSaves); shards += lastEarn; writeSave(); }
function gotoStage(n) { level = n; stage = getStage(n); setStage(stage); recs = []; saves = 0; buildBars(); writeSave(); startRound(); }
function reset() { up = {}; shards = 0; gotoStage(0); }

// ---------- 升級商店 ----------
const fmt = n => n < 10000 ? String(Math.round(n)) : n < 1e8 ? (n / 1e4).toFixed(n < 1e6 ? 1 : 0) + ' 萬' : (n / 1e8).toFixed(1) + ' 億';
let afterShop = startRound;
function openShop(next = startRound, label = `第 ${recs.length + 1} 輪開始`) {
  mode = 'shop'; shopAge = 0; afterShop = next; $('hud').hidden = true; $('panel').hidden = true; $('shop').hidden = false;
  $('go').textContent = label + '（空白鍵）'; renderShop();
}
const canBuy = () => UPGRADES.some(u => (up[u.id] || 0) < u.max && costOf(u, up[u.id] || 0) <= shards);
function renderShop() {
  $('wallet').textContent = fmt(shards);
  $('earned').textContent = `這輪造成 ${fmt(sim.dealt)} 傷害${roundSaves ? `，救回 ${roundSaves} 個自己` : ''}，獲得 ${fmt(lastEarn)} 碎片`;
  $('cards').innerHTML = UPGRADES.map((u, i) => {
    const l = up[u.id] || 0, full = l >= u.max, c = costOf(u, l);
    return `<button class="card" data-i="${i}" ${full || c > shards ? 'disabled' : ''}><span class="k">${i + 1}</span><b>${u.name}${l ? ` Lv.${l}` : ''}</b><span>${full ? '已達上限' : u.desc(l)}</span><em>${full ? '' : fmt(c)}</em></button>`;
  }).join('');
}
function buy(i) {
  const u = UPGRADES[i], l = u && (up[u.id] || 0);
  if (mode !== 'shop' || !u || l >= u.max || costOf(u, l) > shards) return;
  shards -= costOf(u, l); up[u.id] = l + 1; sfx.buy(); writeSave(); renderShop();
}
$('cards').addEventListener('click', e => { const c = e.target.closest('.card'); if (c) buy(+c.dataset.i); });
$('go').onclick = () => { $('go').blur(); if (mode === 'shop') afterShop(); };
function panel(title, text, btn, fn, btn2, fn2) {
  $('ptitle').textContent = title; $('pbody').textContent = text;
  $('pbtn').textContent = btn; $('pbtn').onclick = () => { $('pbtn').blur(); initAudio(); fn(); };
  $('pbtn2').hidden = !btn2;
  if (btn2) { $('pbtn2').textContent = btn2; $('pbtn2').onclick = () => { $('pbtn2').blur(); fn2(); }; }
  $('help').hidden = true; $('shop').hidden = true; $('panel').hidden = false; $('panel').classList.toggle('low', mode === 'replay');
}
function startReplay() { sim = createSim(recs, opts({ live: false })); mode = 'replay'; acc = 0; hold = 0; $('hud').hidden = true; }
function won() {
  recs.push(sim.player.rec); earn(); sfx.win();
  const wonStats = { dealt: sim.dealt }; slow = 1.2; shake = 1.5; mode = 'winning';
  const n = recs.length, sec = (sim.tick / HZ).toFixed(1);
  for (let i = 0; i < 8; i++) burst(sim.bosses[i % sim.bosses.length].x, 2 + i, 0, 45, i % 2 ? COL.gold : 0xff5a3c, 14, 2);
  setTimeout(() => {
    startReplay();
    const nx = getStage(level + 1);
    panel(`${stage.name}，倒下`, `你用了 ${n} 輪，最後一輪 ${sec} 秒擊倒，救回 ${saves} 個自己，獲得 ${fmt(lastEarn)} 碎片。下一隻是${nx.name}：軍隊從一個人重來，升級全部保留。`,
      '升級，然後迎戰' + nx.name, () => { sim.dealt = wonStats.dealt; openShop(() => gotoStage(level + 1), `迎戰${nx.name}`); });
  }, 1900);
}

// ---------- 輸入 ----------
addEventListener('keydown', e => {
  if (e.repeat) return;
  keys[e.code] = true;
  if (e.code === 'Space' && mode !== 'title' && mode !== 'replay' && mode !== 'panel') e.preventDefault();
  if (mode === 'shop') {
    if (/^(Digit|Numpad)[1-8]$/.test(e.code)) buy(+e.code.slice(-1) - 1);
    if (e.code === 'Space' && shopAge > 0.5) afterShop();
    return;
  }
  if (mode === 'play') {
    if (e.code === 'Space') {
      if (sim.player.alive) tapDodge = true;
      else if (deadFor > 0.4) endRound(); // 避免死亡瞬間正在連按閃避而直接跳過
    }
    if (e.code === 'KeyE') tapShield = true;
    if (e.code === 'KeyR' && sim.player.alive && sim.tick > 30) endRound('left');
    if (e.code === 'KeyP' || e.code === 'Escape') setPause(!paused);
  }
  if (e.code === 'KeyM') toast(toggleMute() ? '已靜音' : '音效開啟');
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('mousemove', e => mouse.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2));
$('stage').addEventListener('mousedown', e => {
  if (paused) return setPause(false);
  if (e.button === 0) down = true;
  if (e.button === 2) tapShield = true;
});
addEventListener('mouseup', e => { if (e.button === 0) down = false; });
addEventListener('contextmenu', e => e.preventDefault());
function setPause(v) { paused = v && mode === 'play'; $('pause').hidden = !paused; }
addEventListener('blur', () => { for (const k in keys) keys[k] = false; down = false; setPause(true); });

const ray = new THREE.Raycaster(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hitP = new THREE.Vector3();
function input() {
  const p = sim.player, k = (...c) => c.some(x => keys[x]) ? 1 : 0;
  ray.setFromCamera(mouse, camera);
  const ok = ray.ray.intersectPlane(ground, hitP);
  const inp = {
    mx: k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), mz: k('KeyS', 'ArrowDown') - k('KeyW', 'ArrowUp'),
    aim: ok ? Math.atan2(hitP.z - p.z, hitP.x - p.x) : p.f, attack: down || !!keys.KeyJ, dodge: tapDodge, shield: tapShield,
  };
  tapDodge = tapShield = false;
  return inp;
}

// ---------- 事件 → 特效與音效 ----------
let hitSounds = 0;
function boomPoints(a) {
  if (a.type === 'meteor') return a.at;
  if (a.type === 'ring') return [[a.ox, a.oz]];
  if (a.type === 'beam') return a.angles.flatMap(n => [-16, -10, 10, 16].map(r => [a.ox + Math.cos(n * D) * r, a.oz + Math.sin(n * D) * r]).filter(p => Math.hypot(...p) < 22));
  return Array.from({ length: 9 }, (_, i) => {
    const n = (a.type === 'slam' ? i * 40 : a.a - a.w / 2 + a.w * i / 8) * D;
    return [a.ox + Math.cos(n) * a.r * 0.75, a.oz + Math.sin(n) * a.r * 0.75];
  });
}
// 傷害數字：同一隻王短時間內的傷害加總成一個，數字才看得出軍隊在變強
const pops = [], popEls = Array.from({ length: 24 }, () => { const e = document.createElement('div'); e.className = 'pop'; $('labels').appendChild(e); return e; });
const pool = [0, 0]; let poolT = 0, dps = 0, dpsAcc = 0, dpsT = 0;
function pop(x, y, z, text, cls = '') { pops.push({ x, y, z, text, cls, l: 0.9, dx: (Math.random() - 0.5) * 3 }); if (pops.length > popEls.length) pops.shift(); }
function drawPops(dt) {
  poolT += dt; dpsT += dt;
  if (poolT > 0.22) { poolT = 0; pool.forEach((d, i) => { const b = sim.bosses[i]; if (d && b) pop(b.x, 8, b.z, fmt(d)); pool[i] = 0; }); }
  if (dpsT > 0.5) { dps = dpsAcc / dpsT; dpsAcc = dpsT = 0; $('dps').textContent = fmt(dps); }
  for (const p of pops) { p.l -= dt; p.y += dt * 3; }
  while (pops.length && pops[0].l <= 0) pops.shift();
  popEls.forEach((el, i) => {
    const p = pops[i], on = p && mode !== 'rewind' && mode !== 'shop'; el.style.display = on ? 'block' : 'none'; if (!on) return;
    v3.set(p.x + p.dx, p.y, p.z).project(camera); el.className = 'pop ' + p.cls; el.textContent = p.text; el.style.opacity = Math.min(1, p.l * 2);
    el.style.transform = `translate(${(v3.x + 1) / 2 * innerWidth}px,${(1 - v3.y) / 2 * innerHeight}px) translate(-50%,-50%)`;
  });
}
function handle(events) {
  for (const e of events) {
    const mine = !!e.who && e.who === sim.player;
    switch (e.type) {
      case 'hit':
        if (e.boss >= 0) { pool[e.boss] += e.dmg; dpsAcc += e.dmg; }
        if (mine && e.kind === 'crit') pop(e.x, 3, e.z, fmt(e.dmg) + '！', 'crit');
        if (e.kind === 'blade' || e.kind === 'boom') break;
        burst(e.x, e.y, e.z, mine ? 7 : 3, e.armored ? 0xb05cff : e.who.gold ? COL.gold : mine ? COL.player : COL.ghost, 6, mine ? 1 : 0.7);
        if (hitSounds++ < 3) sfx.hit(mine ? 1 : 0.35);
        if (mine) { shake = Math.max(shake, 0.12); if (e.armored) toast('王有護盾，先拆三座紫色的塔', '', 'armor'); }
        break;
      case 'boom':
        shake = Math.max(shake, 0.55); sfx.boom();
        for (const p of boomPoints(e.atk)) burst(p[0], 0.2, p[1], 9, 0xff7a4a, 9, 1.5);
        break;
      case 'block': burst(e.x, 1.4, e.z, 12, 0xffffff, 8); sfx.block(); shake = Math.max(shake, 0.25); break;
      case 'death':
        burst(e.x, 1, e.z, mine ? 45 : 16, mine ? COL.player : COL.ghost, 8, 1.2);
        if (mine) { sfx.death(); slow = 0.5; shake = 0.8; }
        break;
      case 'awaken':
        burst(e.x, 1, e.z, 35, COL.gold, 9, 1.3);
        if (e.first) { saves++; if (mode === 'play') roundSaves++; sfx.awaken(); slow = 0.35; toast(`你救了第 ${e.who.rec.round} 輪的自己，他覺醒了`, 'gold'); }
        break;
      case 'dodge': sfx.dodge(); burst(e.x, 0.5, e.z, 6, COL.player, 4); break;
      case 'shield': sfx.shield(); break;
      case 'blade': if (blades.length < 120) blades.push({ ...e, l: 0 }); break;
      case 'explode': burst(e.x, 0.8, e.z, 22, 0xff9a3c, 11, 1.6); if (hitSounds++ < 3) sfx.boom(); break;
      case 'bossDown': burst(e.x, 4, e.z, 60, COL.gold, 12, 2); sfx.boom(); shake = 0.9; if (sim.bosses.length > 1 && !sim.won && sim.bosses.some(b => b.downAt < 0)) toast('倒了一隻！5 秒內打倒另一隻', 'gold'); break;
      case 'revive': burst(e.x, 3, e.z, 60, COL.danger, 12, 2); sfx.pylon(); if (mode === 'play') toast('來不及，他復活了'); break;
      case 'pylons': sfx.pylon(); if (mode === 'play') toast('護盾塔升起'); break;
      case 'pylonDown': burst(e.x, 2.4, e.z, 45, 0xc07bff, 11, 1.6); sfx.boom(); shake = 0.5; break;
    }
  }
}

// ---------- 繪製 ----------
const blades = [];
function drawBlades(dt) {
  for (let i = blades.length - 1; i >= 0; i--) {
    const b = blades[i]; b.l += dt * 6;
    if (b.l >= 1) { blades.splice(i, 1); continue; }
    if (Math.random() < 0.6) burst(lerp(b.x, b.tx, b.l), 1.2 + Math.sin(b.l * 3.14) * 1.5, lerp(b.z, b.tz, b.l), 1, b.who.gold ? COL.gold : b.who === sim.player ? COL.player : COL.ghost, 0.6, 1.3);
  }
}
const PARTS = Object.values(body);
function drawActors(al, time) {
  const snap = (mode === 'rewind' || (mode === 'shop' && sim.player && !sim.won)) && hist.length ? hist[clamp(Math.floor((hist.length - 1) * rew), 0, hist.length - 1)] : null;
  sim.actors.forEach((a, i) => {
    if (!a.alive && !snap) { for (const m of PARTS) hide(m, i); return; }
    const x = snap ? snap[i * 2] : lerp(a.px, a.x, al), z = snap ? snap[i * 2 + 1] : lerp(a.pz, a.z, al);
    const me = a === sim.player, moving = Math.hypot(a.x - a.px, a.z - a.pz) > 0.01, dash = a.flags & F.IFRAME;
    const s = a.gold ? 1.3 : me ? 1.1 : 1, sy = s * (dash ? 0.7 : 1), ry = -a.f;
    const bob = moving ? Math.abs(Math.sin(time * 14 + i)) * 0.22 : Math.sin(time * 3 + i) * 0.04 + 0.04;
    for (const m of [body.cloak, body.face, body.hat]) put(m, i, x, bob, z, ry, s, 0, sy);
    const st = (sim.tick - a.swing + al) / 14, sw = st >= 0 && st < 1 && !snap;
    put(body.sword, i, x, bob + 0.95 * s, z, ry + (sw ? 1.3 - st * 2.6 : 0.9), s, sw ? 0 : 0.5);
    if (sw && (me || a.gold || sim.actors.length < 25)) put(body.slash, i, x, 1, z, ry, s * (0.8 + st * 0.35)); else hide(body.slash, i);
    if (a.flags & F.SHIELD && !snap) put(body.bubble, i, x, 0.6, z, 0, sim.stats.shieldR / SHIELD_R); else hide(body.bubble, i);
    c3.set(a.gold ? COL.gold : me ? COL.player : COL.ghost);
    for (const m of [body.cloak, body.hat, body.bubble, body.slash]) m.setColorAt(i, c3);
    body.sword.setColorAt(i, c3.lerp(WHITE, me ? 0.55 : 0.15)); // 只有玩家的刀夠亮會發光，避免人多過曝
  });
  // 殘影：跟在每個過去的你身邊的小分身
  let n = sim.actors.length;
  if (sim.stats.echo && !snap) sim.ghosts.forEach((a, j) => {
    if (!a.alive) return;
    const x = lerp(a.px, a.x, al), z = lerp(a.pz, a.z, al), st = (sim.tick - a.swing + al) / 14, sw = st >= 0 && st < 1;
    for (let k = 1; k <= sim.stats.echo && n < CAP; k++, n++) {
      const off = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.85, ex = x - Math.sin(a.f) * off - Math.cos(a.f) * 0.7, ez = z + Math.cos(a.f) * off - Math.sin(a.f) * 0.7;
      const bob = Math.abs(Math.sin(time * 12 + j + k)) * 0.15, s = a.gold ? 1 : 0.78;
      for (const m of [body.cloak, body.face, body.hat]) put(m, n, ex, bob, ez, -a.f, s);
      put(body.sword, n, ex, bob + 0.75, ez, -a.f + (sw ? 1.3 - st * 2.6 : 0.9), s, sw ? 0 : 0.5);
      hide(body.slash, n); hide(body.bubble, n);
      c3.set(a.gold ? 0xd9962a : 0x6f5cff); for (const m of [body.cloak, body.hat, body.sword]) m.setColorAt(n, c3);
    }
  });
  for (const m of PARTS) { m.count = n; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
  const p = sim.player; disc.visible = !!p?.alive && !snap && mode !== 'title';
  if (p) { disc.position.x = lerp(p.px, p.x, al); disc.position.z = lerp(p.pz, p.z, al); }
}
function drawBoss(dt, time) {
  const t = sim.tick, show = !sim.won && mode !== 'rewind' && mode !== 'shop';
  bosses.forEach((m, i) => {
    const b = sim.bosses[i], isDown = b.downAt >= 0;
    const next = stage.attacks.find(a => t <= a.tick + 12 && (a.b === undefined || a.b === i));
    let raise = 0, slam = 0;
    if (next && next.tick - t < LEAD) {
      const left = next.tick - t, aim = next.type === 'cone' ? next.a * D : m.f;
      m.f += Math.atan2(Math.sin(aim - m.f), Math.cos(aim - m.f)) * Math.min(1, dt * 7);
      if (left > 0) raise = 1 - left / LEAD; else slam = 1 + left / 12;
    }
    m.g.visible = !sim.won;
    m.g.rotation.y = Math.PI / 2 - m.f;
    m.g.position.y = lerp(m.g.position.y, isDown ? -3.2 : Math.sin(time * 1.6 + i) * 0.12, Math.min(1, dt * 8)); // 倒下時半身沉入地面
    m.g.scale.setScalar(m.scale * (1 + slam * 0.05));
    m.arms.forEach((g, k) => { g.rotation.x = -raise * 2.7 - slam * 1.1 - 0.15; g.rotation.z = (k ? 1 : -1) * (0.2 + raise * 0.2); });
    m.head.rotation.x = isDown ? 0.7 : raise * -0.3 + slam * 0.4;
    m.eye.color.set(isDown ? 0x444444 : raise > 0 ? 0xffd23c : 0xff5a3c);
  });
  let armored = false;
  sim.pylons.forEach((p, i) => {
    const q = pylons[i], on = p.up && p.hp > 0 && show; armored ||= on; q.g.visible = on;
    if (!on) return;
    q.g.position.y = Math.min(0, (t - PYLON_AT) / 20 * 4 - 4); q.crystal.rotation.y = time * 1.5;
    const s = 0.6 + 0.4 * p.hp / p.maxHp; q.crystal.scale.set(s, s * 1.8, s);
  });
  bossShield.visible = armored; bossShield.rotation.y = time * 0.5;
  for (const w of warns) {
    const left = w.a.tick - t, on = left >= 0 && left < LEAD && show, k = 1 - left / LEAD;
    w.g.visible = on;
    if (on) for (const f of w.fills) w.a.type === 'beam' ? f.scale.set(1, k, 1) : f.scale.set(k, k, 1);
    if (w.ring) { const r = ringRadius(w.a, t); w.ring.visible = ringAlive(w.a, t) && show; if (w.ring.visible) w.ring.scale.set(r, r, 18); }
  }
}
function drawDoom() {
  let n = 0;
  const groups = []; // 同時間、靠在一起的合併成一個標籤，一面護盾大約救得到
  if (mode === 'play') for (const a of sim.ghosts) {
    const r = a.rec, left = r.n - 1 - sim.tick;
    if (n >= doomMarks.length || r.end !== 'died' || !a.alive || a.gold || r.rescued || left < 0 || left > 3 * HZ) continue;
    const m = doomMarks[n++], o = (r.n - 1) * 4, x = r.d[o], z = r.d[o + 1];
    const near = groups.find(q => Math.abs(q.left - left) < 20 && Math.hypot(q.x - x, q.z - z) < 3);
    if (near) near.count++; else groups.push({ x, z, left, round: r.round, count: 1 });
    const col = left < 45 ? 0xffffff : 0xff4a5e;
    m.g.visible = true; m.g.position.x = x; m.g.position.z = z; m.inner.scale.setScalar(1 - left / (3 * HZ) * 0.95);
    m.outer.material.color.set(col); m.inner.material.color.set(col);
  }
  for (; n < doomMarks.length; n++) doomMarks[n].g.visible = false;
  groups.sort((a, b) => a.left - b.left); // 人多時只標最急的 6 處
  doomMarks.forEach(({ el }, i) => {
    const q = i < 6 && groups[i]; el.style.display = q ? 'block' : 'none';
    if (!q) return;
    v3.set(q.x, 2.9, q.z).project(camera);
    el.textContent = `${q.count > 1 ? `救 ${q.count} 人` : `救 #${q.round}`}　${(q.left / HZ).toFixed(1)}`;
    el.style.transform = `translate(${(v3.x + 1) / 2 * innerWidth}px,${(1 - v3.y) / 2 * innerHeight}px) translate(-50%,-50%)`;
  });
}
function drawCam(dt) {
  const p = sim.player;
  if (mode === 'title' || mode === 'replay' || mode === 'panel' || !p) {
    orbit += dt * 0.22; const r = mode === 'replay' ? 25 : 30;
    camPos.lerp(v3.set(Math.sin(orbit) * r, 12, Math.cos(orbit) * r), 1 - Math.exp(-dt * 2.5));
    camLook.lerp(v3.set(0, 2.5, 0), 1 - Math.exp(-dt * 3));
  } else {
    camPos.lerp(v3.set(p.x * 0.55, 20, p.z * 0.5 + 18), 1 - Math.exp(-dt * 5));
    camLook.lerp(v3.set(p.x * 0.5, 0.5, p.z * 0.5 - 1), 1 - Math.exp(-dt * 6));
  }
  camera.position.copy(camPos);
  if (shake > 0.01) { camera.position.x += (Math.random() - 0.5) * shake; camera.position.y += (Math.random() - 0.5) * shake; shake *= Math.exp(-dt * 7); }
  camera.lookAt(camLook); camera.updateMatrixWorld();
}
const NAME = { cone: '橫掃', ring: '震波', beam: '光束', meteor: '落石', slam: '重砸' };
function drawMarks() {
  $('marks').innerHTML = stage.attacks.filter((a, i, l) => !i || a.tick !== l[i - 1].tick).map(a => `<i style="left:${a.tick / ROUND * 100}%">${NAME[a.type]}</i>`).join('')
    + (stage.pylons ? `<i class="py" style="left:${PYLON_AT / ROUND * 100}%">塔</i>` : '')
    + recs.filter(r => r.end === 'died').map(r => `<b class="${r.rescued ? 'ok' : ''}" style="left:${r.n / ROUND * 100}%"></b>`).join('');
}
function buildBars() { $('bars').innerHTML = stage.bosses.map(() => '<div class="bar"><div></div></div>').join(''); }
buildBars();
function drawHud() {
  sim.bosses.forEach((b, i) => { const f = $('bars').children[i].firstChild; f.style.width = b.hp / b.maxHp * 100 + '%'; });
  const dn = sim.bosses.find(b => b.downAt >= 0), wait = dn && !sim.won && sim.bosses.length > 1;
  $('hptext').textContent = wait ? `${((TWIN_WINDOW - sim.tick + dn.downAt) / HZ).toFixed(1)} 秒內打倒另一隻！` : `${stage.name}　${fmt(sim.hp)} / ${fmt(sim.maxHp)}`;
  $('hptext').classList.toggle('hot', !!wait); $('shards').textContent = fmt(shards);
  $('now').style.left = sim.tick / ROUND * 100 + '%';
  $('army').textContent = sim.actors.filter(a => a.alive).length;
  $('gold').textContent = sim.ghosts.filter(a => a.gold).length;
  $('cdS').style.setProperty('--k', 1 - sim.cd.shield / CD.shield);
  $('cdD').style.setProperty('--k', 1 - sim.cd.dodge / CD.dodge);
  $('dead').hidden = !(mode === 'play' && !sim.player.alive);
  document.body.classList.toggle('rewinding', mode === 'rewind');
}

// ---------- 主迴圈 ----------
let last = performance.now();
function advance(dt) {
  let sp = slow > 0 ? 0.25 : 1; slow = Math.max(0, slow - dt);
  if (mode === 'play' || mode === 'replay') {
    if (mode === 'play' && !sim.player.alive) { deadFor += dt; if (!slow) sp = 2.2; } // 死後快轉看軍隊打完
    acc += dt * sp; hitSounds = 0;
    while (acc >= 1 / HZ && !sim.over) {
      acc -= 1 / HZ;
      step(sim, mode === 'play' && sim.player.alive ? input() : {});
      if (sim.tick % 3 === 0) hist.push(Float32Array.from(sim.actors.flatMap(a => [a.x, a.z])));
      handle(sim.events);
    }
    if (sim.over) {
      acc = 0;
      if (mode === 'replay') { hold += dt; if (hold > 2) startReplay(); }
      else if (sim.won) won(); else endRound();
    }
  } else if (mode === 'rewind') { rew -= dt / 0.9; if (rew <= 0) { rew = 0; if (canBuy()) openShop(); else { const n = lastEarn; startRound(); toast(`+${fmt(n)} 碎片`); } } }
  else if (mode === 'shop') shopAge += dt;
  return dt * sp;
}
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!paused) {
    const gdt = advance(dt); drawBlades(gdt); drawPops(gdt); drawParts(gdt);
    const time = now / 1000;
    drawActors(clamp(acc * HZ, 0, 1), time); drawBoss(dt, time); drawCam(dt); drawDoom(); drawHud();
  }
  composer.render();
  requestAnimationFrame(frame);
}
const saved = readSave();
const newGame = () => { $('pbtn').blur(); initAudio(); reset(); };
if (saved && (saved.level > 0 || saved.shards > 0 || Object.keys(saved.up).length)) {
  $('pbtn').textContent = `繼續，挑戰${getStage(saved.level).name}`;
  $('pbtn').onclick = () => { $('pbtn').blur(); initAudio(); ({ up, shards, level } = saved); gotoStage(level); };
  $('pbtn2').hidden = false; $('pbtn2').textContent = '清除進度，重新開始'; $('pbtn2').onclick = () => { $('pbtn2').blur(); newGame(); };
} else $('pbtn').onclick = newGame;
// 自動測試與除錯用
window.__game = { get sim() { return sim; }, get mode() { return mode; }, load(o) { hpTest = o.hp; up = o.up || {}; shards = o.shards || 0; gotoStage(o.level || 0); recs = o.recs || []; startRound(); } };
requestAnimationFrame(frame);
