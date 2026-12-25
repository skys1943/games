// 後製：HDR 目標 → 夾掉 NaN／負值 → 多層 bloom → 色調對應與調色。low 直接畫到畫布，只疊暗角。
import * as THREE from 'three';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
// NaN 與任何數比較都是 false，所以會變 0
const SAFE = 'float s1(float v){ return v > 0.0 ? min(v, 40.0) : 0.0; } vec3 safe(vec3 c){ return vec3(s1(c.r), s1(c.g), s1(c.b)); }';
const L = 5;

export class Post {
  constructor(renderer) {
    this.r = renderer;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.scene = new THREE.Scene();
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    const mk = (fs, u, o = {}) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: fs, depthTest: false, depthWrite: false, toneMapped: false, ...o });
    const v2 = () => ({ value: new THREE.Vector2() }), t = () => ({ value: null });
    this.fx = { hurt: { value: 0 }, flash: { value: 0 }, fade: { value: 0 }, left: { value: 0 }, quiet: { value: 0 }, ca: { value: 0 }, low: { value: 0 }, aspect: { value: 1 }, time: { value: 0 }, flashC: { value: new THREE.Color(1, 0.85, 0.6) } };
    this.bright = mk(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px; ${SAFE}
vec3 s(vec2 o){ vec3 c = safe(texture2D(t, vUv + o * px).rgb); float m = max(c.r, max(c.g, c.b)); float k = clamp(m - 0.62, 0.0, 0.7); k = k * k / 1.4; c = min(c, vec3(9.0)); return c * max(k, m - 0.97) / max(m, 1e-3) / (1.0 + m * 0.12); }
void main(){ gl_FragColor = vec4((s(vec2(-1,-1)) + s(vec2(1,-1)) + s(vec2(-1,1)) + s(vec2(1,1))) * 0.25, 1.0); }`, { t: t(), px: v2() });
    this.down = mk(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px; void main(){ vec3 c = texture2D(t, vUv).rgb * 4.0; c += texture2D(t, vUv + px).rgb + texture2D(t, vUv - px).rgb + texture2D(t, vUv + vec2(px.x, -px.y)).rgb + texture2D(t, vUv + vec2(-px.x, px.y)).rgb; gl_FragColor = vec4(c / 8.0, 1.0); }`, { t: t(), px: v2() });
    this.up = mk(`varying vec2 vUv; uniform sampler2D t; uniform sampler2D b; uniform vec2 px; uniform float k; void main(){ vec3 c = vec3(0.0); c += (texture2D(t, vUv + px * vec2(-1.0, 1.0)).rgb + texture2D(t, vUv + px).rgb + texture2D(t, vUv - px).rgb + texture2D(t, vUv + px * vec2(1.0, -1.0)).rgb) * 2.0; c += texture2D(t, vUv + vec2(px.x * 2.0, 0.0)).rgb + texture2D(t, vUv - vec2(px.x * 2.0, 0.0)).rgb + texture2D(t, vUv + vec2(0.0, px.y * 2.0)).rgb + texture2D(t, vUv - vec2(0.0, px.y * 2.0)).rgb; gl_FragColor = vec4(c / 12.0 * k + texture2D(b, vUv).rgb, 1.0); }`, { t: t(), b: t(), px: v2(), k: { value: 0.9 } });
    const GRADE = `uniform float fade, hurt, flash, left, quiet, ca, low, aspect, time; uniform vec3 flashC;
vec3 over(vec3 c, vec2 uv){ vec2 d = (uv - vec2(0.5, 0.5)) * vec2(mix(1.0, aspect * 0.62, 0.35), 1.0); float v = smoothstep(0.30, 0.86, length(d)); c *= 1.0 - v * 0.62; float e = max(abs(uv.x - 0.5), abs(uv.y - 0.5)) * 2.0; float h = hurt * smoothstep(0.62, 1.06, e); c = mix(c, vec3(0.42, 0.012, 0.012), clamp(h, 0.0, 0.88)); c *= 1.0 - left * smoothstep(0.62, 0.1, uv.x) * 0.72; return c * (1.0 - fade); }`;
    this.mix = mk(`varying vec2 vUv; uniform sampler2D t; uniform sampler2D b; ${GRADE} ${SAFE}
vec3 at(vec2 u){ return safe(texture2D(t, u).rgb); }
void main(){ vec2 d = vUv - 0.5; vec3 c = at(vUv); if (ca > 0.001) { vec2 o = d * dot(d, d) * ca * 0.035; c.r = at(vUv - o).r; c.b = at(vUv + o).b; }
 c += safe(texture2D(b, vUv).rgb) * 0.62; c *= 1.0 + flashC * flash * 1.1; c += flashC * flash * 0.06; float hm = max(c.r, max(c.g, c.b)); if (hm > 1.1) c *= (1.1 + 1.1 * log(hm / 1.1)) / hm; gl_FragColor = vec4(c * 1.12, 1.0);
#include <tonemapping_fragment>
 c = gl_FragColor.rgb; float l = dot(c, vec3(0.3, 0.59, 0.11)); c = mix(vec3(l), c, mix(1.14, 0.38, quiet * (1.0 - smoothstep(0.0, 0.25, c.r - c.b)))); c = mix(c, c * vec3(0.90, 0.99, 1.12) + vec3(0.0, 0.0035, 0.009), smoothstep(0.42, 0.0, l)); c *= 1.0 - quiet * 0.35 * smoothstep(0.9, 0.2, l);
 c = over(c, vUv); gl_FragColor = vec4(max(c, 0.0), 1.0);
#include <colorspace_fragment>
 gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)) + time) * 43758.5453) - 0.5) / 160.0; }`, { t: t(), b: t(), ...this.fx }, { toneMapped: true });
    // low：直接疊在畫布上
    this.vig = mk(`varying vec2 vUv; uniform float fade, hurt, flash, left, quiet, aspect; void main(){ vec2 d = (vUv - 0.5) * vec2(mix(1.0, aspect * 0.62, 0.35), 1.0); float v = smoothstep(0.30, 0.86, length(d)) * 0.62; float e = max(abs(vUv.x - 0.5), abs(vUv.y - 0.5)) * 2.0; float h = hurt * smoothstep(0.62, 1.06, e) * 0.88; float a = max(max(v, quiet * 0.4), left * smoothstep(0.62, 0.1, vUv.x) * 0.72); vec3 c = mix(vec3(0.0), vec3(0.6, 0.03, 0.03), h / max(a + h, 1e-3)); a = clamp(a + h, 0.0, 0.95); c = mix(c, vec3(1.0, 0.85, 0.6), flash); a = max(a, flash * 0.5); gl_FragColor = vec4(c * (1.0 - fade), max(a, fade)); }`, this.fx, { transparent: true });
    this.rts = null; this.calls = 0; this.tris = 0;
  }

  size(w, h, q) {
    if (this.rts) { this.rts.main.dispose(); this.rts.d.forEach((x) => x.dispose()); this.rts.u.forEach((x) => x.dispose()); }
    this.rts = null;
    if (q === 'low') return;
    const mk = (i) => new THREE.WebGLRenderTarget(Math.max(1, w >> i), Math.max(1, h >> i), { type: THREE.HalfFloatType, depthBuffer: false });
    this.rts = { main: new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: q === 'high' ? 4 : 2 }), d: [], u: [] };
    for (let i = 1; i <= L; i++) { this.rts.d.push(mk(i)); if (i < L) this.rts.u.push(mk(i)); }
  }

  pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }

  render(scene, camera, dt) {
    const r = this.r, T = this.rts;
    this.fx.aspect.value = camera.aspect; this.fx.time.value = (this.fx.time.value + dt) % 10;
    r.autoClear = true; r.info.reset();
    r.setRenderTarget(T ? T.main : null);
    r.render(scene, camera);
    this.calls = r.info.render.calls; this.tris = r.info.render.triangles;
    if (!T) { r.autoClear = false; this.pass(this.vig, null); r.autoClear = true; return; }
    const shadows = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
    const set = (m, src) => { m.uniforms.t.value = src.texture; m.uniforms.px.value.set(1 / src.width, 1 / src.height); };
    set(this.bright, T.main); this.pass(this.bright, T.d[0]);
    for (let i = 1; i < L; i++) { set(this.down, T.d[i - 1]); this.pass(this.down, T.d[i]); }
    let src = T.d[L - 1];
    for (let i = L - 2; i >= 0; i--) { set(this.up, src); this.up.uniforms.b.value = T.d[i].texture; this.pass(this.up, T.u[i]); src = T.u[i]; }
    this.mix.uniforms.t.value = T.main.texture; this.mix.uniforms.b.value = src.texture;
    this.pass(this.mix, null);
    r.shadowMap.autoUpdate = shadows;
  }
}
