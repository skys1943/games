// 尾端那個人的絕招：蓄力時怎麼拿他、放開時整個畫面發生什麼事。每一種都要第一眼就不同。
import { CELL } from './particles.js';
import { G } from './overlay.js';
import { clamp, lerp, smooth, tailKind } from './palette.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const WARM = [1.9, 0.36, 0.03];
const RANGE = { spear: 9, shield: 5, archer: 6.5, bloat: 4, fire: 4, butcher: 9, bone: 5 };
const MAX = 6;

export class Special {
  constructor({ fx, parts, gfx, path, wall, ground }) {
    Object.assign(this, { fx, parts, gfx, path, wall, ground });
    this.k = 0; // 抬到手上的程度
    this.kind = 'bone';
    this.blocked = 0;
    this.hold = { x: 0, y: 0, z: 0, ax: 0, ay: 0, az: 1 };
    this.aim = { x: 0, z: 0, a: 0 };
    this.casts = [];
    for (let i = 0; i < MAX; i++) this.casts.push({ on: false, kind: '', t: 0, dur: 1, a: 0, x: 0, z: 0, tx: 0, tz: 0, r: 4, reach: 5, p: 1, step: 0 });
    this.n = 0;
  }

  reset() {
    this.k = 0;
    for (const c of this.casts) c.on = false;
  }

  /** 蓄力中：回傳是否由畫面接手尾端的位置（掄圓與火旋風照規則層的軌跡） */
  charge(g, dt, t) {
    const p = g.player, on = p.act === 'charge';
    if (on) this.kind = RANGE[p.special] ? p.special : tailKind(g);
    const kind = this.kind, c = clamp(p.charge || 0, 0, 1);
    this.k += ((on ? 1 : 0) - this.k) * (1 - Math.exp(-(on ? 13 : 20) * dt));
    if (this.k < 0.01) { this.k = 0; return false; }
    const a = p.a, sx = Math.sin(a), cz = Math.cos(a), H = this.hold;
    const reach = RANGE[kind];
    let tx = p.x + sx * reach, tz = p.z + cz * reach;
    if (kind === 'archer' && p.aimX !== undefined) { tx = p.aimX; tz = p.aimZ; } else if (kind === 'bloat' && p.aimX !== undefined) {
      // 砸得到的距離受鏈長限制
      const d = Math.hypot(p.aimX - p.x, p.aimZ - p.z) || 1, q = Math.min(1, (1.7 + 1.05 * g.corpses.length) / d);
      tx = p.x + (p.aimX - p.x) * q;
      tz = p.z + (p.aimZ - p.z) * q;
    }
    if (on && (p.blocked || 0) > this.blocked) {
      // 盾擋到東西：火花與一圈衝擊
      const bx = p.x + sx * 1.9, bz = p.z + cz * 1.9;
      this.fx.sparks(bx, 1.2, bz, a, 1.1, 26, 9);
      this.fx.ring(bx, bz, 1.5, 0.22, [2.2, 0.6, 0.1], 1);
      this.fx.shake(0.18);
    }
    this.blocked = on ? p.blocked || 0 : 0;
    const shiver = Math.sin(t * 47) * 0.035 * c;
    Object.assign(H, { ax: sx, ay: 0, az: cz });
    if (kind === 'spear') Object.assign(H, { x: p.x + sx * (1.35 - c * 0.35) - cz * 0.42, y: 1.12 + shiver, z: p.z + cz * (1.35 - c * 0.35) + sx * 0.42 });
    else if (kind === 'shield') Object.assign(H, { x: p.x + sx * 1.25, y: 1.2 + shiver * 0.5, z: p.z + cz * 1.25 });
    else if (kind === 'archer') Object.assign(H, { x: p.x + sx * 0.5, y: 2.75 + shiver, z: p.z + cz * 0.5, ay: 0.9, ax: sx * 0.45, az: cz * 0.45 });
    else if (kind === 'bloat') Object.assign(H, { x: p.x + shiver, y: 2.75 + c * 0.55, z: p.z, ax: cz, az: -sx });
    else if (kind === 'butcher') Object.assign(H, { x: p.x - sx * 0.6, y: 3.1 + c * 0.5 + shiver, z: p.z - cz * 0.6, ay: 0.35 });
    if (on) this.chargeFx(kind, p, c, tx, tz, a, dt, t, g);
    return kind !== 'bone' && kind !== 'fire';
  }

