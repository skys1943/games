// 房間機關的畫面：裂谷冷霧、懸鐘、石棺、長明燈、兩道門。
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bake, chamfer, linkGeo, rock, M } from './stage-build.js';
import { NOISE, G, C } from './fx-batch.js';
import { CELL } from './fx-particles.js';
import { pool, bellMesh } from './fx-props.js';
import { grateGeos, REWARD_COLOR, DOOR_X, DOOR_Z } from './stage-rooms.js';

const TAIL = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>', R = Math.random, TAU = Math.PI * 2;
const rr = (a, b) => a + R() * (b - a), clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), sm = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const FOGV = { value: 0 }, CYAN = [0.6, 2.4, 3.6], LILAC = [2.0, 1.5, 3.4]; // 谷霧與墜落的光：第三座墓換成灰紫
const PIVOT = 5.6, BS = 1.62; // 鐘的吊點高度與大小

function hangBell() {
  const b = bellMesh(28).applyMatrix4(M(0, 0.62 - PIVOT, 0, 0, 0, 0, BS)), parts = [b];
  const y0 = 0.62 + BS * 1.06 - PIVOT, n = 17;
  for (let i = 0; i <= n; i++) parts.push(bake(linkGeo, 'bronze', { m: M(0, y0 + (-y0 + 0.6) * i / n, 0, i % 2 ? Math.PI / 2 : 0, 0, 0, [1.7, 2.1, 1.9]), tint: 0.55 }));
  parts.push(bake(new THREE.SphereGeometry(0.15, 10, 8), 'bronze', { m: M(0, 0.58 - PIVOT, 0), tint: 0.6 }), bake(new THREE.CylinderGeometry(0.03, 0.03, 0.7, 6), 'bronze', { m: M(0, 0.95 - PIVOT, 0), tint: 0.5 }));
  return mergeGeometries(parts);
}
function coffinGeos() {
  const slab = (g, m, o) => bake(g, 'slab', { m, ...o }), box = (w, h, d, x, y, z, o = {}, ry = 0, rx = 0, rz = 0) => slab(chamfer(w, h, d, 0.06), M(x, y, z, ry, rx, rz), { tint: 1.25, ...o });
  const lidShape = (m, o) => { const s = new THREE.Shape([[-0.5, -1.3], [0.5, -1.3], [0.7, 0.5], [0.42, 1.3], [-0.42, 1.3], [-0.7, 0.5]].map((p) => new THREE.Vector2(...p))); const g = new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1 }); g.rotateX(-Math.PI / 2); return slab(g, m, o); };
  const body = [box(1.44, 0.24, 2.75, 0, 0.18, 0)];
  for (const s of [-1, 1]) { body.push(box(0.18, 0.62, 2.5, s * 0.6, 0.55, 0)); for (let i = -2; i <= 2; i++) body.push(box(0.1, 0.56, 0.2, s * 0.7, 0.55, i * 0.54, { tint: 0.85 })); body.push(box(1.1, 0.62, 0.18, 0, 0.55, s * 1.2)); }
  const lid = [lidShape(M(0, 0, 0), { tint: 1.7 }), slab(new THREE.SphereGeometry(0.2, 10, 7), M(0, 0.24, -0.82, 0, 0, 0, [1, 0.7, 1.2]), { tint: 1.7 }), box(0.58, 0.18, 0.95, 0, 0.23, -0.14, { tint: 1.7 }), box(0.4, 0.15, 0.95, 0, 0.22, 0.72, { tint: 1.7 }), box(0.13, 0.1, 1.3, 0, 0.36, 0.1, { tint: 1.5 }), box(0.46, 0.09, 0.12, 0, 0.36, -0.36, { tint: 1.5 })];
  // 破掉：蓋子斷成兩截、牆塌、碎塊
  const br = [box(1.44, 0.24, 2.75, 0, 0.14, 0, { tint: 0.9 }), box(0.18, 0.5, 1.1, -0.62, 0.4, -0.75, { tint: 1 }), box(0.18, 0.34, 0.7, 0.62, 0.34, 0.9, { tint: 1 }), box(1.1, 0.4, 0.18, 0, 0.36, -1.22, { tint: 1 }), box(0.18, 0.6, 1.2, 0.98, 0.14, -0.5, { tint: 1.1 }, 0.3, 0, 1.45), box(0.18, 0.6, 1.0, -1.02, 0.12, 0.65, { tint: 1.1 }, -0.4, 0, 1.5)];
  br.push(box(1.15, 0.17, 1.15, 0.12, 0.52, -0.55, { tint: 1.5, jitter: 0.08 }, 0.35, 0.28, 0.3), box(1.05, 0.17, 1.05, -0.35, 0.36, 0.72, { tint: 1.5, jitter: 0.08 }, -0.5, -0.22, -0.32));
  for (let i = 0; i < 16; i++) { const a = i * 2.4, d = 0.5 + (i * 0.618 % 1) * 1.1, s = 0.09 + (i * 0.37 % 1) * 0.17; br.push(slab(rock, M(Math.sin(a) * d, s * 0.5 + (d < 0.7 ? 0.22 : 0), Math.cos(a) * d * 1.3, a, a, 0, s), { jitter: 0.35, tint: 1.1 })); }
  // 裂縫：蓋上幾道發光的折線
  const cr = [], seg = (x0, z0, x1, z1, w) => { const L = Math.hypot(x1 - x0, z1 - z0); const g = new THREE.PlaneGeometry(w, L).rotateX(-Math.PI / 2); g.applyMatrix4(M((x0 + x1) / 2, 0.235, (z0 + z1) / 2, Math.atan2(x1 - x0, z1 - z0))); cr.push(g.toNonIndexed()); };
  for (const P of [[[-0.66, 0.5], [-0.36, 0.36], [-0.3, 0.1], [0.31, -0.02], [0.4, -0.2], [0.62, -0.28]], [[-0.55, -0.9], [-0.3, -0.62], [-0.33, -0.3]], [[0.35, 1.28], [0.28, 0.95], [0.38, 0.6], [0.55, 0.42]], [[0.45, -1.2], [0.33, -0.85], [0.56, -0.62]]]) for (let i = 1; i < P.length; i++) seg(...P[i - 1], ...P[i], 0.032);
  return { body: mergeGeometries(body), lid: mergeGeometries(lid), broken: mergeGeometries(br), crack: mergeGeometries(cr) };
}

