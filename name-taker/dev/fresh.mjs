// 打很多場還有沒有沒看過的：node dev/fresh.mjs [人數=400] [場數=20]
// 不打架，直接走掉落與選門的規則；一場走到哪一間照下面的比例抽，殘字照「最便宜先買」花掉
// DEEP=1 改成每場都打到喪鐘王以後（打得好的人看得快，也最早看完）
// UNSEEN=0 關掉「沒撿過的優先」做對照；OLD=1 把第四批的裝備與共鳴拿掉
import { createSave } from '../src/save.js'
import * as META from '../src/meta.js'
import { createGame, COMBOS, RELICS } from '../src/sim/index.js'
import { pickLoot, makeDoors, UNSEEN } from '../src/sim/rooms.js'
import { pickRelic, pickDoor, STYLES } from '../test/bot.mjs'

const N = +process.argv[2] || 400, RUNS = +process.argv[3] || 20, off = process.env.UNSEEN === '0'
const NEW = ['recoil', 'seam', 'coffin', 'vigil', 'ram', 'grave', 'domino', 'ledger']
if (process.env.OLD) { for (const id of NEW) delete RELICS[id]; for (const c of Object.keys(COMBOS)) if (c.split('+').some((q) => NEW.includes(q))) delete COMBOS[c]; for (const id of ['cross', 'wake', 'trample']) { delete META.LOTS[id]; delete META.ITEMS[id] } }
// 清完幾間就倒下（一般人機器人的大概分布，越打越遠）：前五場、六到十場、之後
const DEPTH = [[0, 0.25], [1, 0.2], [2, 0.15], [4, 0.15], [5, 0.15], [7, 0.1]], deep = (r, k) => { let s = r() - (k >= 10 ? 0.25 : k >= 5 ? 0.12 : 0), i = 0; for (; i < DEPTH.length - 1 && s >= DEPTH[i][1]; i++) s -= DEPTH[i][1]; return Math.max(k ? 1 : 0, s < 0 ? DEPTH[5 - Math.floor(r() * 3)][0] : DEPTH[i][0]) }
const tally = Array.from({ length: RUNS }, () => ({ relic: 0, combo: 0, any: 0, show: 0, got: 0, pairs: 0, n: 0 })), full = []
for (let who = 0; who < N; who++) {
  let s = who * 9973 + 7; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647 }
  const box = new Map(), save = createSave({ getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) }), kind = ['mix', ...STYLES][who % 4]
  for (let k = 0; k < RUNS; k++) {
    const meta = save.data.meta, unseen = off ? {} : save.unseen(), had = { ...save.data.seen.relics }, hadC = { ...save.data.seen.combos }, t = tally[k]
    const g = createGame({ seed: who * 100 + k, names: [...save.data.carry], last: save.recent(), gear: META.gearOf(meta), fresh: save.fresh(), unseen }), own = g.player.relics, n = process.env.DEEP ? 5 + Math.floor(r() * 7) : deep(r, k); let hp = 100, shown = false
    for (let i = 1; i <= n; i++) {
      g.wave = i; g.tomb = i > 8 ? 3 : i > 5 ? 2 : 1; if (i === 6 && !g.player.names.includes('toll')) g.player.names.push('toll')
      const L = pickLoot(g, g.reward); if (!L.length) break
      if (L.some((q) => !had[q])) shown = true
      const q = pickRelic(kind, own, L, r); own.push(q); for (const c of Object.values(COMBOS)) if (!g.player.combos.includes(c.id) && c.parts.every((x) => own.includes(x))) g.player.combos.push(c.id)
      hp = 20 + r() * 80; g.player.hp = hp; if (i === 5 || i === 8) { g.room = { id: 'hall' }; g.reward = 'any'; continue }
      const d = pickDoor(kind, hp, makeDoors(g), r); g.reward = d.reward; g.room = { id: d.room }; g.path.push(d.room)
    }
    if (n >= 5) save.take('toll', 300)
    const a = own.some((q) => !had[q]), b = g.player.combos.some((q) => !hadC[q])
    for (const q of own) save.see('relics', q); for (const q of g.player.combos) save.see('combos', q)
    t.n++; t.relic += a; t.combo += b; t.any += a || b; t.show += shown || b; t.got += own.length; t.pairs += g.player.combos.length
    save.earn(20 + n * 48 + (n >= 5 ? 80 : 0)); for (let q; (q = META.nextGoal(save.data.meta, save.data.names)) && !q.left;) save.buy(q.id)
  }
  full.push([Object.keys(save.data.seen.relics).length, Object.keys(save.data.seen.combos).length])
}
const f = (x) => String(Math.round(100 * x)).padStart(3)
console.log(`${N} 人、各 ${RUNS} 場；裝備 ${Object.keys(RELICS).length}、共鳴 ${Object.keys(COMBOS).length}；沒撿過優先 ${off ? '關' : `權重 ${UNSEEN.weight}、第 ${UNSEEN.from + 1} 次起保證共鳴`}`)
tally.forEach((t, i) => console.log(`第 ${String(i + 1).padStart(2)} 場｜撿到沒拿過的 ${f(t.relic / t.n)}%｜湊成沒見過的共鳴 ${f(t.combo / t.n)}%｜兩者其一 ${f(t.any / t.n)}%｜平均 ${(t.got / t.n).toFixed(1)} 件、${(t.pairs / t.n).toFixed(1)} 種共鳴`))
console.log(`${RUNS} 場後平均看過 ${(full.reduce((a, o) => a + o[0], 0) / N).toFixed(1)} 件、${(full.reduce((a, o) => a + o[1], 0) / N).toFixed(1)} 種`)
