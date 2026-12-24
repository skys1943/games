// 讀入 GLB，把角色的多個零件併成單一蒙皮網格（每隻怪只要兩次繪製）。
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clone as cloneRig } from 'three/examples/jsm/utils/SkeletonUtils.js';
import heroB from '../assets/hero.glb'; import warB from '../assets/warrior.glb'; import minB from '../assets/minion.glb'; import propB from '../assets/props.glb'; import wepB from '../assets/weapons.glb';
const loader = new GLTFLoader(), read = b => loader.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '');
const plain = (a, C) => { const n = a.itemSize, o = new C(a.count * n); for (let i = 0; i < a.count; i++) for (let k = 0; k < n; k++) o[i * n + k] = a.getComponent(i, k); return new THREE.BufferAttribute(o, n); };
function clean(g, skin) {
  const o = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv']) o.setAttribute(k, g.attributes[k] ? plain(g.attributes[k], Float32Array) : new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); // 發光眼睛沒有貼圖座標，補零
  if (skin) { o.setAttribute('skinIndex', plain(g.attributes.skinIndex, Uint16Array)); o.setAttribute('skinWeight', plain(g.attributes.skinWeight, Float32Array)); }
  o.setIndex(g.index ? [...g.index.array] : [...Array(g.attributes.position.count).keys()]); return o;
}
// 重塑身形：原模型是大頭短手腳，依骨頭縮放零件並改接點，動畫只用到旋轉所以照樣能播
const BUILD = { head: [0.43, 0.47, 0.46], hips: [0.68, 1, 0.7], spine: [0.66, 0.98, 0.68], chest: [0.76, 1, 0.68], upperarm: [0.74, 1.08, 0.74], lowerarm: [0.74, 1.08, 0.74], wrist: [0.75, 0.9, 0.75], hand: [0.75, 0.85, 0.75], upperleg: [0.7, 2.4, 0.72], lowerleg: [0.7, 2.4, 0.72], foot: [0.72, 0.8, 0.85], toes: [0.72, 0.8, 0.85] };
function reshape(geos, sk, clips, build) {
  const { bones, boneInverses } = sk, S = bones.map(b => new THREE.Vector3(...(build[b.name.replace(/[lr]$/, '')] ?? build[b.name] ?? [1, 1, 1]))), idx = new Map(bones.map((b, i) => [b, i])), W = boneInverses.map(m => m.clone().invert()), N = [];
  const world = (i, k) => { if (N[i]) return N[i]; const p = idx.get(bones[i].parent); if (p === undefined) return N[i] = W[i].clone(); const l = boneInverses[p].clone().multiply(W[i]), t = new THREE.Vector3().setFromMatrixPosition(l).multiply(S[p]); if (bones[i].name === 'hips') t.multiplyScalar(k); l.setPosition(t); return N[i] = world(p, k).clone().multiply(l); };
  const at = n => idx.get(bones.find(b => b.name === n)), y = m => m.elements[13]; let k = 1; bones.forEach((_, i) => world(i, 1));
  const hy = y(W[at('hips')]); k = (hy + y(W[at('footl')]) - y(N[at('footl')])) / hy; N.length = 0; bones.forEach((_, i) => world(i, k)); // 腿變長後把骨盆抬高，腳才會踩在地上
  const D = bones.map((_, i) => N[i].clone().multiply(new THREE.Matrix4().makeScale(...S[i].toArray())).multiply(boneInverses[i])), R = D.map(m => new THREE.Matrix3().getNormalMatrix(m)), v = new THREE.Vector3(), o = new THREE.Vector3(), q = new THREE.Vector3();
  for (const g of geos) { const P = g.attributes.position, M = g.attributes.normal, I = g.attributes.skinIndex, w = g.attributes.skinWeight; for (let i = 0; i < P.count; i++) { for (const [a, nrm] of [[P, false], [M, true]]) { o.set(0, 0, 0); for (let j = 0; j < 4; j++) { const f = w.getComponent(i, j); if (!f) continue; q.fromBufferAttribute(a, i); nrm ? q.applyMatrix3(R[I.getComponent(i, j)]).normalize() : q.applyMatrix4(D[I.getComponent(i, j)]); o.addScaledVector(q, f); } if (nrm) o.normalize(); a.setXYZ(i, o.x, o.y, o.z); } } }
  bones.forEach((b, i) => { const p = idx.get(b.parent), f = p === undefined ? v.set(1, 1, 1) : v.copy(S[p]); if (b.name === 'hips') f.multiplyScalar(k); b.position.multiply(f); boneInverses[i].copy(N[i]).invert(); b.userData.f = f.toArray(); });
  const F = Object.fromEntries(bones.map(b => [b.name, b.userData.f])); for (const c of clips) for (const t of c.tracks) { const [n, prop] = t.name.split('.'); if (prop === 'position' && F[n]) for (let i = 0; i < t.values.length; i++) t.values[i] *= F[n][i % 3]; }
}
function weld(gltf) {
  const root = gltf.scene, meshes = []; root.traverse(o => { if (o.isMesh) meshes.push(o); });
  const sk = meshes.find(m => m.isSkinnedMesh), bones = sk.skeleton.bones, parts = { body: [], eyes: [] }; let map = null;
  for (const m of meshes) {
    const eyes = /Glow/.test(m.material.name); let g;
    if (!eyes) map ??= m.material.map;
    if (m.isSkinnedMesh) g = clean(m.geometry, true);
    else { // 頭盔、披風：直接黏在骨頭上
      g = clean(m.geometry, false); const i = bones.indexOf(m.parent), n = g.attributes.position.count;
      m.updateMatrix(); g.applyMatrix4(new THREE.Matrix4().copy(sk.skeleton.boneInverses[i]).invert().multiply(m.matrix));
      g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(n * 4).map((_, k) => k % 4 ? 0 : i), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(n * 4).map((_, k) => k % 4 ? 0 : 1), 4));
    }
    parts[eyes ? 'eyes' : 'body'].push(g);
  }
  reshape([...parts.body, ...parts.eyes], sk.skeleton, gltf.animations, BUILD);
  const parent = sk.parent; for (const m of meshes) m.removeFromParent();
  for (const [k, l] of Object.entries(parts)) if (l.length) { const s = new THREE.SkinnedMesh(mergeGeometries(l), new THREE.MeshStandardMaterial()); s.name = k; s.frustumCulled = false; s.bind(sk.skeleton, new THREE.Matrix4()); s.castShadow = k === 'body'; parent.add(s); }
  return { root, map, clips: Object.fromEntries(gltf.animations.map(c => [c.name, c])) };
}
// 主角兜帽原本是亮綠色，改成暗紅，較合氣氛也和食屍鬼區隔
function dye(map) {
  const i = map.image, c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, c.width, c.height), a = d.data;
  for (let k = 0; k < a.length; k += 4) { const [r, v, b] = [a[k], a[k + 1], a[k + 2]]; if (v > r * 1.04 && v > b * 1.04) { const l = (r + v * 2 + b) / 4; a[k] = l * 0.36; a[k + 1] = l * 0.19; a[k + 2] = l * 0.19; } else { const l = (r + v + b) / 3; a[k] = (r * 0.3 + l * 0.7) * 0.6; a[k + 1] = (v * 0.3 + l * 0.7) * 0.57; a[k + 2] = (b * 0.3 + l * 0.7) * 0.6; } }
  g.putImageData(d, 0, 0); const t = map.clone(); t.source = new THREE.TextureSource(c); t.needsUpdate = true; return t;
}
// 降飽和、壓暗，去掉玩具般的鮮豔色塊
function grim(map, gray, dark) { const i = map.image, c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, c.width, c.height), a = d.data; for (let k = 0; k < a.length; k += 4) { const l = a[k] * 0.3 + a[k + 1] * 0.59 + a[k + 2] * 0.11; for (let j = 0; j < 3; j++) a[k + j] = (a[k + j] * (1 - gray) + l * gray) * dark; } g.putImageData(d, 0, 0); const t = map.clone(); t.source = new THREE.TextureSource(c); t.needsUpdate = true; return t; }
// 髒污與血漬：依模型表面座標疊上不規則暗斑，近看不再是一整塊平塗
export const dirty = (m, blood = 0.35, scale = 5) => { m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;float hs(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}float ns(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hs(i),hs(i+vec3(1,0,0)),f.x),mix(hs(i+vec3(0,1,0)),hs(i+vec3(1,1,0)),f.x),f.y),mix(mix(hs(i+vec3(0,0,1)),hs(i+vec3(1,0,1)),f.x),mix(hs(i+vec3(0,1,1)),hs(i+vec3(1)),f.x),f.y),f.z);}').replace('#include <map_fragment>', `#include <map_fragment>\nfloat gn=ns(vO*${scale.toFixed(1)})*.6+ns(vO*${(scale * 3.1).toFixed(1)})*.4;diffuseColor.rgb*=.42+1.05*gn;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.09,.008,.006),smoothstep(.6,.72,ns(vO*${(scale * 0.75).toFixed(2)}+7.))*${blood.toFixed(2)});`); }; m.customProgramCacheKey = () => 'dirty' + blood + '-' + scale; return m; };
export async function loadModels() {
  const [hero, war, min, props, weps] = await Promise.all([heroB, warB, minB, propB, wepB].map(read));
  const M = { hero: weld(hero), soldier: weld(war), ghoul: weld(min), props: {}, weapons: {} };
  M.hero.map = dye(M.hero.map); for (const k of ['soldier', 'ghoul']) M[k].map = grim(M[k].map, 0.75, 0.72); M.ghoul.clips = M.soldier.clips; M.keeper = M.soldier;
  props.scene.updateMatrixWorld(true); weps.scene.updateMatrixWorld(true);
  for (const g of props.scene.children) { const l = []; g.traverse(o => { if (o.isMesh) { const c = clean(o.geometry); c.applyMatrix4(o.matrixWorld); l.push(c); M.propMap ??= o.material.map; } }); M.props[g.name] = mergeGeometries(l); }
  M.propMap = grim(M.propMap, 0.8, 0.78);
  for (const g of weps.scene.children) g.traverse(o => { if (o.isMesh) { const c = clean(o.geometry); c.applyMatrix4(o.matrixWorld); M.weapons[g.name] = { geo: c, map: o.material.map }; } });
  return M;
}
const LOOK = {
  hero: { color: 0xffffff, weapon: ['sword', 'handslotr', 1.05, 0xdfe6f2] },
  soldier: { color: 0xb9b2a4, eyes: [0.5, 2.2, 3.2], weapon: ['Skeleton_Blade', 'handslotr', 1, 0x9aa2ad], shield: true },
  ghoul: { color: 0x8f9a80, eyes: [3.2, 1.1, 0.2] },
  keeper: { color: 0xb89c90, eyes: [3.6, 0.35, 0.15], weapon: ['Skeleton_Axe', 'handslotr', 1.25, 0xb0a090] },
};
// 一個可播放動畫的角色實體
export function makeActor(M, type) {
  const src = M[type], L = LOOK[type], root = cloneRig(src.root), mixer = new THREE.AnimationMixer(root), acts = {}, A = { root, mixer, type, cur: null, mats: [] };
  root.traverse(o => {
    if (o.name === 'body') { o.material = dirty(new THREE.MeshStandardMaterial({ map: src.map, color: L.color, roughness: 0.78, emissive: 0xffffff, emissiveIntensity: 0 }), type === 'hero' ? 0.25 : 0.8); A.mats.push(o.material); }
    if (o.name === 'eyes') { o.material = new THREE.MeshBasicMaterial({ color: new THREE.Color(...L.eyes), toneMapped: false }); A.eyes = o.material; }
  });
  const hold = (key, bone, s, col) => { const w = M.weapons[key], m = new THREE.Mesh(w.geo, new THREE.MeshStandardMaterial({ map: w.map, color: col, roughness: 0.35, metalness: 0.35 })); m.scale.setScalar(s); m.castShadow = true; root.getObjectByName(bone).add(m); return m; };
  if (L.weapon) A.weapon = hold(...L.weapon); if (L.shield) hold('Skeleton_Shield_Large_A', 'handslotl', 0.9, 0x9a8f80);
  A.play = (name, { fade = 0.12, dur, once = false, from = 0, restart = false, speed = 1 } = {}) => {
    const clip = src.clips[name]; if (!clip) throw new Error('沒有動畫 ' + name);
    const a = acts[name] ??= mixer.clipAction(clip); a.timeScale = dur ? (clip.duration - from) / dur : speed; if (A.cur === a && !restart) return;
    a.reset(); a.time = from; a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = once; a.enabled = true;
    if (A.cur && A.cur !== a && fade) { a.crossFadeFrom(A.cur, fade, false); } else if (A.cur && A.cur !== a) A.cur.stop(); a.play(); A.cur = a;
  };
  A.len = n => src.clips[n].duration; A.stop = () => { mixer.stopAllAction(); A.cur = null; };
  return A;
}
