// 後處理：高畫質＝HDR 目標＋小型 bloom；所有畫質都疊一層暗角與冷暖分離。
import * as THREE from 'three';
import { SAFE } from './safe.js';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

export class Post {
  constructor(renderer) {
    this.r = renderer;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.scene = new THREE.Scene();
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    const mk = (fs, u, o = {}) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: SAFE + fs, depthTest: false, depthWrite: false, toneMapped: false, ...o });
    this.vig = mk(`varying vec2 vUv; uniform float hurt; uniform float flash; uniform float left; uniform vec2 from;
void main(){ vec2 d = (vUv - vec2(0.5, 0.52)) * vec2(1.05, 1.0); float v = smoothstep(0.34, 0.86, length(d));
 vec3 c = mix(vec3(0.05, 0.05, 0.065), vec3(0.33, 0.0, 0.0), hurt); float side = length(from) > 0.1 ? smoothstep(-0.1, 0.95, dot(nrm2(vUv - 0.5 + 1e-4), from)) : 0.45;
 float edge = max(abs(vUv.x - 0.5), abs(vUv.y - 0.5)) * 2.0; float hit = hurt * side * smoothstep(0.66, 1.08, edge + side * 0.1);
 c = mix(vec3(0.05, 0.05, 0.065), vec3(0.46, 0.0, 0.004), clamp(hit * 1.8, 0.0, 1.0)); float a = max(v * 0.62, hit * 0.96);
 a = max(a, left * fall(0.08, 0.66, vUv.x) * 0.66);
 c = mix(c, vec3(1.0, 0.95, 0.88), flash); a = max(a, flash * 0.55); gl_FragColor = vec4(okc(c), oka(a)); }`,
    { hurt: { value: 0 }, flash: { value: 0 }, left: { value: 0 }, from: { value: new THREE.Vector2() } }, { transparent: true });
    this.bright = mk(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px;
vec3 s(vec2 o){ vec3 c = min(okc(texture2D(t, vUv + o * px).rgb), vec3(6.0)); float w = max(0.0, c.r - max(c.g, c.b) * 0.55 - 0.42) + max(0.0, max(c.g, c.b) - 1.05); return c * clamp(w, 0.0, 1.0); }
void main(){ gl_FragColor = vec4((s(vec2(-1,-1)) + s(vec2(1,-1)) + s(vec2(-1,1)) + s(vec2(1,1))) * 0.25, 1.0); }`, { t: { value: null }, px: { value: new THREE.Vector2() } });
    this.blur = mk(`varying vec2 vUv; uniform sampler2D t; uniform vec2 d;
void main(){ vec3 c = texture2D(t, vUv).rgb * 0.2; c += (texture2D(t, vUv + d * 1.4).rgb + texture2D(t, vUv - d * 1.4).rgb) * 0.2; c += (texture2D(t, vUv + d * 3.3).rgb + texture2D(t, vUv - d * 3.3).rgb) * 0.13; c += (texture2D(t, vUv + d * 5.6).rgb + texture2D(t, vUv - d * 5.6).rgb) * 0.07; gl_FragColor = vec4(c, 1.0); }`, { t: { value: null }, d: { value: new THREE.Vector2() } });
    this.mix = mk(`varying vec2 vUv; uniform sampler2D t; uniform sampler2D b1; uniform sampler2D b2;
void main(){ gl_FragColor = vec4(okc(texture2D(t, vUv).rgb) + okc(texture2D(b1, vUv).rgb) * 0.4 + okc(texture2D(b2, vUv).rgb) * 0.22, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`, { t: { value: null }, b1: { value: null }, b2: { value: null } }, { toneMapped: true });
    // 換場：一筆墨從一側刷過去蓋滿，再從同一側揭開
    this.ink = mk(`varying vec2 vUv; uniform float p; uniform vec2 dir; uniform float asp;
float h(float x){ return fract(sin(x * 127.1) * 43758.5); }
float n1(float x){ float i = floor(x), f = fract(x); return mix(h(i), h(i + 1.0), f*f*(3.0-2.0*f)); }
void main(){ vec2 q = (vUv - 0.5) * vec2(asp, 1.0); float L = 0.5 * (abs(dir.x) * asp + abs(dir.y)); float x = dot(q, dir) / L * 0.5 + 0.5; float y = dot(q, vec2(-dir.y, dir.x));
 float br = n1(y * 34.0) * 0.55 + n1(y * 110.0) * 0.45; float lag = br * 0.30 + spow(abs(y) * 1.4, 2.0) * 0.12;
 float a = p * 2.0 * 1.55 - lag, b = (p * 2.0 - 1.0) * 1.55 - lag; b += (n1(y * 61.0 + 9.0) - 0.5) * 0.14;
 float cover = ss(x - 0.012, x + 0.012, a) * (1.0 - ss(x - 0.012, x + 0.012, b)); float dry = 1.0 - smoothstep(0.0, 0.22, a - x) * 0.0 - step(0.62, n1(y * 150.0)) * fall(0.0, 0.20, min(a - x, x - b)) * 0.8;
 float ember = fall(0.0, 0.045, a - x) * step(0.0, a - x); gl_FragColor = vec4(mix(vec3(0.045, 0.038, 0.036), vec3(0.92, 0.32, 0.08), ember * 0.8), cover * dry); }`,
    { p: { value: 1 }, dir: { value: new THREE.Vector2(1, 0) }, asp: { value: 2 } }, { transparent: true });
    this.wipeT = 1;
    this.rts = null;
    this.hurt = 0;
    this.flash = 0;
  }

  size(w, h, on) {
    if (this.rts) for (const k in this.rts) this.rts[k].dispose();
    this.rts = null;
    if (!on) return;
    const o = { type: THREE.HalfFloatType, depthBuffer: false };
    const t = (d) => new THREE.WebGLRenderTarget(Math.max(1, Math.round(w / d)), Math.max(1, Math.round(h / d)), o);
    this.rts = {
      main: new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4, stencilBuffer: false }),
      a: t(4), a2: t(4), b: t(10), b2: t(10),
    };
  }

  pass(mat, target) {
    this.quad.material = mat;
    this.r.setRenderTarget(target);
    this.r.render(this.scene, this.cam);
  }

  render(scene, camera, left) {
    const r = this.r;
    const T = this.rts;
    r.autoClear = true;
    if (T) {
      r.setRenderTarget(T.main);
      r.render(scene, camera);
      r.shadowMap.autoUpdate = false;
      this.bright.uniforms.t.value = T.main.texture;
      this.bright.uniforms.px.value.set(1 / T.main.width, 1 / T.main.height);
      this.pass(this.bright, T.a);
      const B = this.blur.uniforms;
      const blur = (src, dst, dx, dy) => {
        B.t.value = src.texture;
        B.d.value.set(dx, dy);
        this.pass(this.blur, dst);
      };
      blur(T.a, T.a2, 1 / T.a.width, 0);
      blur(T.a2, T.a, 0, 1 / T.a.height);
      blur(T.a, T.b2, 1 / T.b.width, 0);
      blur(T.b2, T.b, 0, 1 / T.b.height);
      const M = this.mix.uniforms;
      M.t.value = T.main.texture;
      M.b1.value = T.a.texture;
      M.b2.value = T.b.texture;
      this.pass(this.mix, null);
    } else {
      r.setRenderTarget(null);
      r.render(scene, camera);
    }
    r.autoClear = false;
    const v = this.vig.uniforms;
    v.hurt.value = this.hurt;
    v.flash.value = this.flash;
    v.left.value = left;
    this.pass(this.vig, null);
    if (this.wipeT < 1) {
      this.ink.uniforms.p.value = this.wipeT;
      this.ink.uniforms.asp.value = camera.aspect;
      this.pass(this.ink, null);
    }
    r.autoClear = true;
    r.shadowMap.autoUpdate = true;
  }
}
