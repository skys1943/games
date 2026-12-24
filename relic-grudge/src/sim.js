// 遊戲規則。固定時間步進，不碰畫面；發生的事放進 G.ev 給畫面與音效讀。
import { PLAYER, SKILLS, MOBS, ELITE, GROW } from './data.js';
import { derive, rollItem, rollRarity, reduce, addToBag, giftWeapon } from './loot.js';
import { makeMap, slide, sight, field, follow, nearestWalk, fits, walk } from './map.js';
export const DT = 1 / 60, ACTIVE = 30, ATTACKERS = 5; // 同時出手的怪有上限，被圍時才看得清楚、來得及反應
export function rng(seed) { let a = seed >>> 0; const f = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; return f; }
export const idle = () => ({ mv: null, go: null, tgt: 0, atk: false, aim: null, sk: [false, false, false, false], dodge: false, pot: [false, false], pick: 0, pickNear: false });
export const SKILL_BAR = ['whirl', 'fireball', null, null];

export function newGame(seed, hero) {
  const G = { r: rng(seed), nextId: 1, hero: hero ?? { level: 1, equip: {}, bag: [], best: 1 }, ev: [], time: 0 };
  if (!hero) G.hero.equip.weapon = rollItem(rng(1), { lv: 1, rarity: 0, slot: 'weapon', id: 'start' });
  startMap(G, G.hero.level); return G;
}
export function startMap(G, level) {
  const h = G.hero, m = G.map = makeMap(G.r, level), s = m.rooms[0];
  h.level = level; h.best = Math.max(h.best, level);
  Object.assign(G, { level, mobs: [], drops: [], shots: [], tele: [], portal: null, mapTime: 0, kills: 0, deaths: G.deaths ?? 0, f: null, fT: 0, over: false });
  G.p = { x: s.x + 0.5, z: s.z + 0.5, a: 0, st: 'free', t: 0, life: 1, mana: 1, dodgeCd: 0, pot: [PLAYER.potion.max, PLAYER.potion.max], potKills: 0, hurt: 0, tick: 0, gf: null, gk: -1 };
  refresh(G); G.p.life = G.st.life; G.p.mana = G.st.mana;
  for (const q of m.rooms) if (q.kind !== 'start') {
    const first = q === m.rooms[1], n = q.kind === 'boss' || first ? 1 : 2 + (G.r() < 0.3 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const cx = q.x + (G.r() - 0.5) * (q.w - 7), cz = q.z + (G.r() - 0.5) * (q.h - 7), pack = i + '-' + q.x + '-' + q.z, ghoul = G.r() < 0.4, size = first ? 4 : 4 + (G.r() * 3 | 0);
      const elite = q.kind === 'side' && i === 0 || q.kind === 'room' && !first && i === 0 && (G.r() < 0.35 || q === m.rooms[4] || q === m.rooms[6]);
      for (let k = 0; k < size; k++) {
        const w = nearestWalk(m, cx + (G.r() - 0.5) * 6, cz + (G.r() - 0.5) * 6); if (!w || !fits(m, w[0], w[1], 0.45)) continue;
        spawn(G, G.r() < 0.8 === ghoul ? 'ghoul' : 'soldier', w[0], w[1], pack, elite && k === 0).gentle = first && level === 1; // 新手第一群只會普通攻擊
      }
    }
    if (q.kind === 'boss') { const b = spawn(G, 'keeper', q.x + 0.5, q.z + 0.5, 'boss', false); b.boss = true; }
  }
  G.total = G.mobs.length; G.ev.push({ t: 'map' });
}
function spawn(G, type, x, z, pack, elite) {
  const d = MOBS[type], g = GROW.hp ** (G.level - 1), hp = d.hp * g * (elite ? ELITE.hp : 1);
  const m = { id: G.nextId++, type, x, z, a: G.r() * 6.28, hp, max: hp, dmg: d.dmg * GROW.dmg ** (G.level - 1) * (elite ? ELITE.dmg : 1), r: d.r * (elite ? 1.2 : 1), size: (d.size ?? 1) * (elite ? ELITE.size : 1) * (0.94 + G.r() * 0.12), pack, elite, name: elite ? ELITE.names[G.r() * ELITE.names.length | 0] : d.name, st: 'sleep', t: 0, atk: null, kx: 0, kz: 0, flash: 0, wait: 0 };
  G.mobs.push(m); return m;
}
export function refresh(G) { const old = G.st; G.st = derive(G.hero.equip); if (G.p && old) { G.p.life = Math.min(G.p.life, G.st.life); G.p.mana = Math.min(G.p.mana, G.st.mana); } }
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), alive = m => m.st !== 'dead';
const adiff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
// 自動瞄準：先找指定方向 60 度內最近的，沒有才找全場最近的
export function autoTarget(G, dx, dz, range) {
  let best = null, bs = 1e9; const dir = dx || dz ? Math.atan2(dx, dz) : null;
  for (const m of G.mobs) if (alive(m)) { const d = dist(m, G.p); if (d > range + m.r || !sight(G.map, G.p.x, G.p.z, m.x, m.z, 0.15)) continue; const s = d + (dir !== null && adiff(dir, Math.atan2(m.x - G.p.x, m.z - G.p.z)) > Math.PI / 6 ? 100 : 0); if (s < bs) { bs = s; best = m; } }
  return best;
}
function damage(G, m, mult, o = {}) {
  if (!alive(m)) return; const s = G.st, crit = G.r() < s.crit, v = (s.min + (s.max - s.min) * G.r()) * s.dmg * mult * (crit ? s.critMult : 1);
  m.hp -= v; m.flash = 0.12; wake(G, m);
  if (s.loh && !o.splash) G.p.life = Math.min(s.life, G.p.life + s.loh);
  const a = Math.atan2(m.x - (o.x ?? G.p.x), m.z - (o.z ?? G.p.z)), k = (o.push ?? 2.5) / m.size ** 2; if (!m.boss) { m.kx += Math.sin(a) * k; m.kz += Math.cos(a) * k; }
  G.ev.push({ t: 'hit', id: m.id, x: m.x, z: m.z, v, crit, fire: !!o.fire, a, big: v > m.max * 0.3 });
  if (m.hp <= 0) return kill(G, m, a);
  const d = MOBS[m.type]; if (d.stun && !m.elite && v > m.max * 0.12 && m.st !== 'leap' && m.wait <= 0) { m.st = 'stun'; m.t = d.stun; m.wait = 0.8; m.atk = null; G.tele = G.tele.filter(t => t.id !== m.id); }
}
function kill(G, m, a) {
  m.st = 'dead'; m.t = 0; m.hp = 0; G.kills++; G.tele = G.tele.filter(t => t.id !== m.id);
  G.ev.push({ t: 'kill', id: m.id, x: m.x, z: m.z, a, elite: m.elite, boss: m.boss, type: m.type });
  const p = G.p; p.potKills++; p.pot = p.pot.map((n, i) => p.potKills % PLAYER.potion.kills[i] ? n : Math.min(PLAYER.potion.max, n + 1)); // 魔力補得慢，旋風斬才需要穿插普攻
  const uid = () => Date.now().toString(36) + '-' + G.nextId++, drop = (rarity, slot) => dropItem(G, m, rollItem(G.r, { lv: G.level, rarity, slot, id: uid() }));
  const b = G.st.rarity;
  if (m.boss) { drop(2); drop(rollRarity(G.r, b, 1)); drop(rollRarity(G.r, b, 1)); drop(rollRarity(G.r, b, 1)); G.portal = { x: m.x, z: m.z }; G.ev.push({ t: 'portal', x: m.x, z: m.z }); G.mobs.forEach(o => { if (alive(o) && o.pack === m.pack) kill(G, o, a); }); }
  else if (m.elite) { drop(rollRarity(G.r, b + 0.8, 1)); drop(rollRarity(G.r, b, 1)); }
  else if (G.level === 1 && G.kills === 3 && !G.hero.gift) { G.hero.gift = true; dropItem(G, m, giftWeapon(G.r, G.hero.equip, uid())); } // 第一件有感的裝備一定很快出現
  else if (G.r() < 0.15) drop(rollRarity(G.r, b));
}
function dropItem(G, at, item) {
  let x = at.x, z = at.z; for (let i = 0; i < 12; i++) { const a = G.r() * 6.28, d = 0.6 + G.r() * 1.7, nx = at.x + Math.sin(a) * d, nz = at.z + Math.cos(a) * d; if (fits(G.map, nx, nz, 0.3)) { x = nx; z = nz; break; } }
  const o = { id: G.nextId++, x, z, fx: at.x, fz: at.z, item, age: 0 }; G.drops.push(o); G.ev.push({ t: 'drop', x, z, rarity: item.rarity });
}
function wake(G, m) { if (m.st !== 'sleep') return; for (const o of G.mobs) if (o.st === 'sleep' && o.pack === m.pack) { o.st = 'chase'; o.wait = 0.2 + G.r() * 0.5; } }
function hurt(G, m, atk) {
  const p = G.p; if (p.st === 'dead' || p.st === 'dodge' && p.t < PLAYER.dodge.safe) { if (p.st === 'dodge') G.ev.push({ t: 'evade', x: p.x, z: p.z }); return; }
  const v = m.dmg * atk.mult * (0.9 + G.r() * 0.2) * (1 - reduce(G.st.armor, G.level)); p.life -= v; p.hurt = 0.25;
  G.ev.push({ t: 'hurt', x: p.x, z: p.z, v, big: v > G.st.life * 0.18 });
  if (p.life <= 0) { p.life = 0; p.st = 'dead'; p.t = 0; G.deaths++; G.ev.push({ t: 'death', by: m.name, atk: atk.name, v }); }
}
export function revive(G) {
  const s = G.map.rooms[0], p = G.p; Object.assign(p, { x: s.x + 0.5, z: s.z + 0.5, st: 'free', t: 0, life: G.st.life, mana: G.st.mana, dodgeCd: 0, pot: [PLAYER.potion.max, PLAYER.potion.max] });
  G.tele = []; G.shots = []; for (const m of G.mobs) if (alive(m)) { m.st = 'sleep'; m.atk = null; if (m.boss) m.hp = m.max; } G.ev.push({ t: 'revive' });
}
const face = (e, x, z) => { e.a = Math.atan2(x - e.x, z - e.z); };

