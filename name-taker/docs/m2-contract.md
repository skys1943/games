# 里程碑 2 的介面增補（沿用 `contract.md`，這裡只列新增）

## sim
- `createGame({..., last=[id], at})`：`at` 數字＝第幾間（1..5），另加 `room:'pit'` 指定房型（測試用）
- `g.wave`＝第幾間、`g.waveMax`＝5；`g.room = {id, elite:boolean, t, goal /*hold：剩餘秒；crypt：剩餘棺數；其餘 null*/}`
- `g.phase` 新增 `'door'`（等你選門）、`'enter'`（換房，phaseDur 0.9，前半暗下、後半亮起；`g.room` 在一半時切換並送 `room` 事件）
- `g.doors = [{id,x,z,room /*房型 id*/,reward,elite,near}]`：固定在北牆 x=±5、z=-10.2；走進 1.4 公尺內 0.35 秒或按 use 進門。最後一道門只有一扇，`room:'boss'`
- `g.arena` 隨房間換：`pillars` 各房不同；新增 `pits:[{x0,z0,x1,z1}]`（矩形，已扣掉橋）、`props:[{id,kind:'bell'|'coffin'|'lamp',x,z,r,hp,hpMax,t,cd,dead}]`
- 匯出 `ROOMS`、`REWARDS`（id→{name,desc}）
- 新的場上物件（都有 id,x,z,t,dur）：`g.orbs`{r,on /*黏著的亡僕 id 或 null*/}、`g.waves`{a,w,len}（火浪前緣目前位置，a 為方向）、`g.echoes`{x0,z0,x1,z1,a}（t≥dur 時斬出）、`g.frosts`{r}、`g.decoys`{a}
- 亡僕 `giant:boolean, scale`；敵人 `frozen`＝剩餘秒；`g.player.charge`＝0..1（吞雷管蓄力）；`cd.raise.again`＝牽魂索可再按的剩餘秒

## 事件新增
`room`{room} `doors` `enter`{room,reward} `bellHit`{id} `coffinHit`{id} `coffinBreak`{id} `lampHit`{hp} `lampOut` `fall`{id,kind}（掉進裂谷）`freeze`{id} `shatter`{id} `orb`{id} `beam`{x0,z0,x1,z1,w} `echoDash`{x0,z0,x1,z1} `hook`{n} `wave2`{id,a} `implode`{r} `giantSlam`{r} `leash`{n,tx,tz} `decoy`{id} `decoyEnd`{id} `heal`{n}

## 分檔（同時改檔不可重疊）
- 規則甲：`sim/rooms.js`、`sim/index.js`、`sim/foes.js`、`sim/boss.js`、`sim/data.js` 的房間段
- 規則乙：`sim/player.js`、`sim/gear.js`、`sim/data.js` 的 RELICS／COMBOS
- 美術：`view/**`；外殼：`main.js`、`ui/**`、`save.js`、`input.js`；聲音：`audio/**`

## view 新增
- `render(..., {aim})`：`aim = null | {skill:'bolt'|'dash'|'rain'|'raise'|'name', x, z, cancel:boolean}`，觸控拖曳時由外殼給落點；畫面在地上畫落點圈（rain r3、raise r1.6、name r6.5）或方向線（bolt、dash 6.5 公尺），cancel 時變暗紅
- `project` 可用來放門上的牌子
