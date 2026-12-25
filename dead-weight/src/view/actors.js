// 角色層：把 g 的玩家、敵人、鏈上／地上／飛行中的屍體轉成骨架實例，並留下拖痕。
import { Figures, POSE_LEN, mulTR } from './figures.js';
import { DIMS, B } from './bodies.js';
import { posePlayer, poseTitle, poseEnemy, poseLimp } from './anim.js';
import { FOE, clamp, angDiff, relicType, RELIC_COLOR, lin, lerp, smooth } from './palette.js';

const RELIC_LIN = Object.fromEntries(Object.entries(RELIC_COLOR).map(([k, v]) => [k, lin(v)]));
const FLUNG = 14;
// 鏈上的人套著麻布袋；弓手的帽子、火祭的火籠是招牌，留著
const SACKED = { bone: 1, spear: 1.04, shield: 1.12, bloat: 1.15 };
// 輪廓線顏色：主角最亮、鏈尾次之、鏈上其餘只有一條細暖邊、活敵人冷藍
const LINE = { me: [1.5, 0.23, 0.02], tail: [1.15, 0.62, 0.24], mine: [0.46, 0.19, 0.07], foe: [0.05, 0.20, 0.46] };

function newRec() {
  return {
    cur: new Float32Array(POSE_LEN), tgt: new Float32Array(POSE_LEN), fresh: true, seen: 0, ph: Math.random() * 6, run: 0,
    x: 0, y: 0, z: 0, vx: 0, vz: 0, lx: 0, lz: 0, sx: 0, sz: 0, ux: 0, uy: 0, uz: 1, flash: 0, bleed: 1, hp: -1, hk: 0, hx: 0, hz: 1,
  };
}

export class Actors {
  constructor(scene, sun) {
    this.fig = new Figures(scene, sun);
    this.recs = new Map();
    this.free = [];
    this.stampId = 0;
    this.fx = { flash: 0, heat: 0, life: 1, alpha: 1, r: 0, g: 0, b: 0, tint: 1, rr: 0, rg: 0, rb: 0, ash: 0 };
    this.M = new Float32Array(12);
    this.M2 = new Float32Array(12);
    this.hand = { x: 0, y: 1, z: 0 };
    this.lean = { x: 0, z: 0 };
    this.player = newRec();
    this.intro = null;
    this.foeGain = 1; // 暗場景把活人的冷光調強
    this.flung = [];
    for (let i = 0; i < FLUNG; i++) this.flung.push({ on: false, rec: newRec(), kind: 'bone', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, a: 0, id: 0, rot: 0 });
    this.nextFlung = 0;
    this.titleRecs = [newRec(), newRec(), newRec(), newRec(), newRec(), newRec()];
  }

  reset() {
    for (const r of this.recs.values()) this.free.push(r);
    this.recs.clear();
    for (const f of this.flung) f.on = false;
    this.player.fresh = true;
  }

  rec(id) {
    let r = this.recs.get(id);
    if (!r) {
      r = this.free.pop() || newRec();
      r.fresh = true;
      r.flash = 0;
      r.bleed = 1;
      r.ph = Math.random() * 6;
      this.recs.set(id, r);
    }
    r.seen = this.stampId;
    return r;
  }

  sweepRecs() {
    for (const [id, r] of this.recs) {
      if (r.seen !== this.stampId) {
        this.recs.delete(id);
        this.free.push(r);
      }
    }
  }

  hit(id, a = 0, power = 1) {
    const r = this.recs.get(id);
    if (!r) return;
    r.flash = 1;
    r.hk = Math.max(r.hk || 0, Math.min(1.25, power));
    r.hx = Math.sin(a);
    r.hz = Math.cos(a);
  }

  // 被打的瞬間：腳釘在地上，身體往受力方向折、壓扁，再彈回來
  dent(r, s, dt) {
    if (!(r.hk > 0.01)) { r.hk = 0; return; }
    const M = this.M, k = r.hk * r.hk;
    M[1] += r.hx * k * 0.62 * s;
    M[9] += r.hz * k * 0.62 * s;
    M[5] *= 1 - 0.24 * k;
    for (const i of [0, 2, 8, 10]) M[i] *= 1 + 0.16 * k;
    r.hk = Math.max(0, r.hk - dt * 5);
  }

