# 〈殺一個，多一個〉規格

> 第二版加了遺物、換了血月 2～5 與平衡門檻，以 `relics.md` 為準；本頁的血月與平衡段落只適用沒有 `rules` 的舊局。初月的新局再以 `fatten.md`（沒打的留在原地長大）為準。

一句話：**你殺掉的，站到你這邊；你放過的，站到國王那邊。**
手機直向 390×844 為主，單指點選；桌機置中顯示，滑鼠與鍵盤可玩。一局 10 夜、3～4 分鐘。不是放置遊戲。

## 規則
- 兵種：槍 spear、騎 horse、弓 bow。槍剋騎、騎剋弓、弓剋槍。我方「主力」＝人數最多的兵種（同數時依槍、騎、弓順序），相剋只看主力
- 開局我方 10 具槍；國王約 11 人，三兵種平均
- 一般夜：槍、騎、弓各一群，兵種隨機配小、中、大。基準＝10×1.34^(夜-1)；小×0.45～0.65、中×0.7～0.9、大×1.0～1.3
- 選一群打。敵方有效戰力＝Σ(各兵種人數×倍率)，我主力剋它 ×0.5、被它剋 ×1.5、其餘 ×1。我方人數 > 有效戰力才打得贏
- 戰後剩餘＝√(我²－有效²)，損失按比例分攤到各兵種；敵方全數變成我的亡靈。沒選的兩群全部投靠國王
- 打不贏的群不能選。**挖墳**：三群（不換旗）都打不過時才能用；兵力 +10%（至少 +1，加在主力），三群全歸國王
- 第 4、7 夜先鋒：國王當時各兵種的 40%，避不開。打贏就歸我，國王同時扣掉；打不贏就輸
- 第 10 夜決戰：國王全軍，有效戰力照算、不再加成
- **換旗**每局 1 次：這一戰指定另一個我有的兵種當主力，戰後該兵種全滅（剛加入的敵人不算）。任何戰鬥都能用
- 永遠看得到：國王各兵種人數、明晚的三群（或先鋒預告）
- 第 1 夜至少兩群打得贏。人數一律整數

- **特性**（第 2 夜起，每個一般夜恰有一群帶特性；明晚預告也看得到，霧裡看不到）：
  - 雙魂 twin：殺一個，多兩個（收編人數 ×2）。只出現在小群或中群
  - 死忠 loyal：放走的話國王得三倍。只出現在小群或中群
  - 叛軍 rebel：放走也不會投靠國王。只出現在大群
  - 介面：group 多 `trait:null|'twin'|'loyal'|'rebel'`；匯出 `TRAITS={twin:{name,desc},...}`、`killGain(group)`（收編人數）、`passGain(group)`（放走時國王多幾人）。`passed` 每筆為 `{type,n(實際投靠人數，叛軍為 0),met(原人數),trait}`
  - 目的：讓「戰後最大」不再永遠是答案

## 血月（重玩的理由）
打贏第 N 輪解鎖 N+1。每輪數字整體放大十倍（只影響顯示，scale=10^(N-1)），規則各多一條怪的：
1. 無　2. 相剋顛倒　3. 霧：明晚的三群看不出大小和人數（先鋒預告照常）　4. 國王每夜自己徵兵 3%　5. 霧與徵兵 3% 同時

