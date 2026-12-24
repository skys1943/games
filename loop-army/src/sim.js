// 純邏輯、固定 60Hz、不碰畫面與亂數：同樣的錄影一定重播出同樣的結果。
export const HZ = 60;
export const ROUND = 26 * HZ;
export const LEAD = Math.round(1.25 * HZ); // 招式預警時間
export const ARENA = 22;
export const BOSS_R = 3.2;
export const MAX_ROUNDS = 100;
export const BASE_HP = 2200;
const TWIN_HP = 12000, LOOP_HP = 100;
export const PYLON_AT = 8 * HZ;
export const PYLON_HP = 80;
export const SHIELD_R = 3.6;
export const CD = { attack: 22, dodge: 54, shield: 210 };
export const DUR = { dodge: 18, shield: 45 };
export const F = { ATTACK: 1, IFRAME: 2, SHIELD: 4 };
const SPEED = 8.5, DODGE_SPEED = 24, DMG = 10, ARMOR = 0.15, REACH = 2.4;
const D = Math.PI / 180;

export const PYLONS = [30, 150, 270].map(a => ({ x: Math.cos(a * D) * 15, z: Math.sin(a * D) * 15 }));

// t = 命中秒數。角度 90 度是畫面下方（玩家出生側）。b = 由第幾隻王發動（招式以牠為中心），不填則以場地中央為準。
const COLOSSUS = [
  { t: 3, type: 'cone', a: 90, w: 130, r: 12 },
  { t: 5, type: 'ring' },
  { t: 7, type: 'beam', angles: [45, 135], w: 3.4 },
  { t: 9.5, type: 'meteor', r: 4, at: [[13, 7.5], [-13, 7.5], [0, -15], [0, 9], [7, -7]] },
  { t: 11.5, type: 'cone', a: 250, w: 220, r: 13 },
  { t: 13.5, type: 'slam', r: 8 },
  { t: 15.5, type: 'ring' },
  { t: 16.4, type: 'ring' },
  { t: 18.2, type: 'beam', angles: [0, 60, 120], w: 3.4 },
  { t: 20, type: 'cone', a: 60, w: 200, r: 13 },
  { t: 21.8, type: 'slam', r: 9 },
  { t: 23.6, type: 'meteor', r: 4, at: [[5, 4], [-5, 4], [0, -6], [10, -3], [-10, -3], [0, 12]] },
];
const TWINS = [
  { t: 3, type: 'cone', b: 0, a: 90, w: 160, r: 9 },
  { t: 4.3, type: 'cone', b: 1, a: 90, w: 160, r: 9 },
  { t: 6.2, type: 'beam', angles: [0], w: 5 },
  { t: 8, type: 'ring', b: 0 },
  { t: 9.5, type: 'ring', b: 1 },
  { t: 11.3, type: 'slam', b: 0, r: 6.5 },
  { t: 12.6, type: 'slam', b: 1, r: 6.5 },
  { t: 14.5, type: 'meteor', r: 4, at: [[-9, 6], [9, 6], [0, 0], [-9, -6], [9, -6], [0, 12]] },
  { t: 16.5, type: 'beam', b: 0, angles: [45, 135], w: 3.4 },
  { t: 17.8, type: 'beam', b: 1, angles: [45, 135], w: 3.4 },
  { t: 19.8, type: 'cone', b: 0, a: 270, w: 220, r: 9 },
  { t: 19.8, type: 'cone', b: 1, a: 270, w: 220, r: 9 },
  { t: 22, type: 'slam', b: 0, r: 6.5 },
  { t: 22, type: 'slam', b: 1, r: 6.5 },
  { t: 24, type: 'ring', b: 0 },
];
export const TWIN_WINDOW = 5 * HZ; // 一隻倒下後，另一隻要在這段時間內也倒下
const KINDS = [
  { kind: 'colossus', name: '巨像', hp: BASE_HP, bosses: [{ x: 0, z: 0, r: BOSS_R }], pylons: true, attacks: COLOSSUS },
  { kind: 'twins', name: '雙子王', hp: TWIN_HP, bosses: [{ x: -9, z: 0, r: 2.4 }, { x: 9, z: 0, r: 2.4 }], pylons: false, attacks: TWINS },
].map(k => ({
  ...k, attacks: k.attacks.map(a => {
    const o = a.b === undefined ? { x: 0, z: 0, r: BOSS_R } : k.bosses[a.b];
    return { ...a, tick: Math.round(a.t * HZ), ox: o.x, oz: o.z, r0: o.r };
  }),
}));
// 兩種王輪流出現，每繞完一圈血量大幅提高
export function getStage(i) {
  const k = KINDS[i % KINDS.length], loop = Math.floor(i / KINDS.length);
  return { ...k, index: i, hp: Math.round(k.hp * LOOP_HP ** loop), name: loop ? `${k.name} ${'ⅡⅢⅣⅤⅥⅦⅧⅨ'[loop - 1] || loop + 1}` : k.name };
}