  // 沒被鉤上的死者：拋飛後散掉
  fling(e, g) {
    if (g.corpses.some((c) => c.id === e.id) || g.loose.some((c) => c.id === e.id) || !DIMS[e.kind]) return;
    const f = this.flung[this.nextFlung];
    this.nextFlung = (this.nextFlung + 1) % FLUNG;
    const p = clamp(e.power ?? 1, 0.4, 2.2);
    Object.assign(f, { on: true, kind: e.kind, x: e.x, y: 1.0, z: e.z, vx: Math.sin(e.a || 0) * 6.5 * p, vz: Math.cos(e.a || 0) * 6.5 * p, vy: 3 + 2.4 * p, t: 0, a: Math.random() * 6.28, id: e.id || Math.random() * 99, rot: 5 + Math.random() * 6 });
    f.rec.fresh = true;
  }

  setFx(flash, heat, life, alpha, relic, tint) {
    const f = this.fx;
    f.rr = f.rg = f.rb = f.ash = 0;
    f.line = false;
    f.flash = flash; f.heat = heat; f.life = life; f.alpha = alpha; f.tint = tint;
    const c = relic ? RELIC_LIN[relic] : null;
    f.r = c ? c[0] : 0; f.g = c ? c[1] : 0; f.b = c ? c[2] : 0;
  }

  setRim(c, k) {
    this.fx.rr = c[0] * k;
    this.fx.rg = c[1] * k;
    this.fx.rb = c[2] * k;
  }

  ease(r, rate, dt) {
    if (r.fresh) {
      r.cur.set(r.tgt);
      r.fresh = false;
      return;
    }
    const k = 1 - Math.exp(-rate * dt);
    for (let i = 0; i < POSE_LEN; i++) r.cur[i] += (r.tgt[i] - r.cur[i]) * k;
  }

  stand(x, y, z, a, s, tilt = 0) {
    const M = this.M;
    const c = Math.cos(a) * s, n = Math.sin(a) * s;
    M[0] = c; M[1] = 0; M[2] = n; M[3] = x;
    M[4] = 0; M[5] = s; M[6] = 0; M[7] = y;
    M[8] = -n; M[9] = 0; M[10] = c; M[11] = z;
    if (tilt) {
      this.M2.set(M);
      mulTR(M, 0, this.M2, 0, 0, 0, 0, tilt, 0, 0);
    }
    return M;
  }

  // 以身體軸 u（指向頭）與滾轉角建立根矩陣
  lie(x, y, z, ux, uy, uz, roll, s) {
    let fx = -ux * uy, fy = 1 - uy * uy, fz = -uz * uy; // 朝上的臉方向
    let l = Math.hypot(fx, fy, fz);
    if (l < 1e-3) { fx = 0; fy = 0; fz = 1; l = 1; }
    fx /= l; fy /= l; fz /= l;
    let rx = uy * fz - uz * fy, ry = uz * fx - ux * fz, rz = ux * fy - uy * fx;
    const c = Math.cos(roll), n = Math.sin(roll);
    const f2x = fx * c + rx * n, f2y = fy * c + ry * n, f2z = fz * c + rz * n;
    rx = uy * f2z - uz * f2y; ry = uz * f2x - ux * f2z; rz = ux * f2y - uy * f2x;
    const M = this.M;
    M[0] = rx * s; M[1] = ux * s; M[2] = f2x * s; M[3] = x;
    M[4] = ry * s; M[5] = uy * s; M[6] = f2y * s; M[7] = y;
    M[8] = rz * s; M[9] = uz * s; M[10] = f2z * s; M[11] = z;
    return M;
  }

