// 幾何合批：同材質併成一個網格，UV 用世界座標方塊投影，頂點色放髒污。
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng } from './stage-mats.js';

const SCALE = { slab: 12, floor: 12, stone: 4.6, iron: 1.7, bronze: 3.4, wood: 1.5, cloth: 1.1, wax: 1, bone: 5, book: 0.9, page: 0.75, shelfW: 1.5, shelfB: 0.9, shelfP: 0.75 };
const V = new THREE.Vector3(), N = new THREE.Vector3();
export const M = (x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s));

// 方塊投影：用變形前的座標加隨機位移，斜放的東西紋理才會跟著轉
export function bake(geo, mat, { m, tint = 1, uv = null, jitter = 0, seed = 1, color } = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  const r = rng(seed);
  const p = g.attributes.position;
  if (jitter) {
    // 同位置的頂點移動一致，才不會裂開
    const h = (x, y, z, k) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + k * 19.19 + seed * 3.1) * 43758.5453; return s - Math.floor(s) - 0.5; };
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const q = (v) => Math.round(v * 200) / 200; p.setXYZ(i, x + h(q(x), q(y), q(z), 1) * jitter, y + h(q(x), q(y), q(z), 2) * jitter, z + h(q(x), q(y), q(z), 3) * jitter); }
    g.computeVertexNormals();
  }
  const n = g.attributes.normal;
  const c = new Float32Array(p.count * 3), u = new Float32Array(p.count * 2);
  const ox = r() * 7, oy = r() * 7, S = uv || SCALE[mat] || 4;
  const cc = new THREE.Color(color ?? 0xffffff);
  const sc = m ? new THREE.Vector3().setFromMatrixScale(m) : new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < p.count; i += 3) {
    N.set(0, 0, 0);
    for (let k = 0; k < 3; k++) N.add(V.fromBufferAttribute(n, i + k));
    const ax = Math.abs(N.x) / sc.x, ay = Math.abs(N.y) / sc.y, az = Math.abs(N.z) / sc.z;
    for (let k = 0; k < 3; k++) {
      V.fromBufferAttribute(p, i + k).multiply(sc);
      let a, b;
      if (ay >= ax && ay >= az) { a = V.x; b = -V.z; } else if (ax > az) { a = N.x > 0 ? -V.z : V.z; b = V.y; } else { a = N.z > 0 ? V.x : -V.x; b = V.y; }
      u[(i + k) * 2] = a / S + ox; u[(i + k) * 2 + 1] = b / S + oy;
      c[(i + k) * 3] = tint * cc.r; c[(i + k) * 3 + 1] = tint * cc.g; c[(i + k) * 3 + 2] = tint * cc.b;
    }
  }
  const o = new THREE.BufferGeometry();
  o.setAttribute('position', p); o.setAttribute('normal', n);
  o.setAttribute('uv', new THREE.BufferAttribute(u, 2)); o.setAttribute('color', new THREE.BufferAttribute(c, 3));
  if (m) o.applyMatrix4(m);
  return o;
}

/** 低畫質時場邊碎物畫多少：開 thin 的批次把一半排在後面，低畫質只畫前半，不多花繪製次數 */
export const DETAIL = { low: false };
export const setDetail = (mesh) => { const u = mesh.userData; if (u.coarse != null) mesh.geometry.setDrawRange(0, DETAIL.low ? u.coarse : Infinity); };
const THIN = new Set(['slab', 'stone', 'book', 'page', 'marble', 'bone', 'cloth']); // 鐵鍊、燭、炭不拆，斷一截會浮在半空
const spare = (m) => { const e = m.elements, v = Math.sin(Math.floor(e[12] * 1.6) * 12.9898 + Math.floor(e[14] * 1.6) * 78.233) * 43758.5453; return v - Math.floor(v) < 0.55; }; // 看位置決定，同一本書的封皮與紙多半一起留或一起拿掉

export class Batch {
  constructor(thin = false) { this.b = {}; this.f = {}; this.n = 1; this.thin = thin; }
  add(mat, geo, m, o = {}) { const to = this.thin && m && THIN.has(mat) && spare(m) ? this.f : this.b; (to[mat] ||= []).push(bake(geo, mat, { m, seed: this.n++, ...o })); return this; }
  box(mat, x, y, z, w, h, d, o = {}) { return this.add(mat, chamfer(w, h, d, o.bev ?? 0.05), M(x, y + h / 2, z, o.ry || 0, o.rx || 0, o.rz || 0), o); }
  meshes(mats, parent, { cast = true } = {}) {
    const out = [];
    for (const k of new Set([...Object.keys(this.b), ...Object.keys(this.f)])) {
      const main = this.b[k] || [], fine = this.f[k] || [], mesh = new THREE.Mesh(mergeGeometries([...main, ...fine]), mats[k]);
      if (fine.length) { mesh.userData.coarse = main.reduce((n, g) => n + g.attributes.position.count, 0); setDetail(mesh); }
      mesh.castShadow = cast && k !== 'wax' && k !== 'spore'; mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      parent.add(mesh); out.push(mesh);
    }
    this.b = {}; this.f = {};
    return out;
  }
}

