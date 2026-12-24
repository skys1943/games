// 角色與怪物模型：全部用程式拼出來。帶深色描邊，跟裝備圖示同一種風格。
import * as THREE from 'three';
export const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, ...o });
export const glow = (c, k = 2.4) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), toneMapped: false });
const lineM = new THREE.MeshBasicMaterial({ color: 0x0a0608, side: THREE.BackSide });
lineM.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed += normalize(normal) * 0.024;'); };
// 零件：幾何、材質、位置、縮放、旋轉
function part(p, geo, m, pos = [0, 0, 0], scale = 1, rot = [0, 0, 0], line = true) {
  const o = new THREE.Mesh(geo, m); o.position.set(...pos); if (Array.isArray(scale)) o.scale.set(...scale); else o.scale.setScalar(scale); o.rotation.set(...rot); o.castShadow = !m.isMeshBasicMaterial; p.add(o);
  if (line && !m.isMeshBasicMaterial) o.add(new THREE.Mesh(geo, lineM)); return o;
}
const group = (p, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };
const ball = (r, w = 20, h = 14) => new THREE.SphereGeometry(r, w, h), cap = (r, l) => new THREE.CapsuleGeometry(r, l, 5, 12), cone = (r, h, n = 10) => new THREE.ConeGeometry(r, h, n), cyl = (a, b, h, n = 14) => new THREE.CylinderGeometry(a, b, h, n), box = (x, y, z) => new THREE.BoxGeometry(x, y, z), ring = (r, t, a = Math.PI * 2) => new THREE.TorusGeometry(r, t, 8, 24, a), rock = (r, d = 0) => new THREE.DodecahedronGeometry(r, d), lathe = pts => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 26);
const steel = () => mat(0xb4c0cc, { metalness: 0.55, roughness: 0.35 }), gold = () => mat(0xe0a53c, { metalness: 0.55, roughness: 0.35 }), dark = new THREE.MeshBasicMaterial({ color: 0x0c0709 });
const HALF = Math.PI / 2;