  drawHuman(kind, r, relic, showWeapon, outward) {
    const o = this.fig.human(kind, this.M, r.cur, this.fx);
    if (o < 0) return o;
    if (relic) {
      // 名器：拿掉原本的武器，改畫發光的那把
      if (outward) {
        mulTR(this.M2, 0, this.fig.data, o, 0.05, outward * 0.35, -0.2, outward > 0 ? 0 : Math.PI, 0, 0);
      } else this.fig.copyBone(o, B.WEAPON, this.M2);
      this.fig.hideBone(o, B.WEAPON);
      this.fig.object(relic, this.M2, this.fx);
    } else if (!showWeapon) this.fig.hideBone(o, B.WEAPON);
    else if (outward) mulTR(this.fig.data, o + B.WEAPON * 12, this.fig.data, o, 0.05, outward * 0.55, -0.16, outward > 0 ? 0 : Math.PI, 0, 0);
    return o;
  }

  drawPlayer(g, dt, chainYaw, heat) {
    const p = g.player, r = this.player;
    const sp = Math.hypot(p.vx, p.vz);
    r.run += (clamp(sp / 5, 0, 1.1) - r.run) * (1 - Math.exp(-14 * dt));
    r.ph += dt * (3 + sp * 1.75);
    // 絕招放開：依尾端借用對應的出力姿勢
    const act = p.act === 'special' ? { spear: 'yank', bloat: 'slam', butcher: 'slam' }[p.special] || 'sweep' : p.act;
    posePlayer(r.tgt, { act, k: p.actDur > 0 ? clamp(p.actT / p.actDur, 0, 1) : 1, ph: r.ph, run: p.act === 'idle' || p.act === 'run' ? r.run : 0.4, t: g.t, yaw: chainYaw, side: p.side || 1, tired: clamp(p.tired || 0, 0, 1), charge: p.charge || 0, tail: g.corpses.length ? g.corpses[g.corpses.length - 1].kind : 'bone' });
    this.ease(r, p.act === 'idle' || p.act === 'run' ? 16 : 30, dt);
    const flash = p.act === 'hurt' && p.actT < 0.09 ? 0.75 : 0;
    this.setFx(flash, 0.62 + heat * 0.38, p.act === 'dead' ? 0.25 : 1.3 + Math.sin(g.t * 9) * 0.15, 1, null, 1.5);
    this.setRim(LINE.me, 1);
    this.fx.ash = 4;
    this.fx.line = true;
    this.stand(p.x, p.y || 0, p.z, p.a, DIMS.player.scale);
    const o = this.fig.human('player', this.M, r.cur, this.fx);
    this.readHand(o);
  }

  readHand(o) {
    if (o < 0) return;
    const d = this.fig.data, q = o + B.LAR * 12, l = -DIMS.player.arm2 + 0.04;
    this.hand.x = d[q + 1] * l + d[q + 3];
    this.hand.y = d[q + 5] * l + d[q + 7];
    this.hand.z = d[q + 9] * l + d[q + 11];
  }

