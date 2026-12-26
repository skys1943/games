# 里程碑 3 的規格與介面（沿用 `contract.md`、`m2-contract.md`，只列新增；2026-12-26 第九班）

一場＝沉鐘墓五間＋喪鐘王（奪 `toll`）→ 屍潮清光 → 北牆開一扇門 → **浸書墓三間（第 6～8 間，第 8 間有菁英）＋抄經王**（奪 `edict`）→ 屍潮 → `win`。目標全長 9～11 分鐘。
`docs/m3.md` 是當初的草案，跟這份不同時以這份為準。「選哪兩個名帶出門」等第三個名字出現才需要，這次兩個名都帶。

## sim 狀態
- `g.tomb` 1｜2；`g.wave` 連續 1..8；`g.waveMax`＝第一座 5、第二座 8。`createGame({at})`：6..8、`'boss2'`、`'finale2'` 直接進第二座（`tomb=2`，預設自動擁有 toll）；`'boss'`／`'finale'` 仍是第一座
- 第一座屍潮清光後 `phase='door'`，一扇門 `room:'flood'`，不送 `win`；第二座屍潮清光才 `win`
- 第 6 間固定 `flood`；第 7、8 間兩扇門從 `shelves, hold, crypt, pit, flood` 選（沒去過的優先，第 7 間必有一扇 `shelves`）；頭目房 `room:'boss2'`
- 名有兩格：`cd.name`（R，第一個名）與 `cd.name2`（F，第二個名），都是 `{t,dur,id,again}`。`names` 依取得順序填入。cmd 多 `name2`；外殼按 F 同時送 `use` 與 `name2`，規則層在附近（掉落 2 公尺、門 2 公尺內）有東西可拿時只當 `use`
- `g.player.sealed = null | {skill,t,dur}`：被除名的招，不能放（放了送 `noCd`）

### 新房
- `flood` 漲水：`g.water={level:0..1, deep:boolean, next /*離下次漲或退幾秒*/, rising:boolean}`（其他房 null）。退 7 秒 → 預告 1.5 秒（level 開始升）→ 深 5 秒 → 退。`g.arena.mounds=[{x,z,r:1.8}]` 四座書堆，站上去不算在水裡。水深時：主角在水裡移動 0.75 倍；**雷打中水裡的敵人就導到 7 公尺內所有水裡的敵人（各 18），主角也在水裡就一起被電 12**（0.6 秒內最多一次，送 `shock`）
- `shelves` 書牆：props `kind:'shelf'`（圓形碰撞 r 1.1，`a`＝朝向、`burn`＝燃燒秒、`fallA`、`dead`）八座。立著時擋雷（選不到書架後面的目標）、擋魂彈。被火（rain/wall/wave/fireball）燒 0.6 秒，或被斬行穿過，就倒下：斬行往斬的方向倒、火往最近的敵人倒，倒下長 4 寬 2.2 範圍傷害 80 並暈 1.5 秒（自己也會被砸，12 傷害；斬行、翻滾中無敵照舊），送 `shelfFall`

### 新敵人（KINDS）
- `inkling` 墨童：血 22、快、直立小人形，撲咬像爬屍。死掉留 `g.inks={id,x,z,r:1.1,t,dur:8}`；別的墨童踩到就分裂（吃掉那灘墨，多一隻 `child:true` scale 0.8 的，child 不留墨也不分裂）。火碰到墨就燒掉；主角踩到走路 0.7 倍
- `binder` 裝訂僧：血 80、站遠。每 5 秒把 7 公尺內兩個敵人用線綁起來 `g.links={id,a,b /*敵人 id*/,x1,z1,x2,z2,t,dur:12}`：綁著時受到的傷害兩人各吃 35%。斬行切過線就斷，兩人暈 1.5 秒（`linkCut`）；裝訂僧死了線也斷。自己的攻擊 `hookline`：直線預警 0.8 秒，長 9 寬 1，打中 12 傷害並把主角拉近 3 公尺
- 第二座墓的波次：墨童取代大部分爬屍，混啃骨鬼、盾屍、咒祭，每波 1～2 名裝訂僧

