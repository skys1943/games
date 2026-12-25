// 第三座墓「無面墓」的三個人物：無名王 nameless、無面像 statue、拾名鬼 thief。登記資料、專屬動作、每格外觀。只讀敵人狀態，不改規則。
//
// 併進 actors.js 的步驟（dev/actors-shot.mjs 的 mergeTomb3() 就是照這幾步改寫後截圖的，可以直接對照）：
// 1. 檔頭加：import { BYTES3, BOSS3, K3, setup3, clip3, gait3, live3 } from './actors-tomb3.js'
//    （匯入時就會把姿勢與動作放進 actor-moves.js 的 basePose、CLIPS，那個檔不用改）
// 2. K 表後面加一行：Object.assign(BYTES, BYTES3); Object.assign(BOSS, BOSS3); Object.assign(K, K3)
// 3. make() 的 `return A` 前面加：setup3(A)
// 4. clipOf() 第一行後面加：const c3 = clip3(A, e); if (c3 !== undefined) return c3
// 5. loco() 最後一行加：gait3(A, o, m, ph, t, lerp)
// 6. foe() 裡「flash(A, e, dt)」那行後面加：live3(A, e, sd, dt)；下一行 shd 的判斷改成 `if (A.model.shd >= 0 && !A.t3)`（左手的名牌由 live3 控制）
// 7. 假身 g.shades：foe({ ...x, move: 'lunge', act: x.act || 'idle', actT: x.actT || 0, actDur: x.actDur || 0.6, px: x.x, pz: x.z, scale: 1.7, shade: true }, 'nameless', …)
//
// 會讀的敵人欄位（沒有就當預設）：
//   nameless  move、act（windup／attack／recover／stun／kneel／spawn／die）；e.held＝左手舉著那塊名（'toll' | 'edict' | 'seize'，決定出招姿勢）；
//             e.step＝flurry 第幾下（0、1、2；或 e.n），e.blank＝抹面中（只剩名牌發光），e.shade＝假身
//   statue    e.stone 0..1：1 時整個人停在當下的姿勢、褪成灰白石頭；act 'stun'＝被斬裂，裂縫發光；e.cracked＝一直留著裂光
//   thief     e.loot（或 e.carry／e.stole 任一為真）＝抱著偷來的名逃跑；act 'steal'＝伸手偷
import namelessB from '../../assets/nameless.glb'
import statueB from '../../assets/statue.glb'
import thiefB from '../../assets/thief.glb'
import { F, PN } from './actor-rig.js'
import { CLIPS, basePose, write } from './actor-moves.js'

export const BYTES3 = { nameless: namelessB, statue: statueB, thief: thiefB }
export const BOSS3 = { nameless: 1 }
// 欄位意義同 actors.js 的 K
export const K3 = {
  nameless: { D: 3.0, st: 0.38, lift: 0.22, lean: 0.34, bob: 0.045, arm: 0.12, ref: 3.4, size: 1, rim: 0xcdb6ff, rimK: 1.9, fill: 0xd6c8f4, fillK: 2.0, glow: 0xffffff, glowK: 2.3, warm: 1, rep: 1.25 },
  statue: { D: 1.9, st: 0.56, lift: 0.12, lean: 0.16, bob: 0.03, arm: 0.05, ref: 4.5, size: 1.12, rim: 0x57506e, fill: 0xd8d4e6, fillK: 0.55, glow: 0xb48cff, glowK: 0.5, warm: 3 },
  thief: { D: 2.7, st: 0.38, lift: 0.26, lean: 0.12, bob: 0.08, arm: 0.2, ref: 5, size: 1.04, rim: 0x55486a, fill: 0xe0ccd6, fillK: 0.95, glow: 0xffffff, glowK: 2.4, warm: 1 },
}

// ---------- 站姿 ----------
const Z3 = { g: [0, 0], sp: 0, r: [0, 0, 0], ry: 0, b: [0, 0], wl: 0, ws: 0 }
const BASE3 = {
  // 跟主角同一個站法，但刀拖在身後、另一手垂著，頭微低：等你先動
  nameless: { ...Z3, h: [0, -0.05, 0], hr: [0.03, -0.38, 0], s: [0.07, -0.05, 0], c: [0.1, 0.02, 0], hd: [0.1, 0.38, 0], R: [-0.4, -0.36, 0.02], L: [0.32, -0.3, 0.16], w: [-0.62, -0.42, 0.62], fR: [-0.05, 0, -0.24, 0.08], fL: [0.05, 0, 0.2, 0] },
  // 重心在一腿的立像，劍垂在身側
  statue: { ...Z3, h: [-0.03, -0.03, 0], hr: [0.02, -0.18, 0.03], s: [0.05, 0.05, -0.03], c: [0.08, 0.05, -0.02], hd: [0.06, 0.12, 0.04], R: [-0.38, -0.3, 0.16], L: [0.34, -0.3, 0.12], w: [-0.4, -0.7, 0.55], fR: [-0.02, 0, -0.1, 0], fL: [0.03, 0, 0.13, 0] },
  // 佝僂，長手快碰到地
  thief: { ...Z3, h: [0, -0.26, -0.08], hr: [0.4, 0, 0], s: [0.36, 0, 0], c: [0.36, 0, 0], hd: [-0.88, 0, 0.1], R: [-0.32, -0.4, 0.42], L: [0.28, -0.28, 0.44], w: [0, 0, 1], wl: 1, fR: [-0.06, 0, -0.18, 0.2], fL: [0.06, 0, 0.14, 0] },
}

