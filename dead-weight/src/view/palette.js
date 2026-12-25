// 色票與共用小工具。規則：地面骨白、人物近黑、鐵鏈燒紅、血紅只給預警、名器才有第五色。
import * as THREE from 'three';

// 會在標題與戰場之間切換方向，所有影子共用同一個向量
export const SUN = new THREE.Vector3(-0.66, 0.50, -0.60).normalize(); // 指向太陽
export const SUN_FIELD = SUN.clone();
export const SUN_TITLE = new THREE.Vector3(0.36, 0.30, -0.88).normalize();
export const FOG = 0xaeaca8;

export const RELIC_COLOR = {
  guillotine: 0x7fc8ff,
  emberspear: 0xffc24a,
  soulscythe: 0x58ffc0,
};

// 規則層的名器 id 可能換名字，這裡用關鍵字歸類成三種外型
export function relicType(id) {
  if (!id) return null;
  const s = String(id).toLowerCase();
  if (/spear|ember|lance|fire|ash/.test(s)) return 'emberspear';
  if (/scythe|soul|sickle|return|reap/.test(s)) return 'soulscythe';
  return 'guillotine';
}

const tmp = new THREE.Color();
export function lin(hex) {
  tmp.set(hex);
  return [tmp.r, tmp.g, tmp.b];
}

// 鐵鏈熱度 0..1 → 線性 RGB（可大於 1，給 bloom 用）
export function heatColor(h, out) {
  const x = h < 0 ? 0 : h > 1 ? 1 : h;
  out[0] = 0.012 + x * x * 2.4;
  out[1] = 0.01 + x * x * x * 0.42 + Math.max(0, x - 0.82) * 1.5;
  out[2] = 0.012 + Math.max(0, x - 0.86) * 0.9;
  return out;
}

// 尾端招牌色（線性 RGB）：只當邊光、腳圈與招式主色
export const TAIL_COLOR = {
  bone: [0.95, 0.90, 0.78], spear: [0.86, 0.95, 1.1], shield: [0.55, 0.66, 0.82], archer: [0.95, 0.80, 0.52],
  bloat: [0.50, 0.72, 0.10], fire: [1.9, 0.42, 0.03], butcher: [1.25, 0.34, 0.05],
};
// 色彩規則：屬於我的＝暖，活敵人＝冷，地上的死人＝灰
export const MINE = [1.35, 0.42, 0.075];
export const FOE = [0.24, 0.52, 1.05];
export function tailKind(g, e) {
  const t = e?.tail ?? g.player.tail ?? g.corpses[g.corpses.length - 1]?.kind;
  const k = t && typeof t === 'object' ? t.kind : t;
  return TAIL_COLOR[k] ? k : 'bone';
}

export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export function angDiff(a, b) {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}
