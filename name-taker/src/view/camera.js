// 鏡頭：斜俯視跟隨、頭目戰拉遠、撕名推近、震動、頓格短拉近；menu 為低角度標題鏡頭。
import * as THREE from 'three';

const FOV = 38, TAN = Math.tan(FOV * Math.PI / 360);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export function createCamera() {
  const cam = new THREE.PerspectiveCamera(FOV, 1, 0.5, 90);
  const f = { x: 0, z: 0, y: 0, h: 14, pitch: 52, yaw: 0, off: 0, trauma: 0, punch: 0, t: 0, first: true };
  const v = new THREE.Vector3();
  const api = {
    cam, f, TAN,
    aspect(a) { cam.aspect = a; cam.updateProjectionMatrix(); },
    snap() { f.first = true; },
    kick(v2) { f.trauma = Math.min(1, Math.max(f.trauma, v2)); },
    punch(v2) { f.punch = Math.max(f.punch, v2); },
    update(g, dt, alpha, { menu, shake = 1 }) {
      const p = g.player, a = cam.aspect;
      const px = p.px + (p.x - p.px) * alpha, pz = p.pz + (p.z - p.pz) * alpha;
      let x, z, y = 0.6, h = 14, pitch = 52, yaw = 0, off = 0, spd = 5;
      if (menu) {
        x = px; z = pz; y = 1.2; h = a < 0.8 ? 5.2 : 3.05; pitch = 3; yaw = Math.sin(f.t * 0.12) * 0.035 - 0.1; off = a < 0.8 ? 0 : -0.24 * Math.min(1.25, a / 1.78 + 0.05);
        if (a < 0.8) y = 0.9;
      } else {
        const ax = (p.tx ?? px) - px, az = (p.tz ?? pz) - pz, l = Math.hypot(ax, az), k = l > 0.01 ? Math.min(1.5, l * 0.16) / l : 0;
        x = px + ax * k; z = pz + az * k;
        if (g.phase === 'boss' || g.phase === 'bossIntro') { h = 16.5; const b = g.boss; if (b) { const w = g.phase === 'bossIntro' ? 0.75 : 0.26; x += (b.x - x) * w; z += (b.z - z) * w; if (g.phase === 'bossIntro') { h = 11.5; pitch = 40; y = 1.8; spd = 3; } } }
        if ((g.phase === 'take' || g.phase === 'taking') && g.boss) { const w = g.phase === 'taking' ? 0.55 : 0.3; x += (g.boss.x - x) * w; z += (g.boss.z - z) * w; if (g.phase === 'taking') { h = 8.4; pitch = 38; y = 2; spd = 3.2; } else h = 13; }
        if (g.phase === 'dead') { h = 9; spd = 1.5; }
        // 直向：至少看得到左右各 5.6 公尺；窄高時主角略往上放，避開拇指
        h = Math.max(h, (g.phase === 'taking' ? 6.5 : 11.2) / a);
        const hw = Math.max(4.5, 19.5 - h * a * 0.5);
        x = clamp(x, -hw, hw); z = clamp(z, -5, 5.6);
        if (a < 0.8) z += h * 0.09;
      }
      const s = f.first ? 1 : 1 - Math.exp(-dt * spd), s2 = f.first ? 1 : 1 - Math.exp(-dt * 3);
      f.x += (x - f.x) * s; f.z += (z - f.z) * s; f.y += (y - f.y) * s2; f.h += (h - f.h) * s2; f.pitch += (pitch - f.pitch) * s2; f.yaw += (yaw - f.yaw) * s2; f.off += (off - f.off) * s2;
      f.first = false; f.t += dt;
      f.trauma = Math.max(0, f.trauma - dt * 1.9); f.punch = Math.max(0, f.punch - dt * 5);
      if (g.freeze > 0) f.punch = Math.max(f.punch, 0.6);
      const H = f.h * (1 - 0.045 * f.punch), d = H / 2 / TAN, r = f.pitch * Math.PI / 180, j = f.trauma * f.trauma * shake;
      const n = (k) => (Math.sin(f.t * 47 + k * 13) + Math.sin(f.t * 71 + k * 29) * 0.7) * j * 0.24;
      cam.position.set(f.x + Math.sin(f.yaw) * Math.cos(r) * d + n(1), f.y + Math.sin(r) * d + n(2), f.z + Math.cos(f.yaw) * Math.cos(r) * d);
      cam.lookAt(v.set(f.x + n(3) * 0.6, f.y, f.z + n(4) * 0.6));
      cam.rotateZ(n(5) * 0.05);
      // 標題鏡頭把主角推到右半：平移投影中心，不改透視
      cam.projectionMatrix.elements[8] = f.off * 2 * (cam.aspect < 0.8 ? 0 : 1); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      cam.updateMatrixWorld();
    },
  };
  return api;
}
