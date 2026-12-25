// 規則層入口：不碰 DOM、時間與系統亂數，Node 可直接執行。
import { ARENA, GROWTH } from './data.js'
import { createChain, resizeChain, updateChain } from './chain.js'
import { createPlayer, readInput, updatePlayer, updatePreview, updateStrike } from './player.js'
import { updateStreak } from './combat.js'
import { attach, makeCorpse, updateLoose } from './corpses.js'
import { riseFromLoose, updateEnemies } from './enemies.js'
import { updateShots, updateStatus, updateThrown, updateWarns, updateZones } from './hazards.js'
import { equip, updateWaves } from './waves.js'
import { eliteDrop, enterStage, updateAct } from './act.js'
import { difficultyOf, openCrypt, usable } from './meta.js'
import { updateBraziers, updateHazards } from './props.js'
import { FIRST_STAGE } from './stages.js'
import { shuffle } from './util.js'

export { GEAR, KINDS, RELICS } from './data.js'
export { chooseGear } from './waves.js'

export const STEP = 1 / 60

const PROPS = [
  { kind: 'gallows', x: 0, z: -7.6, r: 1.1, a: 0 },
  { kind: 'pillar', x: -9.2, z: -4.4, r: 0.75, a: 0 },
  { kind: 'pillar', x: 9.2, z: -4.4, r: 0.75, a: 0 },
  { kind: 'pillar', x: -9.2, z: 5.2, r: 0.75, a: 0 },
  { kind: 'pillar', x: 9.2, z: 5.2, r: 0.75, a: 0 },
  { kind: 'stump', x: 5.4, z: -8.8, r: 0.55, a: 0.6 },
  { kind: 'cage', x: -14.4, z: 0.6, r: 0.95, a: 0.4 },
  { kind: 'cage', x: 14.4, z: -0.8, r: 0.95, a: -0.3 },
]

/**
 * mode：'act1'＝第一幕（正式），'waves'＝單一場地五波。
 * act1：difficulty 1～3、buried＝墓窖那具（存檔裡叫 crypt，兩個名字都收）、stage＝直接從某一處開始、gears＝起始裝備。
 * waves 測試用選項：wave＝從第幾波開始（0、1 都是第一波），bossOnly＝直接打頭目，
 * empty＝不自動出怪的空場地（單元測試用）。
 */
export function createGame({ seed = 1, mode = 'act1', gear = [], bossOnly = false, wave = 0, empty = false, difficulty = 1, buried, crypt, stage = FIRST_STAGE, gears = [] } = {}) {
  const act = mode === 'act1'
  const player = createPlayer([], act ? gears.slice() : null)
  const g = {
    t: 0, freeze: 0, phase: 'play', wave: 0, waveMax: 5, kills: 0, bestHit: 0, combo: 0, offer: null,
    arena: { hw: ARENA.hw, hh: ARENA.hh, hazards: [], props: PROPS.map((p) => ({ ...p })) },
    player, chain: createChain(player), corpses: [], loose: [], thrown: [], enemies: [], shots: [], zones: [], warns: [],
    preview: null, events: [], boss: null, mode, stage: null, drops: [], near: null, stats: null, specials: {}, difficulty: difficultyOf(difficulty).n,
    // 以下是規則內部用
    rngState: (seed * 2654435761) | 0, lastId: 0, comboT: 0, grabbed: new Set(), spawn: null, nextT: 1,
    wantOffer: false, bossOnly, bossDown: false, lap: null, lapOn: false, leaving: null, empty,
    perKill: act ? GROWTH.perKillAct : GROWTH.perKill, onElite: act ? eliteDrop : null,
  }
  g.relicOrder = shuffle(g, ['guillotine', 'emberspear', 'soulsickle'])
  if (wave > 1) g.wave = Math.min(wave, g.waveMax) - 1
  if (bossOnly) g.wave = g.waveMax
  const first = openCrypt(act ? usable(buried ?? crypt, g.difficulty) : null) ?? { kind: 'bone', name: '第一個', forever: true, hp: 999, hpMax: 999, shield: false }
  attach(g, makeCorpse(g, first.kind, { ...first, x: 0, z: player.z - 2 }), { silent: true })
  for (const id of gear) equip(g, id)
  if (bossOnly) {
    for (const kind of ['bone', 'spear', 'shield']) {
      if (g.corpses.length < player.cap) attach(g, makeCorpse(g, kind, { x: 0, z: player.z - 3 }), { silent: true })
    }
  }
  resizeChain(g)
  if (act) enterStage(g, stage)
  updateChain(g, STEP)
  return g
}

export function step(g, cmd = {}) {
  if (g.phase === 'choose') return
  readInput(g, cmd)
  if (g.freeze > 0) {
    g.freeze = Math.max(0, g.freeze - STEP)
    return
  }
  const dt = STEP
  g.t += dt
  updatePlayer(g, g.phase === 'dead' ? {} : cmd, dt)
  updateChain(g, dt)
  updateBraziers(g)
  updateStrike(g, dt)
  updateThrown(g, dt)
  updateEnemies(g, dt)
  updateHazards(g, dt)
  updateShots(g, dt)
  updateZones(g, dt)
  updateStatus(g, dt)
  updateWarns(g, dt)
  updateStreak(g, dt)
  updateLoose(g, dt, riseFromLoose)
  if (g.stage) updateAct(g, dt)
  else if (!g.empty) updateWaves(g, dt)
  if (g.comboT > 0) { g.comboT -= dt; if (g.comboT <= 0) g.combo = 0 }
  updatePreview(g)
}

export function drain(g) {
  const out = g.events
  g.events = []
  return out
}
