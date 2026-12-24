import test from 'node:test';
import assert from 'node:assert/strict';
import { createSim, step, getStage, SHIELD_R, TWIN_WINDOW, F } from '../src/sim.js';
import { makeBot, rng } from './bot.mjs';

const run = (recs, inputFn, opt) => { const s = createSim(recs, opt); while (!s.over) step(s, inputFn ? inputFn(s) : {}); return s; };
const ATTACKS = getStage(0).attacks;
const idle = () => ({});
const toBoss = s => ({ mz: s.player.z > 8 ? -1 : 0, aim: -Math.PI / 2 });

test('站在王面前不動會在第一招被打死，錄影停在死亡那一刻', () => {
  const s = run([], toBoss);
  assert.equal(s.player.rec.end, 'died');
  assert.equal(s.player.rec.n, ATTACKS[0].tick + 1);
});

test('沒人救時，分身會死在同一刻', () => {
  const a = run([], toBoss).player.rec;
  const s = createSim([a]);
  let deadAt = -1;
  while (!s.over) { step(s, idle(s)); if (deadAt < 0 && !s.ghosts[0].alive) deadAt = s.tick - 1; }
  assert.equal(deadAt, a.n - 1);
  assert.equal(s.ghosts[0].gold, false);
});

test('用護盾救下分身會覺醒；救人者自己變成分身後，下一輪仍會救到', () => {
  const a = run([], toBoss).player.rec;
  const save = s => {
    const g = s.ghosts[0], p = s.player, near = Math.hypot(g.x - p.x, g.z - p.z) < SHIELD_R - 1;
    return { mx: near ? 0 : g.x - p.x, mz: near ? 0 : g.z - p.z, shield: s.tick > ATTACKS[0].tick - 20 };
  };
  const s2 = run([a], save);
  assert.equal(s2.ghosts[0].gold, true);
  const b = s2.player.rec;
  const s3 = run([a, b], idle);
  assert.equal(s3.ghosts[0].gold, true);
  assert.ok(s3.ghosts[0].dmg > 100);
});

test('同一批錄影重播兩次，結果完全相同', () => {
  const r = rng(7), recs = [];
  for (let i = 0; i < 12; i++) recs.push(run(recs, makeBot(r, 0.8), { hp: 1e9 }).player.rec);
  const sig = s => JSON.stringify([s.hp, s.ghosts.map(g => [g.x, g.z, g.alive, g.gold, g.dmg])]);
  assert.equal(sig(run(recs, null, { live: false, hp: 1e9 })), sig(run(recs, null, { live: false, hp: 1e9 })));
});

test('過去的自己不會比原本更早死', () => {
  // 兩種王、途中不斷買升級，都必須成立
  for (const stage of [0, 1]) for (const [r, recs] of [[rng(99), []], [rng(3), []]]) for (let i = 0; i < 25; i++) {
    const up = { shield: Math.min(4, i >> 2), van: i >> 3, blade: i >> 3, boom: i >> 2, dmg: i };
    const s = createSim(recs, { hp: 1e9, stage: getStage(stage), up }), bot = makeBot(r, 0.75);
    while (!s.over) {
      step(s, bot(s));
      for (const e of s.events) if (e.type === 'death' && e.who !== s.player) assert.equal(s.tick, e.who.rec.n, `第 ${e.who.rec.round} 輪`);
    }
    recs.push(s.player.rec);
  }
});

test('打贏的那一輪重播時，會在同一刻再次打贏', () => {
  const r = rng(5), recs = []; let s;
  do { s = run(recs, makeBot(r, 0.85)); recs.push(s.player.rec); } while (!s.won && recs.length < 100);
  assert.ok(s.won);
  const again = run(recs, null, { live: false });
  assert.ok(again.won);
  assert.equal(again.tick, s.tick);
});

test('閃避期間無敵', () => {
  const s = createSim([]);
  step(s, { dodge: true, mx: 1 });
  assert.ok(s.player.flags & F.IFRAME);
});

test('雙子王：只打倒一隻會復活，時限內兩隻都倒才算贏', () => {
  const stage = getStage(1);
  const s = createSim([], { stage });
  s.bosses[0].hp = 0; s.bosses[0].downAt = 0;
  for (let i = 0; i <= TWIN_WINDOW; i++) step(s);
  assert.equal(s.won, false);
  assert.equal(s.bosses[0].downAt, -1);
  assert.ok(s.bosses[0].hp > 0);
  for (const b of s.bosses) { b.hp = 0; b.downAt = s.tick; }
  step(s);
  assert.equal(s.won, true);
});

test('升級對過去的分身也生效', () => {
  const rec = run([], toBoss).player.rec;
  const atk = run([], s => ({ mz: s.player.z > 5 ? -1 : 0, aim: -Math.PI / 2, attack: true })).player.rec;
  const d = up => run([atk], idle, { up }).ghosts[0].dmg;
  assert.ok(d({}) > 0);
  assert.ok(Math.abs(d({ dmg: 1 }) / d({}) - 1.35) < 1e-9);
  assert.ok(Math.abs(d({ echo: 1 }) / d({}) - 2) < 1e-9);
  assert.ok(run([rec], idle, { up: { boom: 1 } }).dealt > 0, '沒攻擊也能靠自爆造成傷害');
});

test('先鋒開場就是覺醒狀態，而且會自己去打王', () => {
  const s = run([], idle, { up: { van: 2 } });
  assert.equal(s.ghosts.length, 2);
  assert.ok(s.ghosts.every(g => g.gold && g.dmg > 0));
});
