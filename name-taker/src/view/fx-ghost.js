// 主角被敵人或東西擋住的部分，用同一副骨架再描一次冷白的輪廓（只畫被擋住的像素）。
// 斬行殘影：把主角當下的骨架姿勢凍住，用邊光材質疊畫。固定四份，不另外配置。
import * as THREE from 'three';

export function makeGhosts(scene, hero, n = 4) {
  const list = [];
  let src = null, next = 0, through = null;
  const build = () => {
    hero.traverse((o) => { if (o.isSkinnedMesh && !src) src = o; });
    if (!src) return false;
    const xm = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthFunc: THREE.GreaterDepth, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `#include <common>
#include <skinning_pars_vertex>
varying vec3 vN; varying vec3 vV;
void main(){
#include <beginnormal_vertex>
#include <skinbase_vertex>
#include <skinnormal_vertex>
#include <begin_vertex>
#include <skinning_vertex>
vec4 mv = viewMatrix * vec4(transformed, 1.0); vN = (viewMatrix * vec4(objectNormal, 0.0)).xyz; vV = -mv.xyz; gl_Position = projectionMatrix * mv; vec4 q = projectionMatrix * vec4(mv.xy, mv.z + 1.3, 1.0); gl_Position.z = q.z / q.w * gl_Position.w; }`, // 往鏡頭挪 1.3 公尺再比深度，自己的手腳與披風不算遮擋
      fragmentShader: `varying vec3 vN; varying vec3 vV;
void main(){ float l = length(vN); float f = l > 1e-4 ? 1.0 - abs(dot(vN / l, normalize(vV))) : 0.5; gl_FragColor = vec4(vec3(0.62, 0.78, 1.0) * (0.16 + 1.2 * f * f), 0.5);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
    });
    through = new THREE.SkinnedMesh(src.geometry, xm); through.bindMode = 'detached'; through.frustumCulled = false; through.matrixAutoUpdate = through.matrixWorldAutoUpdate = false; through.renderOrder = 6; through.bind(src.skeleton, new THREE.Matrix4()); scene.add(through);
    for (let i = 0; i < n; i++) {
      const mat = new THREE.ShaderMaterial({
        uniforms: { a: { value: 0 }, c: { value: new THREE.Color() } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        vertexShader: `#include <common>
#include <skinning_pars_vertex>
varying vec3 vN; varying vec3 vV;
void main(){
#include <beginnormal_vertex>
#include <skinbase_vertex>
#include <skinnormal_vertex>
#include <begin_vertex>
#include <skinning_vertex>
vec4 mv = viewMatrix * vec4(transformed, 1.0); vN = (viewMatrix * vec4(objectNormal, 0.0)).xyz; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `uniform float a; uniform vec3 c; varying vec3 vN; varying vec3 vV;
void main(){ float l = length(vN); float f = l > 1e-4 ? 1.0 - abs(dot(vN / l, normalize(vV))) : 0.5; gl_FragColor = vec4(c * (0.16 + 1.5 * f * f), 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
gl_FragColor = vec4(gl_FragColor.rgb * a, a * 0.12); }`,
      });
      const m = new THREE.SkinnedMesh(src.geometry, mat);
      m.bindMode = 'detached'; m.frustumCulled = false; m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; m.visible = false; m.renderOrder = 14;
      m.bind(new THREE.Skeleton(src.skeleton.bones.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; }), src.skeleton.boneInverses), new THREE.Matrix4());
      scene.add(m);
      list.push({ m, t: 9, dur: 0.4 });
    }
    return true;
  };
  return {
    get ok() { return !!src; },
    capture(c, dur = 0.38) {
      if (!src && !build()) return false;
      const g = list[next]; next = (next + 1) % n;
      hero.updateMatrixWorld(true);
      const S = src.skeleton.bones, D = g.m.skeleton.bones;
      for (let i = 0; i < S.length; i++) D[i].matrixWorld.copy(S[i].matrixWorld);
      g.t = 0; g.dur = dur; g.m.material.uniforms.c.value.setRGB(c[0], c[1], c[2]); g.m.visible = true;
      return true;
    },
    show(on) { if (!src) build(); if (through) through.visible = on; },
    update(dt) { for (const g of list) { if (!g.m.visible) continue; g.t += dt; const k = g.t / g.dur; if (k >= 1) g.m.visible = false; else g.m.material.uniforms.a.value = 0.85 * (1 - k) * (1 - k * 0.4); } },
    clear() { for (const g of list) { g.t = 9; g.m.visible = false; } },
  };
}
