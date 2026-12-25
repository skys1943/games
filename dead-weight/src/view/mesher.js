// 低多邊形零件產生器：把基本形塞進同一份 BufferGeometry，附上頂點色、骨頭編號與發光類型。
import * as THREE from 'three';
import { lin } from './palette.js';

const m4 = new THREE.Matrix4();
const eul = new THREE.Euler();
const quat = new THREE.Quaternion();
const vpos = new THREE.Vector3();
const vscl = new THREE.Vector3(1, 1, 1);

const hash = (x, y, z) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
};

export class Mesher {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.col = [];
    this.bone = [];
  }

  // o: {p:[x,y,z], r:[x,y,z], c:hex, em:0|1|2|3, rough, taper, bend, b2, w:(x,y,z)=>0..1, shade}
  // em：0.25＝鐵（反光＋鏽）、1＝鏈子熱度、2＝固定發光、3＝名器色、4..5＝披風內襯（小數＝下緣餘燼多亮）
  add(bone, geo, o = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const src = g.attributes.position;
    const [r, gg, b] = lin(o.c ?? 0x222226);
    const p = o.p || [0, 0, 0];
    const rot = o.r || [0, 0, 0];
    m4.compose(vpos.set(p[0], p[1], p[2]), quat.setFromEuler(eul.set(rot[0], rot[1], rot[2], 'YXZ')), vscl);
    const rough = o.rough ?? 0.014;
    const v = new THREE.Vector3();
    const tri = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const ab = new THREE.Vector3();
    const ac = new THREE.Vector3();
    const from = this.pos.length / 3;
    for (let i = 0; i < src.count; i += 3) {
      for (let k = 0; k < 3; k++) {
        v.fromBufferAttribute(src, i + k);
        if (o.shape) o.shape(v);
        v.applyMatrix4(m4);
        const kx = Math.round(v.x * 200), ky = Math.round(v.y * 200), kz = Math.round(v.z * 200);
        v.x += (hash(kx, ky, kz) - 0.5) * rough * 2;
        v.y += (hash(ky, kz, kx) - 0.5) * rough * 2;
        v.z += (hash(kz, kx, ky) - 0.5) * rough * 2;
        tri[k].copy(v);
      }
      ab.subVectors(tri[1], tri[0]);
      ac.subVectors(tri[2], tri[0]);
      ab.cross(ac);
      if (ab.lengthSq() < 1e-14) continue;
      ab.normalize();
      const j = o.smooth ? 0.95 + hash(i * 1.7, 2.3, 3.1) * 0.1 : 0.88 + hash(i * 1.7, this.pos.length * 0.013, 3.1) * 0.24;
      for (let k = 0; k < 3; k++) {
        const t = tri[k];
        const s = o.shade ? o.shade(t.x, t.y, t.z) * j : j;
        this.pos.push(t.x, t.y, t.z);
        this.nor.push(ab.x, ab.y, ab.z);
        this.col.push(r * s, gg * s, b * s, typeof o.em === 'function' ? o.em(t.x, t.y, t.z) : o.em || 0);
        this.bone.push(bone, o.b2 ?? bone, o.w ? Math.min(1, Math.max(0, o.w(t.x, t.y, t.z))) : 0);
      }
    }
    if (o.smooth) this.merge(this.nor, this.nor, from, this.pos.length / 3);
    return this;
  }

  // 同一點的法線平均：布與肢體不再是一塊塊平面
  merge(src, out, from, to, byBone = false) {
    const map = new Map(), keys = [];
    for (let i = from; i < to; i++) {
      const k = `${Math.round(this.pos[i * 3] * 400)},${Math.round(this.pos[i * 3 + 1] * 400)},${Math.round(this.pos[i * 3 + 2] * 400)}${byBone ? ',' + this.bone[i * 3] : ''}`;
      const a = map.get(k);
      keys.push(k);
      if (a) { a[0] += src[i * 3]; a[1] += src[i * 3 + 1]; a[2] += src[i * 3 + 2]; } else map.set(k, [src[i * 3], src[i * 3 + 1], src[i * 3 + 2]]);
    }
    for (let i = from; i < to; i++) {
      const a = map.get(keys[i - from]), l = Math.hypot(a[0], a[1], a[2]);
      if (l > 0.05) for (let q = 0; q < 3; q++) out[i * 3 + q] = a[q] / l;
      else for (let q = 0; q < 3; q++) out[i * 3 + q] = src[i * 3 + q];
    }
    return out;
  }

  // 上寬下窄或反過來的方塊；taper＝頂面縮放
  box(bone, w, h, d, o = {}) {
    const tx = o.taper ?? 1;
    const tz = o.taperZ ?? tx;
    return this.add(bone, new THREE.BoxGeometry(w, h, d), {
      ...o,
      shape: (v) => {
        const k = v.y / h + 0.5;
        v.x *= 1 + (tx - 1) * k;
        v.z *= 1 + (tz - 1) * k;
      },
    });
  }

  cyl(bone, rTop, rBot, h, seg, o = {}) {
    return this.add(bone, new THREE.CylinderGeometry(rTop, rBot, h, seg, o.rows || 1, !!o.open), o);
  }

  ball(bone, rx, ry, rz, o = {}) {
    return this.add(bone, new THREE.IcosahedronGeometry(1, o.detail ?? 1), {
      smooth: true,
      ...o,
      shape: (v) => v.set(v.x * rx, v.y * ry, v.z * rz),
    });
  }

  // 破布：從 y=0 往下垂，下緣撕裂；curve 讓兩側往前包
  cloth(bone, bone2, wTop, wBot, len, o = {}) {
    const cols = o.cols || 8;
    const rows = o.rows || 5;
    const curve = o.curve ?? 0.25;
    const geo = new THREE.PlaneGeometry(1, 1, cols, rows);
    const seed = o.seed || 1;
    return this.add(bone, geo, {
      rough: 0.006,
      smooth: true,
      ...o,
      b2: bone2,
      w: (x, y) => (-(y - (o.p ? o.p[1] : 0)) / len - 0.15) * 1.25,
      shape: (v) => {
        const u = v.x * 2;
        const t = 0.5 - v.y;
        const ci = Math.round((v.x + 0.5) * cols);
        const rag = t > 0.99 ? (hash(ci, seed, 1.3) - 0.35) * (o.rag ?? 0.36) : 0;
        const w = wTop + (wBot - wTop) * Math.pow(t, 0.8);
        // 大皺褶加一點碎褶，不是一條條直板
        const fold = (Math.sin(v.x * (o.folds ?? 13) + seed) * 0.055 + Math.sin(v.x * 31 + seed * 2) * 0.014) * Math.min(1, t * 1.6);
        v.set(u * w * 0.5, -(t + rag * t) * len, Math.abs(u) * Math.abs(u) * curve * (w * 0.5) + fold);
      },
    });
  }

  get tris() {
    return this.pos.length / 9;
  }

  build(skinned = true) {
    const g = skinned ? new THREE.InstancedBufferGeometry() : new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    if (skinned) {
      g.setAttribute('aCol', new THREE.Float32BufferAttribute(this.col, 4));
      g.setAttribute('aSm', new THREE.Float32BufferAttribute(this.merge(this.nor, new Float32Array(this.nor.length), 0, this.pos.length / 3, true), 3));
      g.setAttribute('aBone', new THREE.Float32BufferAttribute(this.bone, 3));
    } else {
      const rgb = new Float32Array((this.col.length / 4) * 3), em = new Float32Array(this.col.length / 4);
      for (let i = 0, j = 0; i < this.col.length; i += 4, j += 3) {
        rgb[j] = this.col[i];
        rgb[j + 1] = this.col[i + 1];
        rgb[j + 2] = this.col[i + 2];
        em[i / 4] = this.col[i + 3];
      }
      g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
      g.setAttribute('aEm', new THREE.BufferAttribute(em, 1));
    }
    return g;
  }
}
