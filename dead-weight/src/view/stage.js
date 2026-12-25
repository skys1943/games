// 場景的動態部分：可破壞物、門、井與火溝、掉落裝備、吊屍搖晃、鳥、旗、碎片、墜落。
import * as THREE from 'three';
import { SAFE } from './safe.js';
import { mulTR } from './figures.js';
import { DIMS } from './bodies.js';
import { poseLimp } from './anim.js';
import { POSE_LEN } from './figures.js';
import { CELL } from './particles.js';
import { G } from './overlay.js';
import { clamp, smooth, SUN } from './palette.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const DEBRIS = 48;
const FALLS = 8;
const TIER = {
  old: { c: [0.72, 0.74, 0.78], beam: 0.16, h: 2.2, ring: 0.35 },
  bloody: { c: [0.62, 0.02, 0.018], beam: 0.7, h: 3.4, ring: 0.7 },
  relic: { c: [1.9, 0.78, 0.05], beam: 1.25, h: 9, ring: 1 },
};
const GEAR_MODEL = { chain: 'gearChain', hook: 'gearHook', shackle: 'gearShackle' };
const WARM = [1.6, 0.34, 0.04];

const broken = (p) => p.state === 'broken' || p.state === 'cut' || (p.hp !== undefined && p.hp <= 0);

