import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createVeil, hidden, OCC, SPOTS } from '../src/view/stage-veil.js'

const C = { x: 0, y: 10, z: 9 }, pillar = { x: 0, z: -4, r: 0.95, h: 4, span: 1.5 }
const world = (o = {}) => ({ player: { x: 9, z: 6 }, enemies: [], warns: [], arena: { props: [] }, ...o })
const run = (v, g, tall, sec, off) => { for (let i = 0; i < sec * 60; i++) v.update(g, C, 1 / 60, tall, off) }

test('遮擋：柱子後面被擋，前面、旁邊、遠處露得出來的不算', () => {
  assert.equal(hidden(C, 0, 1, -5.5, pillar), true)
  assert.equal(hidden(C, 0, 1, -2, pillar), false)
  assert.equal(hidden(C, 3, 1, -5.5, pillar), false)
  assert.equal(hidden(C, 0, 1, -5.5, { ...pillar, h: 0.8 }), false)
})
test('遮擋：主角、敵人、預警都會讓柱子變淡；離開後恢復；過場不淡', () => {
  for (const g of [world({ player: { x: 0, z: -5.5 } }), world({ player: { x: 2, z: 0 }, enemies: [{ x: 0, z: -5.5 }] }), world({ warns: [{ x: 0, z: -5.5 }] })]) {
    const v = createVeil(), tall = [pillar]; run(v, g, tall, 1); assert.ok(OCC.value[0].w > 0.95)
    g.player = { x: 9, z: 6 }; g.enemies = []; g.warns = []; run(v, g, tall, 3); assert.equal(OCC.value[0].w, 0)
  }
  const v = createVeil(); run(v, world({ player: { x: 0, z: -5.5 } }), [pillar], 1, true); assert.equal(OCC.value[0].w, 0)
})
test('遮擋：站著的書架會淡，倒下的不會；換房清掉舊的，數量不超過上限', () => {
  const shelf = { kind: 'shelf', x: 0, z: -4, dead: false }, g = world({ player: { x: 0, z: -5.2 }, arena: { props: [shelf] } }), v = createVeil(), none = []
  run(v, g, none, 1); assert.ok(OCC.value[0].w > 0.95)
  shelf.dead = true; run(v, g, none, 3); assert.equal(OCC.value[0].w, 0)
  run(v, world({ arena: { props: Array.from({ length: 20 }, (_, i) => ({ kind: 'shelf', x: i, z: 0 })) } }), [pillar], 0.1); assert.equal(OCC.value.length, SPOTS)
  run(v, world(), [], 0.1); assert.ok(OCC.value.every((o) => o.z === 0 && o.w === 0))
})