function stepPlayer(G, c, dt) {
  const p = G.p, s = G.st, P = PLAYER; p.t += dt; p.hurt = Math.max(0, p.hurt - dt); p.dodgeCd = Math.max(0, p.dodgeCd - dt); p.vx = p.vz = 0; if (p.st === 'dead') return;
  p.life = Math.min(s.life, p.life + s.regen * dt); if (p.st !== 'spin') p.mana = Math.min(s.mana, p.mana + s.mregen * dt);
  [0, 1].forEach(i => { if (c.pot[i] && p.pot[i] > 0 && (i ? p.mana < s.mana : p.life < s.life)) { p.pot[i]--; if (i) p.mana = Math.min(s.mana, p.mana + s.mana * 0.6); else p.life = Math.min(s.life, p.life + s.life * P.potion.heal); G.ev.push({ t: 'potion', i, x: p.x, z: p.z }); } });
  // 想移動的方向
  let dx = 0, dz = 0; const tgt = c.tgt && G.mobs.find(m => m.id === c.tgt && alive(m)), pk = c.pick && G.drops.find(d => d.id === c.pick);
  const goal = tgt ? tgt : pk ? pk : c.go;
  if (c.mv) { dx = c.mv.x; dz = c.mv.z; const l = Math.hypot(dx, dz); if (l > 1) { dx /= l; dz /= l; } }
  else if (goal && dist(goal, p) > (tgt ? P.atk.range * 0.8 + tgt.r : pk ? 1.2 : 0.15)) {
    const w = nearestWalk(G.map, goal.x, goal.z);
    if (w) {
      if (sight(G.map, p.x, p.z, w[0], w[1])) { const d = Math.hypot(w[0] - p.x, w[1] - p.z); if (d > 0.12) { dx = (w[0] - p.x) / d; dz = (w[1] - p.z) / d; } }
      else { const k = (w[1] | 0) * G.map.W + (w[0] | 0); if (p.gk !== k) { p.gk = k; p.gf = field(G.map, w[0], w[1]); } [dx, dz] = follow(G.map, p.gf, p.x, p.z); }
    }
  }
  if (c.dodge && p.dodgeCd <= 0 && p.st !== 'dodge') {
    let a = c.mv && (dx || dz) ? Math.atan2(dx, dz) : c.aim ? Math.atan2(c.aim.x - p.x, c.aim.z - p.z) : dx || dz ? Math.atan2(dx, dz) : p.a;
    p.st = 'dodge'; p.t = 0; p.a = a; p.dodgeCd = P.dodge.cd * s.dodgeCd; G.ev.push({ t: 'dodge', x: p.x, z: p.z });
  }
  if (p.st === 'dodge') { const v = P.dodge.speed * (1 - 0.45 * p.t / P.dodge.time); slide(G.map, p, Math.sin(p.a) * v * dt, Math.cos(p.a) * v * dt, P.r); if (p.t >= P.dodge.time) p.st = 'free'; return; }
  // 進行中的動作
  if (p.st === 'attack') {
    const T = P.atk.time / s.aspd;
    if (!p.done && p.t >= P.atk.hit / s.aspd) {
      p.done = true; let n = 0; const rg = P.atk.range;
      for (const m of G.mobs) if (alive(m) && dist(m, p) < rg + m.r && (dist(m, p) < 0.9 || adiff(p.a, Math.atan2(m.x - p.x, m.z - p.z)) < P.atk.arc)) { damage(G, m, P.atk.mult); n++; }
      if (n) p.mana = Math.min(s.mana, p.mana + P.atk.mana); G.ev.push({ t: 'swing', x: p.x, z: p.z, a: p.a, n });
    }
    if (p.t >= T) p.st = 'free';
  }
  if (p.st === 'cast') {
    const k = SKILLS.fireball, T = k.time / s.cspd;
    if (!p.done && p.t >= k.fire / s.cspd) { p.done = true; G.shots.push({ id: G.nextId++, x: p.x + Math.sin(p.a) * 0.6, z: p.z + Math.cos(p.a) * 0.6, a: p.a, d: 0 }); G.ev.push({ t: 'cast', x: p.x, z: p.z }); }
    if (p.t >= T) p.st = 'free';
  }
  const want = i => c.sk[i] && SKILL_BAR[i], w = [0, 1, 2, 3].map(want);
  if (p.st === 'spin' && (!w.includes('whirl') || p.mana < SKILLS.whirl.cost)) p.st = 'free';
  if (p.st === 'free') {
    if (w.includes('whirl') && p.mana >= SKILLS.whirl.cost * 2) { p.st = 'spin'; p.t = 0; p.tick = 0; }
    else if (w.includes('fireball')) {
      if (p.mana >= SKILLS.fireball.cost) { const a = c.aim ?? autoTarget(G, dx, dz, SKILLS.fireball.range); if (a) face(p, a.x, a.z); else if (dx || dz) p.a = Math.atan2(dx, dz); p.st = 'cast'; p.t = 0; p.done = false; p.mana -= SKILLS.fireball.cost; }
      else if ((p.dry ?? 0) < G.time) { p.dry = G.time + 1; G.ev.push({ t: 'nomana' }); }
    } else if (c.atk || tgt && dist(tgt, p) <= P.atk.range + tgt.r) {
      const a = tgt || c.aim || autoTarget(G, dx, dz, 5); if (a) face(p, a.x, a.z); else if (dx || dz) p.a = Math.atan2(dx, dz);
      p.st = 'attack'; p.t = 0; p.done = false; p.swing = 1 - (p.swing ?? 0);
    }
  }
  if (p.st === 'spin') { p.tick -= dt * s.aspd; if (p.tick <= 0) { p.tick += SKILLS.whirl.tick; p.mana -= SKILLS.whirl.cost; const R = SKILLS.whirl.r * s.area; for (const m of G.mobs) if (alive(m) && dist(m, p) < R + m.r) damage(G, m, SKILLS.whirl.mult, { push: 1.2 }); G.ev.push({ t: 'spin', x: p.x, z: p.z }); } }
  const sp = P.speed * s.move * (p.st === 'attack' ? 0.3 : p.st === 'cast' ? 0.25 : p.st === 'spin' ? SKILLS.whirl.move : 1);
  if (dx || dz) { slide(G.map, p, dx * sp * dt, dz * sp * dt, P.r); p.vx = dx * sp; p.vz = dz * sp; if (p.st === 'free') p.a = Math.atan2(dx, dz); }
  // 撿裝備
  let got = pk && dist(pk, p) < 1.7 ? pk : null;
  if (c.pickNear) got = G.drops.filter(d => dist(d, p) < 2.6 && d.age > 0.3).sort((a, b) => dist(a, p) - dist(b, p))[0];
  if (got) { if (addToBag(G.hero.bag, got.item)) { G.drops.splice(G.drops.indexOf(got), 1); G.ev.push({ t: 'pick', item: got.item }); } else if ((p.full ?? 0) < G.time) { p.full = G.time + 1.5; G.ev.push({ t: 'full' }); } }
}
function explode(G, s, first) {
  const k = SKILLS.fireball, R = k.splash * G.st.area; G.ev.push({ t: 'boom', x: s.x, z: s.z, r: R });
  for (const m of G.mobs) if (alive(m) && m !== first && dist(m, s) < R + m.r) damage(G, m, k.mult * k.splashMult * G.st.proj, { fire: true, splash: true, x: s.x, z: s.z, push: 3.5 });
}
function stepShots(G, dt) {
  const k = SKILLS.fireball;
  G.shots = G.shots.filter(s => {
    s.x += Math.sin(s.a) * k.speed * dt; s.z += Math.cos(s.a) * k.speed * dt; s.d += k.speed * dt;
    const m = G.mobs.find(m => alive(m) && dist(m, s) < m.r + 0.45);
    if (m) { damage(G, m, k.mult * G.st.proj, { fire: true, push: 4 }); explode(G, s, m); return false; }
    if (!walk(G.map, s.x, s.z) || s.d > k.range) { explode(G, s); return false; } return true;
  });
}
function stepMobs(G, dt) {
  const p = G.p; G.fT -= dt; if (G.fT <= 0) { G.fT = 0.25; G.f = field(G.map, p.x, p.z); }
  let act = 0, busy = 0; const live = [];
  for (const m of G.mobs) {
    if (!alive(m)) { m.t += dt; continue; } m.flash = Math.max(0, m.flash - dt); m.wait -= dt;
    if (m.st !== 'sleep') { act++; live.push(m); if (m.st === 'wind' || m.st === 'leap') busy++; }
  }
  for (const m of G.mobs) if (m.st === 'sleep' && act < ACTIVE && p.st !== 'dead' && dist(m, p) < 9.5 && sight(G.map, m.x, m.z, p.x, p.z, 0.1)) { wake(G, m); act++; G.ev.push({ t: 'wake', x: m.x, z: m.z, boss: m.boss }); }
  for (const m of live) {
    const D = MOBS[m.type], d = dist(m, p); m.t += dt; m.moving = false;
    if (m.kx || m.kz) { slide(G.map, m, m.kx * dt * 6, m.kz * dt * 6, m.r); const k = Math.exp(-9 * dt); m.kx *= k; m.kz *= k; if (Math.abs(m.kx) + Math.abs(m.kz) < 0.05) m.kx = m.kz = 0; }
    if (p.st === 'dead') { if (m.st !== 'chase') { m.st = 'chase'; m.atk = null; } continue; }
    if (m.st === 'stun' || m.st === 'rest') { if ((m.t -= 2 * dt) <= 0) { m.st = 'chase'; m.t = 0; } continue; } // t 先被加 dt，所以扣兩倍
    if (m.st === 'wind') {
      const k = m.atk; if (k.kind === 'swing' && m.t < k.wind * 0.5) face(m, p.x, p.z);
      if (m.t < k.wind) continue;
      if (k.kind === 'leap') { m.st = 'leap'; m.t = 0; m.fx = m.x; m.fz = m.z; continue; }
      if (k.kind === 'swing' ? d < k.range + 0.75 && adiff(m.a, Math.atan2(p.x - m.x, p.z - m.z)) < 0.95 : d < k.r + PLAYER.r * 0.5) hurt(G, m, k);
      G.ev.push({ t: k.kind === 'slam' ? 'slam' : 'mobswing', x: m.x, z: m.z, r: k.r, a: m.a, id: m.id }); m.st = 'rest'; m.t = k.rest * (0.8 + G.r() * 0.4); continue;
    }
    if (m.st === 'leap') {
      const k = m.atk, u = Math.min(1, m.t / 0.32); m.x = m.fx + (m.tx - m.fx) * u; m.z = m.fz + (m.tz - m.fz) * u;
      if (u >= 1) { if (Math.hypot(p.x - m.tx, p.z - m.tz) < k.r + PLAYER.r * 0.5) hurt(G, m, k); G.ev.push({ t: 'slam', x: m.x, z: m.z, r: k.r, id: m.id }); m.st = 'rest'; m.t = k.rest; } continue;
    }
    // chase
    const see = sight(G.map, m.x, m.z, p.x, p.z);
    if (m.wait <= 0 && see && (busy < ATTACKERS || m.boss)) {
      const o = D.attacks.filter(k => d < k.range + m.r * 0.5 && d > (k.min ?? 0) && !(m.gentle && k.kind !== 'swing')); let n = o.reduce((a, k) => a + k.w, 0) * G.r();
      const k = o.find(k => (n -= k.w) <= 0);
      // 撲擊只偶爾用，否則一群食屍鬼會同時起跳
      if (k && (k.kind !== 'leap' || G.r() < (m.boss ? 0.05 : 0.02))) {
        m.st = 'wind'; m.t = 0; m.atk = k; face(m, p.x, p.z);
        if (k.kind === 'leap') { const q = nearestWalk(G.map, p.x, p.z); m.tx = q[0]; m.tz = q[1]; if (!fits(G.map, m.tx, m.tz, 0.45)) { m.tx = p.x; m.tz = p.z; } }
        if (k.kind !== 'swing') { const T = k.wind + (k.kind === 'leap' ? 0.32 : 0); G.tele.push({ id: m.id, x: k.kind === 'leap' ? m.tx : m.x, z: k.kind === 'leap' ? m.tz : m.z, r: k.r, t: 0, T }); }
        busy++; G.ev.push({ t: 'windup', id: m.id, kind: k.kind }); continue;
      }
    }
    let vx = 0, vz = 0; if (d > 1.25 + m.r) { if (see) { vx = (p.x - m.x) / d; vz = (p.z - m.z) / d; } else [vx, vz] = follow(G.map, G.f, m.x, m.z); }
    if (vx || vz) { m.moving = true; m.a = Math.atan2(vx, vz); } else face(m, p.x, p.z);
    for (const o of live) if (o !== m) { const ox = m.x - o.x, oz = m.z - o.z, od = Math.hypot(ox, oz), rr = m.r + o.r + 0.25; if (od < rr && od > 0.001) { vx += ox / od * (rr - od) * 1.8; vz += oz / od * (rr - od) * 1.8; } }
    slide(G.map, m, vx * D.speed * dt, vz * D.speed * dt, m.r);
  }
  G.tele = G.tele.filter(t => (t.t += dt) < t.T);
}
export function step(G, c = idle(), dt = DT) {
  G.time += dt; G.mapTime += dt; stepPlayer(G, c, dt); stepShots(G, dt); stepMobs(G, dt); for (const d of G.drops) d.age += dt;
  G.nearPortal = !!G.portal && G.p.st !== 'dead' && dist(G.portal, G.p) < 2.2;
}
export const nextMap = G => startMap(G, G.level + 1);
