// PROTOTYPE - NOT FOR PRODUCTION
// Question: 「這兩株種一起會長出什麼？」能不能讓人一直想再種一輪？
// Date: 2026-12-22
// 所有可調數值都在這裡（value / min / max / step），遊戲以 tune.<name> 即時讀取。
window.CONFIG = {
  seed: 1, // 固定亂數種子，只在檢查時使用；玩家開新局會用時間當種子（或網址 ?seed=）
  volume: { value: 0.5, min: 0, max: 1, step: 0.05 },

  // ---- 田地 ----
  grow_native: { value: 14, min: 4, max: 60, step: 1 },       // 原生種長成秒數
  grow_hybrid: { value: 30, min: 8, max: 180, step: 1 },      // 一代雜交種長成秒數
  grow_legend: { value: 75, min: 15, max: 600, step: 5 },     // 二代稀有種長成秒數
  cross_from: { value: 0.3, min: 0, max: 1, step: 0.05 },     // 兩株都長到這個比例才開始雜交
  cross_native: { value: 10, min: 4, max: 90, step: 1 },      // 原生 × 原生 雜交秒數
  cross_mixed: { value: 26, min: 4, max: 180, step: 1 },      // 含一株雜交種的雜交秒數
  cross_hybrid: { value: 40, min: 4, max: 300, step: 1 },     // 雜交種 × 雜交種 雜交秒數
  size_start: { value: 4, min: 4, max: 6, step: 1 },          // 起始田地邊長
  size_max: { value: 6, min: 4, max: 6, step: 1 },            // 最大田地邊長
  expand_cost_1: { value: 40, min: 5, max: 500, step: 5 },    // 擴到 5×5 的肥料
  expand_cost_2: { value: 160, min: 10, max: 2000, step: 10 },// 擴到 6×6 的肥料
  boost_cost: { value: 4, min: 1, max: 50, step: 1 },         // 催熟一次的肥料
  boost_gain: { value: 0.4, min: 0.05, max: 1, step: 0.05 },  // 催熟一次推進的生長比例
  mutagen_cost: { value: 12, min: 1, max: 100, step: 1 },     // 誘變肥的肥料
  mutagen_mult: { value: 4, min: 1, max: 10, step: 0.5 },     // 誘變後突變率倍數

  // ---- 雜交與遺傳 ----
  hybrid_chance: { value: 0.75, min: 0.05, max: 1, step: 0.05 },  // 原生 × 原生 長出新品種的機率
  legend_chance: { value: 0.4, min: 0.05, max: 1, step: 0.05 },   // 稀有配方成功率
  pity_step: { value: 0.15, min: 0, max: 0.5, step: 0.05 },       // 尚未發現的配方每失敗一次加的機率
  inherit_one: { value: 0.65, min: 0, max: 1, step: 0.05 },       // 只有單邊親代有的詞綴傳下去的機率
  inherit_up: { value: 0.35, min: 0, max: 1, step: 0.05 },        // 雙親都有同詞綴時再升一級的機率
  mutate_cross: { value: 0.1, min: 0, max: 1, step: 0.01 },       // 雜交突變率
  mutate_self: { value: 0.05, min: 0, max: 1, step: 0.01 },       // 收成留種突變率
  affix_slots: { value: 4, min: 1, max: 6, step: 1 },             // 詞綴上限
  affix_max: { value: 9, min: 3, max: 20, step: 1 },              // 詞綴等級上限
  vig_gain: { value: 0.1, min: 0, max: 0.5, step: 0.01 },         // 每點活力增加的裝備數值

  // ---- 守衛與地城 ----
  guard_atk: { value: 6, min: 1, max: 50, step: 1 },
  guard_hp: { value: 70, min: 10, max: 500, step: 5 },
  weak_mult: { value: 1.8, min: 1, max: 5, step: 0.1 },       // 命中弱點倍率
  resist_mult: { value: 0.5, min: 0, max: 1, step: 0.05 },    // 被抵抗倍率
  foe_hp: { value: 70, min: 5, max: 300, step: 1 },
  foe_hp_growth: { value: 1.105, min: 1, max: 1.5, step: 0.005 },
  foe_atk: { value: 4, min: 1, max: 50, step: 0.5 },
  foe_atk_growth: { value: 1.08, min: 1, max: 1.5, step: 0.005 },
  boss_hp: { value: 6, min: 1, max: 40, step: 0.5 },        // 頭目生命倍數
  boss_atk: { value: 2.2, min: 1, max: 10, step: 0.1 },       // 頭目攻擊倍數
  floor_kills: { value: 12, min: 1, max: 20, step: 1 },        // 一般樓層要打倒幾隻
  spawn_gap: { value: 1.2, min: 0.2, max: 5, step: 0.1 },     // 兩場戰鬥之間的秒數
  rest_time: { value: 6, min: 1, max: 60, step: 1 },          // 守衛倒下後休息秒數
  heal_between: { value: 0.25, min: 0, max: 1, step: 0.05 },  // 每場戰鬥之間回復比例
  goal_floor: { value: 30, min: 5, max: 100, step: 5 },

  // ---- 掉落 ----
  seed_drop: { value: 0.08, min: 0, max: 1, step: 0.01 },     // 一般怪掉種子機率
  fert_drop: { value: 0.35, min: 0, max: 1, step: 0.05 },      // 一般怪掉肥料機率
  hybrid_drop: { value: 0.03, min: 0, max: 0.2, step: 0.005 },// 每過一區，掉雜交種種子增加的機率
  bag_cap: { value: 44, min: 10, max: 200, step: 1 },         // 種子袋、裝備架各自容量

  // ---- 離線 ----
  offline_cap_h: { value: 8, min: 1, max: 48, step: 1 },      // 離線上限（小時）
  offline_drop: { value: 0.25, min: 0, max: 1, step: 0.05 },  // 離線掉落效率
  offline_min_s: { value: 60, min: 10, max: 600, step: 10 },  // 離開超過幾秒才顯示結算
};