### 抄經王 `scribe`（r 1.4，scale 2.6，四隻手各一支筆，血量自己調到 70～100 秒）
頭目判斷一律用 `isBoss(e)`（`bellking`｜`scribe`），不要再寫死 `'bellking'`。
| move | 名稱 | 規則 |
|---|---|---|
| `quill` | 四筆 | 三道直線扇形預警（長 8 寬 1.4），0.8 秒後刺出，22 傷害 |
| `inscribe` | 落款 | 4 秒內在主角走過的路上每 1.1 公尺寫一字，每字 1.2 秒後炸（`g.warns` 圓 r1.1，`glyph:true`），18 傷害。他同時照常走動 |
| `copy` | 抄錄 | 舉筆 1.8 秒（`e.copying` 0..1、`e.copyOf`＝正在抄的招）。斬行打中就打斷：`copyBreak`，暈 3.2 秒。沒打斷：`copied`{skill}，`e.copied`＝那招並立刻使用，之後也會再用，直到下次抄別的。抄的是主角最近 10 秒放最多次的招 |
| `mine` | 你的招 | 用抄來的：`bolt` 三道折線預警後落雷；`dash` 連衝兩次（線 12×2.4）；`rain` 三圈敵方火雨（`g.rains` 加 `hostile:true`，3.5 秒，每跳 6）；`raise` 叫 6 隻墨童；`name`／`name2` 三圈敵方音波 |
| `scrolls` | 捲軸牆 | `g.scrolls={id,x,dir,v,gapZ,gapW:3.6,t,dur}`，左右各一道往中間夾、各留一個缺口，20 傷害，翻滾或斬行穿得過 |
| `tide` | 墨潮 | `g.tide={t,dur,on,pages:[{x,z,r:1.8}]}`：1.8 秒預告（on:false）→ 3.5 秒 `on:true`，不在紙頁上每 0.5 秒 7 傷害。紙頁四張，一張離主角 5 公尺內 |
| `erase` | 除名 | 第二段起。封住主角最近最常用的招 8 秒；打他滿 6% 血就解開（`e.seal` 1→0）|
第一輪固定 `quill, copy, inscribe, scrolls`；血 2/3、1/3 換段加速。

### 奪來的名 `edict` 落款（冷卻 16 秒）
放下後 5 秒內走過的路每 0.9 公尺留一字 `g.glyphs={id,x,z,t,n,boomT}`（最多 28 字）；再按一次或時間到，從第一個字開始依序炸（間隔 0.04 秒，r1.9，45 傷害，同一敵人最多吃 4 字）。破盾。`cd.*.again`＝還能寫幾秒。

## 新裝備 8 件（skill 欄決定掉落；還沒有那個名就不掉）
| id | 名稱／部位 | skill | 改什麼 |
|---|---|---|---|
| `tongue` | 鐘舌／墜子 | toll | 喪鐘留在原地 6 秒，任何招打到它就再響一圈（最多 3 次） |
| `pall` | 蒙喪布／面紗 | toll | 敲鐘後罩著鐘罩 4 秒，擋下一次傷害並震開 4 公尺內敵人 |
| `loop` | 圈赦筆／指套 | edict | 字路首尾靠近 2 公尺就算封口：圈裡全部一起炸，傷害加倍 |
| `margin` | 眉批／書籤 | edict | 字被敵人踩到就自己炸，不用等 |
| `nail` | 穿喉釘／釘囊 | bolt | 鏈雷第一個目標被釘住 1.5 秒；釘著的人是下一發必經的跳點，打中時釘子炸開（r2.6，44 傷害）；這批裝備第二座墓起才掉 |
| `moon` | 缺月刃／佩刀 | dash | 斬行終點往前甩出一道寬 3.5 的刀氣，飛 8 公尺（`g.moons`{x,z,a,w,t,dur}） |
| `coal` | 火種袋／腰袋 | rain | 燒死的敵人掉火種，踩到就在腳下起一小團火雨（`g.coals`{x,z,t,dur}） |
| `bind` | 同命線／手繩 | raise | 每個亡僕綁住最近的敵人，亡僕受的傷他也受三倍，頭目身上最多一條（`g.binds`{x1,z1,x2,z2}） |

共鳴 8 種：`boots+moon` 燒月（刀氣沿路留火）｜`echo+moon` 雙月（影子也甩刀氣）｜`frost+nail` 冰釘（釘住的同時凍住）｜`coal+orb` 燐火（火種自己飄向最近的敵人）｜`bind+mask` 同葬（亡僕爆炸時綁著的敵人原地也炸）｜`rod+tongue` 雷鐘（留著的鐘是雷的跳點，響時放一圈雷）｜`decoy+margin` 假款（假人腳下寫一圈字）｜`boots+loop` 火牢（封口的圈燒 4 秒）

## 事件新增
`water`{rising} `shock`{pts,self} `shelfFall`{id,a,len,fire} `split`{id} `inkBurn` `link`{id} `linkCut`{id} `copied`{skill} `copyBreak` `mine`{skill} `scrolls` `tide`{on} `erase`{skill} `unseal`{skill} `glyph`{n,hostile} `glyphBoom`{r,hostile,n} `edictEnd`{n} `loopBoom`{pts} `bellAgain`{id} `pallBreak`{r} `nail`{id} `moon`{a} `coal` `bindHurt`{id} `tomb`{n:2}（踏進第二座墓，跟 `room` 同一步）
`cast`{skill:'name', id:'toll'|'edict'}（`name2` 也送 skill:'name2'）、`take`／`taken` 的 id 可能是 `edict`。

## 畫面
`g.tomb===2` 時整座場景換主題：淹到腳踝的黑水、倒塌書架、漂浮紙頁、青綠磷光；不是只換色調。`stage` 看 `room` 事件或 `g.arena` 變了就換。`aim` 的 skill 多 `'name2'`；id 為 `edict` 時不用落點圈。
