// 鏈環：沿節點的平滑曲線等距擺放，一正一側交錯，越靠尾端越燙。
import * as THREE from 'three';
import { SAFE } from './safe.js';
import { grime } from './grime.js';
import { heatColor } from './palette.js';
import { planarShadowMaterial } from './figures.js';

const MAX = 150;
const GAP = 0.205;

export class Links {
  constructor(scene, sun) {
    const geo = new THREE.TorusGeometry(0.098, 0.034, 5, 9);
    geo.scale(0.78, 1.42, 1);
    geo.rotateX(Math.PI / 2); // 長軸沿 z
    const g = geo.toNonIndexed();
    g.computeVertexNormals();
    this.heat = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
    this.heat.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aHeat', this.heat);
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    mat.onBeforeCompile = (s) => {
      s.uniforms.uGr = { value: grime() };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aHeat; varying vec3 vH; varying vec3 vLp; varying float vId;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = aHeat; vLp = position; vId = float(gl_InstanceID);');
      s.fragmentShader = SAFE + s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vH; varying vec3 vLp; varying float vId; uniform sampler2D uGr;').replace('#include <color_fragment>', `vec4 gg = texture2D(uGr, vLp.xz * 1.9 + vec2(vId * 0.137, vLp.y * 2.0));
float rst = smoothstep(0.35, 0.65, gg.r * 0.6 + gg.g * 0.4); diffuseColor.rgb = mix(vec3(0.10, 0.10, 0.11), vec3(0.19, 0.075, 0.032), rst) * (0.6 + 0.8 * gg.g);`).replace('#include <opaque_fragment>', `vec3 vv = nrm(vViewPosition); float rk = clamp(1.0 - abs(dot(normal, vv)), 0.0, 1.0);
outgoingLight += vec3(0.30, 0.34, 0.40) * spow(rk, 2.0) * clamp(normal.y + 0.3, 0.0, 1.0) * (1.0 - rst * 0.6) + diffuseColor.rgb * 0.35;
#include <opaque_fragment>`).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vH * (0.45 + 0.9 * gg.g);');
    };
    this.mesh = new THREE.InstancedMesh(g, mat, MAX);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.flat = new THREE.InstancedMesh(g, planarShadowMaterial('', 'vec4 p = instanceMatrix * vec4(position, 1.0);', {}), MAX);
    this.flat.material.uniforms.uSun.value = sun;
    this.flat.instanceMatrix = this.mesh.instanceMatrix;
    this.flat.frustumCulled = false;
    this.flat.renderOrder = 2;
    scene.add(this.mesh, this.flat);
    this.n = 0;
    this.col = [0, 0, 0];
  }

  begin() { this.n = 0; }

  // pts：Float32Array 每點 (x,y,z)；heat(s 0..1) 給熱度
  add(pts, count, h0, h1, scale = 1, white = 0, near = 0) {
    let left = 0;
    const m = this.mesh.instanceMatrix.array;
    let total = 0;
    for (let i = 1; i < count; i++) total += Math.hypot(pts[i * 3] - pts[i * 3 - 3], pts[i * 3 + 1] - pts[i * 3 - 2], pts[i * 3 + 2] - pts[i * 3 - 1]);
    let run = 0;
    const gap = GAP * scale;
    for (let i = 1; i < count && this.n < MAX; i++) {
      const a = i * 3 - 3, b = i * 3;
      let dx = pts[b] - pts[a], dy = pts[b + 1] - pts[a + 1], dz = pts[b + 2] - pts[a + 2];
      const l = Math.hypot(dx, dy, dz);
      if (l < 1e-5) continue;
      dx /= l; dy /= l; dz /= l;
      let hx = dz, hz = -dx;
      const hl = Math.hypot(hx, hz) || 1;
      hx /= hl; hz /= hl;
      const ux = dy * hz, uy = dz * hx - dx * hz, uz = -dy * hx;
      while (left <= l && this.n < MAX) {
        const px = pts[a] + dx * left, py = pts[a + 1] + dy * left, pz = pts[a + 2] + dz * left;
        const o = this.n * 16;
        const flip = this.n % 2 ? 1 : 0;
        const c = flip ? 0.36 : 0.93, s = flip ? 0.93 : 0.36;
        const xx = (hx * c + ux * s) * scale, xy = uy * s * scale, xz = (hz * c + uz * s) * scale;
        const yx = (ux * c - hx * s) * scale, yy = uy * c * scale, yz = (uz * c - hz * s) * scale;
        m[o] = xx; m[o + 1] = xy; m[o + 2] = xz; m[o + 3] = 0;
        m[o + 4] = yx; m[o + 5] = yy; m[o + 6] = yz; m[o + 7] = 0;
        m[o + 8] = dx * scale; m[o + 9] = dy * scale; m[o + 10] = dz * scale; m[o + 11] = 0;
        m[o + 12] = px; m[o + 13] = Math.max(0.05, py); m[o + 14] = pz; m[o + 15] = 1;
        const k = (run + left) / (total || 1);
        // 靠手銬那一段永遠燒紅，往後很快冷成鏽鐵
        const nh = near * Math.max(0, 1 - (run + left) / 1.5);
        heatColor(Math.max(nh, h0 + (h1 - h0) * k) + (flip ? 0.03 : -0.02), this.col);
        for (let q = 0; q < 3; q++) this.col[q] += white * (2.6 - q * 0.25);
        this.heat.array.set(this.col, this.n * 3);
        this.n++;
        left += gap;
      }
      left -= l;
      run += l;
    }
  }

  end(flat) {
    this.mesh.count = this.flat.count = this.n;
    this.mesh.visible = this.n > 0;
    this.flat.visible = flat && this.n > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.heat.needsUpdate = true;
  }
}
