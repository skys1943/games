// 喪鐘王護甲剝落：切甲片的表、軌跡、狀態判斷。規格見 docs/armor.md
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { parseGlb } from '../src/view/actor-rig.js';
import { PLATES, LIFE, armorStep, breakAttribute, cutPlate, cutStage, shownPieces, launch, stepPiece, fadeAt, createBellArmor, bodyPlug } from '../src/view/bell-armor.js';

const model = parseGlb(new Uint8Array(readFileSync(new URL('../assets/bellking.glb', import.meta.url))));
const rng = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

test('表：骨頭都在模型裡，每列都切得到三角形，片數跟表一致', () => {
  for (const p of PLATES) {
    assert.ok(model.names.includes(p.bone), p.bone);
    const c = cutPlate(model, p);
    assert.equal(c.length, p.n, `第 ${p.stage} 批 ${p.bone} 切成 ${c.length} 片`);
    for (const k of c) assert.ok(k.T.length >= 6 && k.R > 0.03, `${p.bone} 有一片只有 ${k.T.length} 個三角形`);
  }
});

test('兩批各 10～16 片；低畫質不超過四成；破口各佔到身體與鐘', () => {
  for (const s of [1, 2]) {
    const n = cutStage(model, s).length;
    assert.ok(n >= 10 && n <= 16, `第 ${s} 批 ${n} 片`);
    const low = shownPieces(n, true);
    assert.ok(low >= 3 && low <= n * 0.4);
    assert.equal(shownPieces(n, false), n);
    assert.ok(PLATES.some((p) => p.stage === s && p.bone === 'bell'));
  }
  const a = breakAttribute(model), inside = [0, 0]; let bell = 0;
  for (let i = 0; i < a.count; i++) { if (a.getX(i) < 0) inside[0]++; if (a.getY(i) < 0) inside[1]++; bell += a.getZ(i); assert.ok(Number.isFinite(a.getX(i) + a.getY(i))); }
  assert.ok(inside[0] > 500 && inside[1] > 500 && bell > 1000);
});

test('軌跡：會落地、躺平、離身 2～5 公尺、不出場，時間到之前停好並淡完', () => {
  const arena = { hw: 15, hh: 11 };
  assert.ok(LIFE <= 3.2 && fadeAt(0) === 0 && fadeAt(2) === 0 && fadeAt(LIFE) > 0.999);
  for (const stage of [1, 2]) cutStage(model, stage).forEach((c, i) => {
    for (let k = 0; k < 6; k++) {
      const rnd = rng(stage * 1000 + i * 10 + k), body = { x: 0, z: -2, a: k }, turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), k);
      const s = launch({ p: c.o.clone().multiplyScalar(2.6).applyQuaternion(turn).add(new THREE.Vector3(0, 0, -2)), q: turn, n: c.n, R: c.R * 2.6, h: c.h * 2.6, body, arena, rnd });
      let top = 0; const y0 = s.p.y;
      for (let t = 0; t < 2.2; t += 1 / 60) { stepPiece(s, 1 / 60); top = Math.max(top, s.p.y); assert.ok(s.p.y > 0 && Number.isFinite(s.q.w)); }
      const d = Math.hypot(s.p.x - body.x, s.p.z - body.z), flat = Math.abs(c.n.clone().applyQuaternion(s.q).y);
      assert.ok(top > y0 + 0.2, '先往上飛'); assert.ok(s.hits >= 1 && s.p.y < 0.6, `落地 ${s.p.y}`);
      assert.ok(flat > 0.99, `躺平 ${flat}`); assert.ok(s.v.length() < 0.05, `停下 ${s.v.length()}`); assert.ok(d >= 1.9 && d <= 5.1, `離身 ${d}`);
    }
  });
  // 站在角落也不飛出場
  for (let k = 0; k < 20; k++) {
    const s = launch({ p: new THREE.Vector3(14.4, 4, 10.4), q: new THREE.Quaternion(), n: new THREE.Vector3(0, 0, 1), R: 0.4, h: 0.1, body: { x: 14, z: 10, a: 0 }, arena, rnd: rng(k) });
    for (let t = 0; t < 2.5; t += 1 / 60) stepPiece(s, 1 / 60);
    assert.ok(Math.abs(s.p.x) < 15 && Math.abs(s.p.z) < 11);
  }
});

test('軌跡只看經過的時間：每格 1/60 或 1/20 落點相同；dt 為 0 完全不動', () => {
  const mk = () => launch({ p: new THREE.Vector3(1, 4, 0), q: new THREE.Quaternion(), n: new THREE.Vector3(0, 0, 1), R: 0.4, h: 0.1, body: { x: 0, z: 0, a: 0 }, rnd: rng(3) });
  const a = mk(), b = mk();
  for (let i = 0; i < 120; i++) stepPiece(a, 1 / 60);
  for (let i = 0; i < 40; i++) stepPiece(b, 1 / 20);
  assert.ok(a.p.distanceTo(b.p) < 1e-6);
  const p = a.p.clone(), c = mk(), q = c.p.clone();
  stepPiece(c, 0); stepPiece(a, 0);
  assert.ok(c.p.equals(q) && a.p.equals(p) && c.t === 0);
});