// ---------- 動作（鍵的寫法同 actor-moves.js）----------
const DRAW = { h: [0, -0.28, -0.14], hr: [0.3, -0.85, 0], s: [0.2, -0.35, 0], c: [0.18, -0.5, 0], hd: [-0.35, 1.45, 0], R: [-0.42, -0.02, -0.3], L: [0.16, 0.02, 0.5], w: [-0.35, 0.08, -1], fR: [-0.06, 0, -0.52, 0.35], fL: [0.04, 0, 0.42, 0] }
const CUT = { h: [0, -0.32, 0.1], hr: [0.42, 0.6, 0], s: [0.18, 0.3, 0], c: [0.14, 0.5, 0], hd: [-0.35, -0.8, 0], R: [0.3, -0.02, 0.42], L: [0.42, -0.2, -0.2], w: [1, -0.05, 0.15], fR: [0, 0.04, 0.42, 0], fL: [0, 0.06, -0.6, 0.9] }
const CUTB = { h: [0, -0.28, 0.12], hr: [0.38, -0.5, 0], s: [0.16, -0.3, 0], c: [0.12, -0.5, 0], hd: [-0.32, 0.8, 0], R: [-0.52, 0.06, 0.16], L: [0.3, -0.2, 0.1], w: [-1, 0.1, 0.15], fR: [0, 0.05, -0.5, 0.8], fL: [0, 0, 0.44, 0] }
const OVER = { h: [0, 0.02, -0.12], hr: [-0.12, -0.3, 0], s: [-0.16, -0.05, 0], c: [-0.3, -0.1, 0], hd: [-0.05, 0.3, 0], R: [-0.14, 0.8, 0], g: [1, -0.22], w: [0, 0.35, -1], fR: [-0.08, 0, -0.34, 0.2], fL: [0.06, 0.03, 0.24, 0] }
const CLEAVE = { h: [0, -0.42, 0.18], hr: [0.42, 0.05, 0], s: [0.3, 0, 0], c: [0.34, 0, 0], hd: [-0.55, 0, 0], R: [-0.06, -0.1, 0.62], g: [1, -0.22], ws: 1, w: [0, -0.42, 1], fR: [-0.08, 0, -0.5, 0.7], fL: [0.08, 0, 0.5, 0] }
const REACH = { h: [0, -0.24, 0.2], hr: [0.32, -0.45, 0], s: [0.18, -0.25, 0], c: [0.14, -0.4, 0], hd: [-0.35, 0.75, 0], L: [-0.02, 0.12, 0.76], R: [-0.46, -0.1, -0.24], w: [-0.7, -0.1, -0.7], fR: [-0.06, 0, -0.52, 0.6], fL: [0.05, 0, 0.5, 0] }
const LIFT = { h: [0, 0.03, 0], hr: [-0.06, -0.1, 0], s: [-0.1, 0, 0], c: [-0.2, 0, 0], hd: [-0.38, 0, 0], L: [0.2, 0.82, 0.16], R: [-0.5, -0.22, 0.02], w: [-0.75, -0.5, 0.2], fR: [-0.1, 0, -0.18, 0.1], fL: [0.1, 0, 0.16, 0] }
const KNEEL = { h: [0, -0.5, 0], hr: [0.08, 0, 0], s: [0.2, 0, 0], c: [0.24, 0, 0], hd: [0.32, 0, 0], R: [-0.14, 0.12, 0.52], g: [1, 0.12], ws: 1, w: [0, -1, 0.06], L: [0.1, 0.1, 0.5], fR: [-0.06, 0.08, -0.46, 1.25], fL: [0.12, 0, 0.3, 0] }
const SMASH = { h: [0, -0.3, 0.16], hr: [0.38, 0.15, 0], s: [0.26, 0.1, 0], c: [0.34, 0.15, 0], hd: [-0.4, -0.2, 0], R: [-0.1, -0.12, 0.56], ws: 1, w: [0, -0.5, 1], L: [0.4, -0.2, -0.1], fR: [-0.05, 0, -0.36, 0.5], fL: [0.06, 0, 0.44, 0] }
const RAW3 = {
  nameless: {
    spawn: { k: [{ t: 0, ...KNEEL }, { t: 0.45, hd: [0.4, 0, 0] }, { t: 0.62, e: 'out', hd: [-0.3, 0, 0] }, { t: 0.82, h: [0, -0.02, 0], hr: [0, 0, 0], s: [0, 0, 0], c: [-0.05, 0, 0], hd: [0, 0, 0], R: [-0.3, -0.05, 0.4], g: [0, 0], fR: [-0.05, 0, -0.16, 0], fL: [0.05, 0, 0.16, 0] }, { t: 1, base: 1 }] },
    // 斬行：沉到最低、刀藏在身後，只剩刀尖露出來
    lunge: { k: [{ t: 0 }, { t: 0.45, e: 'out', ...DRAW }, { t: 0.9, h: [0, -0.34, -0.22], c: [0.2, -0.58, 0], R: [-0.4, -0.02, -0.36] }, { t: 1, e: 'in', h: [0, -0.32, 0.02], hr: [0.5, -0.4, 0], fL: [0, 0.08, 0.6, 0] }] },
    lungeHit: { tail: 2.2, k: [{ t: 0, ...DRAW, h: [0, -0.34, 0.1], hr: [0.55, -0.6, 0], w: [-0.9, 0.05, -0.5], fR: [0, 0.1, -0.7, 1], fL: [0, 0.04, 0.55, 0] }, { t: 0.45, w: [-1, 0.05, 0.1], R: [-0.5, 0, 0.1] }, { t: 0.7, e: 'in', hr: [0.45, 0, 0], s: [0.18, 0, 0], c: [0.15, 0, 0], hd: [-0.35, 0, 0], R: [-0.1, 0, 0.58], w: [0, 0, 1] }, { t: 1, e: 'lin', ...CUT }, { t: 1.5, e: 'out', w: [0.7, -0.1, -0.6] }, { t: 2.2, base: 1 }] },
    lungeRec: { k: [{ t: 0, ...CUT }, { t: 0.4, h: [0, -0.3, 0.02], w: [0.8, -0.15, -0.5] }, { t: 1, base: 1 }] },
    // 四斬：左右各一刀，第三刀舉過頭、停一下才劈
    flurry: { k: [{ t: 0 }, { t: 0.7, e: 'out', ...DRAW, h: [0, -0.16, -0.05], L: [0.36, -0.05, 0.3], w: [-0.75, 0.25, -0.65] }, { t: 1, h: [0, -0.18, 0] }] },
    flurry2: { k: [{ t: 0, ...CUT, h: [0, -0.2, 0.05] }, { t: 0.7, e: 'out', hr: [0.2, 0.85, 0], c: [0.12, 0.7, 0], hd: [-0.2, -1.3, 0], R: [0.36, 0.12, 0.2], w: [0.55, 0.3, -0.85] }, { t: 1 }] },
    flurry3: { k: [{ t: 0 }, { t: 0.35, e: 'out', ...OVER }, { t: 0.92, h: [0, 0.05, -0.16], R: [-0.14, 0.84, -0.05], w: [0, 0.1, -1] }, { t: 1, e: 'in', w: [0, 0.9, 0.2] }] },
    flurryHit: { tail: 1.6, k: [{ t: 0, ...DRAW, h: [0, -0.2, 0.05], w: [-1, 0.1, 0] }, { t: 0.5, e: 'in', ...CUT, h: [0, -0.22, 0.1] }, { t: 1, w: [0.8, -0.1, -0.5] }, { t: 1.6, base: 1 }] },
    flurryHit2: { tail: 1.6, k: [{ t: 0, ...CUT, h: [0, -0.2, 0.05], w: [1, 0.1, 0] }, { t: 0.5, e: 'in', ...CUTB }, { t: 1, w: [-0.8, 0.1, -0.5] }, { t: 1.6, base: 1 }] },
    flurryHit3: { k: [{ t: 0, ...CLEAVE, w: [0, 0.6, 1], R: [-0.08, 0.4, 0.55] }, { t: 0.3, e: 'in', ...CLEAVE }, { t: 1, h: [0, -0.45, 0.18] }] },
    flurryRec: { k: [{ t: 0, ...CLEAVE }, { t: 0.5, h: [0, -0.38, 0.12], hd: [-0.4, 0.15, 0] }, { t: 1, base: 1 }] },
    // 奪：左手往後收、五指張開，再整個人撲出去抓
    seize: { k: [{ t: 0 }, { t: 0.4, e: 'out', h: [0, -0.12, -0.16], hr: [0.05, 0.55, 0], s: [0, 0.3, 0], c: [-0.08, 0.45, 0], hd: [-0.1, -1.0, 0], L: [0.5, 0.36, -0.28], R: [-0.3, -0.16, 0.36], w: [-0.7, -0.35, 0.6], fR: [-0.05, 0, 0.2, 0], fL: [0.08, 0, -0.34, 0.3] }, { t: 0.85, h: [0, -0.2, -0.24], L: [0.52, 0.44, -0.36] }, { t: 1, e: 'in', ...REACH, h: [0, -0.2, 0.1] }] },
    seizeHit: { k: [{ t: 0, ...REACH }, { t: 0.35, L: [-0.04, 0.12, 0.8] }, { t: 1, e: 'in', h: [0, -0.2, -0.08], hr: [0.02, 0.4, 0], s: [0, 0.2, 0], c: [-0.12, 0.35, 0], hd: [-0.2, -0.6, 0], L: [0.46, 0.3, -0.02] }] },
    seizeRec: { k: [{ t: 0, h: [0, -0.2, -0.08], hr: [0.02, 0.4, 0], c: [-0.12, 0.35, 0], hd: [-0.2, -0.6, 0], L: [0.46, 0.3, -0.02], R: [-0.46, -0.1, -0.1], w: [-0.7, -0.1, -0.7] }, { t: 1, base: 1 }] },
    // 你的名：三種，看他舉的是哪一塊
    heldToll: { k: [{ t: 0 }, { t: 0.55, e: 'out', ...LIFT }, { t: 0.88, L: [0.2, 0.86, 0.14] }, { t: 1, e: 'in', h: [0, -0.3, 0.05], hr: [0.25, 0, 0], s: [0.25, 0, 0], c: [0.3, 0, 0], hd: [-0.4, 0, 0], L: [0.2, -0.3, 0.52] }] },
    heldTollHit: { k: [{ t: 0, h: [0, -0.34, 0.05], hr: [0.28, 0, 0], s: [0.26, 0, 0], c: [0.32, 0, 0], hd: [-0.4, 0, 0], L: [0.2, -0.32, 0.52], R: [-0.6, 0.1, -0.1], w: [-0.8, 0.4, -0.3] }, { t: 1, h: [0, -0.3, 0.03] }] },
    heldEdict: { k: [{ t: 0 }, { t: 0.6, e: 'out', h: [0, -0.18, -0.06], hr: [0.15, 0.3, 0], c: [0.1, 0.3, 0], hd: [-0.3, -0.5, 0], L: [0.5, 0.1, 0.24], R: [-0.36, -0.3, 0.1], w: [-0.5, -0.75, 0.3] }, { t: 1 }] },
    heldSeize: { k: [{ t: 0 }, { t: 0.6, e: 'out', h: [0, -0.1, -0.12], hr: [0, 0.6, 0], s: [0, 0.3, 0], c: [-0.1, 0.5, 0], hd: [-0.1, -1.1, 0], L: [0.4, 0.5, -0.3], R: [-0.34, -0.2, 0.3], w: [-0.7, -0.4, 0.5], fL: [0.05, 0, -0.26, 0.3], fR: [-0.05, 0, 0.2, 0] }, { t: 0.88, L: [0.4, 0.56, -0.38] }, { t: 1, e: 'in', ...REACH, L: [-0.2, 0.05, 0.68] }] },
    heldSeizeHit: { k: [{ t: 0, ...REACH, L: [-0.2, 0.05, 0.68] }, { t: 1, L: [-0.36, -0.1, 0.5], c: [0.2, -0.6, 0] }] },
    // 倒影：刀豎在面前，身體往兩邊裂出去
    banner: { k: [{ t: 0 }, { t: 0.5, e: 'out', h: [0, 0, 0], hr: [0, 0, 0], s: [0.02, 0, 0], c: [0, 0, 0], hd: [0.18, 0, 0], R: [-0.05, 0.04, 0.4], g: [1, -0.14], ws: 1, w: [0, 1, 0.04], fR: [-0.05, 0, -0.04, 0], fL: [0.05, 0, 0.04, 0] }, { t: 0.85 }, { t: 1, e: 'in', h: [0, -0.26, 0], c: [0.12, 0, 0], R: [-0.5, 0.05, 0.1], g: [0, 0], w: [-1, 0.1, 0.1], L: [0.5, 0.05, 0.1], fR: [-0.2, 0, -0.06, 0], fL: [0.2, 0, 0.06, 0] }] },
    bannerHit: { k: [{ t: 0, h: [0, -0.26, 0], hr: [0.1, 0, 0], c: [0.12, 0, 0], hd: [-0.1, 0, 0], R: [-0.5, 0.05, 0.1], w: [-1, 0.1, 0.1], L: [0.5, 0.05, 0.1], fR: [-0.2, 0, -0.06, 0], fL: [0.2, 0, 0.06, 0] }, { t: 1 }] },
    // 抹面：手掌從額頭抹到下巴，抹完天就黑了
    blank: { k: [{ t: 0 }, { t: 0.3, e: 'out', h: [0, 0, 0], hr: [0, -0.1, 0], hd: [0.05, 0.1, 0], c: [0.02, 0.05, 0], L: [0.02, 0.4, 0.2], R: [-0.44, -0.3, 0] }, { t: 0.72, L: [0.02, 0.22, 0.24], hd: [0.25, 0.05, 0] }, { t: 1, e: 'out', h: [0, -0.1, 0], L: [0.46, -0.08, 0.3], hd: [-0.15, 0, 0], c: [-0.08, 0, 0] }] },
    blankHit: { k: [{ t: 0, h: [0, -0.1, 0], L: [0.46, -0.08, 0.3], hd: [-0.15, 0, 0], c: [-0.08, 0, 0] }, { t: 1 }] },
    stun: { loop: 1, k: [{ t: 0, h: [0.04, -0.32, -0.08], hr: [0.2, 0.2, 0.05], s: [0.24, 0, 0.1], c: [0.3, 0, 0.12], hd: [0.35, 0.15, 0.28], R: [-0.36, -0.46, 0.22], w: [-0.2, -0.75, 0.55], L: [0.12, 0.16, 0.3], fR: [-0.12, 0, -0.36, 0.4], fL: [0.12, 0, 0.24, 0] }, { t: 0.5, h: [-0.04, -0.35, -0.08], s: [0.24, 0, -0.1], c: [0.34, 0, -0.1], hd: [0.42, -0.15, -0.28] }, { t: 1, h: [0.04, -0.32, -0.08], s: [0.24, 0, 0.1], c: [0.3, 0, 0.12], hd: [0.35, 0.15, 0.28] }] },
    hurt: { k: [{ t: 0, h: [0, -0.12, -0.1], c: [-0.25, 0.25, 0.1], hd: [-0.3, -0.2, 0.2] }, { t: 1, base: 1 }] },
    kneel: { hold: 1, k: [{ t: 0, h: [0, -0.1, -0.12], c: [-0.35, 0.1, 0], hd: [-0.45, 0, 0], R: [-0.5, 0, 0.1] }, { t: 0.45, e: 'in', ...KNEEL }, { t: 0.6, h: [0, -0.54, 0.02], c: [0.32, 0, 0], hd: [0.45, 0, 0] }, { t: 1, h: [0, -0.52, 0], hd: [0.4, 0, 0.06] }] },
    // 倒下前，伸手去摸自己臉上那個不在的名字
    die: { k: [{ t: 0, ...KNEEL }, { t: 0.22, e: 'out', hd: [-0.35, 0, 0], c: [0, 0, 0], L: [0.03, 0.34, 0.24], g: [0, 0] }, { t: 0.45, L: [0.03, 0.28, 0.24] }, { t: 0.62, h: [0, -0.4, 0.06], c: [0.2, 0, 0], hd: [0.3, 0, 0], ws: 0, R: [-0.3, 0, 0.4], w: [-0.6, -0.5, 0.6] }, { t: 0.86, e: 'in', h: [0, 0, 0], hr: [0, 0.05, 0], s: [0, 0, 0], c: [0.02, 0, 0.08], hd: [-0.1, 0.6, 0], R: [-0.42, 0.42, 0.1], L: [0.36, 0.5, 0.1], w: [-0.5, 0.9, 0.1], fR: [-0.02, 0.06, 0.02, 1.2], fL: [0.08, 0.02, -0.05, 1.2], r: [1.5, 0, 0.05], ry: -0.96 }, { t: 0.9, ry: -0.93 }, { t: 1, ry: -0.96 }] },
  },
  statue: {
    // 從地上站起來：原本就是倒在那裡的像
    spawn: { k: [{ t: 0, ry: -1.9, hd: [0.3, 0, 0] }, { t: 0.7, ry: -0.05 }, { t: 0.8, ry: 0.02, c: [0.2, 0, 0] }, { t: 1, base: 1 }] },
    windup: { k: [{ t: 0 }, { t: 0.55, e: 'out', h: [0, 0, -0.1], hr: [-0.1, -0.5, 0], s: [-0.12, -0.2, 0], c: [-0.22, -0.3, 0], hd: [0, 0.8, 0], R: [-0.36, 0.7, -0.1], w: [-0.05, 0.7, -0.75], L: [0.4, -0.1, 0.2], fL: [0.03, 0.03, 0.26, 0], fR: [-0.03, 0, -0.24, 0.1] }, { t: 0.86, R: [-0.36, 0.76, -0.16], h: [0, 0.02, -0.14] }, { t: 1, e: 'in', ...SMASH }] },
    attack: { k: [{ t: 0, ...SMASH }, { t: 0.35, e: 'out', R: [-0.1, -0.06, 0.55] }, { t: 1, ...SMASH }] },
    recover: { k: [{ t: 0, ...SMASH }, { t: 0.5, h: [0, -0.26, 0.12] }, { t: 1, base: 1 }] },
    hurt: { k: [{ t: 0, c: [-0.08, 0.12, 0.03], hd: [0, 0.2, 0.05], h: [0, -0.04, -0.05] }, { t: 1, base: 1 }] },
    // 被斬裂：僵住、往後一頓、整個人歪著撐劍
    stun: { k: [{ t: 0, h: [0, -0.04, -0.1], hr: [-0.12, 0.1, 0], s: [-0.14, 0, 0.05], c: [-0.26, 0.1, 0.08], hd: [-0.35, 0.1, 0.2], R: [-0.5, 0, 0.12], w: [-0.6, -0.4, 0.5] }, { t: 0.14, e: 'out', h: [0.02, -0.12, -0.14] }, { t: 0.35, e: 'in', h: [0.03, -0.42, -0.02], hr: [0.2, 0.15, 0.06], s: [0.24, 0, 0.1], c: [0.28, 0, 0.1], hd: [0.35, 0.1, 0.2], R: [-0.34, -0.08, 0.46], ws: 1, w: [0.05, -1, 0.1], fR: [-0.05, 0.08, -0.4, 1.1], fL: [0.08, 0, 0.26, 0] }, { t: 0.45, h: [0.03, -0.4, -0.02] }, { t: 0.85 }, { t: 1, h: [0, -0.2, 0], hd: [0, 0, 0.05] }] },
    // 整座往後倒，像被推下台座
    die: { k: [{ t: 0, c: [-0.1, 0, 0] }, { t: 0.2, e: 'out', r: [-0.25, 0, 0.05], hd: [-0.1, 0, 0.1] }, { t: 0.72, e: 'in', h: [0, 0, 0], hr: [0, 0, 0], s: [0, 0, 0.04], c: [-0.02, 0, 0.05], hd: [0, 0.4, 0.15], R: [-0.62, 0.1, 0.05], w: [-0.7, 0.7, 0], fR: [-0.04, 0.05, 0.12, 0.6], fL: [0.08, 0, 0.02, 0.6], r: [-1.55, 0, 0.05], ry: -0.84 }, { t: 0.8, ry: -0.81 }, { t: 1, ry: -0.86 }] },
  },
  thief: {
    spawn: { k: [{ t: 0, ry: -1.6, R: [-0.2, 0.8, 0.2], L: [0.2, 0.7, 0.2], hd: [-0.3, 0, 0], c: [0, 0, 0], s: [0, 0, 0], hr: [0.1, 0, 0] }, { t: 0.45, ry: -0.8, R: [-0.45, 0, 0.5], L: [0.42, 0.2, 0.5] }, { t: 0.8, ry: 0, h: [0, -0.4, -0.1], hd: [-1.0, 0.5, 0.2] }, { t: 1, base: 1 }] },
    // 偷：先縮成一團，再把整條長手甩出去勾回來
    windup: { k: [{ t: 0 }, { t: 0.7, e: 'out', h: [0, -0.46, -0.22], hr: [0.55, -0.4, 0], s: [0.3, -0.2, 0], c: [0.25, -0.3, 0], hd: [-1.0, 0.8, 0.1], R: [-0.42, 0.1, -0.3], L: [0.2, -0.2, 0.4], fR: [-0.08, 0, -0.32, 0.5], fL: [0.08, 0, 0.16, 0] }, { t: 1 }] },
    attack: { k: [{ t: 0, h: [0, -0.3, 0.16], hr: [0.75, 0.3, 0], s: [0.2, 0.2, 0], c: [0.12, 0.3, 0], hd: [-0.95, -0.4, 0], R: [-0.06, 0.12, 1.0], L: [0.36, 0, -0.2], fR: [-0.05, 0.1, -0.6, 1.1], fL: [0.06, 0, 0.46, 0] }, { t: 0.45, R: [-0.02, 0.08, 1.02] }, { t: 1, e: 'in', h: [0, -0.34, -0.02], hr: [0.45, 0.2, 0], c: [0.4, 0.1, 0], R: [-0.04, -0.12, 0.34], L: [0.12, -0.1, 0.32] }] },
    recover: { k: [{ t: 0, h: [0, -0.34, -0.02], c: [0.4, 0.1, 0], R: [-0.04, -0.12, 0.34], L: [0.12, -0.1, 0.32] }, { t: 1, base: 1 }] },
  },
}
RAW3.nameless.held = RAW3.nameless.heldToll; RAW3.nameless.heldHit = RAW3.nameless.heldTollHit; RAW3.nameless.heldEdictHit = RAW3.nameless.heldTollHit; RAW3.nameless.bannerRec = RAW3.nameless.lungeRec
RAW3.thief.steal = RAW3.thief.attack

