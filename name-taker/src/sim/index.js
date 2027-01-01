// 〈奪名者〉規則入口：固定 1/60 秒，同種子同輸入結果一致
import { STEP, MAX_ALIVE, RULES, KINDS, SKILLS, isBoss } from './data.js'
import { ROOMS, ROOM_MAX, ROOM_MAX2, ROOM_MAX3, isBossRoom, tombDoor, HEAL, DOOR, LAMP, BATCHES, MORE, MORE_BOON, HOLD, CRYPT, LETTER, ELITES, isElite, makeArena, makeDoors, pickLoot, lootSpots, clearSpot } from './rooms.js'
import { rnd, id, dist, emit, freeze, kill, damage, multi, clamp, hyp, angTo, confine } from './core.js'
import { makePlayer, readInput, ageBuffer, stepPlayer, stepFields, stepThralls, gainRelic } from './player.js'
import { spawn, stepEnemies, stepHazards, lampOf } from './foes.js'
import { initBoss } from './boss.js'
import { initScribe } from './scribe.js'
import { initNameless, clearNameless } from './nameless.js'
import { reset3, stepTomb3 } from './tomb3.js'
import { stepGear2 } from './gear2.js'
import { stepGear3 } from './gear3.js'
import { stepGear4 } from './gear4.js'
import { stepSteles } from './stele.js'
import { coreLv, coreDue, pickCores, gainCore, nameCd, coreGrown, full, askSwap, stepSwap, stepCores, fillDash } from './cores.js'
import { fightStart } from './boons.js'
import { eliteOf, gainTorn, stepPlates, stepTear, stepTorn } from './torn.js'
import { clampOath } from '../oath.js'
import { OATH, newOath, sworn, stepOath, strikeOut, hunters, dropHunters } from './oath.js'
import { newWater, stepTomb2, clearScribe } from './tomb2.js'
import { omen, startOmen, enterOmen, newOmen, hangProps, stepOmen, shadeBatch, sendGuard } from './omen.js'
export { RELICS, COMBOS, SKILLS, KINDS, MOVES } from './data.js'
export { ROOMS, REWARDS } from './rooms.js'
export { STEP, isBoss }
export { coreLv, gainCore, previewSwap } from './cores.js'
export { CORES, CAP, SALVAGE, TORN, TORN_CAP, OWNERS } from './data.js'
export { tearOptions, tornOf, grudgeOf } from './torn.js'
export { omen } from './omen.js'
export { WHOLE, GRUDGES, OMENS } from './data.js'
/** 一場有幾座墓 */
export const TOMBS = 3
const LAST = [0, ROOM_MAX, ROOM_MAX2, ROOM_MAX3], tombOf = (n) => (n > ROOM_MAX2 ? 3 : n > ROOM_MAX ? 2 : 1), KING = [null, 'bellking', 'scribe', 'nameless']
const ENDS = { boss: 1, finale: 1, boss2: 2, finale2: 2, boss3: 3, finale3: 3 }

/** at：第幾間（1..11）、'boss'、'finale'、'boss2'、'finale2'、'boss3'、'finale3'；names：帶進場的名，最多兩個；room 指定房型（測試用）；last：上一場撿過的裝備；
 *  gear：刻開的裝備 id（RELICS 裡 lock 的，沒在這裡就不掉）；fresh：其中從沒撿過的，會保證掉出來；
 *  unseen：{ relics, combos } 這個存檔沒撿過的裝備、沒湊過的共鳴，掉落會優先給，不給就跟沒有一樣；
 *  boons、start：場外養成帶進來的強化與起手（src/meta.js 的 boonsOf 與 meta.start），不給就跟沒有一樣；
 *  oath：墓誌第幾層（src/oath.js），0＝沒帶；
 *  torn：帶進場的菁英的名，最多兩個，不同招（src/sim/torn.js）；
 *  whole：撕名時能不能整張撕；wholes：帶進場的 torn 裡哪幾個是整張撕的；
 *  omen：墓相，null＝整場沒有、'roll'＝每座墓一條（用種子挑）、給 id＝這座用它，之後照挑（src/sim/omen.js）；lately：上一場走過的墓相，這場盡量不給；
 *  core：流派核心 id＝開場就有、'none'＝整場不發、不給＝清完第一間三選一（src/sim/cores.js） */