  chargeFx(kind, p, c, tx, tz, a, dt, t, g) {
    const sx = Math.sin(a), cz = Math.cos(a), P = this.parts;
    const often = (n) => Math.random() < n * dt * (0.5 + this.fx.budget * 0.5);
    if (kind === 'spear') {
      // 前方一條越伸越長的突進線，腳跟刨出塵土
      const L = 2 + (Math.hypot(tx - p.x, tz - p.z) - 2) * smooth(0, 1, c), w = 0.62;
      for (let i = 0; i <= 12; i++) {
        const k = i / 12, q = L * k + 0.6;
        this.path.push(p.x + sx * q - cz * w, 0.06, p.z + cz * q + sx * w, p.x + sx * q + cz * w, 0.06, p.z + cz * q - sx * w, q, 1.3 * Math.min(1, (1 - k) * 6 + 0.3));
      }
      if (often(26)) this.fx.dust(p.x - sx * 0.6, p.z - cz * 0.6, 1, 2.5, 0.5, 0.42);
      const H = this.hold;
      if (c > 0.6 && often(40 * c)) P.emit(H.x + sx * 1.6, H.y, H.z + cz * 1.6, rnd(-1, 1), rnd(-1, 2), rnd(-1, 1), 0.22, 0.12, 0.04, CELL.SPARK, 3, 2.6, 2, 1, 0.5, 0, 1, 0, 0.5);
    } else if (kind === 'shield') {
      const w = 5.5 + c * 5;
      this.gfx.add(G.WAVE, p.x, p.z, a, w, w, 0.32 + Math.sin(t * 9) * 0.05, 1.05, 1.5, 0.75, 0.32, 0.55 + c * 0.35);
      if (often(18)) this.fx.dust(p.x + sx * 1.6, p.z + cz * 1.6, 1, 2, 0.5, 0.42);
    } else if (kind === 'archer') {
      const r = 1.4 + c * 2.2;
      this.gfx.add(G.MARK, tx, tz, 0, r * 2, r * 2, 0, 0, ...WARM, 1);
      this.gfx.add(G.MARK, tx, tz, Math.PI / 3 + t, r * 1.3, r * 1.3, 0, 0, ...WARM, 0.7);
      this.gfx.add(G.GLOW, tx, tz, 0, r * 2.2, r * 2.2, 0, 0, 0.02, 0.015, 0.012, 0.35 * c); // 箭雲的影子
      if (often(16 + c * 30)) P.emit(this.hold.x, 3, this.hold.z, rnd(-0.6, 0.6), rnd(14, 20), rnd(-0.6, 0.6), 0.35, 0.16, 0.05, CELL.SPARK, 2.4, 1.6, 0.8, 1, 0.4, 0, 0.2, 0, 0.6);
    } else if (kind === 'bloat') {
      // 落點的黑影越來越大，塵與膿往中心捲
      const r = 2.2 + c * 3.4;
      this.gfx.add(G.GLOW, tx, tz, 0, r * 2, r * 2, 0, 0, 0.004, 0.005, 0.002, 1);
      this.gfx.add(G.GLOW, tx, tz, 0, r * 1.2, r * 1.2, 0, 0, 0.004, 0.005, 0.002, 0.9 * c);
      this.gfx.add(G.RING, tx, tz, 0, r * 2.6, r * 2.6, 1 - ((t * (0.9 + c)) % 1), 3, 0.24, 0.32, 0.03, 0.9);
      const n = 2 + Math.floor(c * 3);
      for (let i = 0; i < n; i++) if (often(24)) {
        const b = rnd(0, 6.28), d = r * rnd(0.8, 1.25), v = 5 + c * 4;
        P.emit(tx + Math.sin(b) * d, rnd(0.15, 0.7), tz + Math.cos(b) * d, -Math.sin(b) * v + Math.cos(b) * v * 0.9, rnd(0, 0.8), -Math.cos(b) * v - Math.sin(b) * v * 0.9, 0.55, 0.45, 0.12, i % 2 ? CELL.PUFF : CELL.DROP, 0.20, 0.27, 0.04, 0.85, 0, 0, 1.2, rnd(-4, 4), i % 2 ? 0 : 0.1);
      }
    } else if (kind === 'fire') {
      // 火旋風：沿屍體的軌跡著火，人被一圈往上捲的火包住
      const e = g.corpses[g.corpses.length - 1], R = 1.3 + c * 1.6;
      for (let i = 0; i < 2 + c * 3; i++) if (often(48)) {
        const b = t * 9 + (i * 6.28) / 4 + rnd(-0.3, 0.3), q = R * rnd(0.75, 1.1), v = 6 + c * 4;
        P.emit(p.x + Math.sin(b) * q, rnd(0.1, 1.6), p.z + Math.cos(b) * q, Math.cos(b) * v, rnd(1.5, 4.5), -Math.sin(b) * v, rnd(0.25, 0.5), rnd(0.9, 1.6), 0.25, CELL.FLAME, 2.0, rnd(0.12, 0.30), 0.01, 0.95, 0.12, -1, 1.6);
      }
      if (e && often(60)) P.emit(e.x, Math.max(0.4, e.y) + rnd(0, 0.5), e.z, 0, rnd(0.8, 2), 0, 0.45, 1.3, 0.3, CELL.FLAME, 2.0, 0.2, 0.01, 1, 0.12);
      this.gfx.add(G.GLOW, p.x, p.z, 0, 6 + c * 6, 6 + c * 6, 0, 0, 1.8, 0.4, 0.03, 0.45 + c * 0.3);
      if (often(5)) this.ground.scorch(p.x + rnd(-1, 1) * R, p.z + rnd(-1, 1) * R, 1.6, 0.4);
    } else if (kind === 'butcher') {
      this.fx.trauma = Math.max(this.fx.trauma, 0.16 + c * 0.26);
      this.gfx.add(G.GLOW, p.x, p.z, 0, 8 + c * 8, 8 + c * 8, 0, 0, 0.01, 0.008, 0.008, 0.55 * c);
      if (often(30 * c)) { // 碎石浮起來
        const b = rnd(0, 6.28), d = rnd(1, 6);
        P.emit(p.x + Math.sin(b) * d, 0.1, p.z + Math.cos(b) * d, 0, rnd(1.5, 3.5), 0, 0.8, 0.22, 0.12, CELL.RAG, 0.3, 0.29, 0.27, 1, 0, 1.2, 0.4, rnd(-4, 4));
      }
      if (often(3 * c)) this.ground.crack(p.x + rnd(-4, 4), p.z + rnd(-3, 3), rnd(1.5, 3), 0.7);
    }
  }

