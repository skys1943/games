// 鏡頭：斜俯視跟隨、頭目戰拉遠、撕名推近、震動、頓格短拉近；menu 為低角度標題鏡頭。
import * as THREE from 'three';

const FOV = 38, TAN = Math.tan(FOV * Math.PI / 360);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export function createCamera() {
  const cam = new THREE.PerspectiveCamera(FOV, 1, 0.5, 90);
  const f = { x: 0, z: 0, y: 0, h: 14, pitch: 52, yaw: 0, off: 0, trauma: 0, punch: 0, nx: 0, nz: 0, t: 0, first: true };
  const v = new THREE.Vector3();
  const api = {
    cam, f, TAN,
    aspect(a) { cam.aspect = a; cam.updateProjectionMatrix(); },
    snap() { f.first = true; },
    kick(v2) { f.trauma = Math.min(1, Math.max(f.trauma, v2)); },
    punch(v2) { f.punch = Math.max(f.punch, v2); },
    nudge(x, z, k = 1) { const l = Math.hypot(f.nx, f.nz); if (l < k * 0.6) { f.nx = x * k; f.nz = z * k; } }, // 往出手的方向頂一下就回來
    update(g, dt, alpha, { menu, shake = 1, calm = false /* 輕招的停頓不推近 */ }) {
      const p = g.player, a = cam.aspect;
      const px = p.px + (p.x - p.px) * alpha, pz = p.pz + (p.z - p.pz) * alpha;
      let x, z, y = 0.4, h = 8.6, pitch = 47, yaw = 0, off = 0, spd = 5;
      if (menu) {
        x = px; z = pz; y = 1.04; h = a < 0.8 ? 4.3 : 2.62; pitch = 3; yaw = Math.sin(f.t * 0.12) * 0.035 - 0.1; off = a < 0.8 ? 0 : -0.24 * Math.min(1.25, a / 1.78 + 0.05);
        if (a < 0.8) y = 0.3; // 直向：人在上半，下半留給標題與按鈕
      } else {
        const ax = (p.tx ?? px) - px, az = (p.tz ?? pz) - pz, l = Math.hypot(ax, az), k = l > 0.01 ? Math.min(1.7, l * 0.2) / l : 0;
        x = px + ax * k; z = pz + az * k;
        // 往敵人那側讓出一點畫面；大半都在遠處就稍微拉高，讓人先看到牠們過來
        let ex = 0, ez = 0, n = 0, far = 0;
        for (const e of g.enemies) { const dx = e.x - px, dz = e.z - pz, d = Math.hypot(dx, dz); if (d > 14 || d < 0.1) continue; const w = 1 / (2 + d); ex += dx * w; ez += dz * w; n += w; if (d > 6.5) far += 1; }
        if (n > 0) { const m = Math.hypot(ex, ez) / n, w = Math.min(0.8, m * 0.16) / (m || 1) / n; x += ex * w; z += ez * w; h += Math.min(2, far * 0.25); }
        if (g.phase === 'boss' || g.phase === 'bossIntro') { h = g.tomb === 3 ? 12.6 : 15; const b = g.boss; if (b) { const w = g.phase === 'bossIntro' ? 0.75 : 0.42; x += (b.x - x) * w; z += (b.z - z) * w - 1; if (g.phase === 'bossIntro') { h = 11.5; pitch = 40; y = 1.8; spd = 3; } } }
        if ((g.phase === 'take' || g.phase === 'taking') && g.boss) { const w = g.phase === 'taking' ? 0.55 : 0.3; x += (g.boss.x - x) * w; z += (g.boss.z - z) * w; if (g.phase === 'taking') { h = 8.4; pitch = 38; y = 2; spd = 3.2; } else h = 11; }
        if (g.phase === 'door' && g.doors?.length) { h += 1.6; z += (-9 - z) * 0.3; } // 門亮了，往北帶一點
        if (g.phase === 'dead') { h = 9; spd = 1.5; }
        // 直向：至少看得到左右各 4.4 公尺（頭目 4.8）；窄高時主角略往上放，避開拇指
        h = Math.max(h, (g.phase === 'taking' ? 6 : g.phase === 'boss' ? 9.6 : 8.8) / a);
        const hw = Math.max(4.5, 19.5 - h * a * 0.5);
        x = clamp(x, -hw, hw); { const zl = Math.max(4.6, 14 - h / 1.576), up = g.boss && g.phase === 'boss' ? clamp(-g.boss.z - 4.5, 0, 5.5) : 0; z = clamp(z - up * 0.35, -zl - up * 0.55, zl + 0.5); h += up * 0.42; }
        if (a < 0.8) z += h * 0.09;
      }
      const s = f.first ? 1 : 1 - Math.exp(-dt * spd), s2 = f.first ? 1 : 1 - Math.exp(-dt * 3);
      f.x += (x - f.x) * s; f.z += (z - f.z) * s; f.y += (y - f.y) * s2; f.h += (h - f.h) * s2; f.pitch += (pitch - f.pitch) * s2; f.yaw += (yaw - f.yaw) * s2; f.off += (off - f.off) * s2;
      f.first = false; f.t += dt;
      f.trauma = Math.max(0, f.trauma - dt * 1.9); f.punch = Math.max(0, f.punch - dt * 5);
      { const k = Math.exp(-dt * 13); f.nx *= k; f.nz *= k; }
      if (g.freeze > 0 && !calm) f.punch = Math.max(f.punch, 0.6);
      const H = f.h * (1 - 0.045 * f.punch * shake), d = H / 2 / TAN, r = f.pitch * Math.PI / 180, j = f.trauma * f.trauma * shake;
      const n = (k) => (Math.sin(f.t * 47 + k * 13) + Math.sin(f.t * 71 + k * 29) * 0.7) * j * 0.24;
      const nx = f.nx * 0.3 * shake, nz = f.nz * 0.3 * shake;
      cam.position.set(f.x + nx + Math.sin(f.yaw) * Math.cos(r) * d + n(1), f.y + Math.sin(r) * d + n(2), f.z + nz + Math.cos(f.yaw) * Math.cos(r) * d);
      cam.lookAt(v.set(f.x + nx + n(3) * 0.6, f.y, f.z + nz + n(4) * 0.6));
      cam.rotateZ(n(5) * 0.05);
      // 標題鏡頭把主角推到右半：平移投影中心，不改透視
      cam.projectionMatrix.elements[8] = f.off * 2 * (cam.aspect < 0.8 ? 0 : 1); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      cam.updateMatrixWorld();
    },
  };
  return api;
}