// ---------- 升級：對「過去每一個你」都生效 ----------
export const UPGRADES = [
  { id: 'dmg', name: '力量', cost: 6, mul: 1.5, max: 60, desc: l => `所有的你傷害 ×${(1.35 ** (l + 1)).toFixed(2)}` },
  { id: 'crit', name: '連擊', cost: 30, mul: 2, max: 5, desc: l => `每個你的第 ${7 - (l + 1)} 刀變成 4 倍傷害` },
  { id: 'gold', name: '覺醒之力', cost: 30, mul: 1.8, max: 30, desc: l => `覺醒的你傷害 ×${3 + 1.5 * (l + 1)}` },
  { id: 'shield', name: '大護盾', cost: 25, mul: 2.2, max: 4, desc: l => `護盾範圍 +${Math.round((l + 1) * 22)}%，一次救更多人` },
  { id: 'boom', name: '臨終自爆', cost: 40, mul: 1.9, max: 20, desc: l => `死掉的你會爆炸，炸傷附近的王（威力 ${8 * (l + 1)} 刀）` },
  { id: 'blade', name: '飛劍', cost: 60, mul: 2.4, max: 5, desc: l => `每一刀追加飛劍，多遠都打得到（${25 * (l + 1)}% 傷害）` },
  { id: 'van', name: '先鋒', cost: 90, mul: 2.6, max: 8, desc: l => `每輪開場就有 ${l + 1} 個覺醒的你` },
  { id: 'echo', name: '殘影', cost: 160, mul: 4, max: 3, desc: l => `每個過去的你多 ${l + 1} 道殘影，傷害 ×${l + 2}` },
];
export const costOf = (u, lv) => Math.round(u.cost * u.mul ** lv);
export function statsOf(up = {}) {
  const l = id => up[id] || 0;
  return {
    dmg: DMG * 1.35 ** l('dmg'), crit: l('crit') ? 7 - l('crit') : 0, gold: 3 + 1.5 * l('gold'), shieldR: SHIELD_R * (1 + 0.22 * l('shield')),
    boom: 8 * l('boom'), blade: 0.25 * l('blade'), van: l('van'), echo: l('echo'),
  };
}
// 一輪的收入：傷害越高越多，但成長比傷害慢，才不會一下就買光
export const shardsFor = (s, saves) => Math.round(1.0 * s.dealt ** 0.5 + saves * 8 * (1 + s.stage.index) + (s.won ? 60 * (1 + s.stage.index) : 0));

const RING_V = 15 / HZ, RING_HALF = 0.6;
export const ringRadius = (atk, tick) => atk.r0 + (tick - atk.tick) * RING_V;
const angDiff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

export const ringAlive = (atk, tick) => tick >= atk.tick && ringRadius(atk, tick) < ARENA + 2 + Math.hypot(atk.ox, atk.oz);