## 規則層介面（`src/sim.js`，純函式、不碰 DOM、不用 Math.random）
```
TYPES=['spear','horse','bow']
MOONS=[{id,name,desc,scale,...}]
createRun({seed, moon=1}) -> state
state = 可 JSON 化 {v:1, seed, rng, moon, night, phase:'choose'|'vanguard'|'final'|'won'|'lost',
  army:{spear,horse,bow}, king:{...}, groups:[{type,size:'small'|'mid'|'big',n}], // vanguard/final 為 []
  foe:{spear,horse,bow}|null,           // vanguard/final 的對手
  next:{kind:'groups',groups:[{type,size|null,n|null}]} | {kind:'vanguard',foe} | {kind:'final'} | null,
  bannerUsed:boolean, history:[{night,kind:'fight'|'dig'|'vanguard'|'final',type?,win,before,after,gained,passed:[{type,n,met,trait}],banner?,army?/*先鋒與決戰的戰前兵力*/}]}
total(army), mainType(army), multiplier(myType, foeType, moon)
preview(state, action) -> {ok, reason?, win, before, effective, survivors, gained, after, armyAfter, mainBefore, mainAfter, kingAfter, kingGain,
  finalAfter:{win,mine,effective,flagWin} /*做完這個行動後立刻決戰的結果；flagWin＝不換旗會輸或贏之外，還沒用的換旗能不能贏*/}
act(state, action) -> {state:新狀態, event:{kind,win,mainUsed,foe,lost,gained,passed,armyBefore,armyAfter,kingBefore,kingAfter}}
action = {type:'fight', index?:0..2, banner?:兵種} | {type:'dig'}   // 先鋒與決戰不需 index
finalOdds(state) -> {win, mine, effective}  // 若現在就決戰（不換旗）
summary(state) -> {result, night, army, kingShare:[{night,type,n,pct}] /*放走的人裡佔國王兵力最多的前 3 筆*/, tip:一句中文,
  turning:null | {night, chose:{type,n,trait}|null, better:{type,n,trait}, index /*better 是當夜第幾群*/, text:一句中文}}
  // turning：只有輸了才有；離結局最近、改打另一群就能贏的那一夜，實際推演到打贏決戰才算。重播對不上（舊版紀錄）為 null
```
`src/save.js`：key `one-more-dead-v1`；`load(storage)`、`save(storage,data)`；data={v:1,unlocked,best:{moon:兵力},wins,runs,raised /*累計復活*/,muted,run:state|null}。壞檔、未知版本不可丟例外，回到預設值。

## 平衡驗收（`test/balance.mjs`，固定種子、每種 1,000 局以上）
亂選 <10%；只選最大（卡住才換旗／挖墳）15～35%；會看明晚與國王陣容 60～80%，且比「只選最大」至少高 20 個百分點。
血月 2～5：會看的 ≥45%。每個血月，會看的有 ≥25% 的夜沒選戰後最大那群，每種特性的群被選 10～85%。達不到就調數值（倍率、成長、國王加成），並回寫這份規格。

## 畫面
- 黑暗奇幻、不 Q：近黑剪影、寫實細長比例（頭身 1:6～7），月光側 1px 輪廓光；大血月、薄雲、三層視差（枯樹、殘塔、墓碑）、霧帶。遠景是王城，城上旗幟與火把數隨國王兵力增加
- 只有魂火是青綠色（我方眼光、復活光點）；敵方與國王是暗紅、琥珀
- 上方：第幾夜／10、國王總兵力與三兵種比例、「若今晚決戰」勝負指標；中間戰場；下方三張敵群卡、換旗與挖墳；明晚預告緊貼卡片
- 敵群卡：兵種大圖示、人數、剋／被剋標記、「戰後 20（主力變騎）」、「不選：國王 +N」；打不過的變暗並寫「打不過」。「決戰 贏／換旗贏／輸」只在第 9 夜顯示：每夜都寫會變成照著點，試玩已驗證。不選字最小 13px，按鈕高至少 48px
- 流程：點卡 → 2～3 秒對撞（可點擊跳過）→ 屍體倒地 → 魂火升起、敵人站起來變成我方（本作招牌時刻，要演清楚、數字跳增）→ 沒選的兩群紅眼剪影走向王城，國王數字跳增 → 下一夜
- 先鋒與決戰有各自的登場；決戰結束有勝負畫面：最終兵力、`summary` 的「第 6 夜放走的 180 弓兵佔國王三成」、立刻再來一局（一鍵）、同一局重打
- 開場 5 秒內就能動手：進頁面直接在第 1 夜，沒有劇情與彈窗；第 1～3 夜各一行情境提示
- 大數字用「萬」「億」；畫面抽樣最多約 200 隻，預先畫到離屏畫布，每幀不用 shadowBlur、不建漸層；DPR 上限 2；分頁隱藏時停
- 音效 WebAudio 合成（骨頭、對撞、復活、國王鼓聲），首次觸控才啟動；靜音鍵會記住；尊重 prefers-reduced-motion
- 進度自動存，重新整理回到同一夜；鍵盤 1/2/3 選群、D 挖墳、B 換旗、空白鍵跳過

## 這版不做
裝備、技能樹、劇情、自由走位、離線收益