  release(e, g) {
    const p = g.player, a = e.a ?? p.a, kind = e.kind || tailKind(g, e);
    const reach = e.reach || RANGE[kind] || 5, pw = clamp(e.power ?? 1, 0.2, 1);
    const x = e.x ?? p.x, z = e.z ?? p.z;
    const c = this.casts[this.n];
    this.n = (this.n + 1) % MAX;
    Object.assign(c, { on: true, kind, t: 0, a, x, z, tx: e.tx ?? x + Math.sin(a) * reach, tz: e.tz ?? z + Math.cos(a) * reach, r: e.r || 3.5, reach, p: pw, step: 0, wait: 0, dur: { spear: 0.45, shield: 0.55, archer: 1.3, bloat: 0.8, fire: 0.7, butcher: 1.0 }[kind] || 0.2 });
    if (kind === 'butcher') { c.tx = x + Math.sin(a) * Math.min(reach, 7); c.tz = z + Math.cos(a) * Math.min(reach, 7); } // 落在鏈子砸到的地方，不是瞄準點
    this.k = Math.min(this.k, 0.5);
    const fx = this.fx, sx = Math.sin(a), cz = Math.cos(a);
    if (kind === 'spear') {
      const L = Math.hypot(c.tx - x, c.tz - z) + 2.2;
      fx.wave(G.STREAK, x + sx * L * 0.5, z + cz * L * 0.5, a, 2.6, L, 0.42, 0, [2.8, 2.5, 2.1], 1);
      fx.wave(G.STREAK, x + sx * L * 0.5, z + cz * L * 0.5, a, 5.5, L * 0.9, 0.28, 0, [1.8, 0.36, 0.03], 0.7);
      this.ground.crackLine(x + sx * L * 0.5, z + cz * L * 0.5, a, L, 1.3, 1);
      fx.shake(0.45 + pw * 0.3);
      fx.punch = 1;
      fx.kx += sx * 1.4;
      fx.kz += cz * 1.4;
    } else if (kind === 'shield') {
      fx.wave(G.WAVE, x, z, a, reach * 2.5, reach * 2.5, 0.5, 1.1, [0.22, 0.20, 0.185], 1);
      fx.wave(G.WAVE, x, z, a, reach * 2.7, reach * 2.7, 0.42, 1.0, [1.9, 0.5, 0.08], 0.8);
      fx.shake(0.55 + pw * 0.3);
      fx.punch = 1;
      for (let i = 0; i < 30; i++) {
        const b = a + rnd(-0.9, 0.9), s = rnd(7, 15);
        this.parts.emit(x + sx * 1.4, rnd(0.2, 1.8), z + cz * 1.4, Math.sin(b) * s, rnd(0.5, 5), Math.cos(b) * s, rnd(0.4, 0.8), rnd(0.25, 0.6), 0.2, CELL.RAG, 0.34, 0.32, 0.3, 1, 0, 12, 1.6, rnd(-10, 10));
      }
    } else if (kind === 'archer') {
      fx.rain(c.tx, c.tz, c.r, 58, 1.1);
      fx.shake(0.15);
    } else if (kind === 'fire') {
      fx.blast(x, 0.6, z, 1.5, true);
      fx.ring(x, z, c.r * 1.25, 0.5, [2.6, 0.4, 0.03], 1);
      fx.ringLater(0.08, x, z, c.r * 1.5, 0.55, [0.03, 0.026, 0.024], 1);
      this.ground.scorch(x, z, c.r * 2.4, 0.9);
      fx.shake(0.5);
      fx.punch = 0.9;
    } else if (kind === 'bloat' || kind === 'butcher') {
      c.wait = kind === 'bloat' ? 0.42 : 0.36; // 舉過頭到落地的時間，與規則層相同
      c.dur += c.wait;
    } else fx.tailSweep({ ...e, full: true, tail: kind }, g, x, z);
  }

