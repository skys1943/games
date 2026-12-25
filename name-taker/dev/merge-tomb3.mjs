// 預覽用：把 src/view/actors-tomb3.js 檔頭寫的併入步驟套到 actors.js（只改打包時的內容，不動原檔）。actors.js 已經併入就什麼都不做。
import { readFileSync } from 'node:fs'
const STEPS = [
  [/(import \{ CLIPS, basePose, sample \} from '\.\/actor-moves\.js'\n)/, "$1import { BYTES3, BOSS3, K3, setup3, clip3, gait3, live3 } from './actors-tomb3.js'\n"],
  [/(\nconst HIT = )/, '\nObject.assign(BYTES, BYTES3); Object.assign(BOSS, BOSS3); Object.assign(K, K3)$1'],
  [/(A\.kneeOut = 0\.45; A\.elbowOut = 1 \}[^\n]*\n)(\s*return A)/, '$1    setup3(A)\n$2'],
  [/(if \(HOLD\.has\(a\)\) return null\n)/, '$1    const c3 = clip3(A, e); if (c3 !== undefined) return c3\n'],
  [/(\n\s*if \(A\.kind === 'bellking'\) \{ o\[F\.b \+ 1\][^\n]*\n)/, '$1    gait3(A, o, m, ph, t)\n'],
  [/(flash\(A, e, dt\)\n)(\s*)if \(A\.model\.shd >= 0\)/, '$1$2live3(A, e, sd, dt)\n$2if (A.model.shd >= 0 && !A.t3)'],
]
export const mergeTomb3 = { name: 'merge-tomb3', setup(b) {
  b.onLoad({ filter: /src\/view\/actors\.js$/ }, ({ path }) => {
    let s = readFileSync(path, 'utf8'); if (s.includes('actors-tomb3')) return { contents: s, loader: 'js' }
    STEPS.forEach(([re, to], i) => { if (!re.test(s)) throw new Error('actors.js 改版了，併入步驟 ' + (i + 1) + ' 對不上'); s = s.replace(re, to) })
    return { contents: s, loader: 'js' }
  })
} }