  drawEnemy(e, g, dt) {
    if (!DIMS[e.kind]) return;
    const r = this.rec(e.id);
    const sp = Math.hypot(e.vx || 0, e.vz || 0);
    r.run += (clamp(sp / 3, 0, 1.2) - r.run) * (1 - Math.exp(-10 * dt));
    const S = DIMS[e.kind].scale;
    r.ph += dt * (e.act === 'walk' || e.act === 'spawn' ? 1.5 + (sp * 2.6) / S : 0.4);
    const k = e.actDur > 0 ? clamp(e.actT / e.actDur, 0, 1) : 1;
    let act = e.act, move = e.move, kk = k;
    if (this.intro && e.kind === 'butcher') {
      // 登場：斧頭卡在木樁裡，猛拔出來舉過頭
      const q = this.intro.t;
      act = q < 0.85 ? 'stuck' : 'windup';
      move = 'chop';
      kk = clamp((q - 0.85) / 0.5, 0, 1);
    }
    poseEnemy(r.tgt, e.kind, { act, k: kk, ph: r.ph, run: r.run, t: g.t + (e.id % 17), move });
    const down = e.act === 'down' || e.down > 0;
    let tilt = 0, y = e.y || 0;
    if (down) {
      poseLimp(r.tgt, e.id % 97, false, 0, 0, 0.3, g.t);
      r.tgt[49] = DIMS[e.kind].leg1 + DIMS[e.kind].leg2;
    }
    r.fallen = (r.fallen || 0) + ((down ? 1 : 0) - (r.fallen || 0)) * (1 - Math.exp(-(down ? 16 : 7) * dt));
    if (r.fresh) r.fallen = down ? 1 : 0;
    if (r.fallen > 0.01) {
      tilt = -1.5 * r.fallen;
      y += 0.13 * S * r.fallen;
    }
    this.ease(r, this.intro && e.kind === 'butcher' ? 20 : e.act === 'attack' ? 38 : e.act === 'hurt' ? 30 : 15, dt);
    if (e.hp < r.hp - 0.01) r.flash = 1;
    r.hp = e.hp;
    r.flash = Math.max(0, r.flash - dt * 9);
    let alpha = 1;
    if (e.act === 'spawn' || e.act === 'rise') {
      alpha = smooth(0, 0.6, k);
      if (e.act === 'spawn') y -= (1 - smooth(0, 0.9, k)) * 0.9 * S;
    }
    const relic = relicType(e.relic);
    const scale = S * (relic ? 1.16 : 1);
    const burn = e.burn > 0 ? 0.35 + Math.sin(g.t * 30 + e.id) * 0.15 : 0;
    this.setFx(r.flash * 0.85, burn, 1, alpha, relic, e.kind === 'butcher' ? 1.3 : 1.35);
    this.setRim(FOE, (e.kind === 'butcher' ? 0.3 : 0.5) * this.foeGain);
    this.fx.ash = -0.8; // 負值＝偏冷
    const jx = e.stun > 0 && !down ? Math.sin(g.t * 70) * 0.03 : 0;
    // 倒地時以身體中心為準
    const back = r.fallen * 0.95 * scale;
    this.stand(e.x + Math.sin(e.a) * back + jx, y, e.z + Math.cos(e.a) * back, e.a, scale, tilt);
    this.dent(r, scale, dt);
    this.drawHuman(e.kind, r, relic, !(e.kind === 'butcher' && g.shots.some((s) => s.kind === 'axe')), 0);
  }