  // 真正砸到地面的那一下
  impact(c) {
    const fx = this.fx;
    if (c.kind === 'bloat') {
      const q = [0.17, 0.22, 0.02];
      for (let i = 0; i < 4; i++) fx.ringLater(i * 0.1, c.tx, c.tz, c.r * (0.8 + i * 0.45), 0.55, q, 1);
      fx.ring(c.tx, c.tz, c.r * 1.3, 0.35, [0.02, 0.02, 0.015], 1);
      this.ground.crack(c.tx, c.tz, c.r * 2.2, 1);
      this.ground.dirt(c.tx, c.tz, c.r * 2.6, 0.6);
      this.ground.splat(c.tx, c.tz, 1, c.r * 1.6, 1);
      fx.poisonPuff(c.tx, c.tz, c.r, 34);
      for (let i = 0; i < 40; i++) {
        const b = (i / 40) * 6.28, s = rnd(5, 9);
        this.parts.emit(c.tx + Math.sin(b), 0.3, c.tz + Math.cos(b), Math.sin(b) * s, rnd(4, 9), Math.cos(b) * s, rnd(0.6, 1), rnd(0.25, 0.5), 0.1, CELL.DROP, 0.26, 0.40, 0.03, 1, 0, 16, 0.5, 0, 0.18);
      }
      fx.shake(0.9);
      fx.punch = 1;
      fx.dip = 1.2;
    } else {
      fx.shake(1);
      fx.punch = 1;
      fx.dip = 1.6;
      fx.flash = 0.45;
      fx.ring(c.tx, c.tz, 8, 0.5, [0.03, 0.025, 0.025], 1);
      fx.ringLater(0.1, c.tx, c.tz, 14, 0.7, [0.03, 0.025, 0.025], 1);
      fx.ringLater(0.2, c.tx, c.tz, 21, 1, [1.4, 0.22, 0.02], 0.9);
      this.ground.crack(c.tx, c.tz, 10, 1);
      fx.shards(c.tx, 0.4, c.tz, 0, 3.1, 40, 12);
    }
  }