function makePit() {
  const u = { c: { value: new THREE.Vector3() }, sun: { value: SUN } };
  const m = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: u, depthWrite: false,
    vertexShader: 'varying vec3 w; void main(){ vec4 q = modelMatrix * vec4(position, 1.0); w = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }',
    // 視線與井壁求交，畫出真的深度
    fragmentShader: SAFE + `varying vec3 w; uniform vec3 c; uniform vec3 sun;
float h(vec2 p){ return fract(sin(dot(p, vec2(12.98, 78.23))) * 43758.5); }
void main(){ vec3 d = nrm(w - cameraPosition); vec2 p = w.xz - c.xy; float R = c.z;
 float a = dot(d.xz, d.xz), b = dot(p, d.xz); float t = (-b + ssqrt(b*b - a*(dot(p,p) - R*R))) / max(a, 1e-5);
 float y = -d.y * t; vec2 q = p + d.xz * t; float an = ang(q);
 float row = floor(y / 0.42); float col = an / 6.2832 * 26.0 + mod(row, 2.0) * 0.5; vec2 f = vec2(fract(col), fract(y / 0.42));
 float joint = smoothstep(0.0, 0.08, f.x) * fall(0.92, 1.0, f.x) * smoothstep(0.0, 0.12, f.y);
 float lit = max(0.0, dot(-nrm2(q), nrm2(sun.xz))) ; float edge = fall(lit * 2.4 - 0.5, lit * 2.4 + 0.1, y);
 vec3 s = vec3(0.30, 0.292, 0.28) * (0.65 + 0.5 * h(vec2(row, floor(col)))) * (0.25 + 0.75 * joint);
 vec3 col3 = s * (0.16 + 1.5 * lit * edge) * exp(-y * 0.52); gl_FragColor = vec4(okc(col3), 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  }));
  m.renderOrder = -3;
  m.visible = false;
  return { mesh: m, u };
}

export class Stage {
  constructor(scene, { actors, parts, gfx, beams, fx, ground }) {
    Object.assign(this, { actors, parts, gfx, beams, fx, ground });
    this.pits = [makePit(), makePit()];
    for (const p of this.pits) scene.add(p.mesh);
    this.debris = [];
    for (let i = 0; i < DEBRIS; i++) this.debris.push({ on: false, model: 'bar', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0, wx: 0, wy: 0, wz: 0, s: 1, t: 0, dur: 99, rest: 0.05 });
    this.nd = 0;
    this.falls = [];
    for (let i = 0; i < FALLS; i++) this.falls.push({ on: false, kind: 'bone', x: 0, y: 0, z: 0, vx: 0, vz: 0, vy: 0, t: 0, a: 0, cur: new Float32Array(POSE_LEN) });
    this.nf = 0;
    this.st = []; // 每件道具的動畫狀態
    this.doors = new Map();
    this.dropT = new Map();
    this.scene = null;
    this.A = new Float32Array(12);
    this.B = new Float32Array(12);
    this.C = new Float32Array(12);
    this.pose = new Float32Array(POSE_LEN);
  }

  reset(arena, scene) {
    this.scene = scene;
    this.doors.clear();
    this.dropT.clear();
    for (const d of this.debris) d.on = false;
    for (const f of this.falls) f.on = false;
    this.st = (arena.props || []).map((p, i) => ({ hp: p.hp, broken: broken(p), hit: 0, sx: 0, sz: 0, vx: 0, vz: 0, alpha: 1, ph: i * 1.7, lit: true }));
    const pits = (arena.hazards || []).filter((h) => h.kind === 'pit');
    this.pits.forEach((p, i) => {
      const h = pits[i];
      p.mesh.visible = !!h;
      if (!h) return;
      p.mesh.position.set(h.x, 0.0, h.z);
      p.mesh.scale.setScalar(h.r);
      p.u.c.value.set(h.x, h.z, h.r);
    });
  }

  hide() {
    for (const p of this.pits) p.mesh.visible = false;
  }

  throwBit(model, x, y, z, a, sp, up, s = 1, dur = 99) {
    const d = this.debris[this.nd];
    this.nd = (this.nd + 1) % DEBRIS;
    const v = sp * rnd(0.5, 1.2);
    Object.assign(d, { on: true, model, x, y, z, vx: Math.sin(a) * v, vz: Math.cos(a) * v, vy: up * rnd(0.6, 1.2), rx: rnd(0, 6), ry: rnd(0, 6), rz: rnd(0, 6), wx: rnd(-9, 9), wy: rnd(-6, 6), wz: rnd(-9, 9), s, t: 0, dur, rest: 0.06 });
    return d;
  }

  mat(out, x, y, z, s) {
    out.fill(0);
    out[0] = out[5] = out[10] = s;
    out[3] = x;
    out[7] = y;
    out[11] = z;
    return out;
  }

  event(e, g) {
    const fx = this.fx, x = e.x, z = e.z;
    if (e.type === 'fall') {
      const f = this.falls[this.nf];
      this.nf = (this.nf + 1) % FALLS;
      const pit = (g.arena.hazards || []).find((h) => h.kind === 'pit') || { x, z };
      const p = g.player;
      const isMe = e.who === 'player' || e.who === undefined;
      const kind = isMe ? 'player' : e.kind || (DIMS[e.who] ? e.who : 'bone');
      Object.assign(f, { on: true, kind, x: x ?? p.x, z: z ?? p.z, y: 0.7, vx: ((pit.x - (x ?? p.x)) || 0) * 1.1, vz: ((pit.z - (z ?? p.z)) || 0) * 1.1, vy: 2.4, t: 0, a: Math.random() * 6 });
      fx.dust(f.x, f.z, 6, 2, 0.6, 0.4);
      fx.shake(isMe ? 0.4 : 0.15);
    } else if (e.type === 'ignite') {
      fx.sparks(x, 1.1, z, 0, 3.1, 26, 8);
      fx.ring(x, z, 1.8, 0.3, [2.2, 0.4, 0.03], 1);
    } else if (e.type === 'drop') {
      const t = TIER[e.tier] || TIER.old;
      fx.ring(x, z, e.tier === 'relic' ? 4.5 : 1.8, 0.6, t.c, 0.9);
      if (e.tier === 'relic') {
        fx.punch = Math.max(fx.punch, 0.8);
        fx.shake(0.25);
        for (let i = 0; i < 34; i++) this.parts.emit(x, 0.4, z, rnd(-4, 4), rnd(3, 10), rnd(-4, 4), rnd(0.5, 1.2), rnd(0.1, 0.22), 0.04, CELL.SPARK, 3, 1.9, 0.5, 1, 0.55, 9, 1, 0, 0.4);
      }
    } else if (e.type === 'equip') {
      const p = g.player, t = TIER[e.gear?.tier] || TIER.old;
      fx.ring(p.x, p.z, 2.4, 0.4, t.c, 1);
      fx.sparks(p.x, 1.2, p.z, 0, 3.1, 14, 5);
    }
  }

  // 同一件道具的耐久變少就晃，壞掉就噴碎片。不依賴事件，漏事件也不會壞
  watch(p, s) {
    if (p.hp !== undefined && s.hp !== undefined && p.hp < s.hp) {
      s.hit = 1;
      this.fx.sparks(p.x, 1.2, p.z, 0, 3.1, 16, 7);
      this.fx.shake(0.12);
    }
    s.hp = p.hp;
    if (!s.broken && broken(p)) {
      s.broken = true;
      const fx = this.fx;
      if (p.kind === 'cage') {
        for (let i = 0; i < 9; i++) this.throwBit('bar', p.x + rnd(-0.6, 0.6), rnd(0.6, 2), p.z + rnd(-0.6, 0.6), rnd(0, 6.28), 6, 5, 1);
        fx.sparks(p.x, 1.3, p.z, 0, 3.1, 34, 9);
        fx.dust(p.x, p.z, 10, 3.5, 0.9, 0.4);
        fx.ring(p.x, p.z, 2.6, 0.35, [0.04, 0.04, 0.045], 1);
        fx.shake(0.35);
        fx.punch = Math.max(fx.punch, 0.35);
      } else if (p.kind === 'gibbet') {
        fx.dust(p.x, p.z, 6, 2.4, 0.7, 0.42);
        fx.shards(p.x, 2.6, p.z, 0, 3.1, 6, 3);
        fx.shake(0.12);
      } else {
        for (let i = 0; i < 5; i++) this.throwBit('plank', p.x, 0.6, p.z, rnd(0, 6.28), 5, 4, 0.7);
        fx.dust(p.x, p.z, 8, 3, 0.8, 0.4);
      }
    }
  }

  hang(kind, x, yTop, z, sx, sz, a, rope, seed, fx, S = 1) {
    const D = DIMS[kind] || DIMS.bone;
    const F = this.actors.fig;
    this.mat(this.B, x, yTop, z, 1);
    mulTR(this.A, 0, this.B, 0, 0, 0, 0, sx, 0, sz);
    if (rope) F.object('noose', this.A, fx);
    const s = D.scale * S;
    mulTR(this.B, 0, this.A, 0, 0, -(rope ? 1.42 : 0.1) - (D.torso + 0.2) * s, 0, 0, a, 0);
    for (let r = 0; r < 12; r += 4) for (let c = 0; c < 3; c++) this.B[r + c] *= s;
    poseLimp(this.pose, seed, false, 0, 0, 0, 0);
    // 吊著：手腳垂直往下，頭歪一邊
    this.pose[6] = 0.6;
    this.pose[8] = seed % 2 ? 0.5 : -0.5;
    for (const b of [3, 5]) { this.pose[b * 3] = 0.05; this.pose[b * 3 + 2] = b === 3 ? 0.1 : -0.1; }
    const o = F.human(DIMS[kind] ? kind : 'bone', this.B, this.pose, fx);
    if (o >= 0) F.hideBone(o, 13);
    if (o >= 0 && kind !== 'shield') F.hideBone(o, 14);
  }

  drawProps(g, dt, t) {
    const F = this.actors.fig, A = this.actors;
    const props = g.arena.props || [];
    const sp = g.chain.speed || 0, tail = g.chain.nodes[g.chain.nodes.length - 1];
    for (let i = 0; i < props.length; i++) {
      const p = props[i], s = this.st[i];
      if (!s || (p.kind !== 'cage' && p.kind !== 'gibbet' && p.kind !== 'brazier')) continue;
      this.watch(p, s);
      s.hit = Math.max(0, s.hit - dt * 2.4);
      // 擋到人就淡出
      const h = p.kind === 'gibbet' ? 4.2 : 2.4, w = p.kind === 'gibbet' ? 0.6 : 1.3;
      const hid = (o) => o.z < p.z - 0.1 && o.z > p.z - h * 0.95 && Math.abs(o.x - p.x) < w;
      let on = !s.broken && hid(g.player);
      for (let j = 0; j < g.enemies.length && !on && !s.broken; j++) on = hid(g.enemies[j]);
      s.alpha += ((on ? 0.3 : 1) - s.alpha) * (1 - Math.exp(-9 * dt));
      if (!on && s.alpha > 0.98) s.alpha = 1;
      A.setFx(s.hit > 0.8 ? 0.5 : 0, 0, 1, s.alpha, null, 1);
      if (p.kind === 'cage') A.fx.ash = 0.72; // 籠子退成灰，跟牆一起當背景
      if (p.kind === 'gibbet') {
        A.stand(p.x, 0, p.z, 0, 1);
        F.object('gibbetPost', A.M, A.fx);
        // 風吹＋鏈子掃過去的推力
        const dx = p.x - tail.x, dz = p.z - tail.z, d = Math.hypot(dx, dz);
        if (d < 2.4 && sp > 6) { s.vx += (tail.vx || 0) * dt * 0.4; s.vz += (tail.vz || 0) * dt * 0.4; }
        s.vx += (-s.sx * 9 - s.vx * 0.8) * dt;
        s.vz += (-s.sz * 9 - s.vz * 0.8) * dt;
        s.sx = clamp(s.sx + s.vx * dt, -0.7, 0.7);
        s.sz = clamp(s.sz + s.vz * dt, -0.7, 0.7);
        const wx = Math.sin(t * 1.1 + s.ph) * 0.05 - s.sz, wz = Math.sin(t * 0.8 + s.ph * 2) * 0.06 + s.sx;
        if (s.broken) {
          this.mat(this.B, p.x, 4.1, p.z + 0.35, 1);
          mulTR(this.A, 0, this.B, 0, 0, 0, 0, wx * 2, 0, wz * 2);
          F.object('nooseCut', this.A, A.fx);
        } else {
          A.setRim([0.6, 0.55, 0.45], 0.7);
          this.hang(p.body || 'bone', p.x, 4.1, p.z + 0.35, wx, wz, (p.a || 0) + Math.sin(t * 0.3 + s.ph) * 0.5, true, i * 7 + 3, A.fx);
        }
      } else if (p.kind === 'cage') {
        const sh = s.hit * Math.sin(t * 46) * 0.09;
        A.stand(p.x + sh, 0, p.z, p.a || 0, (p.r || 0.95) / 0.95);
        F.object(s.broken ? 'cageBroken' : 'cageWhole', A.M, A.fx);
        if (!s.broken) {
          // 活的會撞欄杆
          const live = p.live ? Math.sin(t * 7 + i) * 0.16 * (Math.sin(t * 1.3 + i) > 0 ? 1 : 0.2) : Math.sin(t * 0.9 + i) * 0.03;
          A.setFx(0, 0, p.live ? 1 : 0.2, s.alpha, null, 1);
          if (p.live) A.setRim([0.3, 0.52, 0.85], 1);
          else A.fx.ash = 0.8;
          this.hang(p.body || 'bone', p.x, 2.3, p.z, live, live * 0.6, (p.a || 0) + 0.4, false, i * 5 + 1, A.fx, 0.86);
        }
      } else {
        const tip = s.hit * 0.25;
        A.setFx(0, 0, 0.9 + Math.sin(t * 9 + i) * 0.15, s.alpha, null, 1);
        A.stand(p.x, 0, p.z, i, (p.r || 0.7) / 0.7, tip);
        F.object('brazier', A.M, A.fx);
        this.flame(p.x, 1.35, p.z, 0.85, dt);
        this.gfx.add(G.GLOW, p.x, p.z, 0, 9, 9, 0, 0, WARM[0], WARM[1], WARM[2], 0.34 + Math.sin(t * 11 + i * 3) * 0.04);
        if (tail && sp > 8 && Math.hypot(tail.x - p.x, tail.z - p.z) < (p.heat || 1.7) && Math.random() < dt * 40) this.fx.sparks(p.x, 1.3, p.z, Math.atan2(tail.vx || 0, tail.vz || 1), 0.8, 4, 9);
      }
    }
  }

  flame(x, y, z, s, dt) {
    if (Math.random() < dt * 26 * this.fx.budget) this.parts.emit(x + rnd(-0.35, 0.35) * s, y, z + rnd(-0.3, 0.3) * s, rnd(-0.2, 0.2), rnd(1.4, 2.8) * s, 0, rnd(0.35, 0.7), rnd(0.8, 1.3) * s, 0.2, CELL.FLAME, 2.2, rnd(0.26, 0.5), 0.02, 0.95, 0.35, -0.5, 0.6);
    if (Math.random() < dt * 3) this.parts.emit(x, y + 0.5, z, rnd(-0.5, 0.5), rnd(1.5, 3), rnd(-0.4, 0.2), rnd(1, 2), 0.06, 0.03, CELL.GLOW, 3, 0.7, 0.08, 1, 0.5, -0.4, 0.5);
  }

  drawHazards(g, dt, t) {
    for (const h of g.arena.hazards || []) {
      if (h.kind === 'firepit') {
        this.gfx.add(G.LAVA, h.x, h.z, 0, h.r * 2, h.r * 2, 0, h.x, 1, 1, 1, 1);
        this.gfx.add(G.GLOW, h.x, h.z, 0, h.r * 5, h.r * 5, 0, 0, WARM[0], WARM[1], WARM[2], 0.4);
        this.flame(h.x + rnd(-0.6, 0.6) * h.r, 0.1, h.z + rnd(-0.6, 0.6) * h.r, 0.9, dt);
      } else if (h.kind === 'firetrench') {
        const a = h.a || 0, sx = Math.sin(a), cz = Math.cos(a);
        this.gfx.add(G.LAVA, h.x, h.z, a, h.w, h.len, 1, h.x, 1, 1, 1, 1);
        const n = Math.max(2, Math.round(h.len / 2.4));
        for (let i = 0; i < n; i++) {
          const u = ((i + 0.5) / n - 0.5) * h.len;
          this.gfx.add(G.GLOW, h.x + sx * u, h.z + cz * u, 0, 6.5, 6.5, 0, 0, WARM[0], WARM[1], WARM[2], 0.3 + Math.sin(t * 5 + i * 2.1) * 0.05);
        }
        for (let i = 0; i < 2; i++) {
          const u = rnd(-0.48, 0.48) * h.len, v = rnd(-0.35, 0.35) * h.w;
          this.flame(h.x + sx * u + cz * v, 0.1, h.z + cz * u - sx * v, rnd(0.6, 1.1), dt);
        }
      }
    }
  }

  drawDoors(g, dt, t) {
    const F = this.actors.fig, A = this.actors;
    for (const d of g.stage?.doors || []) {
      let s = this.doors.get(d.id);
      if (!s) {
        s = { hp: d.hp, open: d.open, hit: 0, bend: 0, t: d.open ? 9 : 0, ready: 0 };
        this.doors.set(d.id, s);
      }
      if (d.hp < s.hp) {
        s.hit = 1;
        this.fx.sparks(d.x, 1.7, d.z + 0.3, 0, 1.4, 34, 9);
        this.fx.dust(d.x, d.z + 0.5, 10, 4, 1, 0.4);
        this.fx.shake(0.4);
        this.fx.punch = Math.max(this.fx.punch, 0.4);
        this.ground.crack(d.x, d.z + 1.2, 3.4, 0.9);
      }
      s.hp = d.hp;
      if (d.open && !s.open) {
        s.open = true;
        s.t = 0;
        const b = this.throwBit('door', d.x, 0.4, d.z - 0.3, Math.PI + rnd(-0.2, 0.2), 19, 8, 1, 2.2);
        Object.assign(b, { rx: 0, ry: 0, rz: 0, wx: -6, wy: rnd(-1.5, 1.5), wz: rnd(-3, 3), rest: 0.2 });
        for (let i = 0; i < 6; i++) this.throwBit('bar', d.x + rnd(-2, 2), rnd(0.5, 4), d.z, Math.PI + rnd(-1.2, 1.2), 11, 6);
        this.fx.shake(0.9);
        this.fx.punch = 1;
        this.fx.dust(d.x, d.z, 26, 8, 1.6, 0.42, 2.4);
        this.fx.ring(d.x, d.z + 1, 6, 0.5, [0.05, 0.05, 0.05], 1);
        this.fx.shards(d.x, 2, d.z, 0, 1.4, 24, 10);
      }
      s.t += dt;
      s.hit = Math.max(0, s.hit - dt * 3.2);
      const max = d.hpMax || 3;
      const dmg = clamp(1 - d.hp / max, 0, 1);
      s.bend += (dmg - s.bend) * (1 - Math.exp(-22 * dt));
      const live = g.phase === 'exit' || (g.stage.cleared && !d.open);
      s.ready += ((live ? 1 : 0) - s.ready) * (1 - Math.exp(-3 * dt));
      if (!s.open) {
        // 歪斜＋中央凹進去；清完場後門縫透光，告訴你往這裡撞
        const j = s.hit * Math.sin(t * 60) * 0.05;
        A.setFx(s.hit > 0.75 ? 0.5 : 0, 0, 1, 1, null, 1.15);
        A.setRim([0.95, 0.9, 0.8], 0.4 + s.ready * 0.7);
        this.mat(this.C, d.x + j, 0, d.z - 0.1 - s.hit * 0.15, 1);
        mulTR(this.A, 0, this.C, 0, 0, 0, 0, -s.bend * 0.13 - s.hit * 0.05, s.bend * 0.05, s.bend * 0.085);
        mulTR(this.B, 0, this.A, 0, 0, 0, -s.bend * 0.95 - s.hit * 0.35, 0, 0, 0);
        F.object('door', this.A, A.fx, this.B);
        if (s.ready > 0.03) {
          const k = s.ready * (0.7 + 0.3 * Math.sin(t * 3)) + s.bend * 0.6;
          this.beams.add(d.x - 2.1, 0, d.z + 0.3, 0.5, 4.6, 2, 1.95, 1.8, 0.75 * k, 1);
          this.beams.add(d.x + 2.1, 0, d.z + 0.3, 0.5, 4.6, 2, 1.95, 1.8, 0.75 * k, 1);
          this.gfx.add(G.WEDGE, d.x, d.z + 2.6, 0, 4.6, 5, 0, 0, 1.5, 1.45, 1.3, 0.34 * k);
        }
      } else {
        const k = smooth(0, 0.25, s.t), burst = 1 + 1.6 * Math.exp(-s.t * 3);
        this.beams.add(d.x, 0, d.z - 0.9, 5.4, 5.2, 2.6, 2.5, 2.3, k, 1);
        this.gfx.add(G.WEDGE, d.x, d.z + 4.6, 0, 7 * burst, 10, 0, 0, 2, 1.95, 1.8, 0.8 * k * burst);
        if (Math.random() < dt * 14) this.parts.emit(d.x + rnd(-2, 2), rnd(0.2, 3.5), d.z + 0.2, rnd(-0.3, 0.3), rnd(-0.1, 0.4), rnd(1.5, 3.5), rnd(0.8, 1.6), 0.5, 1.6, CELL.PUFF, 1.1, 1.08, 1.0, 0.3, 0.3, 0, 0.8);
      }
    }
  }

  drawDrops(g, dt, t) {
    const F = this.actors.fig, A = this.actors;
    for (const d of g.drops || []) {
      const gear = d.gear || {};
      const T = TIER[gear.tier] || TIER.old;
      let age = this.dropT.get(d.id) ?? 0;
      age += dt;
      this.dropT.set(d.id, age);
      const near = g.near && (g.near === d || g.near.id === d.id);
      const pop = age < 0.45 ? 1 + Math.sin((age / 0.45) * Math.PI) * 0.35 : 1;
      const y = age < 0.3 ? (1 - age / 0.3) * 4 : 0;
      const s = 1.05 * pop * (near ? 1.14 : 1);
      A.setFx(0, 0, 1, 1, null, 1);
      A.setRim(T.c, near ? 1.4 : 0.6);
      A.stand(d.x - 0.34 * s, y, d.z, 0, s);
      F.object('crook', A.M, A.fx);
      A.setFx(near ? 0.12 + Math.sin(t * 8) * 0.08 : 0, 0, 1, 1, null, gear.tier === 'old' ? 0.8 : 0.4);
      A.setRim(T.c, near ? 0.9 : 0.4);
      const em = gear.tier === 'old' ? 0.2 : gear.tier === 'relic' ? 9 : 13;
      A.fx.r = T.c[0] * em; A.fx.g = T.c[1] * em; A.fx.b = T.c[2] * em;
      this.mat(this.B, d.x, y + 1.62 * s, d.z, s * 1.6);
      mulTR(this.A, 0, this.B, 0, 0, 0, 0, Math.sin(t * 1.6 + d.id) * 0.1, t * (near ? 1.8 : 0.7) + d.id, 0);
      F.object(GEAR_MODEL[gear.slot] || 'gearHook', this.A, A.fx);
      if (gear.tier === 'relic') this.gfx.add(G.GLOW, d.x, d.z, 0, 8, 8, 0, 0, 0.03, 0.02, 0.01, 0.8); // 壓暗周圍，金光才跳得出來
      const pul = 0.85 + Math.sin(t * 2.4 + d.id) * 0.15;
      this.beams.add(d.x, 0, d.z - 0.05, gear.tier === 'relic' ? 2.1 : 1.0, T.h, T.c[0], T.c[1], T.c[2], T.beam * pul * (near ? 1.3 : 1), 0);
      this.gfx.add(G.AURA, d.x, d.z, 0, 3.2, 3.2, 0, 0, T.c[0], T.c[1], T.c[2], T.ring * 0.8);
      this.gfx.add(G.MARK, d.x, d.z, 0, near ? 2.6 : 1.9, near ? 2.6 : 1.9, 0, 0, T.c[0], T.c[1], T.c[2], near ? 1 : 0.5 * T.ring + 0.15);
      if (gear.tier === 'relic' && Math.random() < dt * 16) this.parts.emit(d.x + rnd(-0.6, 0.6), 0.1, d.z + rnd(-0.4, 0.4), 0, rnd(1, 2.6), 0, rnd(0.9, 1.6), 0.1, 0.03, CELL.GLOW, 3, 1.9, 0.5, 1, 0.55, 0, 0.2);
    }
  }

  drawAmbient(g, dt, t) {
    const S = this.scene;
    if (!S) return;
    const F = this.actors.fig, A = this.actors;
    A.setFx(0, 0, 1, 1, null, 1);
    S.hang.forEach(([x, y, z, s], i) => {
      this.mat(this.B, x, y, z, s);
      mulTR(this.A, 0, this.B, 0, 0, 0, 0, Math.sin(t * 0.9 + i * 1.3) * 0.07, i * 2.1 + Math.sin(t * 0.4 + i) * 0.4, Math.sin(t * 0.7 + i * 2.2) * 0.09);
      F.object('hangOut', this.A, A.fx);
    });
    S.cages.forEach(([x, y, z, len], i) => {
      const sw = Math.sin(t * 0.8 + i * 1.9) * 0.05;
      this.mat(this.B, x, y, z, 1);
      mulTR(this.A, 0, this.B, 0, 0, 0, 0, 0, 0, sw);
      for (let k = 0; k < 3; k++) {
        mulTR(this.C, 0, this.A, 0, 0, -k * 0.2 - 0.1, 0, 0, 0, 0);
      }
      mulTR(this.B, 0, this.A, 0, 0, -len - 1.6, 0, 0, i * 0.7 + sw * 4, 0);
      for (let r = 0; r < 12; r += 4) for (let c = 0; c < 3; c++) this.B[r + c] *= 0.8;
      F.object('cageWhole', this.B, A.fx);
      mulTR(this.B, 0, this.A, 0, 0, 0, 0, 0, 0, 0);
      F.object('noose', this.B, A.fx);
    });
    S.banners.forEach(([x, y, z], i) => {
      this.mat(this.A, x, y, z, 1);
      this.mat(this.B, x + Math.sin(t * 1.4 + i) * 0.3 + 0.25, y + 0.05, z + 0.35 + Math.sin(t * 2.1 + i * 2) * 0.35, 1);
      F.object('banner', this.A, A.fx, this.B);
    });
    S.fires.forEach(([x, y, z, s], i) => {
      this.flame(x, y, z, s * 1.7, dt);
      this.gfx.add(G.GLOW, x, z + 0.8, 0, 11 * s, 11 * s, 0, 0, WARM[0], WARM[1], WARM[2], 0.42 + Math.sin(t * 8 + i * 4) * 0.05);
    });
    if (S.perch.length) {
      const n = S.perch.length;
      for (let i = 0; i < 13; i++) {
        const fly = i >= 8;
        let x, y, z, a, flap;
        if (fly) {
          const w = t * (0.5 + i * 0.02) + i * 1.3, R = 6 + (i % 3) * 2.2;
          x = Math.sin(w) * R; z = -3 + Math.cos(w) * R * 0.7; y = 5.5 + Math.sin(t * 0.7 + i) * 0.7; a = w + Math.PI / 2; flap = Math.sin(t * 11 + i * 2) * 0.26;
        } else {
          const p = S.perch[(i * 3) % n];
          [x, y, z] = p; y += 0.12; a = i * 1.9 + (Math.sin(t * 0.5 + i * 3) > 0.6 ? 0.7 : 0); flap = -0.16;
        }
        this.mat(this.B, x, y, z, 1.35);
        mulTR(this.A, 0, this.B, 0, 0, 0, 0, 0, a, 0);
        for (let r = 0; r < 12; r += 4) for (let c = 0; c < 3; c++) this.C[r + c] = this.A[r + c] * (fly ? 1 : c === 0 ? 0.35 : 1);
        this.C[3] = this.A[3]; this.C[7] = this.A[7] + flap; this.C[11] = this.A[11];
        F.object('bird', this.A, A.fx, this.C);
      }
    }
  }

  drawLoose(g, dt, t) {
    const F = this.actors.fig, A = this.actors;
    for (const d of this.debris) {
      if (!d.on) continue;
      d.t += dt;
      if (d.t > d.dur) { d.on = false; continue; }
      if (d.y > d.rest || d.vy > 0.2) {
        d.vy -= 18 * dt;
        d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
        d.rx += d.wx * dt; d.ry += d.wy * dt; d.rz += d.wz * dt;
        if (d.y < d.rest) {
          d.y = d.rest;
          if (d.vy < -4) this.fx.dust(d.x, d.z, d.model === 'door' ? 14 : 1, d.model === 'door' ? 5 : 1.5, 0.7, 0.42);
          if (d.vy < -4 && d.model === 'door') this.fx.shake(0.4);
          d.vy = d.vy < -3 ? d.vy * -0.3 : 0;
          d.vx *= 0.5; d.vz *= 0.5; d.wx *= 0.45; d.wy *= 0.5; d.wz *= 0.45;
          if (!d.vy) { d.rz = Math.round((d.rz - 1.57) / 3.14) * 3.14 + 1.57; d.rx = d.model === 'door' ? -1.5 : 0; if (d.model === 'door') d.rz = 0.1; }
        }
      }
      A.setFx(0, 0, 1, clamp((d.dur - d.t) * 2, 0, 1), null, d.model === 'door' ? 1.1 : 0.9);
      this.mat(this.B, d.x, d.y, d.z, d.s);
      mulTR(this.A, 0, this.B, 0, 0, 0, 0, d.rx, d.ry, d.rz);
      F.object(d.model, this.A, A.fx, d.model === 'door' ? this.A : null);
    }
    for (const f of this.falls) {
      if (!f.on) continue;
      f.t += dt;
      f.vy -= 13 * dt;
      f.x += f.vx * dt; f.z += f.vz * dt; f.y += f.vy * dt;
      f.vx *= Math.exp(-1.4 * dt); f.vz *= Math.exp(-1.4 * dt);
      if (f.y < -9) { f.on = false; continue; }
      poseLimp(this.pose, Math.floor(f.a * 9), false, Math.sin(t * 9) * 0.5, 0.5, 0.9, t);
      const w = f.a + f.t * 3;
      A.setFx(0, 0, 0.4, smooth(-8.5, -2.5, f.y), null, clamp(1 + f.y * 0.13, 0.05, 1));
      A.lie(f.x, f.y, f.z, Math.sin(w) * 0.8, 0.6 * Math.cos(f.t * 4), Math.cos(w) * 0.6 + 0.01, f.t * 3, (DIMS[f.kind] || DIMS.bone).scale * 0.95);
      F.human(f.kind, A.M, this.pose, A.fx);
    }
  }

  draw(g, dt, t) {
    this.drawAmbient(g, dt, t);
    this.drawProps(g, dt, t);
    this.drawHazards(g, dt, t);
    this.drawDoors(g, dt, t);
    this.drawDrops(g, dt, t);
    this.drawLoose(g, dt, t);
  }
}