export function inAttack(atk, tick, x, z) {
  if (atk.type === 'ring') return ringAlive(atk, tick) && Math.abs(Math.hypot(x - atk.ox, z - atk.oz) - ringRadius(atk, tick)) < RING_HALF;
  return tick === atk.tick && inZone(atk, x, z);
}
export function inZone(atk, x, z) {
  if (atk.type === 'meteor') return atk.at.some(p => Math.hypot(x - p[0], z - p[1]) < atk.r);
  x -= atk.ox; z -= atk.oz;
  const d = Math.hypot(x, z);
  if (atk.type === 'cone') return d < atk.r && angDiff(Math.atan2(z, x), atk.a * D) < atk.w * D / 2;
  if (atk.type === 'slam') return d < atk.r;
  if (atk.type === 'beam') return atk.angles.some(a => Math.abs(-Math.sin(a * D) * x + Math.cos(a * D) * z) < atk.w / 2);
  return false;
}

export function spawnPoint(i) {
  const col = i % 15, row = Math.floor(i / 15) % 4;
  const a = (90 + (col % 2 ? -1 : 1) * Math.ceil(col / 2) * 9) * D;
  const r = 15 + row * 1.6;
  return { x: Math.cos(a) * r, z: Math.sin(a) * r };
}

const newActor = (i, rec) => {
  const p = spawnPoint(i), f = Math.atan2(-p.z, -p.x);
  return { i, rec, x: p.x, z: p.z, px: p.x, pz: p.z, f, flags: 0, alive: true, left: false, gold: false, goldAt: 0, atk: 0, swing: -99, dmg: 0, hits: 0 };
};
// rec.end: 'died' | 'left' | 'won' | 'full'
export const newRec = round => ({ round, d: [], n: 0, end: 'full', rescued: false });

export function createSim(recs, { stage = getStage(0), up = {}, hp = stage.hp, live = true } = {}) {
  const stats = statsOf(up), ghosts = recs.map((r, i) => newActor(i, r));
  // 先鋒＝錄影長度 0 的分身，開場立刻覺醒
  for (let i = 0; i < stats.van; i++) ghosts.push(newActor(46 + i, { round: 0, d: [], n: 0, end: 'van', rescued: true }));
  const player = live ? newActor(recs.length, newRec(recs.length + 1)) : null;
  const bosses = stage.bosses.map(b => ({ ...b, hp, maxHp: hp, downAt: -1 }));
  return {
    tick: 0, stage, stats, bosses, hp: hp * bosses.length, maxHp: hp * bosses.length, dealt: 0, won: false, over: false, player, ghosts,
    actors: player ? [...ghosts, player] : ghosts,
    pylons: PYLONS.map(p => ({ ...p, r: 1, hp: PYLON_HP * hp / BASE_HP, maxHp: PYLON_HP * hp / BASE_HP, up: false })),
    cd: { attack: 0, dodge: 0, shield: 0 }, dodgeT: 0, shieldT: 0, dx: 0, dz: 0, events: [],
  };
}

function clampPos(s, a) {
  const d = Math.hypot(a.x, a.z);
  if (d > ARENA) { a.x *= ARENA / d; a.z *= ARENA / d; }
  for (const b of s.bosses) {
    const m = b.r + 0.5, dx = a.x - b.x, dz = a.z - b.z, q = Math.hypot(dx, dz);
    if (q >= m) continue;
    if (q < 1e-6) a.z = b.z + m; else { a.x = b.x + dx * m / q; a.z = b.z + dz * m / q; }
  }
}
const targets = s => {
  const p = s.pylons.filter(q => q.up && q.hp > 0);
  return { pylons: p, bosses: s.bosses.filter(b => b.downAt < 0) };
};
const gap = (a, t) => Math.hypot(t.x - a.x, t.z - a.z) - t.r;
const nearest = (a, list) => list.reduce((m, t) => (!m || gap(a, t) < gap(a, m) ? t : m), null);