export function createGame({ seed = 1, names = [], relics = [], last = [], at, room, boons = {}, start = null, gear = [], fresh = [], unseen = {}, oath = 0, core = null, torn = [], whole = false, wholes = [], omen: sign = null, lately = [] } = {}) {
  const g = {
    t: 0, freeze: 0, phase: 'wave', phaseT: 0, phaseDur: 0, wave: 1, waveMax: ROOM_MAX, tomb: 1, kills: 0, combo: 0, comboT: 0, rs: (seed * 2654435761) | 0, nid: 0, seed,
    arena: null, room: null, doors: [], reward: null, next: null, path: [], last: [...last], gear: [...gear], fresh: [...fresh], unseen: { relics: [...(unseen?.relics ?? [])], combos: [...(unseen?.combos ?? [])], cores: [...(unseen?.cores ?? [])] },
    enemies: [], boss: null, thralls: [], corpses: [], rains: [], walls: [], rings: [], bells: [], shots: [], warns: [], drops: [], web: [], orbs: [], waves: [], echoes: [], frosts: [], decoys: [], moons: [], coals: [], binds: [], events: [],
    inks: [], links: [], glyphs: [], scrolls: [], water: null, tide: null, shockT: 0,
    tiles: [], blades: [], shades: [], steles: [], rubble: [], chants: [], recoils: [], seams: [], coffins: [], spikes: [], debts: [], chantT: 0, chorusT: 0, slowT: 0, mirror: null, taken: [], afters: [], skies: [], noCore: core === 'none', swap: null,
    plates: [], hexes: [], brands: [], tear: null, met: [], gales: [], whole: !!whole, grudge: null, omen: null, omens: [], lately: [...lately], omenOn: false, omenS: newOmen(),
    opening: false, boon: !!(boons?.pick && boons?.revive), batch: 0, batchT: 0, batchIn: 0.6, shown: [], lootAt: null, queue: [],
    oath: clampOath(oath), oathS: newOath(),
  }
  const n = clamp(Math.floor(+at) || 1, 1, ROOM_MAX3), final = !!ENDS[at], T = ENDS[at] || tombOf(n), boss = T === 1 ? 'boss' : 'boss' + T
  const first = ROOMS[room] && !isBossRoom(room) ? room : { 6: 'flood', 7: 'shelves', 8: 'crypt', 9: 'mirror', 10: 'crumble', 11: 'pit' }[n] || 'hall'
  if (T === 3) names = names.length ? names : ['toll', 'edict']; else for (const q of at === 'finale2' ? ['toll', 'edict'] : T === 2 ? ['toll'] : []) if (!names.includes(q)) names = [...names, q]
  names = names.slice(0, 2)
  startOmen(g, sign, T); g.arena = makeArena(g, final ? boss : first)
  makePlayer(g, names, relics, boons || {}, start); g.shown = [...relics]
  if (final) { setRoom(g, boss, LAST[T]); g.player.z = g.player.pz = 3 } else { setRoom(g, first, n); emit(g, 'room', 0, 0, { room: first }); g.batchIn = 0.7 }
  if (g.omen) emit(g, 'omen', 0, 0, { id: g.omen })
  gainCore(g, core, true); for (const t of torn || []) gainTorn(g, t, true, wholes?.includes(t))
  if (n === 1 && !final && g.room.id === 'hall') g.player.z = g.player.pz = 3
  if (n === 1 && !final && boons?.pick) { // 陪葬品：撿了才開打，不開門
    g.phase = 'relic'; g.opening = true; g.lootAt = { x: g.player.x, z: g.player.z - 2.5 }; dropLoot(g, 'any')
  } else if (!final) startWave(g, 0.7)
  if (final && at.startsWith('boss')) startBoss(g)
  else if (final) { ownName(g, NAME_OF[KING[T]]); startFinale(g) }
  return g
}
export function drain(g) { const e = g.events; g.events = []; return e }