  // 放開後延續的部分：衝刺殘線、推進的氣牆、擴散的火環、蔓延的地裂
  update(g, dt, t) {
    for (const c of this.casts) {
      if (!c.on) continue;
      c.t += dt;
      if (c.wait > 0) {
        if (c.t < c.wait) {
          // 落下前，地上的黑影收緊
          const q = c.t / c.wait, w = (c.kind === 'bloat' ? c.r * 2.2 : 11) * (1.25 - q * 0.35);
          this.gfx.add(G.GLOW, c.tx, c.tz, 0, w, w, 0, 0, 0.004, 0.004, 0.003, 1);
          this.gfx.add(G.GLOW, c.tx, c.tz, 0, w * 0.7, w * 0.7, 0, 0, 0.004, 0.004, 0.003, q);
          continue;
        }
        c.dur -= c.wait;
        c.t = c.wait = 0;
        this.impact(c);
      }
      const k = c.t / c.dur;
      if (k >= 1) { c.on = false; continue; }
      const sx = Math.sin(c.a), cz = Math.cos(c.a), P = this.parts;
      if (c.kind === 'spear') {
        const p = g.player;
        if (k < 0.7) {
          this.fx.dust(p.x - sx * 0.5, p.z - cz * 0.5, 2, 3, 0.9, 0.42, 1.4);
          for (let i = 0; i < 3; i++) P.emit(p.x + rnd(-1, 1) * cz + sx * 2, rnd(0.4, 1.8), p.z - rnd(-1, 1) * sx + cz * 2, -sx * rnd(10, 18), 0, -cz * rnd(10, 18), 0.22, 0.1, 0.05, CELL.SPARK, 2.8, 1.6, 0.7, 0.9, 0.5, 0, 0.5, 0, 0.7);
        }
      } else if (c.kind === 'shield') {
        // 一道立起來的扇形氣牆往前推
        const f = 1 - Math.pow(1 - k, 2.4), R = 1.2 + (c.reach * 1.15 - 1.2) * f, al = Math.pow(1 - k, 0.8), h = 2.6 * (1 - k * 0.35);
        for (let i = 0; i <= 26; i++) {
          const b = c.a + (i / 26 - 0.5) * 1.9, e = Math.min(1, Math.min(i, 26 - i) / 4);
          this.wall.push(c.x + Math.sin(b) * R, 0.04, c.z + Math.cos(b) * R, c.x + Math.sin(b) * (R - 1.5 * f), h * (0.35 + 0.65 * e), c.z + Math.cos(b) * (R - 1.5 * f), i * 0.4, al * 1.5);
        }
        const b = c.a + rnd(-0.9, 0.9);
        this.fx.dust(c.x + Math.sin(b) * R, c.z + Math.cos(b) * R, 2, 4, 1.3, 0.42, 1.6);
      } else if (c.kind === 'fire') {
        const R = 0.8 + (c.r * 1.15 - 0.8) * (1 - Math.pow(1 - k, 2));
        const n = Math.ceil((10 + R * 5) * this.fx.budget);
        for (let i = 0; i < n; i++) {
          const b = rnd(0, 6.28);
          P.emit(c.x + Math.sin(b) * R, 0.2, c.z + Math.cos(b) * R, Math.sin(b) * 3, rnd(1.5, 4), Math.cos(b) * 3, rnd(0.25, 0.45), rnd(1.1, 1.8) * (1 - k * 0.4), 0.25, CELL.FLAME, 2.0, rnd(0.12, 0.28), 0.01, 0.95, 0.12, -1, 1.5);
        }
        this.gfx.add(G.GLOW, c.x, c.z, 0, R * 3.4, R * 3.4, 0, 0, 1.8, 0.4, 0.03, 0.7 * (1 - k));
      } else if (c.kind === 'butcher') {
        // 地裂分五段往外竄，爬滿整個場地
        const s = Math.floor(k * 9);
        while (c.step < s && c.step < 5) {
          c.step++;
          const R = c.step * 2.9;
          for (let i = 0; i < 9; i++) {
            const b = (i / 9) * 6.28 + Math.sin(i * 7.3 + c.step) * 0.16;
            this.ground.crackLine(c.tx + Math.sin(b) * R, c.tz + Math.cos(b) * R, b, 4.2, 3.4 - c.step * 0.36, 1);
            if (i % 2 === c.step % 2) this.fx.dust(c.tx + Math.sin(b) * R, c.tz + Math.cos(b) * R, 3, 3, 1.5, 0.4, 3);
          }
          this.fx.shake(0.35);
        }
      } else if (c.kind === 'archer') {
        this.gfx.add(G.MARK, c.tx, c.tz, 0, c.r * 2, c.r * 2, 0, 0, ...WARM, Math.min(1, (1 - k) * 3));
      }
    }
  }

  tail(c) {
    const H = this.hold, k = this.k;
    return { x: lerp(c.x, H.x, k), y: lerp(c.y, H.y, k), z: lerp(c.z, H.z, k) };
  }
}