function control(s, p, inp) {
  for (const k in s.cd) if (s.cd[k] > 0) s.cd[k]--;
  let mx = inp.mx || 0, mz = inp.mz || 0;
  const l = Math.hypot(mx, mz);
  if (l > 1) { mx /= l; mz /= l; }
  if (inp.aim !== undefined) p.f = inp.aim;
  if (inp.dodge && !s.cd.dodge && !s.dodgeT) {
    s.cd.dodge = CD.dodge; s.dodgeT = DUR.dodge;
    s.dx = l > 0.1 ? mx / Math.min(l, 1) : Math.cos(p.f);
    s.dz = l > 0.1 ? mz / Math.min(l, 1) : Math.sin(p.f);
    s.events.push({ type: 'dodge', x: p.x, z: p.z });
  }
  if (inp.shield && !s.cd.shield) {
    s.cd.shield = CD.shield; s.shieldT = DUR.shield;
    s.events.push({ type: 'shield', x: p.x, z: p.z });
  }
  p.flags = 0;
  if (s.dodgeT > 0) {
    s.dodgeT--; p.flags |= F.IFRAME;
    p.x += s.dx * DODGE_SPEED / HZ; p.z += s.dz * DODGE_SPEED / HZ;
  } else {
    if (inp.attack && !s.cd.attack) { s.cd.attack = CD.attack; p.flags |= F.ATTACK; }
    const v = SPEED * (s.cd.attack > CD.attack - 8 ? 0.45 : 1) / HZ;
    p.x += mx * v; p.z += mz * v;
  }
  if (s.shieldT > 0) { s.shieldT--; p.flags |= F.SHIELD; }
  clampPos(s, p);
  p.rec.d.push(p.x, p.z, p.f, p.flags); p.rec.n++;
}

function goldAI(s, a) {
  const { pylons, bosses } = targets(s), t = nearest(a, pylons.length ? pylons : bosses); // 護盾塔在場時先拆塔
  a.flags = 0; a.atk--;
  if (!t) return;
  a.f = Math.atan2(t.z - a.z, t.x - a.x);
  if (gap(a, t) > 1.5) { a.x += Math.cos(a.f) * SPEED * 1.3 / HZ; a.z += Math.sin(a.f) * SPEED * 1.3 / HZ; clampPos(s, a); }
  else if (a.atk < 0) { a.flags = F.ATTACK; a.atk = CD.attack - 1; }
}

function hurt(s, a, t, dmg, kind) {
  const boss = t.maxHp && s.bosses.includes(t), armored = boss && s.pylons.some(p => p.up && p.hp > 0);
  const real = Math.min(armored ? dmg * ARMOR : dmg, Math.max(0, t.hp));
  t.hp -= real; a.dmg += real;
  if (boss) s.dealt += real;
  const d = Math.hypot(a.x - t.x, a.z - t.z) || 1;
  s.events.push({ type: 'hit', kind, x: t.x + (a.x - t.x) / d * t.r, z: t.z + (a.z - t.z) / d * t.r, y: 1.8, who: a, armored, boss: boss ? s.bosses.indexOf(t) : -1, dmg: real });
  if (t.hp > 0) return;
  if (boss) { if (t.downAt < 0) { t.downAt = s.tick; s.events.push({ type: 'bossDown', x: t.x, z: t.z, i: s.bosses.indexOf(t) }); } }
  else s.events.push({ type: 'pylonDown', x: t.x, z: t.z });
}
const power = (s, a) => s.stats.dmg * (a.gold ? s.stats.gold : 1) * (a === s.player ? 1 : 1 + s.stats.echo);

