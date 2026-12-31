import { test } from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'

// 畫面程式會匯入貼圖，先打包（圖檔當空的）再載入
const src = "export * as THREE from 'three'; export { Batch, DETAIL, setDetail, M, chamfer } from './src/view/stage-build.js'"
const out = await build({ stdin: { contents: src, resolveDir: '.' }, bundle: true, format: 'esm', write: false, loader: { '.webp': 'empty', '.glb': 'empty', '.woff2': 'empty' } })
const { THREE, Batch, DETAIL, setDetail, M, chamfer } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].contents).toString('base64'))

const mats = { slab: new THREE.MeshBasicMaterial(), iron: new THREE.MeshBasicMaterial() }
const fill = (b) => { for (let i = 0; i < 200; i++) { b.add('slab', chamfer(0.3, 0.2, 0.3), M(i * 0.7 - 70, 0, (i % 9) * 1.3)); b.add('iron', chamfer(0.3, 0.2, 0.3), M(i, 0, 0)) } const list = b.meshes(mats, new THREE.Group()); return { slab: list.find((m) => m.material === mats.slab), iron: list.find((m) => m.material === mats.iron) } }
const drawn = (m) => Math.min(m.geometry.attributes.position.count, m.geometry.drawRange.count)

test('低畫質減量：碎物少畫約一半、鐵鍊不動，切回來全部恢復，不增加網格數', () => {
  DETAIL.low = false
  const { slab, iron } = fill(new Batch(true)), all = slab.geometry.attributes.position.count
  assert.equal(drawn(slab), all)
  DETAIL.low = true; setDetail(slab); setDetail(iron)
  assert.ok(drawn(slab) > all * 0.25 && drawn(slab) < all * 0.7, `${drawn(slab)} / ${all}`)
  assert.equal(drawn(slab) % 3, 0); assert.equal(drawn(iron), iron.geometry.attributes.position.count)
  DETAIL.low = false; setDetail(slab); assert.equal(drawn(slab), all)
})
test('低畫質減量：低畫質下才建的房間也照減；一般批次不受影響', () => {
  DETAIL.low = true
  try {
    const thin = fill(new Batch(true)).slab, plain = fill(new Batch()).slab
    assert.ok(drawn(thin) < thin.geometry.attributes.position.count); assert.equal(drawn(plain), plain.geometry.attributes.position.count)
  } finally { DETAIL.low = false }
})