// ---------- 勇者：兜帽遮臉、只露出眼睛，背著比自己還大的背包 ----------
export function buildHero() {
  const g = new THREE.Group(), red = mat(0xa3262c), redD = mat(0x6d151c), tunic = mat(0x3b5878), pants = mat(0x2c2430), boot = mat(0x5a3820), glove = mat(0x7a4d2a), au = gold(), st = steel(), eye = glow(0xffd27a, 2.2);
  const legs = [-0.16, 0.16].map(z => { const l = group(g, 0, 0.5, z); part(l, cap(0.12, 0.16), pants, [0, -0.14, 0]); part(l, ball(0.155), boot, [0.05, -0.39, 0], [1.25, 0.72, 1]); part(l, cyl(0.14, 0.13, 0.12), boot, [0, -0.28, 0]); return l; });
  part(g, lathe([[0, 0.42], [0.4, 0.42], [0.41, 0.47], [0.33, 0.72], [0.27, 0.98], [0.2, 1.1], [0, 1.12]]), tunic); part(g, ring(0.355, 0.045), boot, [0, 0.67, 0], [1, 1, 1.2], [HALF, 0, 0]); part(g, box(0.06, 0.15, 0.17), au, [0.37, 0.67, 0]);
  part(g, box(0.05, 0.36, 0.14), au, [0.375, 0.5, 0], 1, [0, 0, 0.12]);
  const arms = [-0.36, 0.36].map(z => { const a = group(g, 0, 0.98, z); part(a, cap(0.095, 0.2), tunic, [0, -0.17, 0]); part(a, cyl(0.12, 0.1, 0.15), glove, [0, -0.29, 0]); part(a, ball(0.12), glove, [0.02, -0.41, 0]); part(a, ball(0.19, 18, 10), st, [0, 0.02, z * 0.12], [1, 0.8, 1]); part(a, ring(0.165, 0.025), au, [0, -0.045, z * 0.12], 1, [HALF, 0, 0]); return a; });
  const head = group(g, 0.02, 1.47, 0);
  part(head, ball(0.44, 26, 18), red, [-0.03, 0.02, 0], [1, 1.02, 1.02]); part(head, cone(0.27, 0.5, 14), red, [-0.31, 0.33, 0], 1, [0, 0, 1.05]); part(head, ball(0.1), red, [-0.57, 0.44, 0], [1.2, 0.8, 0.8], [0, 0, -0.5]);
  part(head, ball(0.36, 24, 16), dark, [0.13, -0.02, 0], [0.97, 0.94, 0.95]); part(head, ring(0.335, 0.055), redD, [0.235, -0.01, 0], [1, 1.04, 1], [0, HALF, 0]);
  const eyes = [-0.125, 0.125].map(z => part(head, ball(0.066), eye, [0.462, 0.0, z], [0.35, 1.25, 0.85]));
  part(g, ring(0.25, 0.1), redD, [0.02, 1.1, 0], [1, 1, 0.85], [HALF, 0, 0]);
  const scarf = group(g, 0.12, 1.08, 0.27); part(scarf, box(0.15, 0.42, 0.045), redD, [0, -0.2, 0.04], 1, [-0.12, 0, 0.12]); part(scarf, box(0.13, 0.3, 0.045), red, [0.1, -0.15, 0.03], 1, [-0.1, 0, 0.35]);
  // 背包
  const pack = group(g, -0.3, 0.52, 0), hide = mat(0x6b4425), hideD = mat(0x422713), strap = mat(0xa06a38), wood = mat(0x7a4f2b), lampM = glow(0xffa84a, 2.6);
  part(pack, ball(0.56, 24, 18), hide, [-0.42, 0.52, 0], [0.86, 1.06, 1.05]); part(pack, new THREE.SphereGeometry(0.57, 24, 10, 0, Math.PI * 2, 0, 1.15), hideD, [-0.42, 0.62, 0], [0.92, 1.0, 1.1]);
  for (const z of [-0.26, 0.26]) { part(pack, new THREE.TorusGeometry(0.55, 0.045, 6, 26, 2.5), strap, [-0.42, 0.55, z], [0.95, 1.08, 1], [0, 0, 0.95]); part(pack, box(0.05, 0.15, 0.15), au, [-0.9, 0.62, z]); }
  for (const z of [-0.6, 0.6]) { part(pack, ball(0.22), strap, [-0.4, 0.34, z], [1, 1.1, 0.7]); part(pack, new THREE.SphereGeometry(0.23, 16, 8, 0, 6.3, 0, 1.3), hideD, [-0.4, 0.38, z], [1.03, 1, 0.75]); part(pack, ball(0.035), au, [-0.4, 0.36, z * 1.27]); }
  part(pack, cap(0.17, 0.86), mat(0x34557a), [-0.46, 1.32, 0], 1, [HALF, 0, 0]); for (const z of [-0.3, 0.3]) part(pack, ring(0.17, 0.035), strap, [-0.46, 1.32, z]);
  for (const [x, z, a, h, k] of [[-0.12, 0.34, 0.3, 0.62, 0], [-0.68, 0.36, -0.35, 0.5, 1], [-0.22, -0.32, 0.12, 0.72, 0]]) { const w = group(pack, x, 1.02, z); w.rotation.z = -a; if (k) { part(w, cyl(0.035, 0.035, h + 0.2), wood, [0, h / 2, 0]); part(w, ball(0.12), glow(0xb56bff, 1.6), [0, h + 0.18, 0]); part(w, ring(0.13, 0.025), au, [0, h + 0.18, 0]); } else { part(w, cap(0.04, h * 0.5), glove, [0, h * 0.75, 0]); part(w, box(0.34, 0.07, 0.1), au, [0, h * 0.5, 0]); part(w, box(0.13, h * 0.5, 0.05), st, [0, h * 0.25, 0]); part(w, ball(0.065), au, [0, h * 1.1, 0]); } }
  const lamp = group(pack, -0.5, 0.12, 0.74); part(lamp, cyl(0.075, 0.09, 0.17, 10), lampM); part(lamp, cone(0.12, 0.11, 10), au, [0, 0.14, 0]); part(lamp, cyl(0.105, 0.105, 0.035, 10), au, [0, -0.1, 0]); part(lamp, ring(0.05, 0.012), au, [0, 0.22, 0]);
  g.userData = { legs, arms, pack, tunic, eyes, scarf, head }; return g;
}