function strike(s, a) {
  a.swing = s.tick; a.hits++;
  const crit = s.stats.crit > 0 && a.hits % s.stats.crit === 0, dmg = power(s, a) * (crit ? 4 : 1);
  let tg = targets(s);
  const t = nearest(a, [...tg.pylons, ...tg.bosses].filter(q => gap(a, q) < REACH && angDiff(Math.atan2(q.z - a.z, q.x - a.x), a.f) < 1.1));
  if (t) hurt(s, a, t, dmg, crit ? 'crit' : 'melee');
  if (s.stats.blade) {
    tg = targets(s);
    const far = nearest(a, [...tg.pylons, ...tg.bosses]);
    if (far) { s.events.push({ type: 'blade', who: a, x: a.x, z: a.z, tx: far.x, tz: far.z }); hurt(s, a, far, dmg * s.stats.blade, 'blade'); }
  }
}
function explode(s, a) {
  if (!s.stats.boom) return;
  s.events.push({ type: 'explode', x: a.x, z: a.z });
  const tg = targets(s);
  for (const t of [...tg.pylons, ...tg.bosses]) if (gap(a, t) < 6) hurt(s, a, t, power(s, a) * s.stats.boom, 'boom');
}

export function step(s, inp = {}) {
  s.events.length = 0;
  if (s.over) return s;
  const t = s.tick;
  for (const a of s.actors) { a.px = a.x; a.pz = a.z; }
  for (const g of s.ghosts) {
    if (!g.alive) continue;
    if (t < g.rec.n) {
      const o = t * 4, d = g.rec.d;
      g.x = d[o]; g.z = d[o + 1]; g.f = d[o + 2]; g.flags = d[o + 3];
    } else if (g.rec.end === 'left') { g.alive = false; g.left = true; g.flags = 0; }
    else {
      if (!g.gold) {
        g.gold = true; g.goldAt = t;
        const first = !g.rec.rescued && g.rec.end === 'died';
        g.rec.rescued = true;
        s.events.push({ type: 'awaken', x: g.x, z: g.z, who: g, first });
      }
      goldAI(s, g);
    }
  }
  if (s.player?.alive) control(s, s.player, inp);

  if (s.stage.pylons && t === PYLON_AT) { for (const p of s.pylons) p.up = true; s.events.push({ type: 'pylons' }); }
  for (const a of s.actors) if (a.alive && a.flags & F.ATTACK) strike(s, a);

  const shields = s.actors.filter(a => a.alive && a.flags & F.SHIELD);
  const dead = [];
  for (const atk of s.stage.attacks) {
    if (atk.tick === t) s.events.push({ type: 'boom', atk });
    if (atk.type === 'ring' ? !ringAlive(atk, t) : t !== atk.tick) continue;
    for (const a of s.actors) {
      if (!a.alive || a.gold || a.flags & F.IFRAME || !inAttack(atk, t, a.x, a.z)) continue;
      const by = shields.find(h => Math.hypot(h.x - a.x, h.z - a.z) < s.stats.shieldR);
      if (by) { s.events.push({ type: 'block', x: a.x, z: a.z, by }); continue; }
      a.alive = false; a.flags = 0; dead.push(a);
      if (a === s.player) a.rec.end = 'died';
      s.events.push({ type: 'death', x: a.x, z: a.z, who: a });
    }
  }
  for (const a of dead) explode(s, a);

  // 雙子王：只倒一隻不算，時限內沒打倒另一隻就會復活
  const down = s.bosses.filter(b => b.downAt >= 0);
  if (down.length < s.bosses.length) for (const b of down) if (t - b.downAt >= TWIN_WINDOW) {
    b.downAt = -1; b.hp = b.maxHp * 0.35; s.events.push({ type: 'revive', x: b.x, z: b.z });
  }
  s.hp = s.bosses.reduce((n, b) => n + b.hp, 0);
  s.tick++;
  if (down.length === s.bosses.length) { s.won = s.over = true; if (s.player?.alive) s.player.rec.end = 'won'; s.events.push({ type: 'win' }); }
  else if (s.tick >= ROUND) s.over = true;
  return s;
}
