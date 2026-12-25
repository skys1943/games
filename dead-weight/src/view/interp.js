// 步與步之間的內插。規則層就地改寫狀態，所以外殼在每次 step 之前呼叫 snapshot(g)，
// 這裡把上一步的位置存進固定大小的 Float32Array；畫圖時產生一份「內插後的 g」給各層讀，不改動真的 g。
import { angDiff } from './palette.js';

const STEP = 1 / 60;
const SLOTS = 512; // 開放定址雜湊表，遠大於同時存在的個體數
const F = 6; // x y z a roll actT
const NODES = 64;
const JUMP = 3 * 3; // 一步移動超過 3m 視為瞬移
const LISTS = ['corpses', 'thrown', 'enemies', 'shots', 'warns', 'zones', 'loose'];

export class Interp {
  constructor() {
    this.ids = new Int32Array(SLOTS);
    this.gen = new Int32Array(SLOTS);
    this.val = new Float32Array(SLOTS * F);
    this.act = new Array(SLOTS).fill(null);
    this.nodes = new Float32Array(NODES * 3);
    this.nodeN = 0;
    this.player = new Float32Array(F);
    this.playerAct = null;
    this.stamp = 0;
    this.src = null;
    this.t = 0;
    // 內插結果：重複使用的鏡像
    this.g = { player: {}, chain: { nodes: [] }, preview: null };
    this.pool = {};
    for (const k of LISTS) {
      this.pool[k] = [];
      this.g[k] = [];
    }
    this.nodePool = [];
    for (let i = 0; i < NODES; i++) this.nodePool.push({ x: 0, y: 0, z: 0 });
  }

  slot(id, insert) {
    let i = (id * 7) & (SLOTS - 1);
    for (let n = 0; n < SLOTS; n++) {
      if (this.gen[i] !== this.stamp) return insert ? i : -1;
      if (this.ids[i] === id) return i;
      i = (i + 1) & (SLOTS - 1);
    }
    return -1;
  }

  write(arr, o, e) {
    arr[o] = e.x;
    arr[o + 1] = e.y || 0;
    arr[o + 2] = e.z;
    arr[o + 3] = e.a || 0;
    arr[o + 4] = e.roll || 0;
    arr[o + 5] = e.actT || 0;
  }

  snapshot(g) {
    this.stamp++;
    this.src = g;
    this.t = g.t;
    for (let l = 0; l < LISTS.length; l++) {
      const list = g[LISTS[l]];
      for (let i = 0; i < list.length; i++) {
        const e = list[i], s = this.slot(e.id, true);
        if (s < 0) continue;
        this.gen[s] = this.stamp;
        this.ids[s] = e.id;
        this.act[s] = e.act;
        this.write(this.val, s * F, e);
      }
    }
    this.write(this.player, 0, g.player);
    this.playerAct = g.player.act;
    const nodes = g.chain.nodes;
    this.nodeN = Math.min(NODES, nodes.length);
    for (let i = 0; i < this.nodeN; i++) {
      this.nodes[i * 3] = nodes[i].x;
      this.nodes[i * 3 + 1] = nodes[i].y;
      this.nodes[i * 3 + 2] = nodes[i].z;
    }
  }

  // 把 out 的位置與角度換成上一步與這一步之間
  mix(out, arr, o, act, k) {
    const dx = out.x - arr[o], dz = out.z - arr[o + 2];
    if (dx * dx + dz * dz > JUMP) return;
    const b = 1 - k;
    out.x -= dx * b;
    out.z -= dz * b;
    if (out.y !== undefined) out.y -= (out.y - arr[o + 1]) * b;
    if (out.a !== undefined) out.a -= angDiff(out.a, arr[o + 3]) * b;
    if (out.roll !== undefined) out.roll -= angDiff(out.roll, arr[o + 4]) * b;
    if (out.actT !== undefined && out.act === act && out.actT >= arr[o + 5]) out.actT -= (out.actT - arr[o + 5]) * b;
  }

  /** 回傳內插後的狀態；alpha＝1 或沒有可用的上一步時就是目前狀態。 */
  view(g, alpha = 1) {
    const k = this.src === g ? Math.min(1, Math.max(0, alpha)) : 1;
    if (k >= 0.9999) return g;
    const v = this.g;
    const { player, chain } = v;
    const lists = this.pool;
    for (const key in g) if (key !== 'player' && key !== 'chain' && !lists[key]) v[key] = g[key];
    const shift = (g.t - this.t) * (1 - k);
    v.t = g.t - shift;
    Object.assign(player, g.player);
    this.mix(player, this.player, 0, this.playerAct, k);
    chain.taut = g.chain.taut;
    chain.speed = g.chain.speed;
    const src = g.chain.nodes;
    const n = Math.min(NODES, src.length);
    chain.nodes.length = n;
    for (let i = 0; i < n; i++) {
      const o = this.nodePool[i], s = src[i];
      o.x = s.x; o.y = s.y; o.z = s.z;
      if (i < this.nodeN) {
        const dx = s.x - this.nodes[i * 3], dz = s.z - this.nodes[i * 3 + 2];
        if (dx * dx + dz * dz < JUMP) {
          o.x -= dx * (1 - k);
          o.y -= (s.y - this.nodes[i * 3 + 1]) * (1 - k);
          o.z -= dz * (1 - k);
        }
      }
      chain.nodes[i] = o;
    }
    for (let l = 0; l < LISTS.length; l++) {
      const key = LISTS[l], from = g[key], pool = lists[key], to = v[key];
      to.length = from.length;
      for (let i = 0; i < from.length; i++) {
        const o = pool[i] || (pool[i] = {});
        Object.assign(o, from[i]);
        const s = this.slot(o.id, false);
        if (s >= 0) {
          this.mix(o, this.val, s * F, this.act[s], k);
          if (o.t !== undefined && o.t >= shift) o.t -= shift;
        }
        to[i] = o;
      }
    }
    return v;
  }
}