  // 屍體。px,pz：靠手那一側的位置
  drawCorpse(c, r, px, py, pz, x, y, z, dt, t, opt = {}) {
    if (!DIMS[c.kind]) return;
    const D = DIMS[c.kind];
    const big = c.kind === 'butcher';
    const relic = relicType(c.relic);
    const S = (opt.scale || 1) * D.scale * (big ? 0.86 : 0.94) * (relic ? 1.1 : 1) * (opt.tail ? 1.14 + (c.kind === 'bloat' ? 0.1 + Math.sin(t * 5) * 0.04 : 0) : 1);
    const seed = c.id % 101;
    const feet = !big && c.kind !== 'bloat' && seed % 5 > 2;
    let dx = x - px, dy = (y - py) * 0.7, dz = z - pz;
    let l = Math.hypot(dx, dy, dz);
    if (l < 0.05) { dx = Math.sin(c.a || 0); dy = 0; dz = Math.cos(c.a || 0); l = 1; }
    dx /= l; dy /= l; dz /= l;
    if (r.fresh) {
      r.lx = x; r.lz = z; r.sx = x; r.sz = z; r.vx = r.vz = 0; r.lift = 0; r.ly = y;
      r.ux = dx; r.uy = dy; r.uz = dz;
    }
    // 速度低通＝肢體的慣性
    const idt = dt > 1e-4 ? 1 / dt : 0;
    const vx = (x - r.lx) * idt, vz = (z - r.lz) * idt, vy = (y - (r.ly ?? y)) * idt;
    const k = 1 - Math.exp(-13 * dt);
    if (idt) {
      r.vx += (clamp(vx, -28, 28) - r.vx) * k;
      r.vz += (clamp(vz, -28, 28) - r.vz) * k;
      r.lift = (r.lift || 0) + (clamp(vy, -12, 12) - (r.lift || 0)) * k;
    }
    if (idt) {
      // 從空中摔下來的那一下交給特效：揚灰、地裂、鏡頭一沉
      r.top = Math.max((r.top || 0) - dt * 2, y);
      if (r.top > 1.0 && y < 0.45 && (r.ly ?? y) > y) { this.onLand?.(x, z, c.kind, r.top); r.top = 0; r.sq = 1; }
      r.sq = Math.max(0, (r.sq || 0) - dt * 4);
    }
    r.lx = x; r.lz = z; r.ly = y;
    // 身體軸：離心向外，再落後於速度
    const sp = Math.hypot(r.vx, r.vz);
    const lag = 0.045;
    const tilt = (((seed * 7) % 10) / 10 - 0.45) * 0.55 * (1 - Math.min(1, sp / 9));
    let ox = dx + dz * tilt - r.vx * lag, oy = dy - (r.lift || 0) * 0.03, oz = dz - dx * tilt - r.vz * lag;
    l = Math.hypot(ox, oy, oz) || 1;
    const k2 = 1 - Math.exp(-(6 + sp * 1.6) * dt);
    r.ux += (ox / l - r.ux) * k2; r.uy += (oy / l - r.uy) * k2; r.uz += (oz / l - r.uz) * k2;
    l = Math.hypot(r.ux, r.uy, r.uz) || 1;
    const ax = r.ux / l, ay = r.uy / l, az = r.uz / l;
    const sg = feet ? 1 : -1; // 頭朝外或朝內
    // 側向速度 → 肢體甩向反側
    const nx = az, nz = -ax;
    const side = clamp((r.vx * nx + r.vz * nz) * 0.055, -1.1, 1.1);
    const fl = clamp((sp - 2) / 10, 0, 1);
    const roll = (seed % 3 === 0 ? 0.25 : seed % 3 === 1 ? Math.PI - 0.3 : -0.7) + (fl > 0.05 ? Math.sin(t * 7 + seed) * fl * 0.6 : 0);
    const faceSign = Math.cos(roll) > 0 ? 1 : -1;
    poseLimp(r.tgt, seed, feet, side * faceSign, clamp((r.lift || 0) * 0.06 * faceSign, -0.8, 0.8), fl, t);
    this.ease(r, 18, dt);
    const thick = c.kind === 'bloat' ? 0.5 : big ? 0.36 : 0.14;
    const cy = Math.max(y, thick * S);
    // 骨盆稍偏離中心，讓整個人落在鏈段上
    const off = feet ? -0.12 : 0.2;
    this.lie(x + ax * sg * off, cy + ay * sg * off, z + az * sg * off, ax * sg, ay * sg, az * sg, roll, S);
    if (r.sq > 0) { const q = 1 - 0.35 * r.sq * r.sq; for (const i of [4, 5, 6]) this.M[i] *= q; }
    const hurt = c.hpMax ? 1 - clamp(c.hp / c.hpMax, 0, 1) : 0;
    r.flash = Math.max(0, r.flash - dt * 9);
    if (c.hp < r.hp - 0.01) r.flash = 0.55;
    r.hp = c.hp ?? r.hp;
    this.setFx(r.flash, c.fresh > 0 ? 0.5 : 0, c.fresh > 0 ? 0.9 : 0.25, opt.alpha ?? 1, relic, lerp(1.0, 0.72, hurt) * (opt.tint || 1));
    if (opt.tail) {
      this.setRim(LINE.tail, 1);
      this.fx.ash = 3;
      this.fx.line = true;
      this.fx.tint *= c.kind === 'bone' ? 1.5 : 1.35;
      if (c.kind === 'fire') this.fx.life = 1.5;
    } else if (opt.ash) {
      // 地上的死人：壓平、蒙上一層灰
      this.fx.ash = relic ? 0.3 : 0.86;
      this.fx.life = 0;
      const M = this.M;
      M[4] *= 0.62; M[5] *= 0.62; M[6] *= 0.62;
      M[7] = 0.09 * S;
    } else {
      this.setRim(LINE.mine, 1);
      this.fx.ash = 2;
      this.fx.line = true;
    }
    const o = this.drawHuman(c.kind, r, relic, c.kind === 'spear', sg);
    if (o >= 0 && SACKED[c.kind]) {
      this.fig.copyBone(o, B.HEAD, this.M2);
      const q = SACKED[c.kind];
      for (let i = 0; i < 12; i++) if (i % 4 !== 3) this.M2[i] *= q;
      this.fig.hideBone(o, B.HEAD);
      if (c.kind === 'bone') { this.fig.hideBone(o, B.CAPE); this.fig.hideBone(o, B.CAPE2); }
      this.fig.object('sack', this.M2, this.fx);
    }
    if (o >= 0 && opt.tail && !relic) this.signature(c, o, sg);
    if (o >= 0 && c.kind === 'shield' && !c.shield && !opt.tail) this.fig.hideBone(o, B.OFF);
    r.sp = sp;
    r.axx = ax; r.axz = az;
  }

