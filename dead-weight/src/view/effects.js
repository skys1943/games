// 事件 → 粒子、戰痕、衝擊環、數字、鏡頭。這裡決定每一下打起來有多重。
import { CELL } from './particles.js';
import { G } from './overlay.js';
import { clamp, relicType, tailKind } from './palette.js';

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
    this.fromX = 0;
    this.fromY = 0;
    // 弓手尾端砸地時從天上落下、插在地上的箭
    this.arrows = [];
    for (let i = 0; i < 100; i++) this.arrows.push({ t: 9, x: 0, z: 0, d: 0, a: 0, hit: true });
    this.na = 0;
    this.later = [];
    for (let i = 0; i < 12; i++) this.later.push({ t: -1, x: 0, z: 0, r: 0, dur: 0, c: null, a: 0 });
    // 這一幀的命中先收著，再決定哪些數字要顯示
    this.hits = [];
    for (let i = 0; i < 64; i++) this.hits.push({ id: 0, src: '', dmg: 0, x: 0, y: 0, z: 0, lvl: 0, hot: 0 });
    this.nh = 0;
    this.multi = false;
    this.shown = 0; // 近 0.18 秒內已顯示幾個
    this.whirl = 0;
    this.owed = 0; // 停頓結束後要補的順勢火星
  }

  reset() {
    for (const r of this.rings) r.t = r.dur;
    for (const l of this.later) l.t = -1;
    for (const a of this.arrows) a.t = 9;
    this.owed = this.fromX = this.fromY = 0;
    this.trauma = this.punch = this.dip = this.hurt = this.flash = this.yank = 0;
  }

  shake(v) { this.trauma = Math.min(1, this.trauma + v); }

  ring(x, z, r, dur, c, a, type = G.RING) {
    const o = this.rings[this.nr];
    this.nr = (this.nr + 1) % RINGS;
    o.t = 0; o.dur = dur; o.x = x; o.z = z; o.r = r; o.c = c; o.a = a; o.type = type;
  }

  /** 同一瞬間最多 4 個數字：留最痛的，其餘併成一個大合計（multi 事件本身就是合計） */
  flushHits() {
    const n = Math.min(this.nh, this.hits.length);
    const room = Math.max(0, 4 - this.shown - (this.multi ? 1 : 0));
    if (n) {
      const list = this.hits.slice(0, n).sort((a, b) => b.dmg - a.dmg);
      let sum = 0, sx = 0, sz = 0, m = 0;
      list.forEach((h, i) => {
        if (i < (n > room ? room - 1 : room) || this.num.has(h.id, h.src)) {
          this.num.add(h.id, h.src, h.dmg, h.x, h.y, h.z, h.lvl, h.hot);
          this.shown++;
        } else { sum += h.dmg; sx += h.x; sz += h.z; m++; }
      });
      if (m && !this.multi) this.num.add(-3, 'sum', sum, sx / m, 3.0, sz / m, 2, 0);
    }
    this.nh = 0;
    this.multi = false;
  }

  // 延遲的衝擊環（一圈接一圈）
  ringLater(delay, x, z, r, dur, c, a) {
    const o = this.later.find((l) => l.t < 0);
    if (o) Object.assign(o, { t: delay, x, z, r, dur, c, a });
  }

  // 朝 a 方向的扇形波或直線光
  wave(type, x, z, a, w, len, dur, arc, c, al) {
    const o = this.rings[this.nr];
    this.nr = (this.nr + 1) % RINGS;
    Object.assign(o, { t: 0, dur, x, z, r: w / 2, c, a: al, type, len, rot: a, arc });
  }

  rain(x, z, r, n, spread = 0.22) {
    for (let i = 0; i < n; i++) {
      const o = this.arrows[this.na];
      this.na = (this.na + 1) % this.arrows.length;
      const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * r;
      Object.assign(o, { t: 0, x: x + Math.sin(a) * d, z: z + Math.cos(a) * d, d: Math.random() * spread, a: rnd(-0.3, 0.3), hit: false });
    }
  }

  drawArrows(dt, A) {
    for (const o of this.arrows) {
      if (o.t > 2.6) continue;
      o.t += dt;
      if (o.t < o.d) continue;
      const f = clamp((o.t - o.d) / 0.16, 0, 1), h = (1 - f) * 7;
      if (f >= 1 && !o.hit) {
        o.hit = true;
        this.dust(o.x, o.z, 1, 1.2, 0.5, 0.42);
      }
      A.setFx(f < 1 ? 0.9 : 0, 0, 1, clamp((2.6 - o.t) * 2.5, 0, 1), null, 1);
      A.stand(o.x + h * 0.25, 0.42 + h, o.z - h * 0.2, o.a, 1.25, 1.35);
      A.fig.object('arrow', A.M, A.fx);
    }
  }

  // 受擊方向：事件有來源（sx,sz）就用，沒有就找正在出手的敵人或最近的敵方投射物
  hurtFrom(e, g) {
    const p = g.player;
    let sx = e.sx, sz = e.sz;
    if (sx === undefined) {
      let best = 1e9;
      const see = (o, w) => {
        const d = Math.hypot(o.x - p.x, o.z - p.z) * w;
        if (d < best) { best = d; sx = o.x; sz = o.z; }
      };
      for (const s of g.shots) if (!s.mine) see(s, 0.6);
      for (const n of g.enemies) see(n, n.act === 'attack' ? 0.4 : n.act === 'recover' ? 0.8 : 3);
    }
    const dx = (sx ?? p.x) - p.x, dy = -((sz ?? p.z) - p.z), l = Math.hypot(dx, dy);
    this.fromX = l > 0.05 ? dx / l : 0;
    this.fromY = l > 0.05 ? dy / l : 0;
  }

  // 尾端決定招式：掃
  tailSweep(e, g, x, z) {
    const k = tailKind(g, e), a = e.a || 0, R = e.reach || 4;
    if (e.full) {
      // 掄圓放開：整圈
      if (this.whirl > 0) return; // sweep 與 special 都會通知，只演一次
      this.whirl = 0.3;
      this.shake(0.6);
      this.punch = 1;
      this.ring(x, z, R + 2.2, 0.45, [0.03, 0.025, 0.022], 1);
      this.ring(x, z, R + 1.2, 0.34, [2.2, 0.3, 0.02], 1);
      this.ringLater(0.09, x, z, R + 4, 0.5, [0.04, 0.035, 0.03], 0.8);
      for (let i = 0; i < 14; i++) {
        const b = (i / 14) * 6.28;
        this.dust(x + Math.sin(b) * R, z + Math.cos(b) * R, 2, 4, 1.1, 0.42, 1.6);
        this.sparks(x + Math.sin(b) * R, 0.6, z + Math.cos(b) * R, b + 1.57, 0.5, 2, 9);
      }
    }
    if (k === 'spear') this.wave(G.WAVE, x, z, a, (R + 1.6) * 2, (R + 1.6) * 2, 0.26, 1.45, [1.5, 1.55, 1.6], 0.55);
    else if (k === 'shield') {
      this.wave(G.WAVE, x, z, a, (R + 1.5) * 2, (R + 1.5) * 2, 0.5, 1.45, [0.55, 0.52, 0.47], 1);
      this.shake(0.16);
    } else if (k === 'butcher') {
      this.shake(0.55);
      this.punch = Math.max(this.punch, 0.6);
      this.ring(x, z, R + 3, 0.55, [0.03, 0.02, 0.02], 1);
      this.ringLater(0.12, x, z, R + 5, 0.6, [1.5, 0.28, 0.03], 0.7);
      this.dust(x, z, 14, 6, 1.4, 0.4, 1.6);
    } else if (k === 'bloat') this.shake(0.1);
  }

  // 尾端決定招式：砸（x,z＝落點，ox,oz＝手，L＝手到落點）
  tailSlam(e, g, x, z, ox, oz, L) {
    const k = tailKind(g, e), a = e.a || 0, sx = Math.sin(a), cz = Math.cos(a);
    if (k === 'spear') {
      // 一條貫穿到底的白線
      const T = L + 4.2;
      this.wave(G.STREAK, ox + sx * T * 0.5, oz + cz * T * 0.5, a, 1.5, T, 0.34, 0, [2.6, 2.7, 2.9], 1);
      this.gr.crackLine(ox + sx * T * 0.55, oz + cz * T * 0.55, a, T, 0.8, 1);
      for (let i = 0; i < 16; i++) {
        const q = T * (0.35 + i * 0.04);
        this.p.emit(ox + sx * q, rnd(0.2, 1), oz + cz * q, sx * rnd(8, 18), rnd(0, 2), cz * rnd(8, 18), rnd(0.15, 0.32), 0.14, 0.04, CELL.SPARK, 2.4, 2.5, 2.7, 1, 0.5, 2, 2, 0, 0.5);
      }
    } else if (k === 'shield') {
      // 地板被整塊拍起來
      this.wave(G.WAVE, x - sx * 1.2, z - cz * 1.2, a, 11, 11, 0.55, 1.1, [0.5, 0.47, 0.43], 1);
      this.wave(G.WAVE, x - sx * 1.2, z - cz * 1.2, a, 8, 8, 0.35, 1.0, [1.3, 1.3, 1.35], 0.8);
      for (let i = 0; i < 24; i++) {
        const b = a + rnd(-1, 1), d = rnd(0.4, 2.2), s = rnd(4, 9);
        this.p.emit(x + Math.sin(b) * d, 0.2, z + Math.cos(b) * d, Math.sin(b) * s, rnd(3, 8), Math.cos(b) * s, rnd(0.7, 1.2), rnd(0.35, 0.8), 0.3, CELL.RAG, 0.33, 0.32, 0.29, 1, 0, 17, 0.8, rnd(-9, 9));
      }
      this.dust(x + sx, z + cz, 16, 7, 1.5, 0.4, 2.2);
      this.shake(0.25);
    } else if (k === 'archer') this.rain(x, z, 2.6, 26);
    else if (k === 'bloat') {
      const c = [0.16, 0.20, 0.02];
      this.ring(x, z, 3, 0.45, c, 1);
      this.ringLater(0.11, x, z, 4.6, 0.5, c, 0.9);
      this.ringLater(0.22, x, z, 6.2, 0.55, c, 0.75);
      this.poisonPuff(x, z, 2.4, 22);
      this.gr.dirt(x, z, 5, 0.4);
      this.shake(0.3);
      for (let i = 0; i < 20; i++) this.p.emit(x, 0.4, z, rnd(-6, 6), rnd(3, 7), rnd(-6, 6), rnd(0.5, 0.9), rnd(0.16, 0.34), 0.08, CELL.DROP, 0.27, 0.40, 0.03, 1, 0, 14, 0.6, 0, 0.2);
    } else if (k === 'fire') {
      this.blast(x, 0.5, z, 1.5, true);
      this.gr.scorch(x, z, 5, 0.8);
      this.ring(x, z, 4, 0.4, [2.6, 0.4, 0.03], 1);
      for (let i = 0; i < 26; i++) {
        const b = (i / 26) * 6.28;
        this.p.emit(x + Math.sin(b), 0.3, z + Math.cos(b), Math.sin(b) * 6, rnd(0.8, 2), Math.cos(b) * 6, rnd(0.35, 0.65), 1.2, 0.3, CELL.FLAME, 2.4, rnd(0.3, 0.6), 0.02, 1, 0.35, 0, 3);
      }
    } else if (k === 'butcher') {
      this.shake(1);
      this.punch = 1;
      this.dip = 1.4;
      this.flash = Math.max(this.flash, 0.25);
      this.ring(x, z, 7, 0.5, [0.03, 0.025, 0.025], 1);
      this.ringLater(0.1, x, z, 12, 0.7, [0.03, 0.025, 0.025], 1);
      this.ringLater(0.2, x, z, 17, 0.9, [1.2, 0.22, 0.02], 0.6);
      for (let i = 0; i < 7; i++) {
        const b = (i / 7) * 6.28 + rnd(-0.2, 0.2);
        this.gr.crackLine(x + Math.sin(b) * 3.2, z + Math.cos(b) * 3.2, b, 7, 1.6, 1);
        this.dust(x + Math.sin(b) * 3, z + Math.cos(b) * 3, 4, 6, 1.7, 0.36, 2.4);
      }
      this.shards(x, 0.3, z, 0, 3.1, 30, 10);
    }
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
    if (hot) this.p.emit(x, y + 0.5, z, 0, 0, 0, 0.11, r * 1.7, r * 2.4, CELL.GLOW, 3, 1.1, 0.2, 0.75, 0.6);
  }

  event(e, g) {
    const x = e.x ?? g.player.x, z = e.z ?? g.player.z;
    switch (e.type) {
      case 'sweep': {
        const w = clamp((e.weight || 1) / 6, 0.15, 1);
        this.shake(0.05 + w * 0.08);
        this.dust(x, z, 3 + w * 4, 3, 0.5, 0.42);
        this.tailSweep(e, g, x, z);
        break;
      }
      case 'slam': {
        const w = clamp((e.weight || 1) / 6, 0.2, 1), L = e.len || 4, a = e.a || 0;
        const sx = Math.sin(a), cz = Math.cos(a);
        this.shake(0.42 + w * 0.3);
        this.dip = 0.5 + w * 0.5;
        this.punch = Math.max(this.punch, 0.5 + w * 0.4);
        const ox = x - sx * L, oz = z - cz * L; // 事件座標是落點，往回推到手
        this.gr.crackLine(ox + sx * L * 0.55, oz + cz * L * 0.55, a, L * 1.15, 2.3 + w, 0.95);
        this.gr.crack(x, z, 3.0 + w * 2.6, 1);
        this.gr.dirt(x, z, 2.6 + w * 1.6, 0.22);
        this.ring(x, z, 3.4 + w * 2, 0.5, [0.03, 0.028, 0.028], 0.9);
        if (tailKind(g, e) === 'bone') this.ring(x, z, 2.4 + w, 0.3, [2.4, 0.4, 0.03], 0.9);
        this.tailSlam(e, g, x, z, ox, oz, L);
        for (let i = 1; i <= 5; i++) {
          const q = (L * i) / 5;
          this.dust(ox + sx * q, oz + cz * q, 2 + i * 0.6, 2.6 + w * 2.4, 0.75 + w * 0.4, 0.4, 2);
          this.shards(ox + sx * q, 0.1, oz + cz * q, a, 3.1, 3, 3.4, i % 2 === 0);
        }
        this.sparks(x, 0.2, z, a, 3.1, 14, 7);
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
        if (src === 'wall') {
          // 被拍去撞牆：塵爆、碎石、地裂
          this.dust(x, z, 18, 6, 1.5, 0.4, 2.4);
          this.shards(x, 1, z, 0, 3.1, 16, 7);
          this.ring(x, z, 3, 0.4, [0.05, 0.047, 0.043], 1);
          this.gr.crack(x, z, 3, 1);
          this.shake(0.3);
          this.punch = Math.max(this.punch, 0.5);
        }
        const a = e.a ?? Math.atan2(x - g.player.x, z - g.player.z);
        if (!dot) {
          this.shards(x, big ? 2 : 1.1, z, a, 0.8, src === 'slam' ? 7 : 4, 5.5, e.kind !== 'bloat');
          this.blood(x, big ? 2 : 1.1, z, a, 0.7, 6, 6.5);
          if (Math.random() < 0.6) this.gr.splat(x + Math.sin(a) * 0.7, z + Math.cos(a) * 0.7, a, rnd(0.7, 1.5), 0.55);
          this.p.emit(x, big ? 2.1 : 1.1, z, 0, 0, 0, 0.09, 1.5, 0.5, CELL.GLOW, 2.6, 2.2, 1.7, 0.9, 0.5);
          this.shake(0.05);
        }
        const hot = src === 'fire' || src === 'yank' || !!e.crit;
        const lvl = dot ? 0 : e.crit || src === 'wall' || src === 'slam' || e.dmg >= 60 ? 1 : 0;
        const h = this.hits[Math.min(this.nh++, this.hits.length - 1)];
        Object.assign(h, { id: e.id ?? -1, src, dmg: e.dmg || 0, x, y: big ? 4.2 : 2.1, z, lvl, hot: hot ? 1 : 0 });
        break;
      }
      case 'multi': {
        const n = e.n || 3;
        this.multi = true;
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
        this.hurtFrom(e, g);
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
      case 'flow':
        this.owed = Math.max(this.owed, clamp(e.n || 1, 1, 3));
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
      if (z.kind !== 'fire' && z.kind !== 'poison') continue;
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
      if (e.kind === 'fire' && Math.random() < dt * 9) this.p.emit(e.x, 2.1, e.z, 0, rnd(0.7, 1.5), 0, 0.5, 0.42, 0.1, CELL.FLAME, 2.2, 1.6, 0.75, 0.8, 0.35);
      if (e.act === 'attack' && e.move === 'charge') this.dust(e.x, e.z, dt * 40, 2.5, 1, 0.42, 1.4);
    }
    if (this.owed && !(g.freeze > 0)) {
      // 順勢接上：停頓一放開，鏈尾噴出白熱火星
      const n = nodes[nodes.length - 1];
      for (let i = 0; i < 10 * this.owed; i++) {
        const b = rnd(0, 6.28), s = rnd(3, 6 + this.owed * 3);
        this.p.emit(n.x, Math.max(0.3, n.y), n.z, Math.sin(b) * s, rnd(1, 6), Math.cos(b) * s, rnd(0.2, 0.5), rnd(0.1, 0.2), 0.04, CELL.SPARK, 3, 2.4, 1.5, 1, 0.55, 10, 1.4, 0, 0.5);
      }
      this.p.emit(n.x, Math.max(0.4, n.y), n.z, 0, 0, 0, 0.14, 1.5 + this.owed * 0.5, 0.5, CELL.GLOW, 3, 2.8, 2.3, 0.9, 0.6);
      this.owed = 0;
    }
    const tired = g.player.tired || 0;
    if (tired > 0.35 && g.player.act !== 'dead' && Math.random() < dt * 5 * tired) {
      const p = g.player; // 喘
      this.p.emit(p.x + Math.sin(p.a) * 0.4, 1.95, p.z + Math.cos(p.a) * 0.4, Math.sin(p.a) * 0.9, 0.3, Math.cos(p.a) * 0.9, 0.7, 0.2, 0.75, CELL.PUFF, 0.75, 0.77, 0.8, 0.5, 0, 0, 2);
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
      const flat = r.type === G.RING;
      gfx.add(r.type, r.x, r.z, flat ? 0 : r.rot, r.r * 2, flat ? r.r * 2 : r.len, Math.min(1, r.t / r.dur), flat ? r.x * 3 : r.arc, r.c[0], r.c[1], r.c[2], r.a);
    }
    for (const l of this.later) {
      if (l.t < 0) continue;
      l.t -= dt;
      if (l.t < 0) this.ring(l.x, l.z, l.r, l.dur, l.c, l.a);
    }
    const f = (v, k) => Math.max(0, v - dt * k);
    this.shown = f(this.shown, 22);
    this.whirl = f(this.whirl, 1);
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