// ---------- 怪物共用 ----------
// 兇眼：發光眼球、直瞳孔、斜壓的眼皮
function angryEyes(p, x, y, z, r, c, lid) { for (const s of [-1, 1]) { part(p, ball(r), glow(c, 0.85), [x, y, s * z], [0.55, 1, 1]); part(p, ball(r * 0.5), dark, [x - r * 0.5, y - r * 0.05, s * z * 0.96], [0.3, 1.35, 0.5]); part(p, new THREE.SphereGeometry(r * 1.22, 14, 8, 0, 6.3, 0, 1.15), lid, [x + r * 0.02, y + r * 0.12, s * z], [0.72, 1, 1.05], [-s * 0.5, 0, 0.3]); } }
const fang = (p, m, x, y, z, h = 0.12) => part(p, cone(h * 0.36, h, 8), m, [x, y, z], 1, [Math.PI, 0, 0]);
const bone = () => mat(0xdccfae);
function crown(p, y, r) { const c = group(p, 0, y, 0), au = gold(); c.rotation.z = 0.1; part(c, cyl(r, r * 0.86, r * 0.6, 20), au); for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; part(c, cone(r * 0.2, r * 0.75, 6), au, [Math.cos(a) * r * 0.9, r * 0.6, Math.sin(a) * r * 0.9]); part(c, ball(r * 0.1), glow(i % 2 ? 0xff3a4a : 0x4ab4ff, 1.5), [Math.cos(a) * r * 0.98, r * 0.02, Math.sin(a) * r * 0.98]); } return c; }