const FIELDS = ['enemies', 'thralls', 'corpses', 'rains', 'walls', 'rings', 'bells', 'shots', 'warns', 'drops', 'web', 'orbs', 'waves', 'echoes', 'frosts', 'decoys', 'moons', 'coals', 'binds', 'queue', 'doors', 'inks', 'links', 'glyphs', 'scrolls', 'steles', 'rubble', 'chants', 'recoils', 'seams', 'coffins', 'spikes', 'debts', 'afters', 'skies', 'plates', 'hexes', 'brands', 'gales']
/** 換場地：清掉場上的東西，主角站到南邊入口 */
function setRoom(g, room, n) {
  const p = g.player
  for (const k of FIELDS) g[k] = []
  if (tombOf(n) > g.tomb) { g.tomb = tombOf(n); g.waveMax = LAST[g.tomb]; emit(g, 'tomb', 0, 0, { n: g.tomb }); if (p.core) { coreGrown(g); emit(g, 'coreGrow', p.x, p.z, { id: p.core, lv: coreLv(g) }) } }
  g.water = room === 'flood' ? newWater() : null; g.tide = null; p.write = p.sealed = null; p.pall = 0; p.cd.name.again = p.cd.name2.again = 0
  reset3(g, room); g.oathS = newOath(g.oathS.last); g.omenS = newOmen(); g.grudge = null
  g.wave = n; g.arena = makeArena(g, room); if (g.omen) hangProps(g, room); g.arena.props.forEach((q, i) => { q.next = 2 + i * 1.1 }); g.path.push(room); g.lootAt = null
  g.room = { id: room, elite: !isBossRoom(room) && isElite(n, g), t: 0, who: null, goal: room === 'hold' ? LAMP.time : room === 'crypt' ? g.arena.props.filter((q) => q.kind === 'coffin').length : null, dark: false, sent: false, tail: 0 }
  p.x = p.px = 0; p.z = p.pz = 8.6; p.kx = p.kz = 0; p.home = p.far = null; p.cd.dash.again = 0; p.volley = null; p.y = 0
}
/** 這間開打 */
function startWave(g, wait) {
  g.phase = 'wave'; g.phaseT = 0; g.phaseDur = 0; g.batch = 0; g.batchT = 0; g.batchIn = wait
  emit(g, 'wave', 0, 0, { n: g.wave, max: g.waveMax }); fightStart(g); strikeOut(g)
}
function startBoss(g) {
  g.phase = 'bossIntro'; g.phaseT = 0; g.phaseDur = 2.4
  const kind = KING[g.tomb], e = spawn(g, kind, 0, -6, { dur: 2.2, name: KINDS[kind].name }); if (g.tomb === 3) initNameless(e); else if (g.tomb === 2) initScribe(e); else initBoss(e); g.boss = e; emit(g, 'boss', e.x, e.z)
}
/** 拿到名：放進下一個空格，兩格都滿就在屍潮期間先頂掉 R 格；屍潮期間冷卻縮短 */
function ownName(g, q) {
  const p = g.player; if (!g.taken.includes(q)) g.taken.push(q)
  if (!p.names.includes(q)) { if (p.core === 'warden') p.names[1] = q /* 守碑只有 F 放得下，新的頂掉舊的 */; else if (p.names.length < 2) p.names.push(q); else { p.spare = p.names[0]; p.names[0] = q } }
  nameCds(g, RULES.finaleCd)
}
/** 屍潮結束：換回原本帶的，冷卻恢復正常 */
function endNames(g) { const p = g.player; if (p.spare) { p.names[0] = p.spare; p.spare = null } p.write = p.blade = null; p.cd.name.again = p.cd.name2.again = 0; nameCds(g) }
function nameCds(g, dur) { const p = g.player; [p.cd.name, p.cd.name2].forEach((c, i) => { const q = p.names[i] || null; if (c.id !== q) c.again = 0; /* 換了名：上一招剩的「再按一次」不算 */ c.id = q; c.t = 0; c.dur = dur || nameCd(g, c.id) }) }
function startFinale(g) {
  g.phase = 'finale'; g.phaseT = 0; g.phaseDur = 0; g.finaleLeft = RULES.finaleN; g.batchIn = 0.4; emit(g, 'finale', 0, 0)
}

