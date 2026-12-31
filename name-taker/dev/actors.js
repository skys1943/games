// 人物預覽。由 dev/actors-shot.mjs 開啟；window.show({...}) 擺場景、畫一格。
import * as THREE from 'three'
import { createActors } from '../src/view/actors.js'
import floorC from '../../studio/cc0-textures/floor-color.webp'
import floorN from '../../studio/cc0-textures/floor-normal.webp'
const r = new THREE.WebGLRenderer({ canvas: document.querySelector('#c'), antialias: true, preserveDrawingBuffer: true }); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.15
const sc = new THREE.Scene(); sc.background = new THREE.Color(0x05080a); sc.fog = new THREE.Fog(0x05080a, 24, 46)
const cam = new THREE.PerspectiveCamera(38, 1, 0.1, 100), L = new THREE.TextureLoader(), rep = (t, s) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(9, 9); if (s) t.colorSpace = THREE.SRGBColorSpace; return t }
const fl = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ map: rep(L.load(floorC), 1), normalMap: rep(L.load(floorN)), color: 0x59656b, roughness: 0.85 })); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; sc.add(fl)
sc.add(new THREE.HemisphereLight(0x6f8a9c, 0x1a1410, 1.5))
const key = new THREE.DirectionalLight(0xa8c4e0, 2.8); key.position.set(-6, 12, 5); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13 }); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.02; sc.add(key)
const fire = new THREE.PointLight(0xff8a3c, 90, 16, 1.8); fire.position.set(5, 2.4, 1.5); sc.add(fire); const lamp = new THREE.PointLight(0xffe2b8, 9, 7, 1.6); sc.add(lamp)
const INKED = new THREE.MeshBasicMaterial({ color: 0, side: THREE.DoubleSide, fog: false })
const A = createActors(sc, { quality: 'high' }), P = () => ({ x: 0, z: 0, px: 0, pz: 0, a: 0, act: 'idle', actT: 0, actDur: 0, hp: 100 })
const G = { t: 0, freeze: 0, phase: 'wave', player: P(), enemies: [], thralls: [], corpses: [] }
/** steps 前進幾步；fn(g,i) 每步改狀態 */
window.show = async ({ w = 900, h = 600, eye = [0, 1.6, 4], at = [0, 1, 0], fov = 38, g, steps = 30, adv, menu = false, lampAt, black = false /* 純黑剪影：看輪廓認不認得出來 */ }) => {
  await A.ready; Object.assign(G, { player: P(), enemies: [], thralls: [], corpses: [] }, g); const f = adv && new Function('g', 'i', adv)
  for (let i = 0; i < steps; i++) { for (const e of [G.player, ...G.enemies, ...G.thralls]) { e.px = e.x; e.pz = e.z; if (e.vx || e.vz) { e.x += (e.vx || 0) / 60; e.z += (e.vz || 0) / 60 } if (e.play !== false) e.actT += 1 / 60 } for (const c of G.corpses) c.t += 1 / 60; f && f(G, i); G.t += 1 / 60; A.update(G, 1 / 60, 1, { menu }) }
  lamp.position.set(...(lampAt || [G.player.x + 0.6, 2.6, G.player.z + 1.4])); r.setSize(w, h); cam.fov = fov; cam.aspect = w / h; cam.updateProjectionMatrix(); cam.position.set(...eye); cam.lookAt(...at); sc.overrideMaterial = black ? INKED : null; fl.visible = !black; sc.traverse((o) => { if (o.isInstancedMesh) o.visible = !black }); /* 腳下的陰影片不算輪廓 */ sc.background.set(black ? 0xb8bcc0 : 0x05080a); r.render(sc, cam); return { calls: r.info.render.calls, tris: r.info.render.triangles }
}
window.G = G; A.ready.then(() => { window.ok = 1 }, (e) => { window.ok = String(e) })