  // 尾端的招牌：長槍直指外側、大盾朝外、箭袋散開
  signature(c, o, sg) {
    const d = this.fig.data, M = this.M, N = this.M2;
    if (c.kind === 'spear') mulTR(d, o + B.WEAPON * 12, M, 0, 0.04, sg * 0.75, 0.1, sg > 0 ? 0 : Math.PI, 0, 0);
    else if (c.kind === 'shield') {
      mulTR(N, 0, M, 0, 0, sg * 0.75, 0.1, (-sg * Math.PI) / 2, 0, 0);
      const k = c.shield === false ? 0.8 : 1.2;
      for (let i = 0; i < 12; i++) d[o + B.OFF * 12 + i] = N[i] * (i % 4 === 3 ? 1 : k);
    } else if (c.kind === 'archer') {
      for (let i = 0; i < 6; i++) {
        const a = (i - 2.5) * 0.24;
        mulTR(N, 0, M, 0, Math.sin(a) * 0.35, sg * (0.35 + Math.cos(a) * 0.35), 0.1, (-sg * Math.PI) / 2, 0, 0);
        // 箭身（局部 z）往兩側攤開成扇形
        for (let q = 0; q < 12; q += 4) {
          const x = N[q], z = N[q + 2];
          N[q] = x * Math.cos(a) - z * Math.sin(a);
          N[q + 2] = z * Math.cos(a) + x * Math.sin(a);
        }
        this.fig.object('arrow', N, this.fx);
      }
    }
  }

  drawFlung(dt, t, ground) {
    for (const f of this.flung) {
      if (!f.on) continue;
      f.t += dt;
      f.vy -= 17 * dt;
      f.x += f.vx * dt; f.z += f.vz * dt; f.y += f.vy * dt;
      if (f.y < 0.15) {
        if (f.vy < -3) ground.splat(f.x, f.z, Math.atan2(f.vx, f.vz), 1.3, 0.6);
        f.y = 0.15; f.vy *= -0.2; f.vx *= 0.75; f.vz *= 0.75; f.rot *= 0.8;
      }
      f.a += f.rot * dt * (f.y > 0.2 ? 1 : 0.1);
      if (f.t > 1.5) { f.on = false; continue; }
      const r = f.rec;
      const a = Math.atan2(f.vx, f.vz) + 0.4;
      const air = clamp((f.y - 0.15) * 1.4, 0, 1);
      const ux = Math.sin(a) * Math.cos(f.a * air), uy = Math.sin(f.a * air) * air, uz = Math.cos(a) * Math.cos(f.a * air);
      const l = Math.hypot(ux, uy, uz) || 1;
      poseLimp(r.tgt, f.id % 97, false, 0.4 * air, 0, 0.3 + air * 0.7, t);
      this.ease(r, 14, dt);
      this.setFx(f.t < 0.07 ? 1 : 0, 0, 0.3, 1 - smooth(0.95, 1.5, f.t), null, 0.85);
      this.lie(f.x, f.y, f.z, ux / l, uy / l, uz / l, 0.4 + f.id, DIMS[f.kind].scale * 0.94);
      this.drawHuman(f.kind, r, null, false, 0);
    }
  }

  drawTitle(t, dt, at, scale, yaw, beat, stride, tug) {
    const r = this.player;
    poseTitle(r.tgt, t, beat, stride, tug);
    r.cur.set(r.tgt);
    this.setFx(0, 0.72 + Math.sin(t * 1.4) * 0.12, 1.1, 1, null, 1.15);
    this.stand(at.x, 0, at.z, yaw, scale);
    this.readHand(this.fig.human('player', this.M, r.cur, this.fx));
    this.player.fresh = true;
  }
}
