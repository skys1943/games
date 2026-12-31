// 人物材質：一個材質吃完一個人。貼圖做成陣列貼圖，網格每面帶材質層編號，頂點色是染色與髒污。
import * as THREE from 'three'
import clothC from '../../../studio/cc0-textures/cloth-color.webp'
import clothN from '../../../studio/cc0-textures/cloth-normal.webp'
import clothA from '../../../studio/cc0-textures/cloth-arm.webp'
import leatherC from '../../../studio/cc0-textures/leather-color.webp'
import leatherN from '../../../studio/cc0-textures/leather-normal.webp'
import leatherA from '../../../studio/cc0-textures/leather-arm.webp'
import metalC from '../../../studio/cc0-textures/metal-color.webp'
import metalN from '../../../studio/cc0-textures/metal-normal.webp'
import metalA from '../../../studio/cc0-textures/metal-arm.webp'
import groundC from '../../../studio/cc0-textures/ground-color.webp'
import groundN from '../../../studio/cc0-textures/ground-normal.webp'
import groundA from '../../../studio/cc0-textures/ground-arm.webp'
import woodC from '../../../studio/cc0-textures/wood-color.webp'
import woodN from '../../../studio/cc0-textures/wood-normal.webp'
import woodA from '../../../studio/cc0-textures/wood-arm.webp'

import { paperCanvas } from './paper.js'
import heroC from '../../assets/hero-color.webp'
import heroN from '../../assets/hero-normal.webp'
import heroA from '../../assets/hero-arm.webp'
import bellC from '../../assets/bellking-color.webp'
import bellN from '../../assets/bellking-normal.webp'
import bellA from '../../assets/bellking-arm.webp'
const BAKED = { hero: [heroC, heroN, heroA], bellking: [bellC, bellN, bellA] }

// 層：0 布 1 皮革 2 金屬 3 骨 4 鎖甲 5 木 6 皮膚 7 平滑 8 經紙。rep＝每公尺重複、str＝貼圖顏色強度、nrm＝凹凸、rough 加值、metal
const LAYERS = [
  { t: 'cloth', rep: 3.6, str: 0.8, nrm: 1.7, rough: [0.62, 0.35], metal: 0 },
  { t: 'leather', rep: 2.2, str: 0.7, nrm: 1.2, rough: [0.3, 0.5], metal: 0 },
  { t: 'metal', rep: 1.7, str: 0.62, nrm: 0.9, rough: [0.16, 0.5], metal: 0.55 },
  { t: 'ground', rep: 1.6, str: 0.4, nrm: 0.7, rough: [0.45, 0.4], metal: 0 },
  { t: 'mail', rep: 5.2, str: 1, nrm: 1.5, rough: [0.26, 0.4], metal: 0.5 },
  { t: 'wood', rep: 1.6, str: 0.8, nrm: 1.1, rough: [0.4, 0.5], metal: 0 },
  { t: 'ground', rep: 2.6, str: 0.8, nrm: 1.5, rough: [0.3, 0.45], metal: 0 },
  { t: 'flat', rep: 1, str: 0, nrm: 0, rough: [0.22, 0], metal: 0.5 },
  { t: 'paper', rep: 1.45, str: 1, nrm: 0.5, rough: [0.34, 0.4], metal: 0 },
]
const SRC = { cloth: [clothC, clothN, clothA], leather: [leatherC, leatherN, leatherA], metal: [metalC, metalN, metalA], ground: [groundC, groundN, groundA], wood: [woodC, woodN, woodA] }

const load = (url) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('人物貼圖讀取失敗')); i.src = url })