export function createRoomFx(X) {
  const { scene, stage, time, parts, gnd, cards } = X, M_ = stage.mats;
  // ── 裂谷裡的冷霧：四層平面
  const layers = [-1.1, -1.9, -2.9, -4.2], fogGeo = new THREE.BufferGeometry(), fogPos = new Float32Array(4 * layers.length * 6 * 3);
  fogGeo.setAttribute('position', new THREE.BufferAttribute(fogPos, 3));
  const fog = new THREE.Mesh(fogGeo, new THREE.ShaderMaterial({
    uniforms: { time, vio: FOGV }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float time, vio; varying vec3 vP;${NOISE}
void main(){ float d = clamp((-vP.y - 1.0) / 3.2, 0.0, 1.0); vec2 q = vP.xz * mix(0.55, 0.3, d); float n = fbm(q + vec2(time * mix(0.13, 0.05, d), vP.y * 3.0 + time * 0.04)), m = fbm(q * 2.1 - vec2(time * 0.1, 0.0) + n);
 float a = smoothstep(0.36, 0.78, n * 0.65 + m * 0.5) * mix(0.42, 0.95, d); float vein = smoothstep(0.62, 0.9, fbm(q * 1.4 + vec2(-time * 0.06, 4.0)) + d * 0.22);
 vec3 c = mix(vec3(0.012, 0.03, 0.05), vec3(0.015, 0.25, 0.42), d) * (0.25 + 1.2 * m) + vec3(0.09, 0.75, 1.1) * vein * mix(0.0, 0.8, d); c = mix(c, vec3(dot(c, vec3(0.3, 0.4, 0.3))) * vec3(0.95, 0.72, 1.5), vio); gl_FragColor = vec4(c, a);${TAIL} }`,
  }));
  fog.frustumCulled = false; fog.renderOrder = 3; fog.visible = false; scene.add(fog);
  let pitKey = null;
  const setPits = (P) => {
    fogPos.fill(0); let o = 0;
    for (const y of [...layers].reverse()) for (const q of P) { for (const [x, z] of [[q.x0, q.z0], [q.x0, q.z1], [q.x1, q.z0], [q.x1, q.z0], [q.x0, q.z1], [q.x1, q.z1]]) { fogPos[o++] = x; fogPos[o++] = y; fogPos[o++] = z; } }
    fogGeo.attributes.position.needsUpdate = true; fogGeo.setDrawRange(0, o / 3); fog.visible = P.length > 0;
  };
  // ── 懸鐘、石棺
  const hang = pool(scene, hangBell(), M_.bronze, 6, { colors: true }), cg = coffinGeos();
  const body = pool(scene, cg.body, M_.slab, 8), lid = pool(scene, cg.lid, M_.slab, 8), broken = pool(scene, cg.broken, M_.slab, 8);
  const crack = pool(scene, cg.crack, new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }), 8, { cast: false, colors: true });
  const hits = new Map(); // 機關 id → 最近一次受擊的時間
  // ── 門：鐵柵、門內的光、菁英爪痕
  const grate = pool(scene, mergeGeometries(grateGeos().map(([g, m]) => bake(g, 'iron', { m, tint: 1.9 }))), M_.iron, 2);
  const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  const doors = [-1, 1].map((sd, i) => {
    const u = { time, c: { value: new THREE.Color() }, k: { value: 0 }, s: { value: i * 3.7 }, ek: { value: 0 } };
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.5), new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: `uniform float time, k, s; uniform vec3 c; varying vec2 vUv;${NOISE}
void main(){ vec2 p = (vUv - vec2(0.5, 0.42)) * vec2(2.6, 3.5); float r = length(p * vec2(1.0, 0.72)); float n = fbm(vec2(p.x * 1.4 + s, r * 1.8 - time * 0.55)), m = fbm(p * 1.5 + vec2(s, -time * 0.4));
 float g = exp(-r * 1.15) * (0.55 + 1.1 * n) + 0.5 * exp(-r * r * 5.0); float ray = pow(max(0.0, vn(vec2(p.x * 3.2 + s, time * 0.25)) - 0.35), 1.5) * (1.0 - vUv.y) * 1.6; vec3 col = c * (g * 1.15 + ray + smoothstep(0.55, 0.9, m) * 0.35) + vec3(max(c.r, max(c.g, c.b))) * exp(-r * r * 9.0) * 0.35; gl_FragColor = vec4(col * k + vec3(0.004, 0.006, 0.01), 1.0);${TAIL} }` }));
    m.position.set(sd * DOOR_X, 1.75, DOOR_Z - 1.1); scene.add(m);
    const e = new THREE.Mesh(new THREE.PlaneGeometry(4.1, 4.4), new THREE.ShaderMaterial({ uniforms: { time, k: u.ek, s: u.s }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, vertexShader: VS, fragmentShader: `uniform float time, k, s; varying vec2 vUv;${NOISE}
void main(){ vec2 p = (vUv - 0.5) * vec2(4.1, 4.4); float a = 0.0, h = 0.0; for (int i = 0; i < 4; i++) { float o = (float(i) - 1.5) * 0.55; float x = p.x - o - p.y * 0.42 + sin(p.y * 1.7 + float(i)) * 0.12 + (vn(vec2(p.y * 5.0, float(i) + s)) - 0.5) * 0.16; float len = smoothstep(1.95, 0.9, abs(p.y - 0.1 + 0.2 * o)); float w = 0.19 * len + 1e-4; float c = smoothstep(w, w * 0.25, abs(x)) * step(0.02, len); a = max(a, c); h = max(h, smoothstep(w * 0.5, 0.0, abs(x)) * len); }
 gl_FragColor = vec4(vec3(0.32, 0.008, 0.008) + vec3(1.1, 0.02, 0.02) * h * (0.75 + 0.25 * sin(time * 2.6)), a * k);${TAIL} }` }));
    e.position.set(sd * DOOR_X, 2.2, DOOR_Z + 0.27); e.renderOrder = 4; e.visible = false; scene.add(e);
    return { sd, u, marks: e, open: 0, elite: 0, c: [1, 1, 1] };
  });

  const falls = [];
  function event(e, g) {
    const { x, z } = e, GOLD = X.GOLD;
    switch (e.type) {
      case 'bellHit': {
        hits.set(e.id, time.value);
        X.wave(x, z, 0.8, 3.7, 0.4, GOLD, 1.5); X.wave(x, z, 0.5, 3.4, 0.6, GOLD, 0.8, 0.6, 0.12);
        X.decal(G.RING, x, z, { sx: 3.9, c: GOLD.map((v) => v * 1.3), dur: 0.45, p: 0.25, grow: 1 }); X.decal(G.RUNE, x, z, { sx: 3.5, c: GOLD, dur: 1.2, y: 0.05 }); X.decal(G.GLOW, x, z, { sx: 3.6, c: GOLD, dur: 0.6, a: 0.6 });
        X.sparks(x, 1.3, z, GOLD, 26, 8, 0.1, 0.5); X.flare(x, 1.4, z, GOLD, 2.4, 0.16); X.light(x, 1.6, z + 0.6, GOLD, 90, 0.7, 14); X.dust(x, z, 1.4, 10, 4, [0.24, 0.2, 0.14], 0.45, 1); break;
      }
      case 'coffinHit': hits.set(e.id, time.value); X.sparks(x, 0.9, z, X.GREEN, 9, 5, 0.09, 0.4); X.dust(x, z, 0.7, 5, 2.4, [0.17, 0.2, 0.17], 0.5, 0.8); X.debris('stone', x, 0.9, z, 4, 4, 0.15); break;
      case 'coffinBreak': X.explode(x, z, 2.1, X.GREEN, 1); X.debris('stone', x, 0.7, z, 24, 7, 0.36, 1.1, 2.8); X.dust(x, z, 0.8, 22, 5, [0.2, 0.24, 0.2], 0.6, 1.8); X.debris('bone', x, 0.8, z, 9, 5, 0.16); for (let i = 0; i < 4; i++) X.card(C.WISP, x + rr(-0.6, 0.6), 0, z + rr(-0.9, 0.9), { w: rr(1, 1.6), h: rr(2.4, 4), c: [0.1, 0.6, 0.22], hot: 0.4, a: 0.8, dur: rr(0.8, 1.4), grow: 0.5 }); break;
      case 'lampHit': hits.set('lamp', time.value); X.flare(x, 2.2, z, X.FIRE, 1.6, 0.14); X.sparks(x, 2.1, z, X.FIRE, 12, 5, 0.1, 0.6); break;
      case 'lampOut': X.wave(x, z, 0.6, 15, 1, [0.35, 0.3, 0.3], 1.4, 0.8); X.sparks(x, 2.1, z, X.FIRE, 50, 7, 0.12, 1.3, 5); X.dust(x, z, 0.5, 26, 4, [0.1, 0.1, 0.11], 0.8, 2.6); for (let i = 0; i < 4; i++) X.card(C.WISP, x + rr(-0.3, 0.3), 1.8, z, { w: 1.6, h: rr(3, 5), c: [0.12, 0.12, 0.14], hot: 0.8, a: 0.9, dur: rr(1.4, 2.6), grow: 0.6 }); break;
      case 'fall': X.dust(x, z, 0.4, 6, 1.6, [0.14, 0.17, 0.2], 0.5, 0.8); X.debris('stone', x, 0, z, 3, 2.4, 0.14); { const q = (g.arena.pits || []).find((o) => x > o.x0 - 0.6 && x < o.x1 + 0.6 && z > o.z0 - 0.6 && z < o.z1 + 0.6); falls.push({ x, z: q ? (q.z0 + q.z1) / 2 - 0.3 : z, t: 0 }); } break;
      case 'heal': { const c = REWARD_COLOR.heal; X.decal(G.RUNE, x, z, { sx: 2, c, dur: 1.2, y: 0.05 }); X.light(x, 1.6, z, c, 34, 0.9, 9); for (let i = 0; i < 26; i++) { const a = R() * TAU, d = rr(0.3, 1.2); parts.emit(x + Math.cos(a) * d, rr(0, 0.5), z + Math.sin(a) * d, 0, rr(1.2, 3), 0, rr(0.7, 1.3), 0.12, 0.03, CELL.GLOW, 4, 0.5, 0.6, 1, 1, 0, 0.6); } break; }
      case 'doors': for (const d of g.doors || []) { X.sparks(d.x, 2.4, DOOR_Z + 0.4, GOLD, 14, 4, 0.08, 0.6); X.dust(d.x, DOOR_Z + 0.6, 0.8, 8, 2); } break;
      default:
    }
  }
  function update(g, dt, opt) {
    const t = time.value, now = (id) => t - (hits.get(id) ?? -99);
    const pits = stage.pits, F = g.tomb === 3 ? LILAC : CYAN; FOGV.value = g.tomb === 3 ? 1 : 0; if (pitKey !== pits) { pitKey = pits; setPits(pits); }
    for (const q of pits) {
      const x0 = Math.max(q.x0, -15), x1 = Math.min(q.x1, 15);
      if (dt > 0 && R() < dt * 5) X.card(C.WISP, rr(x0, x1), -2.2, rr(q.z0 + 0.4, q.z1 - 0.3), { w: rr(1.6, 2.8), h: rr(2.2, 3.2), c: g.tomb === 3 ? [0.075, 0.055, 0.13] : [0.025, 0.085, 0.13], hot: 0.12, a: 0.6, dur: rr(1.6, 2.6) });
      if (dt > 0 && R() < dt * 7) parts.emit(rr(x0, x1), -2, rr(q.z0, q.z1), rr(-0.2, 0.2), rr(0.8, 1.9), 0, rr(1.6, 2.6), 0.07, 0.02, CELL.GLOW, F[0], F[1], F[2], 0.9, 1, 0, 0.2);
    }
    for (let i = falls.length - 1; i >= 0; i--) { const f = falls[i]; f.t += dt; if (f.t > 0.7) { falls.splice(i, 1); parts.emit(f.x, -2, f.z, 0, 0.6, 0, 0.5, 1.0, 2.2, CELL.GLOW, F[0] * 0.4, F[1] * 0.42, F[2] * 0.47, 0.9, 1, 0, 0); for (let k = 0; k < 6; k++) parts.emit(f.x + rr(-0.5, 0.5), -1.8, f.z + rr(-0.4, 0.4), rr(-0.6, 0.6), rr(2, 4), 0, 0.8, 0.12, 0.02, CELL.GLOW, F[0], F[1], F[2], 1, 1, 0, 0.5); } }

    for (const p of [hang, body, lid, broken, crack]) p.begin();
    for (const p of opt.menu ? [] : g.arena.props || []) {
      const h = now(p.id), hot = Math.exp(-h * 2.6);
      if (p.kind === 'bell') {
        const cd = clamp((p.cd || 0) / 6), rdy = p.cd > 0 ? 0 : 1, sw = Math.exp(-h * 0.75) * 0.13, k = 0.42 + rdy * 1.1 + hot * 5, c = X.GOLD;
        hang.put(p.x, PIVOT, p.z, Math.sin(h * 5.2) * sw + Math.sin(t * 0.9 + p.x) * 0.008, p.x, Math.cos(h * 4.6) * sw * 0.8, 1, 1, 1, k * 1.5, k * (1.02 + hot * 0.3), k * 0.62);
        gnd.put(G.RUNE, p.x, p.z, 0, 1.75, 1.75, 0, 0, c[0], c[1], c[2], rdy ? 0.5 + 0.12 * Math.sin(t * 2.2 + p.x) : 0.1, 0.11, 0, 2);
        if (rdy) gnd.put(G.GLOW, p.x, p.z, 0, 2.4, 2.4, 0, 0, c[0], c[1], c[2], 0.26, 0.1); else gnd.put(G.CONE, p.x, p.z, 0, 1.5, 1.5, 1, TAU * (1 - cd), c[0], c[1], c[2], 0.35, 0.1, 0, 1);
        if (h < 1.2) for (let i = 0; i < 3; i++) { const q = 0.6 + ((h * 1.6 + i / 3) % 1) * 3.2; gnd.put(G.RING, p.x, p.z, 0, q, q, 0, 0.12, c[0], c[1], c[2], (1 - h / 1.2) * 0.8, 0.1); }
      } else if (p.kind === 'coffin') {
        const ry = Math.sin(p.x * 3 + p.z) * 0.12, gr = X.GREEN;
        if (p.dead) { broken.put(p.x, 0.05, p.z, 0, ry, 0, 1); gnd.put(G.SCORCH, p.x, p.z, 0, 1.9, 1.9, 0, 0.25, gr[0], gr[1], gr[2], 0.9, 0.12, 0, p.id % 7); continue; }
        const dmg = 1 - clamp(p.hp / (p.hpMax || 1)), j = Math.exp(-h * 9) * 0.05, jx = Math.sin(h * 90) * j, soon = sm(1.1, 0, p.next ?? 9), lift = 0.05 + soon * 0.14 + Math.sin(t * 34) * 0.018 * soon + j;
        const L = [p.x + jx + 0.1 + soon * 0.18, 0.92 + lift, p.z + 0.06, 0, ry + 0.09 + soon * 0.12, dmg * 0.05 + soon * 0.05, 1, 1, 1];
        body.put(p.x + jx, 0.05, p.z, 0, ry, 0, 1); lid.put(...L);
        const cr = clamp(dmg * 1.6 + hot * 0.5) * (1.2 + hot * 4 + 0.3 * Math.sin(t * 5 + p.x)); if (cr > 0.06) crack.put(...L, gr[0] * cr * 1.1, gr[1] * cr * 1.15, gr[2] * cr);
        gnd.put(G.GLOW, p.x, p.z, 0, 1.7, 2.1, 0, 0, gr[0], gr[1], gr[2], 0.13 + soon * 0.5 + hot * 0.4, 0.13);
        cards.put(C.WISP, p.x, 0.7, p.z + 0.1, 1.5, 1.1 + soon * 1.2, 0.06, 0.4 + soon * 0.4, 0.14, 0.55, 0.12, p.id % 9);
        if (dt > 0 && R() < dt * (3 + soon * 20)) parts.emit(p.x + rr(-0.7, 0.7), 0.9, p.z + rr(-1.2, 1.2), 0, rr(0.6, 1.6), 0, 1.1, 0.09, 0.02, CELL.GLOW, 0.5, 2.8, 0.9, 1, 1, 0, 0.4);
      } else if (p.kind === 'lamp') {
        const k = stage.lampK, hit = Math.exp(-now('lamp') * 6), dm = opt.dim ? 0.5 : 1, c = X.GOLD;
        if (k > 0.03) {
          const s = (0.45 + 0.75 * k) * (1 - hit * 0.3);
          for (const [dx, dz, w, q, sd] of [[0, 0.1, 2.3, 3.0, 1], [-0.34, 0, 1.4, 2.0, 5], [0.36, 0.04, 1.3, 1.9, 8], [0, 0.3, 1.5, 1.6, 12]]) cards.put(C.FLAME, p.x + dx, 1.82, p.z + dz, w * s, q * s, 2.0, 0.92, 0.26, 0.95 * dm, 1.1, sd);
          parts.emit(p.x, 2.6, p.z, 0, 0, 0, 0.02 + dt, 5 * s, 5 * s, CELL.GLOW, 0.4, 0.17, 0.04, 0.4 * k * dm, 1, 0, 0);
          if (dt > 0 && R() < dt * 16 * k) parts.emit(p.x + rr(-0.5, 0.5), 2.4, p.z, rr(-0.5, 0.5), rr(1.2, 3), rr(-0.5, 0.5), rr(1, 2), 0.09, 0.02, CELL.GLOW, 4.5, 1.9, 0.4, 1, 1, -0.4, 0.4);
        }
        gnd.put(G.RUNE, p.x, p.z, 0, 2.5, 2.5, 0, 0, c[0], c[1], c[2], 0.5 * k, 0.045, 0, 1); gnd.put(G.GLOW, p.x, p.z, 0, 7.5, 7.5, 0, 0, c[0], c[1], c[2], 0.12 * k * dm);
        stage.shared.uGlow.value = Math.max(stage.shared.uGlow.value, k * 0.16 + hit * 0.3);
      }
    }
    for (const p of [hang, body, lid, broken, crack]) p.end();

    // 門：沒亮時鐵柵放下；亮起時升起，裡面透出獎賞的光
    grate.begin();
    for (const D of doors) {
      const d = (g.doors || []).find((o) => Math.sign(o.x) === D.sd);
      if (d) { D.c = REWARD_COLOR[/^boss/.test(d.room) ? 'boss' : d.reward] || REWARD_COLOR.any; D.elite = d.elite ? 1 : 0; }
      if (dt > 0) D.open += clamp((d ? 1 : 0) - D.open, -dt * 3, dt * 1.3);
      const o = sm(0, 1, D.open), c = D.c, x = D.sd * DOOR_X, near = clamp(d?.near || 0), src = stage.doorSrc[D.sd < 0 ? 0 : 1];
      D.u.c.value.setRGB(c[0], c[1], c[2]); D.u.k.value = o * (0.62 + near * 0.6) * (opt.dim ? 0.5 : 1); D.u.ek.value = o * D.elite; D.marks.visible = D.u.ek.value > 0.01;
      grate.put(x + (o > 0 && o < 1 ? Math.sin(t * 60) * 0.012 : 0), o * 2.55, DOOR_Z - 0.4, 0, 0, 0, 1);
      src.k = o; src.c = c;
      if (o < 0.02) continue;
      const dz = d ? d.z : -10.2;
      gnd.put(G.GLOW, x, dz + 0.5, 0, 3.0, 3.4, 0, 0, c[0], c[1], c[2], 0.75 * o); gnd.put(G.RUNE, x, dz + 0.1, 0, 1.4, 1.4, 0, 0, c[0], c[1], c[2], 0.95 * o, 0.12, 0, D.sd + 2);
      if (near > 0) gnd.put(G.WARN, x, dz + 0.1, 0, 1.4, 1.4, near, 0, c[0], c[1], c[2], 1, 0.13);
      cards.put(C.PILLAR, x, 0, DOOR_Z - 0.2, 2.6, 3.6, c[0], c[1], c[2], 0.28 * o, 0.1, D.sd + 3);
      if (D.elite) gnd.put(G.BLOOD, x, dz + 0.4, 1, 1.7, 1.5, 0, 0, 0.16, 0.006, 0.006, 0.9 * o, 0.115, 0, 3 + D.sd);
      if (dt > 0 && R() < dt * 14) parts.emit(x + rr(-0.9, 0.9), rr(0.1, 1.5), DOOR_Z + 0.1, rr(-0.3, 0.3), rr(0.3, 1.2), rr(0.4, 1.4), rr(0.7, 1.4), 0.1, 0.02, CELL.GLOW, c[0] * 2.4, c[1] * 2.4, c[2] * 2.4, 1, 1, 0, 0.6);
    }
    grate.end();
  }
  return { event, update, clear() { hits.clear(); falls.length = 0; for (const D of doors) D.open = 0; } };
}
