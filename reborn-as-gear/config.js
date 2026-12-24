// PROTOTYPE - NOT FOR PRODUCTION
// Question: 「這一世會變成什麼裝備？」能不能讓人想再轉生一次？
// Date: 2026-12-23
// 所有平衡數值都在這裡。遊戲用 tune.<name> 即時讀取。
window.CONFIG = {
  seed: 1,
  volume: { value: 0.4, min: 0, max: 1, step: 0.05 },
  // ---- 前世裝（轉生的核心） ----
  soul_base: { value: 1, min: 0.5, max: 4, step: 0.05 },     // 前世裝基礎倍率（傷害與生命）
  soul_gear0: { value: 0.75, min: 0.3, max: 1.5, step: 0.05 }, // 死前裝備全是普通時的倍率
  soul_gear: { value: 0.18, min: 0, max: 0.6, step: 0.02 },     // 最好 3 件平均每高一分，多多少（稀有度每階 1 分）
  soul_roll: { value: 3, min: 0, max: 6, step: 0.5 },           // 詞綴全骰滿的傳說再多幾分
  soul_depth: { value: 1.024, min: 1, max: 1.08, step: 0.002 },  // 每深一層，倍率乘多少
  fuse_power: { value: 0.35, min: 0, max: 1, step: 0.05 },      // 熔合時吃進材料倍率的次方
  fuse_cap: { value: 1.54, min: 1, max: 3, step: 0.02 },        // 熔合上限＝出生倍率的幾次方
  soul_affix: { value: 2, min: 1, max: 5, step: 0.25 },         // 刻入詞綴的放大倍數
  rebirth_floor: { value: 10, min: 2, max: 50, step: 1 },       // 這一世到第幾層才能轉生
  // ---- 敵人 ----
  enemy_hp: { value: 12, min: 2, max: 60, step: 1 },
  enemy_atk: { value: 1.4, min: 0.2, max: 8, step: 0.1 },
  enemy_growth: { value: 1.36, min: 1.1, max: 1.5, step: 0.01 }, // 每層血量與攻擊成長
  boss_hp: { value: 18, min: 3, max: 40, step: 1 },             // 頭目血量是同層小怪的幾倍
  boss_atk: { value: 2.6, min: 0.5, max: 6, step: 0.1 },
  boss_enrage: { value: 30, min: 10, max: 120, step: 5 },       // 秒，之後頭目越打越痛
  ferry_toll: { value: 0.15, min: 0.05, max: 1, step: 0.05 },   // 沒有前世裝時，對擺渡人的傷害剩幾成
  guard_boss: { value: 0.55, min: 0.3, max: 1, step: 0.05 },    // 穩守時頭目傷害剩幾成
  guard_enrage: { value: 15, min: 0, max: 60, step: 5 },        // 秒，穩守延後頭目狂暴
  kills_per_floor: { value: 4, min: 1, max: 12, step: 1 },
  fall_back: { value: 3, min: 1, max: 10, step: 1 },            // 倒下退幾層
  walk_speed: { value: 420, min: 100, max: 1200, step: 20 },    // px/秒
  // ---- 勇者 ----
  hero_dmg: { value: 6, min: 1, max: 40, step: 1 },
  hero_hp: { value: 45, min: 10, max: 300, step: 5 },
  hero_speed: { value: 1.5, min: 0.5, max: 5, step: 0.1 },      // 次/秒
  crit: { value: 5, min: 0, max: 50, step: 1 },                 // %
  crit_dmg: { value: 200, min: 120, max: 500, step: 10 },       // %
  kill_heal: { value: 10, min: 0, max: 50, step: 1 },           // 擊殺回復最大生命 %
  regen: { value: 1, min: 0, max: 10, step: 0.25 },             // 每秒回復最大生命 %
  // ---- 掉寶 ----
  drop_chance: { value: 0.3, min: 0.02, max: 1, step: 0.02 },
  gear_growth: { value: 1.1, min: 1, max: 1.3, step: 0.01 },    // 每層裝備數值成長
  luck_power: { value: 0.6, min: 0, max: 1.5, step: 0.05 },      // 稀有度加成的效力，越高傳說越多
  weapon_dmg: { value: 6, min: 1, max: 40, step: 1 },
  armor_hp: { value: 14, min: 1, max: 100, step: 1 },
  // ---- 金幣與升級 ----
  gold_kill: { value: 3, min: 1, max: 30, step: 1 },
  gold_growth: { value: 1.22, min: 1.05, max: 1.5, step: 0.01 },
  up_cost: { value: 8, min: 1, max: 60, step: 1 },
  up_growth: { value: 1.28, min: 1.05, max: 1.8, step: 0.01 },
  up_step: { value: 1.08, min: 1.01, max: 1.3, step: 0.01 },    // 每級倍率
  milestone: { value: 1.5, min: 1, max: 4, step: 0.1 },         // 每 10 級額外倍率
  greed_dmg: { value: 0.8, min: 0.3, max: 1, step: 0.05 },      // 貪寶的代價
  greed_hp: { value: 0.75, min: 0.3, max: 1, step: 0.05 },
  // ---- 種族 ----
  human_discount: { value: 0.7, min: 0.2, max: 1, step: 0.05 },
  swallow: { value: 0.22, min: 0.02, max: 1, step: 0.02 },      // 史萊姆吞下保留幾成
  bone_share: { value: 0.5, min: 0.1, max: 1, step: 0.05 },     // 骷髏每隻手發揮幾成
  hand_max: { value: 6, min: 4, max: 6, step: 1 },              // 武器欄上限
  hand_over: { value: 0.15, min: 0, max: 0.6, step: 0.05 },     // 滿欄後每多一隻手，武器傷害多幾成
  bone_hp: { value: 0.6, min: 0.2, max: 1.5, step: 0.05 },
  mimic_kills: { value: 0.75, min: 0.25, max: 1.5, step: 0.25 }, // 寶箱怪每層人數是平常的幾倍
  mimic_hp: { value: 2.6, min: 1, max: 4, step: 0.1 },          // 上門的冒險者血量倍率
  mimic_tier: { value: 0.25, min: 0, max: 1, step: 0.05 },       // 掉寶升一階的機率
  mimic_bite: { value: 2, min: 1, max: 8, step: 0.5 },          // 對新敵人的第一口倍率
  // ---- 四種無限成長（只到這一世結束） ----
  art_gain: { value: 0.03, min: 0, max: 0.2, step: 0.005 },     // 人類：每級武藝加多少傷害與生命
  art_kills: { value: 15, min: 1, max: 100, step: 1 },          // 人類：幾隻怪升一級
  fall_gain: { value: 0.05, min: 0, max: 0.3, step: 0.005 },    // 骷髏：每次倒下加多少傷害與生命
  fame_kills: { value: 16, min: 1, max: 100, step: 1 },         // 寶箱怪：第一級名聲要幾位冒險者
  fame_growth: { value: 1.3, min: 1, max: 1.5, step: 0.01 },    // 寶箱怪：每級需要的人數乘多少
  eat_affix: { value: 0.03, min: 0, max: 0.2, step: 0.005 },    // 史萊姆：每件吸收幾成詞綴
  eat_trinket: { value: 0.06, min: 0, max: 0.3, step: 0.01 },   // 史萊姆：飾品吸收幾成
  cloak_cap: { value: 20, min: 1, max: 100, step: 1 },          // 披風：每類裝備只留最好的幾件
  // ---- 離線 ----
  catchup_min: { value: 10, min: 0, max: 30, step: 1 },         // 分鐘，離開後照正常規則補跑多久，超過的用離線結算
  away_rate: { value: 0.5, min: 0, max: 1, step: 0.05 },
  away_hours: { value: 8, min: 1, max: 24, step: 1 },
};
