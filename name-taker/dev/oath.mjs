// 墓誌難度的量測（一分鐘內；最久 52 秒，沒跑完會寫出實際場數）
//   node dev/oath.mjs [場數=6] [層,層…=0,2,4,6,8]       刻滿強化、全部裝備、帶 toll 與 edict，從頭打到結局：快手、熟手、一般人在每一層的通關率、死在哪、被哪條規則打死
//   node dev/oath.mjs solo [場數=30] [層,層…=0,1,2,5,6,8]  只用一招的機器人清不清得完第一間（刻滿）
// 場數要多就分批跑：SEED= 換起始種子，LOG=檔案 把每場附加進去，摘要會把檔案裡的全部算在一起；LOG=檔案 node dev/oath.mjs 0 只看摘要
// 改數值不用改檔：TWEAK="OATH.knell.dmg=12 OATH.veil.at=15"；WHO=0.22 只量快手（閃躲準到一格不差，難度幾乎壓不下來）、0.22+0.1 熟手（每個動作慢 0.1 秒，看層數難度主要看他）、0.22+0.23 一般人；KINDS= 限定打法
import { Worker, isMainThread, parentPort } from 'node:worker_threads'
import { availableParallelism } from 'node:os'
import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import { createGame, step, drain } from '../src/sim/index.js'
import { makeBot, SOLO } from '../test/bot.mjs'
import { OATH } from '../src/sim/oath.js'
import { LOTS, UPGRADES, boonsOf, maxOf } from '../src/meta.js'

for (const t of (process.env.TWEAK || '').split(' ').filter(Boolean)) { const [path, v] = t.split('='), ks = path.split('.').slice(1), last = ks.pop(); let o = OATH; for (const k of ks) o = o[k]; if (!path.startsWith('OATH.') || !(last in o)) throw new Error('沒有這個數值：' + path); o[last] = JSON.parse(v) }
const FULL = boonsOf({ owned: Object.fromEntries(Object.keys(UPGRADES).map((k) => [k, maxOf(k)])) }), GEAR = Object.values(LOTS).flatMap((o) => o.gear), HUMAN = '0.22+0.23', NAME = { 0.22: '快手', '0.22+0.1': '熟手', [HUMAN]: '一般人' }
const RULE = { grave: '不瞑', gate: '守門', bounce: '回彈', knell: '落鐘', veil: '蒙面', echo: '餘響', tide: '無赦' }

/** 這一下算哪條規則的帳：追兵、彈回來的彈、多出來的菁英沒有自己的 by，從挨打前一刻的場面看 */
function blame(g, was, by) {
  if (by === 'grave' || by === 'knell' || by === 'echo') return by // 抄經王的墨潮也叫 tide，不能直接查表
  if (was.finale && g.oath >= 8) return 'tide'
  if (was.hunter && by === 'ghoul') return 'veil'
  if (was.shot && (by === 'caster' || by === 'shield' || by === 'held')) return 'bounce'
  return was.elite && ![3, 5, 8, 11].includes(g.wave) && by === was.elite ? 'gate' : null
}
function look(g) {
  const p = g.player, near = (o, r) => Math.hypot(o.x - p.x, o.z - p.z) < r, E = g.enemies
  return { finale: g.phase === 'finale', shot: g.shots.some((s) => s.bounced && near(s, 1)), hunter: E.some((e) => e.hunter && e.act === 'attack' && near(e, 2)), elite: g.oath ? E.find((e) => e.elite && (e.act === 'attack' || e.act === 'windup' || e.kind === 'caster'))?.kind : null }
}
function play({ solo, kind, seed, who, oath }) {
  const [react, lag = 0] = who.split('+').map(Number), g = createGame({ seed, oath, boons: FULL, gear: GEAR, fresh: GEAR, names: solo ? (kind === 'stele' ? ['stele'] : []) : ['toll', 'edict'] }), bot = makeBot(kind, seed, react), late = []
  const R = { solo: !!solo, kind, seed, who, oath, clear: 0, kings: 0, by: null, rule: null, took: 0, hurt: {}, seen: {} }
  for (let i = 0; i < (solo ? 300 : 1800) * 60; i++) {
    late.push({ ...bot(g) }); const was = look(g); step(g, late.length > lag * 60 ? late.shift() : {})
    const ev = drain(g)
    for (const e of ev) {
      if (e.type === 'hurt') { R.took += e.dmg; const q = blame(g, was, g.phase === 'dead' ? g.deadBy : lastBy(g, was, ev)); R.rule = q; if (q) R.hurt[q] = (R.hurt[q] || 0) + e.dmg }
      else if (e.type === 'clear') R.clear = e.n
      else if (e.type === 'taken') R.kings++
      else if (e.type === 'dead') R.by = e.by
      else if (/^(graveCalm|shotBounce|oathEcho|erase)$/.test(e.type)) R.seen[e.type] = (R.seen[e.type] || 0) + 1
    }
    if (g.phase === 'dead' || g.phase === 'win' || (solo && R.clear)) break
  }
  return { ...R, end: g.phase, t: Math.round(g.t), wave: g.wave, at: R.by ? (was3(g) + '/' + R.by) : null }
}
const was3 = (g) => (g.boss ? '王' + g.tomb : g.finaleLeft != null && g.wave === [0, 5, 8, 11][g.tomb] && g.taken.length === g.tomb ? '屍潮' + g.tomb : '第' + g.wave + '間')
/** 沒死的那幾下，規則沒記是誰打的：從剛炸開的預警與音波猜 */
function lastBy(g, was, ev) {
  const p = g.player, near = (o, r) => Math.hypot(o.x - p.x, o.z - p.z) < r
  for (const b of g.bells) if (b.by === 'knell' && Math.abs(b.t - b.land) < 0.05 && near(b, 2.6)) return 'knell'
  for (const r of g.rings) if (r.by === 'echo' && r.done && !r.blamed) { r.blamed = true; return 'echo' }
  if (ev.some((e) => e.type === 'land' && e.move === 'grave' && near(e, 2.2))) return 'grave'
  return was.hunter ? 'ghoul' : was.shot ? 'caster' : was.elite
}