test('狀態：逐段炸、跳段兩批一起炸、剛建立不炸、重開恢復完整', () => {
  assert.deepEqual(armorStep(0, 1), { stage: 0, burst: [] });
  assert.deepEqual(armorStep(0, 2), { stage: 1, burst: [1] });
  assert.deepEqual(armorStep(1, 2), { stage: 1, burst: [] });
  assert.deepEqual(armorStep(1, 3), { stage: 2, burst: [2] });
  assert.deepEqual(armorStep(0, 3), { stage: 2, burst: [1, 2] });
  assert.deepEqual(armorStep(null, 3), { stage: 2, burst: [] });
  assert.deepEqual(armorStep(2, 1), { stage: 0, burst: [] });
  assert.deepEqual(armorStep(null, undefined), { stage: 0, burst: [] });
});

test('整組：炸開才顯示、暫停不動、3.2 秒內收掉；屍體保持破的，回收再用恢復完整', () => {
  const root = new THREE.Group(), all = (fn) => sys.sets.map(fn), got = [];
  const sys = createBellArmor(root, model, (plug) => Object.assign(new THREE.Material(), { userData: { u: plug.u } }));
  const plug = bodyPlug(), bones = model.names.map((_, i) => { const b = new THREE.Bone(); b.position.copy(model.pos[i]); return b; }), body = new THREE.Group(); body.add(...bones); body.scale.setScalar(2.6);
  const A = { root: body, bones, yaw: 0, plug: plug.u }, B = plug.u.uBroke.value, set = (low) => sys.begin({ low, flash: 1, ground: () => 0, arena: { hw: 15, hh: 11 } });
  sys.sparks({ emit: (...a) => { assert.ok(a.every(Number.isFinite)); got.push(a); } });
  set(false); sys.fresh(A); sys.foe(A, { phase: 1 }, 1 / 60);
  assert.deepEqual(all((s) => s.mesh.visible), [false, false]); assert.deepEqual(B.toArray(), [0, 0]);
  sys.foe(A, { phase: 2 }, 1 / 60);
  assert.deepEqual(all((s) => s.mesh.visible), [true, false]); assert.deepEqual(B.toArray(), [1, 0]); assert.ok(got.length > 20);
  const before = sys.sets[0].live.map((p) => p.p.toArray()); sys.update(0); assert.deepEqual(sys.sets[0].live.map((p) => p.p.toArray()), before, '暫停時不動');
  let t = 0; while (sys.sets[0].mesh.visible) { sys.update(1 / 60); t += 1 / 60; assert.ok(t <= 3.2); }
  sys.corpse(A, 1 / 60); assert.deepEqual(B.toArray(), [1, 0], '屍體沿用破的樣子');
  sys.fresh(A); assert.deepEqual(B.toArray(), [0, 0]); assert.equal(plug.u.uHeat.value, 0);
  sys.foe(A, { phase: 3 }, 1 / 60); assert.deepEqual(all((s) => s.mesh.visible), [false, false], '剛建立就是破的，不炸'); assert.deepEqual(B.toArray(), [1, 1]);
  set(true); sys.foe(A, { phase: 1 }, 1 / 60); assert.deepEqual(B.toArray(), [0, 0]);
  sys.foe(A, { phase: 3 }, 1 / 60); assert.deepEqual(all((s) => s.mesh.visible), [true, true]); assert.ok(sys.sets.every((s) => s.live.length <= s.list.length * 0.4));
  sys.clear(); assert.deepEqual(all((s) => s.mesh.visible), [false, false]);
});

test('聲音：只有喪鐘王換階段多一聲甲裂，第二次更重；另外兩位王不變', async () => {
  const { createSfx } = await import('../src/audio/sfx.js');
  const heard = (kind, n) => {
    const got = [], mix = new Proxy({ ctx: { currentTime: 0 }, play: (name, _, o) => got.push([name, o.gain]), spot: () => ({}) }, { get: (t, k) => t[k] ?? (() => {}) }), s = createSfx(mix);
    if (kind) s.event({ type: 'hit', id: 1, kind, dmg: 9, source: 'bolt' });
    s.event({ type: 'bossPhase', n }); return got;
  };
  const sum = (L) => L.filter(([n]) => n === 'platecrack').reduce((a, [, g]) => a + g, 0);
  assert.ok(sum(heard('bellking', 2)) > 0 && sum(heard('bellking', 3)) > sum(heard('bellking', 2)));
  for (const k of ['scribe', 'nameless']) for (const n of [2, 3]) assert.deepEqual(heard(k, n), heard('', n));
  assert.equal(sum(heard('scribe', 3)), 0);
});
