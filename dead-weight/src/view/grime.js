// 全畫面共用的一張雜訊貼圖（可接縫）：R＝大塊斑、G＝細顆粒、B＝裂紋脊線、A＝拉長的刷毛。
// 地面、牆、鐵、布、墨筆都從這裡取樣，不在著色器裡重算雜訊，手機也跑得動。
import * as THREE from 'three';

const S = 256;
let tex = null;

export function grime() {
  if (tex) return tex;
  const h = (x, y, s) => {
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const layer = (cx, cy, s) => {
    const o = new Float32Array(S * S);
    for (let y = 0; y < S; y++) {
      const v = (y / S) * cy, j = Math.floor(v), b = v - j, fy = b * b * (3 - 2 * b), j1 = (j + 1) % cy;
      for (let x = 0; x < S; x++) {
        const u = (x / S) * cx, i = Math.floor(u), a = u - i, fx = a * a * (3 - 2 * a), i1 = (i + 1) % cx;
        const p = h(i, j, s) + (h(i1, j, s) - h(i, j, s)) * fx, q = h(i, j1, s) + (h(i1, j1, s) - h(i, j1, s)) * fx;
        o[y * S + x] = p + (q - p) * fy;
      }
    }
    return o;
  };
  const L = [layer(4, 4, 1), layer(9, 9, 2), layer(19, 19, 3), layer(40, 40, 4), layer(90, 90, 5), layer(5, 5, 6), layer(11, 11, 7), layer(23, 23, 8), layer(3, 52, 9), layer(6, 110, 10)];
  const d = new Uint8Array(S * S * 4);
  const c = (v) => Math.max(0, Math.min(255, v * 255));
  for (let i = 0; i < S * S; i++) {
    const r1 = 1 - Math.abs(L[5][i] * 2 - 1), r2 = 1 - Math.abs(L[6][i] * 2 - 1), r3 = 1 - Math.abs(L[7][i] * 2 - 1);
    d[i * 4] = c((L[0][i] * 0.46 + L[1][i] * 0.3 + L[2][i] * 0.16 + L[3][i] * 0.08 - 0.5) * 1.5 + 0.5);
    d[i * 4 + 1] = c((L[2][i] * 0.25 + L[3][i] * 0.35 + L[4][i] * 0.4 - 0.5) * 1.7 + 0.5);
    d[i * 4 + 2] = c(Math.max(r1 ** 9, r2 ** 10 * 0.8, r3 ** 11 * 0.45));
    d[i * 4 + 3] = c((L[8][i] * 0.55 + L[9][i] * 0.45 - 0.5) * 1.6 + 0.5);
  }
  tex = new THREE.DataTexture(d, S, S, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}