function dropLoot(g, reward = g.reward) {
  const at = g.lootAt, cores = !g.opening && coreDue(g); g.lootAt = null; const L = cores ? pickCores(g) : pickLoot(g, reward), S = lootSpots(g, at, L.length), key = cores ? 'core' : 'relic'
  L.forEach((r, i) => { const d = { id: id(g), [key]: r, x: S[i].x, z: S[i].z, t: 0, near: 0 }; g.drops.push(d); emit(g, 'drop', d.x, d.z, { [key]: r }) })
}
function clearRoom(g) {
  const p = g.player
  g.phase = 'relic'; g.phaseT = 0; g.lootAt = { x: p.x, z: p.z - 2 }; emit(g, 'clear', p.x, p.z, { n: g.wave })
  if (g.reward === 'heal') { const n = Math.min(HEAL, p.hpMax - p.hp); p.hp += n; emit(g, 'heal', p.x, p.z, { n }) }
}
/** 門：站進去一下子或按 use */
function stepDoors(g) {
  const p = g.player; let go = null
  for (const d of g.doors) {
    const q = dist(p, d); d.near = q < DOOR.r ? Math.min(1, d.near + STEP / DOOR.hold) : Math.max(0, d.near - STEP * 3)
    if (d.near >= 1 || (p.buf.use > 0 && q < DOOR.r + 0.6)) go = go || d
  }
  if (!go) return
  p.buf.use = 0; g.next = { room: go.room, reward: go.reward, boss: go.boss, ...(go.omen ? { omen: go.omen } : null) }; g.phase = 'enter'; g.phaseT = 0; g.phaseDur = 0.9
  p.dash = p.roll = null; p.act = 'run'; p.actT = 0; p.actDur = 0; p.a = Math.PI
  emit(g, 'enter', go.x, go.z, { room: go.room, reward: go.reward, ...(go.omen ? { omen: go.omen } : null) })
}
function stepEnter(g) {
  const p = g.player
  if (g.next && g.phaseT >= g.phaseDur / 2) {
    const { room, reward, boss, omen: sign } = g.next; g.next = null; g.reward = reward; if (sign) enterOmen(g, sign)
    setRoom(g, room, isBossRoom(room) ? g.wave : g.wave + 1); if (boss) g.room.who = boss; emit(g, 'room', 0, 0, { room }); if (sign) emit(g, 'omen', 0, 0, { id: sign })
  }
  if (!g.next) { p.vz = -3; p.z -= 3 * STEP } else p.vz = 0
  p.vx = 0; p.actT += STEP; confine(g, p, 0.45); ageBuffer(p)
  if (g.next || g.phaseT < g.phaseDur) return
  p.act = 'idle'; p.actT = 0; p.actDur = 0
  if (isBossRoom(g.room.id)) startBoss(g)
  else startWave(g, 0.5)
}
function stepDrops(g) {
  const p = g.player; let take = null
  for (const d of g.drops) {
    d.t += STEP; const q = dist(p, d); if (d.snub) { d.near = 0; if (q > 2) d.snub = false; continue } // 選了「先不拿」：走開再靠近才會再問
    if (d.t > 0.4 && q < 1.15) { d.near = Math.min(1, d.near + STEP / (d.core ? CORE_HOLD : 0.5)); if (d.near >= 1) take = d } else d.near = Math.max(0, d.near - STEP * 3)
  }
  if (!take && p.buf.use > 0) { const c = g.drops.filter((d) => dist(p, d) < 2).sort((a, b) => dist(p, a) - dist(p, b))[0]; if (c) { take = c; p.buf.use = 0 } }
  if (!take) return
  if (take.core) gainCore(g, take.core); else if (full(g)) { take.near = 0; askSwap(g, take); return } else gainRelic(g, take.relic)
  picked(g)
}
/** 拿完（或換掉、拿去換血換字）：其他的消失，回一點血 */
function picked(g) {
  const p = g.player; g.drops = []; if (g.opening) { g.opening = false; g.t = 0 /* 挑選不計時 */; startWave(g, 0.7); return }
  p.hp = Math.min(p.hpMax, p.hp + RULES.relicHeal[g.wave - 1]); g.phaseT = 0
}