if (!isMainThread) parentPort.on('message', (j) => { if (!j) process.exit(0); parentPort.postMessage(play(j)) })
else {
  const solo = process.argv[2] === 'solo', [n, layers] = process.argv.slice(solo ? 3 : 2), N = n == null ? (solo ? 30 : 6) : +n, L = (layers || (solo ? '0,1,2,5,6,8' : '0,2,4,6,8')).split(',').map(Number)
  const WHO = process.env.WHO?.split(',') || (solo ? ['0.22'] : Object.keys(NAME)), kinds = process.env.KINDS?.split(',') || (solo ? SOLO : ['mix', 'thunder', 'fire', 'thrall']), S0 = +process.env.SEED || 9001, t0 = Date.now(), jobs = [], R = []
  for (let i = 0; i < N; i++) for (const who of WHO) for (const oath of L) for (const kind of solo ? kinds : [kinds[(S0 + i) % kinds.length]]) jobs.push({ solo, kind, seed: S0 + i, who, oath })
  if (N) await Promise.all(Array.from({ length: Math.min(3, availableParallelism()) }, () => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url)), next = () => w.postMessage(Date.now() - t0 > 52000 ? null : jobs.shift() || null); w.on('message', (m) => { R.push(m); next() }); w.on('error', no); w.on('exit', ok); next() })))
  let all = R; const log = process.env.LOG
  if (log) { if (R.length) appendFileSync(log, R.map((r) => JSON.stringify(r) + '\n').join('')); if (existsSync(log)) all = readFileSync(log, 'utf8').split('\n').filter(Boolean).map((s) => JSON.parse(s)).filter((r) => r.solo === solo) }
  const p = (a, f) => (a.length ? Math.round((100 * a.filter(f).length) / a.length) : '–'), top = (a) => Object.entries(a.reduce((o, x) => ((o[x] = (o[x] || 0) + 1), o), {})).sort((x, y) => y[1] - x[1]).slice(0, 8).map(([k, v]) => `${k} ${v}`).join('、') || '無'
  for (const who of WHO) for (const oath of L) {
    const a = all.filter((r) => r.who === who && r.oath === oath), d = a.filter((r) => r.by), name = `${NAME[who] || who}／第 ${oath} 層`; if (!a.length) continue
    if (solo) { console.log(`${name}：清完第一間 ` + kinds.map((k) => { const b = a.filter((r) => r.kind === k); return `${k} ${b.filter((r) => r.clear).length}/${b.length}` }).join('、')); continue }
    console.log(`${name}（${a.length} 場）：通關 ${p(a, (r) => r.end === 'win')}%；撕到第一、二、三個名 ${[1, 2, 3].map((k) => p(a, (r) => r.kings >= k)).join('/')}%；清完第 3、6、9、11 間 ${[3, 6, 9, 11].map((k) => p(a, (r) => r.clear >= k)).join('/')}%；通關時間 ${Math.round(a.filter((r) => r.end === 'win').reduce((s, r, _, w) => s + r.t / w.length, 0))} 秒`)
    if (d.length) console.log(`　倒下 ${d.length} 場，死在：${top(d.map((r) => r.at))}`)
    if (oath && d.length) console.log(`　被規則打死：${Object.entries(RULE).map(([k, v]) => [v, d.filter((r) => r.rule === k).length]).filter(([, v]) => v).map(([k, v]) => `${k} ${v}（${Math.round((100 * v) / d.length)}%）`).join('、') || '無'}；每場平均傷害：${Object.entries(RULE).map(([k, v]) => [v, Math.round(a.reduce((s, r) => s + (r.hurt[k] || 0), 0) / a.length)]).filter(([, v]) => v).map(([k, v]) => `${k} ${v}`).join('、') || '無'}（全部 ${Math.round(a.reduce((s, r) => s + r.took, 0) / a.length)}）`)
  }
  console.log(`這次 ${R.length} 場，${((Date.now() - t0) / 1000).toFixed(0)} 秒${jobs.length ? `（時間到，還有 ${jobs.length} 場沒跑）` : ''}`)
}
