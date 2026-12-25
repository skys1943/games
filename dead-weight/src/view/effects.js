// 事件 → 粒子、戰痕、衝擊環、數字、鏡頭。這裡決定每一下打起來有多重。
import { CELL } from './particles.js';
import { G } from './overlay.js';
import { clamp, relicType } from './palette.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const RINGS = 24;

export class Effects {
  constructor(particles, ground, numbers, actors) {
    this.p = particles;
    this.gr = ground;
    this.num = numbers;
    this.act = actors;
    this.rings = [];
    for (let i = 0; i < RINGS; i++) this.rings.push({ t: 1, dur: 1, x: 0, z: 0, r: 1, c: [0, 0, 0], a: 0, type: G.RING });
    this.nr = 0;
    this.trauma = 0;
    this.punch = 0;
    this.dip = 0;
    this.kx = 0;
    this.kz = 0;
    this.hurt = 0;
    this.flash = 0;
    this.yank = 0;
    this.slow = 0;
    this.budget = 1;
  }

  reset() {
    for (const r of this.rings) r.t = r.dur;
    this.trauma = this.punch = this.dip = this.hurt = this.flash = this.yank = 0;
  }

  shake(v) { this.trauma = Math.min(1, this.trauma + v); }

  ring(x, z, r, dur, c, a, type = G.RING) {
    const o = this.rings[this.nr];
    this.nr = (this.nr + 1) % RINGS;
    o.t = 0; o.dur = dur; o.x = x; o.z = z; o.r = r; o.c = c; o.a = a; o.type = type;
  }