// 削角方塊：邊緣能吃到高光，不像純方塊
const memo = new Map();
export function chamfer(w, h, d, b = 0.05) {
  const key = [w, h, d, b].map((v) => v.toFixed(3)).join();
  if (memo.has(key)) return memo.get(key);
  b = Math.min(b, w * 0.4, h * 0.4, d * 0.4);
  const P = [];
  const [x, y, z] = [w / 2, h / 2, d / 2];
  const tri = (...a) => P.push(...a.flat());
  const quad = (a, c, e, f) => { tri(a, c, e); tri(a, e, f); };
  const face = (o, u, v, n, U, W2, L) => { const at = (i, j) => [0, 1, 2].map((k) => n[k] * L + u[k] * i * (U - b) + v[k] * j * (W2 - b)); quad(at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)); };
  face(0, [1, 0, 0], [0, 1, 0], [0, 0, 1], x, y, z); face(0, [-1, 0, 0], [0, 1, 0], [0, 0, -1], x, y, z);
  face(0, [0, 0, -1], [0, 1, 0], [1, 0, 0], z, y, x); face(0, [0, 0, 1], [0, 1, 0], [-1, 0, 0], z, y, x);
  face(0, [1, 0, 0], [0, 0, -1], [0, 1, 0], x, z, y); face(0, [1, 0, 0], [0, 0, 1], [0, -1, 0], x, z, y);
  const orient = (pts) => { const [a, c, e] = pts; const n = [(c[1] - a[1]) * (e[2] - a[2]) - (c[2] - a[2]) * (e[1] - a[1]), (c[2] - a[2]) * (e[0] - a[0]) - (c[0] - a[0]) * (e[2] - a[2]), (c[0] - a[0]) * (e[1] - a[1]) - (c[1] - a[1]) * (e[0] - a[0])]; return n[0] * a[0] + n[1] * a[1] + n[2] * a[2] < 0 ? [...pts].reverse() : pts; };
  for (const s of [-1, 1]) for (const t of [-1, 1]) {
    quad(...orient([[s * (x - b), t * y, z - b], [s * x, t * (y - b), z - b], [s * x, t * (y - b), b - z], [s * (x - b), t * y, b - z]]));
    quad(...orient([[x - b, s * y, t * (z - b)], [x - b, s * (y - b), t * z], [b - x, s * (y - b), t * z], [b - x, s * y, t * (z - b)]]));
    quad(...orient([[s * x, y - b, t * (z - b)], [s * (x - b), y - b, t * z], [s * (x - b), b - y, t * z], [s * x, b - y, t * (z - b)]]));
    for (const q of [-1, 1]) tri(...orient([[s * x, t * (y - b), q * (z - b)], [s * (x - b), t * y, q * (z - b)], [s * (x - b), t * (y - b), q * z]]));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.computeVertexNormals();
  memo.set(key, g);
  return g;
}

export const rock = (() => { const base = new THREE.IcosahedronGeometry(1, 1); return base; })();
// 古鐘輪廓：口在 y=0，頂在 y≈1，半徑口約 0.56
export const bellGeo = (seg = 40) => {
  const pts = [[0.5, 0.03], [0.565, 0], [0.575, 0.03], [0.55, 0.075], [0.515, 0.13], [0.5, 0.145], [0.505, 0.165], [0.485, 0.18], [0.45, 0.28], [0.425, 0.42], [0.432, 0.435], [0.432, 0.46], [0.42, 0.475], [0.405, 0.62], [0.4, 0.68], [0.41, 0.695], [0.405, 0.72], [0.38, 0.76], [0.31, 0.86], [0.2, 0.915], [0.12, 0.93], [0.1, 0.96], [0, 0.965]].map((p) => new THREE.Vector2(...p));
  return new THREE.LatheGeometry(pts, seg);
};
export const linkGeo = new THREE.TorusGeometry(0.075, 0.022, 3, 7);
export function chain(b, x, y0, y1, z, sway = 0.1, s = 1) {
  const n = Math.max(2, Math.round((y1 - y0) / (0.135 * s)));
  for (let i = 0; i <= n; i++) { const t = i / n; b.add('iron', linkGeo, M(x + Math.sin(t * 3.1) * sway, y0 + (y1 - y0) * t, z + Math.sin(t * 2.2) * sway * 0.6, i % 2 ? Math.PI / 2 : 0, 0, 0, [s * 0.85, s * 1.25, s])); }
}
export function chainFloor(b, x, z, a, n, s = 1.2) {
  for (let i = 0; i < n; i++) { a += Math.sin(i * 0.9 + x) * 0.16; x += Math.sin(a) * 0.14 * s; z += Math.cos(a) * 0.14 * s; b.add('iron', linkGeo, M(x, 0.05, z, a, i % 2 ? 0.25 : Math.PI / 2 - 0.2, i % 2 ? 1.2 : 0, s)); }
}