// 鎖甲：一排排互扣的小環，直接算高度再轉法線
function mail(S) {
  const h = new Float32Array(S * S), n = 12, c = S / n, C = new Uint8ClampedArray(S * S * 4), N = new Uint8ClampedArray(S * S * 4), A = new Uint8ClampedArray(S * S * 4)
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let m = 0
    for (let r = -1; r <= 1; r++) for (let k = -1; k <= 1; k++) {
      const row = Math.floor(y / c) + r, cx = (Math.floor(x / c) + k + 0.5 + (((row % 2) + 2) % 2) * 0.5) * c, cy = (row + 0.5) * c
      const d = Math.hypot(x - cx, (y - cy) * 0.82) / c, w = Math.abs(d - 0.5) / 0.17
      if (w < 1) m = Math.max(m, Math.sqrt(1 - w * w) * (0.75 + 0.25 * (y - cy) / c))
    }
    h[y * S + x] = m
  }
  const at = (x, y) => h[((y + S) % S) * S + ((x + S) % S)]
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4, k = S / 90, dx = (at(x - 1, y) - at(x + 1, y)) * k, dy = (at(x, y + 1) - at(x, y - 1)) * k, l = Math.hypot(dx, dy, 1), v = at(x, y)
    N[i] = 127 + (dx / l) * 127; N[i + 1] = 127 + (dy / l) * 127; N[i + 2] = 127 + 127 / l; C[i] = C[i + 1] = C[i + 2] = 40 + v * 190
    A[i] = 70 + v * 185; A[i + 1] = 90 + (1 - v) * 120; A[i + 2] = 200; C[i + 3] = N[i + 3] = A[i + 3] = 255
  }
  return [C, N, A]
}

export async function loadActorTextures(size, aniso = 4) {
  const names = [...new Set(LAYERS.map((l) => l.t))], n = LAYERS.length, data = [0, 1, 2].map(() => new Uint8Array(size * size * 4 * n)), mean = []
  const cv = document.createElement('canvas'); cv.width = cv.height = size
  const cx = cv.getContext('2d', { willReadFrequently: true }), px = {}
  await Promise.all(names.filter((k) => SRC[k]).map(async (k) => { const im = await Promise.all(SRC[k].map(load)); px[k] = im.map((i) => { cx.drawImage(i, 0, 0, size, size); return cx.getImageData(0, 0, size, size).data }) }))
  px.mail = mail(size)
  const fl = (r, g, b) => { const a = new Uint8Array(size * size * 4); for (let i = 0; i < a.length; i += 4) { a[i] = r; a[i + 1] = g; a[i + 2] = b; a[i + 3] = 255 } return a }
  px.flat = [fl(200, 200, 200), fl(127, 127, 255), fl(255, 128, 128)]
  px.paper = [paperCanvas(size).getContext('2d').getImageData(0, 0, size, size).data, px.cloth[1], fl(255, 150, 0)]
  LAYERS.forEach((l, i) => {
    const p = px[l.t]; for (let k = 0; k < 3; k++) data[k].set(p[k], i * size * size * 4)
    const m = [0, 0, 0]; let c = 0; for (let q = 0; q < p[0].length; q += 4 * 37) { for (let k = 0; k < 3; k++) m[k] += (p[0][q + k] / 255) ** 2.2; c++ } mean.push(new THREE.Vector3(...m.map((v) => Math.max(0.02, v / c))))
  })
  const tex = data.map((d, k) => { const t = new THREE.DataArrayTexture(d, size, size, n); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; if (!k) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; return t })
  return { col: tex[0], nrm: tex[1], arm: tex[2], mean, dispose: () => tex.forEach((t) => t.dispose()) }
}

/** 主角與喪鐘王的專屬貼圖（材質層 9）：顏色、凹凸、R 發光／G 粗糙／B 金屬。小貼圖用在手機。 */
export async function loadBakedTextures(kind, size, aniso = 4) {
  const [color, normal, arm] = await Promise.all(BAKED[kind].map(async (url, k) => {
    const im = await load(url), cv = document.createElement('canvas'), n = Math.min(k ? size / 2 : size, im.width), h = Math.round(n * im.height / im.width); cv.width = n; cv.height = h; cv.getContext('2d').drawImage(im, 0, 0, n, h)
    const t = new THREE.CanvasTexture(cv); t.flipY = false; if (!k) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t
  }))
  return { color, normal, arm, dispose: () => [color, normal, arm].forEach((t) => t.dispose()) }
}