function spot(g, side) { // 場邊，離主角至少 7 公尺
  const A = g.arena, p = g.player
  for (let i = 0; i < 12; i++) {
    const s = side ?? Math.floor(rnd(g) * 4), k = rnd(g) * 2 - 1
    const o = s === 0 ? { x: k * A.hw * 0.85, z: -A.hh + 1.2 } : s === 1 ? { x: A.hw - 1.2, z: k * A.hh * 0.8 } : s === 2 ? { x: -A.hw + 1.2, z: k * A.hh * 0.8 } : { x: k * A.hw * 0.85, z: A.hh - 1.2 }
    if (dist(o, p) > 7 && clearSpot(g, o.x, o.z, 0.8)) return o; side = undefined
  }
  return { x: p.x > 0 ? -A.hw + 1.5 : A.hw - 1.5, z: 0 }
}
function sendBatch(g, at, tail) { // tail：收尾湧出來的，不混蒙面的
  const M = g.room.id === 'mirror', shade = omen(g, 'shade'); let turnK = g.batch
  if (shade) { if (!tail) for (const k of shadeBatch(g)) { const q = spot(g, k.side); g.queue.push({ t: 0.3, kind: k.kind, x: q.x, z: q.z, veiled: true }) } } else if (M && g.batch >= 3) for (const s of [1, 2]) { const q = spot(g, s); g.queue.push({ t: 0.3, kind: (g.batch + s) % 2 ? 'shield' : 'caster', x: q.x, z: q.z, veiled: true }) } // 鏡廊第三批起，兩側各一名蒙面的
  for (const kind in at) {
    const n = at[kind]; if (!n) continue
    const pack = !!KINDS[kind].bite, groups = pack ? 2 : n
    const S = Array.from({ length: groups }, () => spot(g, M ? 1 + (turnK++ % 2) : undefined))
    for (let i = 0; i < n; i++) { const s = S[i % groups], a = rnd(g) * 6.28, r = pack ? 0.5 + rnd(g) * 1.6 : 0.3; g.queue.push({ t: i * 0.05, kind, x: s.x + Math.sin(a) * r, z: s.z + Math.cos(a) * r }) }
  }
}
function sendElite(g) {
  rnd(g) /* 以前用這一抽挑人；留著，其他亂數的順序才不變 */; const kind = g.room.who || eliteOf(g, 0), s = spot(g, 0); g.room.who = kind; g.met.push(kind); g.room.sent = true
  g.queue.push({ t: 0.4, kind, x: s.x, z: s.z, elite: true, name: ELITES[kind] })
}
/** 墓誌第五層：開打一陣子後來一個蒙面的。守燈時他也只追你 */
function sendHunter(g) {
  if (!sworn(g, 'veil') || g.oathS.sent || g.room.t < OATH.veil.at) return
  const s = spot(g); g.oathS.sent = true; g.queue.push({ t: 0.3, kind: OATH.veil.kind, x: s.x, z: s.z, veiled: true, hunter: true })
}
/** 這間還有誰要來。回傳 true＝全部來完了，清光就過 */
function stepRoom(g) {
  const R = g.room, i = g.wave - 1, n = g.enemies.length + g.queue.length - hunters(g), due = R.elite && !R.sent
  R.t += STEP; if (g.oath) sendHunter(g); g.batchIn -= STEP; g.batchT += STEP
  for (const p of g.arena.props) { p.t += STEP; p.cd = Math.max(0, p.cd - STEP) }
  if (g.batchIn > 0) return false
  if (R.id === 'hold') {
    const j = Math.max(1, i)
    if (due && R.t > 9) sendElite(g)
    if (R.goal > 0) {
      R.goal = Math.max(0, R.goal - STEP)
      if ((!g.batch || g.batchT > HOLD.every) && R.goal > 3 && n < MAX_ALIVE - 20) { sendBatch(g, HOLD.at[j]); g.batch++; g.batchT = 0 }
      if (!R.goal && !R.dark) { // 撐到了：燈火一亮，小怪全部燒盡
        const L = lampOf(g); g.queue = g.queue.filter((q) => q.elite); let k = 0
        for (const e of g.enemies) { const d = dist(e, L) || 1; if (e.elite) damage(g, e, 80, { source: 'lamp', sx: L.x, sz: L.z }); else { k++; kill(g, e, (e.x - L.x) / d, (e.z - L.z) / d, 1.6, 'lamp') } }
        g.enemies = g.enemies.filter((e) => !e.dead); g.shots = []; multi(g, k, 'lamp', L.x, L.z)
      }
      return false
    }
    return true
  }
  if (R.id === 'crypt') {
    if (!g.batch) { g.batch = 1; sendBatch(g, CRYPT.first) }
    if (due && R.t > 6) sendElite(g)
    const live = g.arena.props.filter((p) => p.kind === 'coffin' && !p.dead), T = CRYPT.at[Math.max(1, i)]; R.goal = live.length
    for (const p of live) if (R.t > p.next && n < CRYPT.cap) {
      p.next = R.t + CRYPT.every * (R.t > CRYPT.rush ? 0.45 : 1); const s = T[Math.floor(rnd(g) * T.length)], a = Math.atan2(g.player.x - p.x, g.player.z - p.z)
      for (let k = 0; k < s.length; k++) { const q = a + (k - (s.length - 1) / 2) * 0.8; g.queue.push({ t: k * 0.12, kind: LETTER[s[k]], x: p.x + Math.sin(q) * 1.7, z: p.z + Math.cos(q) * 1.7 }) }
    }
    return !live.length
  }
  const L = BATCHES[i], prev = L[g.batch - 1], M = !i && g.boon ? MORE_BOON : MORE[i]
  if (g.batch < L.length) {
    if ((!prev || (n <= prev.next && g.batchT > 1.2) || g.batchT > prev.wait) && n < MAX_ALIVE - 15) { sendBatch(g, L[g.batch++].at); g.batchT = 0; if (g.batch === L.length) R.tail = R.t; if (due && g.batch === L.length) sendElite(g) }
    return false
  }
  // 收尾：菁英（第一間是盾屍；墓誌的〈守門〉讓第一間也有菁英，照樣只看盾屍，不然湧得太久，一半的人死在這裡）還站著，墓裡就一直爬出來
  if (M && g.batchT > M.every && n < MAX_ALIVE - 20 && g.enemies.some((e) => R.elite && i ? e.elite : e.kind === 'shield')) { sendBatch(g, M.late && R.t - R.tail > M.late ? M.lateAt : M.at, true); g.batchT = 0 }
  return true
}
function director(g) {
  if (g.queue.length) for (const q of g.queue) { q.t -= STEP; if (q.t <= 0) spawn(g, q.kind, q.x, q.z, { elite: q.elite, name: q.name, veiled: q.veiled, hunter: q.hunter }) }
  if (g.queue.length) g.queue = g.queue.filter((q) => q.t > 0)
  const p = g.player
  if (g.lootAt) dropLoot(g)
  if (g.phase === 'wave') {
    const done = stepRoom(g); if (done && g.oath) dropHunters(g)
    if (done && !g.enemies.length && !g.queue.length) clearRoom(g)
  } else if (g.phase === 'relic') {
    if (g.drops.length) g.phaseT = 0
    else if (g.phaseT > 0.5) { g.phase = 'door'; g.phaseT = 0; g.doors = makeDoors(g); emit(g, 'doors', p.x, p.z) }
  } else if (g.phase === 'bossIntro') { if (g.phaseT >= g.phaseDur) { g.phase = 'boss'; g.phaseT = 0; fightStart(g) } }
  else if (g.phase === 'boss') {
    if (g.boss.fall) {
      const b = g.boss; b.fall = false; b.act = 'kneel'; b.actT = 0; b.actDur = 1.2; b.move = null; b.stun = 0; b.dome = 0; b.burn = 0
      for (const e of g.enemies) if (e !== b) { const d = dist(e, b) || 1; kill(g, e, (e.x - b.x) / d, (e.z - b.z) / d, 1.5, 'kneel') }
      if (b.kind === 'scribe') clearScribe(g); else if (b.kind === 'nameless') clearNameless(g)
      g.enemies = [b]; g.warns = []; g.shots = []; g.rings = g.rings.filter((r) => !r.hostile); g.bells = g.bells.filter((q) => !q.hostile); if (g.omen) g.queue = []
      g.phase = 'take'; g.phaseT = 0; g.takeT = 0; freeze(g, 0.12); emit(g, 'bossKneel', b.x, b.z)
    }
  } else if (g.phase === 'take') {
    const b = g.boss, near = dist(p, b) < b.r + 1.9
    g.takeT = near ? g.takeT + STEP : 0
    if (g.phaseT > 0.8 && near && (g.takeT > 0.8 || p.buf.use > 0)) {
      g.phase = 'taking'; g.phaseT = 0; g.phaseDur = 2; p.dash = p.roll = null; p.act = 'take'; p.actT = 0; p.actDur = 2; p.vx = p.vz = 0; p.a = angTo(p, b); emit(g, 'take', b.x, b.z, { id: NAME_OF[b.kind] })
    }
  } else if (g.phase === 'taking') {
    if (g.phaseT >= g.phaseDur) {
      const b = g.boss, q = NAME_OF[b.kind]; emit(g, 'taken', p.x, p.z, { id: q }); kill(g, b, 0, -1, 0.4, 'take'); g.enemies = []; g.boss = null
      p.act = 'idle'; p.actT = 0; p.actDur = 0; p.hp = p.hpMax; ownName(g, q); for (const k of ['dash', 'rain', 'raise']) p.cd[k].t = 0; fillDash(p)
      p.cd.bolt.n = p.cd.bolt.max; p.cd.bolt.t = 0; p.cd.roll.n = p.cd.roll.max; p.cd.roll.t = 0; startFinale(g)
    }
  } else if (g.phase === 'finale') {
    g.batchIn -= STEP
    if (g.finaleLeft > 0 && g.batchIn <= 0) {
      g.batchIn = 1.7
      for (let i = 0; i < 12 && g.finaleLeft > 0; i++) { g.finaleLeft--; const s = spot(g, i % 4); g.queue.push({ t: i * 0.03, kind: i % 5 === 4 ? 'ghoul' : g.tomb === 2 ? 'inkling' : 'crawler', x: s.x, z: s.z }) }
    }
    if (g.finaleLeft <= 0 && !g.enemies.length && !g.queue.length) { g.winT = (g.winT || 0) + STEP; if (g.winT > 0.9 && g.tomb < TOMBS) { // 前兩座打完：開一扇門往下走
      g.winT = 0; g.phase = 'door'; g.phaseT = 0; g.doors = tombDoor(g); endNames(g); const n = p.hpMax - p.hp; p.hp = p.hpMax; if (n > 0) emit(g, 'heal', p.x, p.z, { n }); emit(g, 'doors', p.x, p.z)
    } else if (g.winT > 0.9) { endNames(g); g.phase = 'win'; g.phaseT = 0; g.phaseDur = 0; emit(g, 'win', p.x, p.z) } }
  }
}

