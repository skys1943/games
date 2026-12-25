// 截圖清單
const E = (kind, x, z, o = {}) => ({ id: o.id || Math.round(1000 + x * 97 + z * 31), kind, x, z, px: x, pz: z, y: 0, a: 0, act: 'idle', actT: 0, actDur: 0, hp: 1, hpMax: 1, scale: kind === 'bellking' ? 2.6 : 1, shieldUp: kind === 'shield', flash: 0, burn: 0, ...o })
const far = { player: undefined }; const away = { x: 0, z: -30, px: 0, pz: -30, a: 0, act: 'idle', actT: 0, actDur: 0 }
// 遊戲鏡頭：視角 38 度、俯角 52 度、畫面高約 14 公尺
const D = 7 / Math.tan((19 * Math.PI) / 180) * 0.92, C52 = Math.cos(0.9076), S52 = Math.sin(0.9076); export const GAME = (x = 0, z = 0) => ({ w: 1200, h: 675, eye: [x, D * S52, z + D * C52], at: [x, 0.5, z] })
const near = (k, s = 1) => [{ w: 700, h: 800, eye: [1.3 * s, 2.0 * s, 3.3 * s], at: [0, 0.9 * s, 0], g: { player: away, enemies: [E(k, 0, 0)] }, lampAt: [2 * s, 2.4 * s, 2 * s] }, { w: 700, h: 800, eye: [-1.6 * s, 2.6 * s, -3.0 * s], at: [0, 0.9 * s, 0], g: { player: away, enemies: [E(k, 0, 0)] }, lampAt: [-2 * s, 2.6 * s, -2 * s] }]
const MV = [['slam', 0.95], ['sweep', 0.85], ['rings', 0.8], ['bells', 0.6], ['dome', 4.2], ['knock', 0.9]]
const still = (act, d, k, o = {}) => ({ act, actDur: d, actT: d * k, play: false, ...o })
const wide = (n, sp, y = 7, z = 11, h = 420) => ({ w: 1500, h, eye: [0, y, z], at: [0, 1.6, 0], lampAt: [0, 5, 5] })
const heroAt = (act, d, k, o = {}) => ({ w: 380, h: 420, eye: [1.6, 3.6, 4.2], at: [0, 0.85, 0], steps: 20, lampAt: [1.5, 2.6, 1.8], g: { player: { x: 0, z: 0, px: 0, pz: 0, a: 0, ...still(act, d, k), ...o } } })
const foes = (kind, list, sp = 1.9) => ({ w: 1500, h: 420, eye: [0, 4.2, 7.6], at: [0, 0.7, 0], lampAt: [0, 3.5, 3], fov: 34, steps: 24, g: { player: away, enemies: kind === 'thrall' ? [] : list.map((o, i) => E(kind, (i - (list.length - 1) / 2) * sp, 0, { id: 50 + i, a: 0.35, ...o })), thralls: kind === 'thrall' ? list.map((o, i) => E(kind, (i - (list.length - 1) / 2) * sp, 0, { id: 50 + i, a: 0.35, ...o })) : [] } })
const run = (v) => ({ act: 'walk', vz: v * Math.cos(0.35), vx: v * Math.sin(0.35) })
const foeSet = (k, w, a, v) => foes(k, [run(v), still('spawn', 1, 0.4), still('windup', w, 0.8), still('attack', a, 0.5), still('recover', 1, 0.4), still('stun', 1.5, 0.3), still('hurt', 0.25, 0.1)])
export const SHOTS = {
  bmove: [0.45, 0.82, 1].map((k) => ({ ...wide(), eye: [0, 11, 19], at: [0, 2, 0], fov: 32, steps: 24, g: { player: away, enemies: MV.map(([m, d], i) => E('bellking', (i - 2.5) * 5.6, 0, { id: 20 + i, a: 0.3, move: m, ...still('windup', d, k) })) } })),
  bhit: { ...wide(), eye: [0, 11, 19], at: [0, 2, 0], fov: 32, steps: 24, g: { player: away, enemies: [...MV.map(([m, d], i) => E('bellking', (i - 3) * 5, 0, { id: 20 + i, a: 0.3, move: m, ...still('attack', 0.35, 0.8) })), E('bellking', 15, 0, { id: 40, a: 0.3, ...still('kneel', 1.2, 1) })] } },
  hmove: [heroAt('idle', 0, 0), heroAt('run', 0, 0, { play: true, vz: 6, z: -2.4, pz: -2.4 }), heroAt('dash', 0.2, 0.1), heroAt('dash', 0.2, 0.65), heroAt('dash', 0.2, 1), heroAt('bolt', 0.22, 0.4), heroAt('rain', 0.32, 0.8), heroAt('raise', 0.36, 0.95)],
  hmove2: [heroAt('name', 0.7, 0.45), heroAt('name', 0.7, 0.9), heroAt('roll', 0.28, 0.3), heroAt('roll', 0.28, 0.65), heroAt('hurt', 0.22, 0.3), heroAt('take', 2, 0.55), heroAt('take', 2, 1), heroAt('dead', 1.4, 1)],
  mcrawler: foeSet('crawler', 0.45, 0.22, 5), mghoul: foeSet('ghoul', 0.55, 0.32, 6), mshield: foeSet('shield', 0.75, 0.25, 2.8), mcaster: foeSet('caster', 0.7, 0.25, 3.2),
  mthrall: foes('thrall', [run(4), still('spawn', 1, 0.4), still('attack', 0.45, 0.25), still('attack', 0.45, 0.7), { act: 'idle' }]),
  die: [0.1, 0.35, 0.8, 1.6].map((t) => ({ w: 1500, h: 420, eye: [0, 5, 8.5], at: [0, 0.5, 0], lampAt: [0, 3.5, 3], fov: 34, steps: Math.round(t * 60), g: { player: away, corpses: ['crawler', 'ghoul', 'shield', 'caster', 'crawler'].map((k, i) => ({ id: 70 + i, kind: k, x: (i - 2) * 2, z: 0, a: 0.4, t: 0, dur: 6, power: 1 + i * 0.4, dx: 0.3, dz: -0.9 })).concat([{ id: 90, kind: 'bellking', x: 5, z: -5, a: 0, t: 0, dur: 9, power: 0, dx: 0, dz: 0, scale: 2.6 }]) } })),
  hero: [{ w: 700, h: 800, eye: [0.9, 1.9, 3.4], at: [0, 0.95, 0], lampAt: [1.6, 2.2, 1.8] }, { w: 700, h: 800, eye: [-1.6, 2.5, -3.0], at: [0, 0.95, 0], lampAt: [-1.8, 2.6, -1.8] }],
  menu: { w: 900, h: 800, menu: true, eye: [0.5, 1.5, 2.6], at: [0, 1.2, 0], lampAt: [1.4, 1.9, 1.5], steps: 60 },
  back: { w: 700, h: 800, menu: true, eye: [-0.9, 1.7, -3.1], at: [0, 1.0, 0], lampAt: [-1.2, 2.6, -2], steps: 60 }, bosstop: { w: 700, h: 700, eye: [0, 9.6, 8.6], at: [0, 2.2, 0], lampAt: [2, 5, 4], g: { player: away, enemies: [E('bellking', 0, 0, { a: 0.35 })] } },
  crawler: near('crawler', 0.8), ghoul: near('ghoul'), shield: near('shield'), caster: near('caster', 1.1), bellking: near('bellking', 2.5),
  thrall: [{ w: 700, h: 800, eye: [1.2, 1.9, 3.1], at: [0, 0.9, 0], g: { player: away, thralls: [E('thrall', 0, 0)] }, lampAt: [2, 2.4, 2] }],
  game: { ...GAME(), g: { player: { x: 0, z: 1, px: 0, pz: 1, a: 0.6, act: 'idle', actT: 0, actDur: 0 }, enemies: [E('crawler', -4, -1, { a: 1.4 }), E('crawler', -3, 3, { a: 2.2 }), E('crawler', -5.5, 1.5, { a: 1.6 }), E('ghoul', 3.6, -1, { a: -1 }), E('ghoul', 5, 2.6, { a: -1.7 }), E('shield', -1.2, -4, { a: 0.2 }), E('shield', 1.6, -4.3, { a: -0.2 }), E('caster', 6.5, -4.5, { a: -0.9 }), E('bellking', -6.5, -4.5, { a: 0.9 }), E('ghoul', 3.4, 4.6, { a: -2.4, elite: true, scale: 1.45 })], thralls: [E('thrall', 1.8, 1.4, { a: 0.4 }), E('thrall', -1.8, 0.4, { a: -0.4 })] } },
}