/** 每個人一份，程式共用。u：flash 受擊白、burn 燒、rim 邊光色、fill 只打在這個人身上的補光（不影響地面、不佔燈）、glow 發光色、rep 貼圖密度。 */
export function actorMaterial(tx, { rep = 1, rim = 0x000000, fill = 0x000000, glow = 0xffffff, glowK = 2, baked = null, plug = null /* 某個角色專用的著色器：{ key, u, patch(s) }，見 bell-armor.js */ } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1, metalness: 1 })
  const u = {
    uCol: { value: tx.col }, uNrm: { value: tx.nrm }, uArm: { value: tx.arm }, uMean: { value: tx.mean }, uRep: { value: rep },
    uLay: { value: LAYERS.map((l) => new THREE.Vector4(l.rep, l.str, l.nrm, l.metal)) }, uRgh: { value: LAYERS.map((l) => new THREE.Vector2(...l.rough)) },
    uRim: { value: new THREE.Color(rim) }, uFill: { value: new THREE.Color(fill) }, uGlow: { value: new THREE.Color(glow) }, uGlowK: { value: glowK }, uFlash: { value: 0 }, uFlashC: { value: new THREE.Color(0xfff1da) }, uBurn: { value: 0 }, uCap: { value: 99 }, uDead: { value: 0 }, uEdge: { value: new THREE.Color(0) }, uTime: { value: 0 },
  }
  if (baked) { m.defines.BAKED = 1; Object.assign(u, { uBC: { value: baked.color }, uBN: { value: baked.normal }, uBA: { value: baked.arm }, uBK: { value: 1.6 } }) }
  if (plug) Object.assign(u, plug.u)
  m.userData.u = u
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 _misc;flat varying int vLay;varying float vGlowA,vClean;varying vec2 vT;varying float vH;uniform float uRep;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvLay=int(_misc.x+.5);vGlowA=_misc.y/255.;vClean=_misc.z/255.;vT=vLay==9?uv:uv*uRep;')
      .replace('#include <project_vertex>', 'vH=(modelMatrix*vec4(transformed,1.)).y;\n#include <project_vertex>')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