const CORE_HOLD = 0.9 // 核心整場不能換：要站久一點才算選，路過不會誤拿
const NAME_OF = { bellking: 'toll', scribe: 'edict', nameless: 'seize' }
const mark = (L) => { for (let i = 0; i < L.length; i++) { L[i].px = L[i].x; L[i].pz = L[i].z } }
const NONE = { mx: 0, mz: 0 }
export function step(g, cmd = NONE) {
  if (g.swap) { if (stepSwap(g, cmd)) picked(g); return g } // 換裝備的畫面：整個停住
  if (g.tear) { stepTear(g, cmd); return g } // 撕名的畫面
  if (g.phase !== 'dead') readInput(g, cmd)
  if (g.freeze > 0) { g.freeze = Math.max(0, g.freeze - STEP); return g }
  g.t += STEP; g.phaseT += STEP
  const p = g.player
  mark(g.enemies); mark(g.thralls); mark(g.shots); mark(g.rains); mark(g.chants); mark(g.steles)
  p.px = p.x; p.pz = p.z
  if (g.phase === 'enter') stepEnter(g)
  else if (g.phase === 'taking' || g.phase === 'dead') { p.actT += STEP; ageBuffer(p); if (g.phase === 'dead') { p.vx = p.vz = 0 } }
  else stepPlayer(g, cmd)
  stepFields(g); stepThralls(g); if (g.oath) stepOath(g); if (g.omen) { stepOmen(g); if (g.omenS.call) { g.omenS.call = false; sendGuard(g, spot(g, 0)) } }
  if (!(g.slowT > 0) || (g.slowN = !g.slowN)) stepEnemies(g) // 閃骨：隔步才動
  stepHazards(g); stepGear2(g); stepGear3(g); stepSteles(g); stepGear4(g); stepCores(g); stepTorn(g); if (g.phase !== 'dead') stepTomb2(g)
  if (g.phase !== 'dead') stepTomb3(g)
  for (const c of g.corpses) c.t += STEP
  if (g.corpses.some((c) => c.t >= c.dur)) g.corpses = g.corpses.filter((c) => c.t < c.dur)
  if (g.comboT > 0) { g.comboT = Math.max(0, g.comboT - STEP); if (!g.comboT) g.combo = 0 }
  if (g.phase !== 'dead') { director(g); if (g.plates.length) { stepPlates(g); if (g.tear) return g } if (g.drops.length) stepDrops(g); if (g.phase === 'door') stepDoors(g) }
  return g
}
export { hyp }