  dust(x, z, n, sp, size, dark = 0.3, up = 0.9) {
    n = Math.ceil(n * this.budget);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, s = sp * rnd(0.4, 1.1), v = dark * rnd(0.75, 1.25);
      this.p.emit(x + Math.sin(a) * 0.3, rnd(0.1, 0.4), z + Math.cos(a) * 0.3, Math.sin(a) * s, rnd(0.2, 1) * up, Math.cos(a) * s, rnd(0.45, 1.0), size * 0.45, size * rnd(1.2, 2), CELL.PUFF, v * 0.72, v * 0.69, v * 0.64, 0.62, 0, 0, 3.2, rnd(-1, 1));
    }
  }

  shards(x, y, z, a, spread, n, sp, bone = true) {
    n = Math.ceil(n * this.budget);
    for (let i = 0; i < n; i++) {
      const b = a + rnd(-spread, spread), s = sp * rnd(0.3, 1.15), v = bone ? rnd(0.5, 0.86) : rnd(0.02, 0.07);
      this.p.emit(x, y, z, Math.sin(b) * s, rnd(1.2, 5.4), Math.cos(b) * s, rnd(0.6, 1.3), rnd(0.14, 0.36), rnd(0.12, 0.3), Math.random() < 0.7 ? CELL.SHARD : CELL.RAG, v, v * 0.93, v * 0.8, 1, 0, 15, 0.7, rnd(-16, 16));
    }
  }

  blood(x, y, z, a, spread, n, sp) {
    n = Math.ceil(n * this.budget);
    for (let i = 0; i < n; i++) {
      const b = a + rnd(-spread, spread), s = sp * rnd(0.25, 1.1);
      this.p.emit(x, y, z, Math.sin(b) * s, rnd(0.6, 3.6), Math.cos(b) * s, rnd(0.3, 0.6), rnd(0.07, 0.17), 0.05, CELL.DROP, 0.085, 0.008, 0.008, 0.95, 0, 13, 0.8, 0, 0.32);
    }
  }

  sparks(x, y, z, a, spread, n, sp) {
    n = Math.ceil(n * this.budget);
    for (let i = 0; i < n; i++) {
      const b = a + rnd(-spread, spread), s = sp * rnd(0.3, 1.2);
      this.p.emit(x, y, z, Math.sin(b) * s, rnd(0.5, 5), Math.cos(b) * s, rnd(0.18, 0.5), rnd(0.07, 0.15), 0.03, CELL.SPARK, 3.2, rnd(0.7, 1.5), 0.2, 1, 0.55, 10, 1.4, 0, 0.55);
    }
  }

  blast(x, y, z, r, hot) {
    const n = 16 * this.budget;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, s = r * rnd(0.6, 2.6);
      if (hot) this.p.emit(x, y + rnd(0, 0.5), z, Math.sin(a) * s, rnd(0.5, 3.4), Math.cos(a) * s, rnd(0.25, 0.55), r * 0.35, r * rnd(0.7, 1.1), CELL.SMOKE, 2.6, rnd(0.25, 0.7), 0.03, 0.95, 0.35, -1, 4, rnd(-2, 2));
      this.p.emit(x, y, z, Math.sin(a) * s * 0.8, rnd(0.6, 2.4), Math.cos(a) * s * 0.8, rnd(0.7, 1.4), r * 0.3, r * rnd(0.8, 1.3), CELL.SMOKE, 0.04, 0.036, 0.036, 0.7, 0, -0.8, 2.6, rnd(-1, 1));
    }
    if (hot) this.p.emit(x, y + 0.5, z, 0, 0, 0, 0.14, r * 2.4, r * 3.2, CELL.GLOW, 4, 1.9, 0.6, 1, 0.8);
  }

  event(e, g) {
    const x = e.x ?? g.player.x, z = e.z ?? g.player.z;
    switch (e.type) {
      case 'sweep': {
        const w = clamp((e.weight || 1) / 6, 0.15, 1);
        this.shake(0.05 + w * 0.08);
        this.dust(x, z, 3 + w * 4, 3, 0.5, 0.42);
        break;
      }
      case 'slam': {
        const w = clamp((e.weight || 1) / 6, 0.2, 1), L = e.len || 4, a = e.a || 0;
        const sx = Math.sin(a), cz = Math.cos(a);
        this.shake(0.42 + w * 0.3);
        this.dip = 0.5 + w * 0.5;
        this.punch = Math.max(this.punch, 0.5 + w * 0.4);
        this.gr.crackLine(x + sx * L * 0.55, z + cz * L * 0.55, a, L * 1.15, 2.3 + w, 0.95);
        this.gr.crack(x + sx * L * 0.9, z + cz * L * 0.9, 3.0 + w * 2.6, 1);
        this.gr.dirt(x + sx * L * 0.8, z + cz * L * 0.8, 2.6 + w * 1.6, 0.22);
        this.ring(x + sx * L * 0.85, z + cz * L * 0.85, 3.4 + w * 2, 0.5, [0.03, 0.028, 0.028], 0.9);
        this.ring(x + sx * L * 0.85, z + cz * L * 0.85, 2.4 + w, 0.3, [2.4, 0.5, 0.06], 0.9);
        for (let i = 1; i <= 5; i++) {
          const q = (L * i) / 5;
          this.dust(x + sx * q, z + cz * q, 4 + i, 2.6 + w * 2.4, 0.75 + w * 0.4, 0.4, 2);
          this.shards(x + sx * q, 0.1, z + cz * q, a, 3.1, 3, 3.4, i % 2 === 0);
        }
        this.sparks(x + sx * L * 0.85, 0.2, z + cz * L * 0.85, a, 3.1, 14, 7);
        break;
      }
      case 'yank':
        this.dust(x, z, e.full ? 9 : 5, 3, 0.6, 0.45);
        if (e.full) {
          this.yank = 1;
          this.shake(0.24);
          this.punch = Math.max(this.punch, 0.45);
          this.sparks(x, 1, z, (e.a || 0) + Math.PI, 0.7, 14, 8);
        }
        this.kx += Math.sin(e.a || 0) * 0.5;
        this.kz += Math.cos(e.a || 0) * 0.5;
        break;
      case 'hurl':
        this.shake(0.08);
        this.dust(x, z, 4, 2.5, 0.5, 0.45);
        break;
      case 'hit': {
        const src = e.source || 'sweep';
        const dot = src === 'fire' || src === 'poison';
        if (e.id != null) this.act.hit(e.id);
        const big = e.kind === 'butcher';
        const a = e.a ?? Math.atan2(x - g.player.x, z - g.player.z);
        if (!dot) {
          this.shards(x, big ? 2 : 1.1, z, a, 0.8, src === 'slam' ? 7 : 4, 5.5, e.kind !== 'bloat');
          this.blood(x, big ? 2 : 1.1, z, a, 0.7, 6, 6.5);
          if (Math.random() < 0.6) this.gr.splat(x + Math.sin(a) * 0.7, z + Math.cos(a) * 0.7, a, rnd(0.7, 1.5), 0.55);
          this.p.emit(x, big ? 2.1 : 1.1, z, 0, 0, 0, 0.09, 1.5, 0.5, CELL.GLOW, 2.6, 2.2, 1.7, 0.9, 0.5);
          this.shake(0.05);
        }
        const hot = src === 'fire' || src === 'yank' || !!e.crit;
        const lvl = dot ? 0 : e.crit || src === 'slam' || e.dmg >= 60 ? 1 : 0;
        this.num.add(e.id ?? -1, src, e.dmg || 0, x, big ? 4.2 : 2.1, z, lvl, hot ? 1 : 0);
        break;
      }
      case 'multi': {
        const n = e.n || 3;
        this.num.add(-2, 'm' + Math.random(), e.dmg || 0, x, 2.9, z, 2, 1);
        this.shake(0.12 + Math.min(0.4, n * 0.05));
        this.punch = Math.max(this.punch, Math.min(1, 0.25 + n * 0.09));
        this.ring(x, z, 2 + n * 0.35, 0.34, [0.02, 0.02, 0.022], 0.6);
        break;
      }
      case 'block':
        this.sparks(x, 1.1, z, Math.atan2(g.player.x - x, g.player.z - z), 0.9, 22, 9);
        this.p.emit(x, 1.1, z, 0, 0, 0, 0.12, 2.2, 0.6, CELL.GLOW, 3, 2.6, 2, 1, 0.6);
        this.shake(0.22);
        break;
      case 'shieldBreak':
      case 'saved':
        this.shards(x, 1.1, z, 0, 3.1, 14, 5, false);
        this.sparks(x, 1.1, z, 0, 3.1, 14, 7);
        this.shake(0.28);
        this.ring(x, z, 1.8, 0.3, [0.04, 0.04, 0.045], 0.8);
        break;
      case 'die': {
        const a = e.a ?? Math.random() * 6.28;
        this.act.fling(e, g);
        this.shards(x, 1, z, a, 1.2, 8, 5.5 * clamp(e.power || 1, 0.6, 1.8));
        this.blood(x, 1, z, a, 1.0, 10, 6);
        this.gr.splat(x + Math.sin(a) * 0.5, z + Math.cos(a) * 0.5, a, rnd(1.6, 2.6), 0.9);
        break;
      }
      case 'hook':
        this.sparks(x, 1, z, 0, 3.1, 10, 4.5);
        this.p.emit(x, 1, z, 0, 0, 0, 0.16, 0.5, 2.2, CELL.GLOW, 3, 1.1, 0.25, 0.9, 0.6);
        this.ring(x, z, 1.5, 0.3, [2.2, 0.5, 0.07], 0.9);
        break;
      case 'swap':
        this.sparks(x, 1, z, 0, 3.1, 12, 5);
        this.ring(x, z, 1.7, 0.3, [2.2, 0.5, 0.07], 0.9);
        break;
      case 'crumble':
        this.shards(x, 0.8, z, 0, 3.1, 20, 6);
        this.blood(x, 0.8, z, 0, 3.1, 14, 5);
        this.dust(x, z, 8, 3.4, 0.8, 0.3);
        this.gr.splat(x, z, Math.random() * 6.28, 2.6, 0.95);
        this.ring(x, z, 1.8, 0.3, [0.05, 0.03, 0.03], 0.8);
        this.shake(0.18);
        break;
      case 'burst': {
        const r = e.r || 2.5;
        const bile = e.kind === 'bloat';
        this.blast(x, 0.5, z, r * 0.55, !bile);
        if (bile) this.poisonPuff(x, z, r, 26);
        this.shards(x, 0.6, z, 0, 3.1, 18, 7.5);
        this.ring(x, z, r * 1.25, 0.45, [0.03, 0.028, 0.03], 1);
        if (!bile) this.ring(x, z, r, 0.28, [2.6, 0.7, 0.1], 1);
        this.gr.scorch(x, z, r * 1.9, bile ? 0.4 : 0.75);
        this.gr.crack(x, z, r * 1.3, 0.7);
        this.gr.splat(x, z, Math.random() * 6, r * 1.2, 0.8);
        this.shake(0.4);
        this.punch = Math.max(this.punch, 0.5);
        if (relicType(e.relic)) this.ring(x, z, r * 1.5, 0.5, [0.3, 1.4, 1.1], 0.9);
        break;
      }
      case 'cut':
        this.sparks(x, 0.5, z, 0, 3.1, 40, 11);
        this.p.emit(x, 0.6, z, 0, 0, 0, 0.2, 4, 1, CELL.GLOW, 4, 1.6, 0.4, 1, 0.8);
        this.gr.crackLine(x, z, Math.random() * 6.28, 5, 1.6, 1);
        this.gr.crack(x, z, 3.4, 1);
        this.dust(x, z, 14, 4.5, 1.1, 0.4, 2);
        this.shake(0.65);
        this.punch = 1;
        break;
      case 'rise':
        this.dust(x, z, 7, 2, 0.6, 0.3);
        this.ring(x, z, 1.3, 0.4, [0.5, 0.01, 0.01], 0.7);
        break;
      case 'hurt':
        this.hurt = 1;
        this.shake(0.4);
        this.blood(x, 1.1, z, Math.random() * 6.28, 3.1, 10, 5);
        this.gr.splat(x, z, Math.random() * 6.28, 1.6, 0.7);
        break;
      case 'elite':
        this.shake(0.12);
        break;
      case 'boss':
        this.shake(0.5);
        this.dust(x, z, 16, 5, 1.4, 0.35, 2);
        break;
      case 'bossPhase':
        this.shake(0.7);
        this.punch = 1;
        this.ring(x, z, 6, 0.6, [0.5, 0.01, 0.01], 0.9);
        this.dust(x, z, 18, 7, 1.4, 0.3, 2);
        break;
      case 'bossFall':
        this.shake(1);
        this.punch = 1;
        this.flash = 1;
        this.ring(x, z, 8, 0.8, [0.03, 0.03, 0.03], 1);
        this.dust(x, z, 34, 8, 1.8, 0.4, 2);
        this.shards(x, 2, z, 0, 3.1, 40, 9);
        this.gr.crack(x, z, 9, 1);
        this.gr.splat(x, z, 1, 6, 1);
        break;
      case 'dead':
        this.shake(0.6);
        this.hurt = 1;
        this.gr.splat(x, z, 0, 3.4, 1);
        break;
      case 'warn':
        break;
      default:
    }
  }

  poisonPuff(x, z, r, n) {
    n = Math.ceil(n * this.budget);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * r * 0.85, v = rnd(0.7, 1.2);
      this.p.emit(x + Math.sin(a) * d, rnd(0.2, 0.9), z + Math.cos(a) * d, rnd(-0.3, 0.3), rnd(0.2, 0.7), rnd(-0.3, 0.3), rnd(0.9, 1.9), 0.7, rnd(1.4, 2.4), CELL.SMOKE, 0.13 * v, 0.14 * v, 0.035 * v, 0.42, 0, -0.1, 1, rnd(-0.6, 0.6));
    }
  }

  // 持續效果：毒雲冒泡、火牆、燃燒的人、燙鏈火星
  ambient(g, dt, nodes) {
    for (const z of g.zones) {
      const rate = z.r * (z.kind === 'fire' ? 20 : 5) * this.budget * dt;
      let n = Math.floor(rate) + (Math.random() < rate % 1 ? 1 : 0);
      while (n-- > 0) {
        const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * z.r * 0.8;
        const x = z.x + Math.sin(a) * d, q = z.z + Math.cos(a) * d;
        if (z.kind === 'fire') this.p.emit(x, 0.25, q, rnd(-0.3, 0.3), rnd(1.2, 2.8), 0, rnd(0.3, 0.6), rnd(0.6, 1.2), 0.25, CELL.FLAME, 2.1, rnd(0.22, 0.5), 0.02, 0.9, 0.35, -1, 1, rnd(-0.6, 0.6));
        else this.poisonPuff(x, q, 0.3, 1);
      }
    }
    for (const e of g.enemies) {
      if (e.burn > 0 && Math.random() < dt * 16) this.p.emit(e.x + rnd(-0.25, 0.25), rnd(0.5, 1.7), e.z + 0.1, 0, rnd(1, 2), 0, rnd(0.25, 0.5), 0.6, 0.15, CELL.FLAME, 2.1, 0.38, 0.02, 0.9, 0.35);
      if (e.kind === 'fire' && Math.random() < dt * 9) this.p.emit(e.x, 2.1, e.z, 0, rnd(0.7, 1.5), 0, 0.5, 0.42, 0.1, CELL.FLAME, 1.9, 0.34, 0.02, 0.8, 0.35);
      if (e.act === 'attack' && e.move === 'charge') this.dust(e.x, e.z, dt * 40, 2.5, 1, 0.42, 1.4);
    }
    const sp = g.chain.speed || 0;
    if (sp > 7 && nodes.length > 1) {
      const n = nodes[nodes.length - 1];
      if (Math.random() < dt * sp * 2.4 * this.budget) this.sparks(n.x, Math.max(0.1, n.y), n.z, Math.random() * 6.28, 3.1, 1, 3);
      if (n.y < 0.8 && Math.random() < dt * sp * 1.2) this.dust(n.x, n.z, 1, 1.4, 0.7, 0.42);
    }
  }

  update(dt, gfx) {
    for (const r of this.rings) {
      if (r.t >= r.dur) continue;
      r.t += dt;
      gfx.add(r.type, r.x, r.z, 0, r.r * 2, r.r * 2, Math.min(1, r.t / r.dur), r.x * 3, r.c[0], r.c[1], r.c[2], r.a);
    }
    const f = (v, k) => Math.max(0, v - dt * k);
    this.trauma = f(this.trauma, 1.9);
    this.punch = f(this.punch, 3.6);
    this.dip *= Math.exp(-9 * dt);
    this.hurt = f(this.hurt, 2.4);
    this.flash = f(this.flash, 3);
    this.yank = f(this.yank, 3.4);
    this.kx *= Math.exp(-6 * dt);
    this.kz *= Math.exp(-6 * dt);
  }
}
