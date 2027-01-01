// 字：一張筆墨字圖集，兩個批次（貼地、面向鏡頭）。落款、抄錄、除名都用它。
import * as THREE from 'three';
import { NOISE, instanced } from './fx-batch.js';

const WORDS = '名亡者留落款墨書抄經沉潮赦除死王';
export const CH = { bolt: 16, dash: 17, rain: 18, raise: 19, toll: 20, edict: 21, name: 20, name2: 21, seal: 22, cross: 23, roll: 24, shade: 25, seize: 26, stele: 27, name1: 28, ghoul: 29, shield: 30, caster: 31 };
const EXTRA = '雷斬火屍鐘款封×影影奪碑名莫赫奧';
const COLS = 8, ROWS = 4;
function atlas() {
  const S = 128, c = document.createElement('canvas'); c.width = S * COLS; c.height = S * ROWS; const x = c.getContext('2d');
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineCap = 'round'; x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.globalCompositeOperation = 'lighter';
  [...WORDS, ...EXTRA].forEach((ch, i) => {
    const px = (i % COLS + 0.5) * S, py = (Math.floor(i / COLS) + 0.5) * S;
    x.save(); x.beginPath(); x.rect(px - S / 2, py - S / 2, S, S); x.clip(); x.font = '92px "Brush","Yuji Boku","Noto Serif TC","Noto Serif CJK TC",serif';
    const draw = () => {
      if (i === CH.cross) { for (const k of [-1, 1]) { x.beginPath(); x.moveTo(px - 42 * k, py - 40); x.quadraticCurveTo(px + 6 * k, py - 6, px + 42 * k, py + 38); x.lineWidth = 12; x.stroke(); } return; }
      if (i === CH.seal) { x.lineWidth = 9; x.strokeRect(px - 45, py - 45, 90, 90); x.save(); x.translate(px, py + 3); x.scale(0.72, 0.72); x.fillText(ch, 0, 0); x.restore(); return; }
      x.fillText(ch, px, py + 4);
    };
    x.shadowColor = x.fillStyle = x.strokeStyle = '#f00'; x.shadowBlur = 15; draw(); x.shadowBlur = 0; x.fillStyle = x.strokeStyle = '#0f0'; draw(); x.restore();
  });
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}
/** put(x,y,z, 大小, 字, r,g,b, a, 寫到哪 0..1, 旋轉, 黑底濃度) */
export function makeGlyphs(scene, time, map = { value: atlas() }) {
  const mk = (flat, max, order) => {
    const mat = new THREE.ShaderMaterial({
      uniforms: { time, map }, transparent: true, depthWrite: false, depthTest: flat, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, polygonOffset: flat, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      vertexShader: `attribute vec4 aA, aB, aC; varying vec2 vUv; varying vec2 vQ; flat varying vec4 vC; flat varying vec3 vK;
void main(){ float c = cos(aB.z), s = sin(aB.z); vec2 p = mat2(c, s, -s, c) * position.xy * aA.w; vec4 mv = ${flat ? 'viewMatrix * vec4(aA.xyz + vec3(p.x, 0.0, -p.y), 1.0)' : 'viewMatrix * vec4(aA.xyz, 1.0); mv.xy += p'};
 vQ = uv; vUv = (vec2(mod(aB.x, ${COLS}.0), ${ROWS - 1}.0 - floor(aB.x / ${COLS}.0)) + uv * 0.98 + 0.01) / vec2(${COLS}.0, ${ROWS}.0); vC = aC; vK = vec3(aB.y, aB.w, aA.x + aA.z); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D map; uniform float time; varying vec2 vUv; varying vec2 vQ; flat varying vec4 vC; flat varying vec3 vK;${NOISE}
void main(){ vec4 t = texture2D(map, vUv); float n = fbm(vQ * 6.0 + vK.z); float w = smoothstep(vK.x * 1.25, vK.x * 1.25 - 0.18, (1.0 - vQ.y) * 0.8 + vQ.x * 0.2 + (n - 0.5) * 0.25);
 float core = t.g * w * (0.72 + 0.5 * n), halo = t.r * w; float wet = smoothstep(0.2, 0.0, abs((1.0 - vQ.y) * 0.8 + vQ.x * 0.2 - vK.x * 1.1)) * step(vK.x, 0.98);
 vec3 c = vC.rgb * (core * (1.0 + wet * 1.6) + halo * halo * 0.42) + vec3(max(vC.r, max(vC.g, vC.b))) * core * core * 0.28; gl_FragColor = vec4(max(c, 0.0), 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
 gl_FragColor = vec4(gl_FragColor.rgb * vC.a, clamp(max(halo * vK.y, core * 0.85), 0.0, 1.0) * min(1.0, vC.a)); }`,
    });
    const I = instanced(scene, new THREE.PlaneGeometry(1, 1), max, ['aA', 'aB', 'aC'], mat, order), A = [0, 0, 0, 0], B = [0, 0, 0, 0], C = [0, 0, 0, 0];
    I.put = (x, y, z, s, cell, r, g, b, a, form = 1, rot = 0, dark = 0.7) => { A[0] = x; A[1] = y; A[2] = z; A[3] = s; B[0] = cell; B[1] = form; B[2] = rot; B[3] = dark; C[0] = r; C[1] = g; C[2] = b; C[3] = a; I.push(A, B, C); };
    return I;
  };
  return { flat: mk(true, 110, 7), up: mk(false, 60, 31) };
}