precision highp sampler2DArray;
uniform sampler2DArray uCol,uNrm,uArm;uniform vec3 uMean[9];uniform vec4 uLay[9];uniform vec2 uRgh[9];uniform vec3 uEdge,uRim,uFill,uGlow,uFlashC;uniform float uGlowK,uFlash,uBurn,uTime,uCap,uDead;
flat varying int vLay;varying float vGlowA,vClean;varying vec2 vT;varying float vH;
#ifdef BAKED
uniform sampler2D uBC,uBN,uBA;uniform float uBK;
#endif
float aH(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float aV(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(aH(i),aH(i+vec2(1.,0.)),f.x),mix(aH(i+vec2(0.,1.)),aH(i+1.),f.x),f.y);}
mat3 actTBN(vec3 p,vec3 n,vec2 q){vec3 a=dFdx(p),b=dFdy(p);vec2 s=dFdx(q),t=dFdy(q);vec3 x=cross(b,n),y=cross(n,a);vec3 T=x*s.x+y*t.x,B=x*s.y+y*t.y;float d=max(dot(T,T),dot(B,B));float k=d==0.?0.:inversesqrt(d);return mat3(T*k,B*k,n);}`)
      .replace('#include <map_fragment>', 'int aI=min(vLay,8);vec4 aL=uLay[aI];vec3 aT=vec3(vT*aL.x,float(aI));vec3 aC=texture(uCol,aT).rgb/uMean[aI];vec3 aM=texture(uArm,aT).rgb;\n#ifdef BAKED\nbool aB=vLay==9;vec3 bC=texture(uBC,vT).rgb,bM=texture(uBA,vT).rgb,bN=texture(uBN,vT).xyz*2.-1.;\n#endif\n')
      .replace('#include <color_fragment>', 'diffuseColor.rgb=pow(max(vColor.rgb,0.),vec3(2.2))*mix(vec3(1.),mix(clamp(aC,0.,3.),vec3(dot(clamp(aC,0.,3.),vec3(.333))),vClean),aL.y)*mix(1.,aM.r,.7);\n#ifdef BAKED\nif(aB)diffuseColor.rgb=pow(vClean,2.2)*min(bC*uBK,vec3(.42));\n#endif\nif(!gl_FrontFacing)diffuseColor.rgb*=.5;float aG=smoothstep(-.05,.45,vH);diffuseColor.rgb*=.5+.5*aG;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.333)))*vec3(.2,.19,.21),uDead);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(uRgh[aI].x+uRgh[aI].y*aM.g,.08,1.);\n#ifdef BAKED\nif(aB)roughnessFactor=clamp(bM.g*.72,.2,1.);\n#endif\n')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=aL.w;\n#ifdef BAKED\nif(aB)metalnessFactor=bM.b*.3;\n#endif\n')
      .replace('#include <normal_fragment_maps>', 'vec3 aN=texture(uNrm,aT).xyz*2.-1.;aN.xy*=aL.z;\n#ifdef BAKED\nif(aB)normal=normalize(actTBN(-vViewPosition,normal,vec2(vT.x,-vT.y))*bN);else\n#endif\nnormal=normalize(actTBN(-vViewPosition,normal,vT)*aN);')
      .replace('#include <emissivemap_fragment>', `float aF=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),aO=1.;
#ifdef BAKED
if(vLay==0||!gl_FrontFacing)aO=.12;
#endif
float aW=clamp(dot(normal,vec3(-.38,.68,.63))*.5+.5,0.,1.);totalEmissiveRadiance+=diffuseColor.rgb*uFill*(.12+.88*aW*aW);

#ifdef BAKED
if(aB)totalEmissiveRadiance+=uGlow*(smoothstep(.3,.8,bM.r)*uGlowK);
#endif
totalEmissiveRadiance+=uGlow*(vGlowA*uGlowK*pow(max(vColor.rgb,0.),vec3(1.6)))+uRim*(aO*aF*aF*aF*smoothstep(-.35,.5,normal.y)*1.15*aG*(1.-uDead)*(.3+1.3*min(1.,diffuseColor.g*1.6)));
if(uBurn>0.){vec2 q=vT*9.;float n=aV(q+aV(q*2.3)*1.4),r=1.-abs(n*2.-1.),k=smoothstep(.86,1.,r),b=.65+.35*sin(uTime*6.+n*19.);
diffuseColor.rgb*=1.-uBurn*.5*smoothstep(.35,.8,r);totalEmissiveRadiance+=uBurn*(vec3(1.9,.4,.04)*k*b+vec3(1.5,.34,.04)*aF*aF*aF*aF);}`)
      .replace('#include <opaque_fragment>', 'float aP=max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b));if(aP>uCap)outgoingLight*=(uCap+(aP-uCap)*.12)/aP;outgoingLight*=1.-uDead*.45;outgoingLight+=uEdge*(1.-uDead)*(aF*aF*(.35+.65*smoothstep(-.4,.6,normal.y))*.85+.012);outgoingLight+=uFlashC*uFlash*(.10+.95*aF*aF)+outgoingLight*uFlash*.8;\n#include <opaque_fragment>')
    plug?.patch(s)
  }
  m.customProgramCacheKey = () => (baked ? 'nt-actor-baked' : 'nt-actor') + (plug?.key || '')
  return m
}