function slime(g, M, lava) {
  const u = g.userData, b = group(g), B = bone(), lid = mat(M.color.clone().multiplyScalar(0.55)); u.body = b; u.squash = true;
  part(b, lathe([[0, 0], [0.6, 0], [0.7, 0.05], [0.72, 0.18], [0.7, 0.38], [0.63, 0.58], [0.5, 0.76], [0.33, 0.88], [0.17, 0.94], [0.08, 1.02], [0.03, 1.12], [0, 1.14]]), M);
  for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28 + 0.3; part(b, ball(0.15 + (i % 3) * 0.03), M, [Math.cos(a) * 0.62, 0.06, Math.sin(a) * 0.62], [1.1, 0.55, 1.1], [0, 0, 0], false); }
  angryEyes(b, -0.57, 0.56, 0.21, 0.145, lava ? 0xfff07a : 0xf4ff9a, lid);
  part(b, ball(0.2), dark, [-0.64, 0.27, 0], [0.6, 0.55, 1.4]); for (const z of [-0.15, 0.15]) fang(b, B, -0.75, 0.32, z, 0.14); for (const z of [-0.06, 0.06]) part(b, cone(0.035, 0.09, 6), B, [-0.755, 0.21, z]);
  part(b, ball(0.09), mat(0xffffff, { roughness: 0.1, transparent: true, opacity: 0.75 }), [-0.24, 0.84, 0.3], [1.1, 0.45, 1.3], [0.75, 0, 0.5], false);
  if (lava) for (const s of [-1, 1]) { const h = group(b, 0.02, 0.76, s * 0.42); h.rotation.x = s * 0.7; part(h, cone(0.13, 0.5, 9), mat(0x2a1614), [0, 0.22, 0]); part(h, cone(0.06, 0.18, 8), glow(0xff7a2a), [0, 0.43, 0]); }
  else { part(b, ball(0.09), B, [0.3, 0.72, 0.28], [1, 0.9, 1]); part(b, cap(0.035, 0.22), B, [0.4, 0.45, 0.42], 1, [0.5, 0, 0.8]); }
  return lava ? 1.05 : 1.06;
}
function wingShape() { const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(0.28, 0.42); s.quadraticCurveTo(0.75, 0.52, 1.18, 0.2); s.quadraticCurveTo(0.96, 0.12, 0.92, -0.22); s.quadraticCurveTo(0.72, -0.04, 0.6, -0.34); s.quadraticCurveTo(0.42, -0.1, 0.24, -0.34); s.quadraticCurveTo(0.14, -0.14, 0, -0.2); return new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false, curveSegments: 8 }); }
function bat(g, M) {
  const u = g.userData, b = group(g, 0, 1.35, 0), B = bone(), web = mat(M.color.clone().multiplyScalar(0.62)), belly = mat(M.color.clone().lerp(new THREE.Color(0xd8b0a0), 0.45)), lid = mat(M.color.clone().multiplyScalar(0.5)); u.body = b; u.wings = [];
  part(b, ball(0.42, 24, 18), M, [0, 0, 0], [0.95, 1, 1]); part(b, ball(0.3), belly, [-0.14, -0.14, 0], [0.9, 0.95, 1], [0, 0, 0], false);
  for (let i = 0; i < 6; i++) part(b, cone(0.08, 0.22, 6), M, [0.06 - i * 0.03, 0.4 - Math.abs(i - 2.5) * 0.03, (i - 2.5) * 0.07], 1, [(i - 2.5) * 0.2, 0, -0.2], false);
  for (const s of [-1, 1]) { const e = group(b, 0.02, 0.3, s * 0.24); e.rotation.x = s * 0.45; part(e, cone(0.17, 0.48, 12), M, [0, 0.2, 0], [0.55, 1, 1]); part(e, cone(0.11, 0.34, 10), belly, [-0.06, 0.18, 0], [0.4, 1, 1], [0, 0, 0], false);
    const w = group(b, 0.05, 0.08, s * 0.32), k = group(w); k.rotation.y = s > 0 ? -HALF : HALF; const sh = part(k, wingShape(), web, [0, 0, -0.015]); sh.material.side = THREE.DoubleSide; for (const [x, y, l, a] of [[0.15, 0.21, 0.46, -0.58], [0.7, 0.4, 0.9, -1.8]]) part(k, cap(0.03, l), M, [x, y, 0.02], 1, [0, 0, a], false); u.wings.push([w, s]);
    part(b, cone(0.04, 0.13, 6), B, [-0.06, -0.45, s * 0.13], 1, [Math.PI, 0, 0]); }
  angryEyes(b, -0.36, 0.07, 0.155, 0.115, 0xff5a52, lid); part(b, ball(0.05), mat(0x2a1420), [-0.42, -0.05, 0], [0.7, 0.7, 1.2]); part(b, ball(0.13), dark, [-0.36, -0.19, 0], [0.5, 0.55, 1.25]); for (const z of [-0.085, 0.085]) fang(b, B, -0.425, -0.17, z, 0.15);
  return 1.75;
}
function skeleton(g, M) {
  const u = g.userData, b = group(g), iron = mat(0x6d6660, { metalness: 0.5, roughness: 0.55 }), rust = mat(0x7a3f28, { metalness: 0.3 }), cloth = mat(0x4a1f2a), eye = glow(0xff5a2a, 2.2); u.body = b; u.legs = []; u.swing = [];
  for (const s of [-1, 1]) { const l = group(b, 0.02, 0.56, s * 0.15); part(l, cap(0.055, 0.17), M, [0, -0.13, 0]); part(l, ball(0.075), M, [0, -0.27, 0]); part(l, cap(0.05, 0.12), M, [0, -0.38, 0]); part(l, ball(0.09), M, [-0.06, -0.5, 0], [1.4, 0.6, 0.9]); u.legs.push(l); }
  part(b, ball(0.17), M, [0, 0.6, 0], [0.85, 0.6, 1.25]); part(b, lathe([[0.2, 0], [0.3, -0.26], [0.27, -0.3], [0.18, 0]]), cloth, [0, 0.63, 0]); part(b, cap(0.05, 0.4), M, [0.04, 0.84, 0]);
  for (const [y, r] of [[0.76, 0.17], [0.87, 0.215], [0.98, 0.23]]) part(b, ring(r, 0.034), M, [0, y, 0], [0.85, 1.1, 1], [HALF, 0, 0]); part(b, cap(0.045, 0.42), M, [0, 1.08, 0], 1, [HALF, 0, 0]);
  const h = group(b, -0.03, 1.42, 0); u.head = h; part(h, ball(0.31, 24, 18), M, [0.02, 0.06, 0], [1.05, 0.98, 0.98]); part(h, box(0.3, 0.15, 0.33), M, [-0.11, -0.2, 0]); part(h, box(0.24, 0.09, 0.27), M, [-0.12, -0.325, 0], 1, [0, 0, 0.12]);
  for (const s of [-1, 1]) { part(h, ball(0.095), dark, [-0.25, 0.02, s * 0.125], [0.6, 1, 1]); part(h, ball(0.05), eye, [-0.287, 0.01, s * 0.125], [0.5, 1, 1]); part(h, cap(0.035, 0.12), M, [-0.285, 0.12, s * 0.13], 1, [HALF + s * 0.45, 0, 0], false); } part(h, cone(0.04, 0.08, 3), dark, [-0.3, -0.085, 0]); for (let i = -2; i <= 2; i++) part(h, box(0.02, 0.07, 0.012), dark, [-0.265, -0.245, i * 0.055]);
  part(h, new THREE.SphereGeometry(0.345, 22, 10, 0, 6.3, 0, 1.3), iron, [0.05, 0.13, 0], 1, [0, 0, -0.2]); part(h, ring(0.335, 0.035), rust, [0.03, 0.21, 0], 1, [HALF, 0.2, 0]); for (const s of [-1, 1]) part(h, cone(0.065, 0.34, 8), bone(), [0.05, 0.34, s * 0.34], 1, [s * 0.65, 0, 0]);
  for (const s of [-1, 1]) { const a = group(b, 0, 1.08, s * 0.29); part(a, ball(0.1), iron, [0, 0.02, 0], [1.2, 0.9, 1.2]); part(a, cap(0.045, 0.16), M, [-0.05, -0.14, 0], 1, [0, 0, -0.35]); part(a, cap(0.042, 0.15), M, [-0.2, -0.27, 0], 1, [0, 0, -1.15]); part(a, ball(0.07), M, [-0.32, -0.31, 0]);
    if (s > 0) { const w = group(a, -0.33, -0.3, 0); w.rotation.z = 1.15; w.rotation.x = 0.25; part(w, box(0.13, 0.72, 0.045), iron, [0, 0.48, 0]); part(w, cone(0.09, 0.18, 4), iron, [0, 0.92, 0], [1, 1, 0.35]); part(w, box(0.32, 0.07, 0.1), rust, [0, 0.12, 0]); part(w, cap(0.035, 0.14), cloth, [0, 0, 0]); u.swing.push(a); }
    else { part(a, cyl(0.27, 0.27, 0.06, 20), mat(0x5b3a24), [-0.38, -0.25, -0.04], 1, [0, 0, HALF]); part(a, ring(0.27, 0.035), iron, [-0.4, -0.25, -0.04], 1, [0, HALF, 0]); part(a, ball(0.08), iron, [-0.42, -0.25, -0.04]); } }
  return 1.82;
}
function golem(g, M) {
  const u = g.userData, b = group(g), D = mat(M.color.clone().multiplyScalar(0.72), { flatShading: true }), moss = mat(0x5a7a3a, { flatShading: true }), core = glow(0xffa030, 2.2); M.flatShading = true; u.body = b; u.swing = []; u.legs = [];
  for (const s of [-1, 1]) { const l = group(b, 0, 0.45, s * 0.32); part(l, rock(0.22), D, [0, -0.1, 0], [1, 1.1, 1]); part(l, rock(0.25), M, [-0.05, -0.32, 0], [1.25, 0.6, 1.05]); u.legs.push(l); }
  part(b, rock(0.62, 1), M, [0, 1.02, 0], [0.88, 0.92, 1.12]); part(b, rock(0.4), D, [0.05, 0.6, 0], [0.95, 0.7, 1.15]); part(b, rock(0.3), D, [0.3, 1.38, 0.15]); part(b, rock(0.22), moss, [0.12, 1.55, -0.25], [1.4, 0.45, 1.2]);
  part(b, new THREE.OctahedronGeometry(0.17), core, [-0.55, 1.02, 0], [0.5, 1.2, 0.9]); for (const [y, z, a] of [[1.24, 0.2, 0.7], [1.22, -0.2, -0.7], [0.82, 0.2, -0.6], [0.82, -0.2, 0.6]]) part(b, box(0.03, 0.22, 0.035), core, [-0.515, y, z], 1, [a, 0, y > 1 ? -0.3 : 0.3]);
  const h = group(b, -0.24, 1.62, 0); u.head = h; part(h, rock(0.28), M, [0, 0, 0], [1, 0.88, 1.12]); part(h, box(0.16, 0.1, 0.5), D, [-0.19, 0.09, 0], 1, [0, 0, 0.15]); part(h, box(0.2, 0.12, 0.34), D, [-0.15, -0.16, 0]); for (const s of [-1, 1]) part(h, ball(0.05), core, [-0.27, -0.015, s * 0.12], [0.6, 0.8, 1.3]); part(h, rock(0.14), moss, [0.08, 0.22, 0.08], [1.4, 0.45, 1.3]);
  for (const s of [-1, 1]) { const a = group(b, 0, 1.3, s * 0.72); part(a, rock(0.32), M, [0, 0.02, 0]); part(a, rock(0.2), D, [-0.05, -0.33, s * 0.07], [1, 1.2, 1]); part(a, rock(0.33), M, [-0.14, -0.72, s * 0.08], [1, 1.05, 0.95]); for (let i = -1; i <= 1; i++) part(a, rock(0.1), D, [-0.38, -0.82, s * 0.08 + i * 0.16]); part(a, box(0.03, 0.2, 0.035), core, [-0.3, 0.02, 0], 1, [s * 0.5, 0, 0]); if (s > 0) part(a, rock(0.2), moss, [0.02, 0.26, 0], [1.3, 0.4, 1.2]); u.swing.push(a); }
  return 1.92;
}
function abyssEye(g, M) {
  const u = g.userData, b = group(g, 0, 1.15, 0), D = mat(M.color.clone().multiplyScalar(0.55)), iris = glow(0x2affb4, 0.62); u.body = b; u.tent = []; u.float = true;
  part(b, ball(0.68, 32, 24), M); part(b, ball(0.55, 28, 20), mat(0xe9dfd0, { roughness: 0.2 }), [-0.21, 0, 0]); part(b, ball(0.3, 24, 16), iris, [-0.69, 0, 0], [0.4, 1, 1]); part(b, ball(0.17), dark, [-0.785, 0, 0], [0.3, 1.45, 0.55]); part(b, ball(0.05), glow(0xffffff, 1.6), [-0.84, 0.13, 0.09]);
  for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28; part(b, cap(0.012, 0.13), mat(0xb02a3a), [-0.6, Math.sin(a) * 0.4, Math.cos(a) * 0.4], 1, [a - HALF, 0, 0], false); }
  for (const [s, r] of [[1, -0.25], [-1, 0.2]]) part(b, new THREE.SphereGeometry(0.73, 26, 10, 0, 6.3, 0, 0.92), M, [0, 0, 0], [1, s, 1], [0, 0, r + (s > 0 ? 0.45 : -0.35)]);
  for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28, t = group(b, 0.25 + Math.cos(a) * 0.12, Math.sin(a) * 0.55, Math.cos(a) * 0.55); t.rotation.x = a - HALF + Math.PI; let p = t; for (let k = 0; k < 4; k++) { p = group(p, 0, k ? 0.2 : 0, 0); p.rotation.z = -0.16; part(p, cap(0.095 - k * 0.02, 0.16), k % 2 ? D : M, [0, 0.1, 0], 1, [0, 0, 0], false); u.tent.push([p, i + k * 0.7]); } part(p, ball(0.055), iris, [0, 0.25, 0]); }
  return 1.72;
}
export const MOB_COL = [0x58b84c, 0x7a4fae, 0xd9cdb0, 0x857d74];
// 回傳的 userData.mat 是本體材質，受擊、中毒時改它的發光色
export function buildMob(kind, theme = 0, boss = false) {
  const lava = boss && theme === 4, eye = boss && theme === 5, g = new THREE.Group(), c = eye ? new THREE.Color(0x3a5a6a) : lava ? new THREE.Color(0xd9501a) : new THREE.Color(MOB_COL[kind]).offsetHSL(kind === 2 ? 0 : theme * 0.06, 0, 0);
  const M = mat(c, kind === 0 ? { roughness: 0.16 } : { roughness: 0.8 }); g.userData.mat = M; const top = eye ? abyssEye(g, M) : [slime, bat, skeleton, golem][kind](g, M, lava);
  if (boss) { crown(kind === 2 ? g.userData.head : g.userData.body, kind === 2 ? 0.46 : kind === 3 ? 1.95 : eye ? 0.78 : kind === 1 ? 0.52 : 1.02, 0.23); if (kind === 3) g.userData.body.children.at(-1).position.x = -0.22; }
  g.userData.top = top; return g;
}