const EASE = { in: (x) => x * x * x, out: (x) => 1 - (1 - x) ** 3, lin: (x) => x, s: (x) => x * x * (3 - 2 * x) }
for (const kind in RAW3) {
  basePose[kind] = write(new Float32Array(PN), BASE3[kind]); CLIPS[kind] = {}
  for (const n in RAW3[kind]) { const c = RAW3[kind][n]; let p = basePose[kind]; CLIPS[kind][n] = { keys: c.k.map((k) => { p = write(Float32Array.from(k.base ? basePose[kind] : p), k); return { t: k.t, p, e: EASE[k.e || 's'] } }), end: c.tail || 1, loop: !!c.loop, upper: !!c.upper, hold: !!c.hold } }
}
// 拾名鬼的受擊、暈、倒地跟啃骨鬼同一套（體型相近）
for (const n of ['hurt', 'stun', 'die']) CLIPS.thief[n] = CLIPS.ghoul[n]

// ---------- 掛勾 ----------
const mix = (a, b, t) => a + (b - a) * t, has = (e) => !!(e.loot || e.carry || e.stole)
/** 造好一個人時呼叫一次。 */
export function setup3(A) {
  const k = A.kind; if (!K3[k]) return A
  A.t3 = true; A.snap = new Float32Array(PN); A.stoneK = 0; A.crackK = 0; A.show = 0; A.dark = 0
  if (A.model.shd >= 0) A.bones[A.model.shd].scale.setScalar(0.001) // 左手的名牌預設收起來（屍體也不拿）
  if (k === 'nameless') { A.elbowOut = 0.9; A.kneeOut = 0.28; A.model.wpnBig = 1 } else if (k === 'thief') { A.elbowOut = 1.15; A.kneeOut = 0.55; for (const h of A.model.chains) if (h.name.startsWith('str')) h.trunk = false /* 牌子在駝背上方，不必擋在身體後面 */ } else A.elbowOut = 0.8
  return A
}
/** 挑動作：回傳 undefined 就照原本的規則。 */
export function clip3(A, e) {
  const C = CLIPS[A.kind]
  if (A.kind === 'nameless' && /windup|attack|recover/.test(e.act)) {
    const sfx = e.act === 'attack' ? 'Hit' : e.act === 'recover' ? 'Rec' : ''; let m = e.move
    if (m === 'held') { const w = e.held || A.heldId || 'toll'; m += w[0].toUpperCase() + w.slice(1) }
    if (m === 'flurry' && !(sfx === 'Rec')) { const i = Math.min(2, (e.step ?? e.n ?? 0) | 0); return C['flurry' + sfx + (i ? i + 1 : '')] }
    return C[m + sfx] || (sfx === 'Hit' ? C.lungeHit : sfx ? null : C.lunge)
  }
  if (A.kind === 'thief' && e.act === 'flee') return null
  return undefined
}
/** 走路的個性，接在 loco 最後。o 姿勢、m 走路比重 0..1、ph 步伐相位、t 時間。 */
export function gait3(A, o, m, ph, t) {
  if (!A.t3) return
  if (A.kind === 'nameless') { // 刀尖拖在身後，跑起來跟主角同一個架式；停著時幾乎不動
    o[F.R] = mix(o[F.R], -0.46, m); o[F.R + 1] = mix(o[F.R + 1], -0.2, m); o[F.R + 2] = mix(o[F.R + 2], -0.2, m); o[F.w] = mix(o[F.w], -0.5, m); o[F.w + 1] = mix(o[F.w + 1], -0.16, m); o[F.w + 2] = mix(o[F.w + 2], -0.85, m)
    if (A.show > 0.02) { const k = A.show, b = Math.sin(t * 2.2) * 0.02; o[F.L] = mix(o[F.L], 0.26, k); o[F.L + 1] = mix(o[F.L + 1], 0.76 + b, k); o[F.L + 2] = mix(o[F.L + 2], 0.2, k); o[F.c + 2] -= 0.06 * k }
  } else if (A.kind === 'statue') { // 關節是石頭：上半身整塊轉，腳步一頓一頓
    const j = Math.sign(Math.sin(ph * 2)) * Math.abs(Math.sin(ph * 2)) ** 0.4; o[F.c + 1] *= 1 - 0.8 * m; o[F.hd + 1] = mix(o[F.hd + 1], 0, m); o[F.h + 2] += j * 0.03 * m; o[F.hr + 2] += Math.sin(ph) * 0.07 * m; o[F.c + 2] -= Math.sin(ph) * 0.05 * m; o[F.hd] -= 0.12 * m
    o[F.R] = mix(o[F.R], -0.42, m); o[F.R + 1] = mix(o[F.R + 1], -0.1, m); o[F.w] = mix(o[F.w], -0.35, m); o[F.w + 1] = mix(o[F.w + 1], 0.55, m); o[F.w + 2] = mix(o[F.w + 2], 0.6, m)
  } else { // 拾名鬼：手一路摸著地跑；偷到就抱在胸口、縮頭回望
    const f = Math.sin(ph), l = A.show; o[F.hd + 2] += Math.sin(t * 3.7) * 0.1; o[F.hd + 1] += Math.sin(t * 1.9) * 0.3 * (1 - m)
    o[F.R] -= 0.06 * m; o[F.R + 1] += (-0.1 + 0.14 * Math.max(0, f)) * m; o[F.R + 2] += -f * 0.3 * m; o[F.c + 2] += Math.cos(ph) * 0.1 * m
    if (l < 0.98) { o[F.L + 1] += (0.02 + 0.14 * Math.max(0, -f)) * m * (1 - l); o[F.L + 2] += f * 0.3 * m * (1 - l) }
    if (l > 0.02) { o[F.L] = mix(o[F.L], 0.1, l); o[F.L + 1] = mix(o[F.L + 1], -0.16, l); o[F.L + 2] = mix(o[F.L + 2], 0.38, l); o[F.c] += 0.12 * l; o[F.hd + 1] += Math.max(0, Math.sin(t * 2.6)) * 1.1 * l * m }
  }
}
/** 每格外觀，姿勢算好之後、寫回骨架之前呼叫。sd 遊戲時間、dt 畫面時間。 */
export function live3(A, e, sd, dt) {
  if (!A.t3) return
  const u = A.u, c = A.cfg, ez = (k) => 1 - Math.exp(-k * dt), iced = e.frozen > 0
  if (e.act === 'spawn' && e.actT < 0.05) { A.crackK = 0; A.stoneK = 0; A.show = 0 }
  if (A.kind === 'nameless') {
    const on = !!e.held && !e.shade; if (on) A.heldId = e.held
    A.show += ((on ? 1 : 0) - A.show) * ez(9); A.bones[A.model.shd].scale.setScalar(Math.max(0.001, A.show > 0.97 ? 1 : A.show))
    A.dark += ((e.blank ? 1 : 0) - A.dark) * ez(5); if (iced) return
    // 抹面：身體沉進黑裡，只剩名牌的光；假身：淡、沒有名牌的光
    u.uFill.value.set(c.fill).multiplyScalar(c.fillK * (1 - 0.94 * A.dark) * (e.shade ? 0.4 : 1)); u.uRim.value.set(e.shade ? 0x8f78d0 : c.rim).multiplyScalar((e.shade ? 1 : c.rimK || 1) * (1 - 0.75 * A.dark)); u.uGlowK.value = e.shade ? 0.1 : c.glowK * (1 + 0.7 * A.dark + (on ? 0.35 : 0))
  } else if (A.kind === 'statue') {
    const s = Math.max(0, Math.min(1, e.stone || 0)), hit = e.act === 'stun'; if (hit && A.hitAct !== 'stun') A.crackK = 1.6; A.hitAct = e.act
    A.stoneK += (s - A.stoneK) * ez(14); A.crackK += ((hit ? 1 : e.cracked ? 0.45 : 0) - A.crackK) * ez(hit ? 2 : 3)
    // 石化：鎖住變石頭那一刻的姿勢，只剩極慢的沉降
    if (s > 0.5 && !hit) { if (!A.held) { A.held = true; A.snap.set(A.out) } A.out.set(A.snap); A.ph = A.phKeep ?? A.ph } else { A.held = false; A.phKeep = A.ph }
    if (iced) return
    const k = A.stoneK; u.uFill.value.setRGB(mix(0.52, 0.86, k), mix(0.47, 0.86, k), mix(0.66, 0.9, k)).multiplyScalar(mix(0.34, 0.6, k)); u.uRim.value.setHex(k > 0.5 ? 0x2c2c34 : c.rim); u.uGlowK.value = Math.max(0.02, c.glowK * (1 - k) + A.crackK * 15)
  } else {
    const on = has(e); A.show += ((on ? 1 : 0) - A.show) * ez(12); A.bones[A.model.shd].scale.setScalar(Math.max(0.001, A.show > 0.97 ? 1 : A.show)); if (!iced) u.uGlowK.value = c.glowK * (on ? 1.5 : 1) * (e.elite ? 1.6 : 1)
  }
}
