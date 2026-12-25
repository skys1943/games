# 模組介面（改這裡要先問老闆）

ES modules，esbuild 打包。`src/sim/**` 不可碰 DOM／three／Date／Math.random，Node 可直接跑。
座標：公尺，地面 x（右）、z（往鏡頭），y 向上。角度 `a`：朝向 (sin a, cos a)，模型正面是 +z，直接當 rotation.y。鏡頭固定斜俯視，從 +z 方向往 −z 看，不旋轉，所以螢幕上＝−z、右＝+x。

## sim/index.js
```js
export const STEP = 1/60;
export function createGame({seed=1, gear=[], bossOnly=false, wave=0}={}) // → g
export function step(g, cmd)          // 固定推進 1/60 秒；g.freeze>0 時只倒數停頓
export function chooseGear(g, index)  // g.phase==='choose' 時呼叫
export function drain(g)              // 取走並清空 g.events
export { GEAR, KINDS, RELICS } from './data.js' // 名稱、說明（繁中）
```
cmd：`{mx,mz, ax,az, swing, yank, hurl}`。mx,mz 移動向量（長度 ≤1）；ax,az 瞄準單位向量；swing 按住＝true；yank、hurl 只在按下那步 true（sim 內要有 0.15 秒輸入緩衝）。

## g 狀態（畫面只讀）
```js
g.t, g.freeze, g.phase // 'play' | 'choose' | 'dead' | 'win' | 'victoryLap'
g.wave, g.waveMax, g.kills, g.bestHit, g.combo
g.offer // choose 時的三個 gear id
g.arena = {hw, hh, props:[{kind,x,z,r,a}]}  // kind: 'pillar'|'gallows'|'stump'|'cage'；半寬半高約 17×12
g.player = {x,z,a,vx,vz,hp,hpMax, act, actT, actDur, side, inv, yankCd, yankCdMax, yankReady /*滿扯可用*/, gear:[id], cap, weight, dir /*扯／掃的方向角*/}
  // act: 'idle'|'run'|'sweep'|'slam'|'yank'|'hurl'|'stagger'|'hurt'|'dead'；side: 1|-1
g.chain = {nodes:[{x,y,z}], taut /*0..1*/, speed /*尾端速度 m/s*/} // nodes[0]＝手，最後＝尾端
g.corpses = [{id,kind,relic,name,x,y,z,a,roll,hp,hpMax,weight,vx,vz,speed,shield,fresh}] // 鏈上，順序＝由手到尾
g.loose   = [{id,kind,relic,name,x,y,z,a,t,dur}]   // 地上可換的
g.thrown  = [{id,kind,relic,x,y,z,a,roll}]
g.enemies = [{id,kind,relic,name,x,z,y,a,vx,vz,hp,hpMax,act,actT,actDur,move,stun,down,burn,poison,big,flash}]
  // act: 'spawn'|'walk'|'windup'|'attack'|'recover'|'hurt'|'down'|'stuck'|'rise'；move＝招式名
g.shots = [{id,kind /*'arrow'|'pot'|'axe'*/,x,y,z,a}]
g.zones = [{id,kind /*'poison'|'fire'*/,x,z,r,t,dur}]
g.warns = [{id,shape /*'circle'|'line'|'cone'*/,x,z,a,r,arc,len,w,t,dur}]
g.preview = null | {points:[{x,z}], w} // 滿扯路線
```
陣列物件用 id 辨識。敵人死亡時立刻離開 g.enemies，會出現在 corpses（被鉤上）、loose，或只有 `die` 事件（碎掉）。

## 事件（g.events，每個都有 type,x,z）
- `sweep`{side,a,reach,weight} `slam`{a,len,w,weight} `yank`{full,a,weight} `hurl`{kind,relic}
- `hit`{id,kind,dmg,crit,source:'sweep|slam|yank|burst|fire|poison|crush',n} `multi`{n,dmg,source}（同一招一次打到 ≥3 人）
- `block`{id} `shieldBreak`{id} `die`{id,kind,relic,a,power} `hook`{id,kind,relic,name} `swap`{id,kind} `crumble`{id,kind}
- `burst`{kind,relic,r} `cut`{index,n} `rise`{id,kind} `hurt`{dmg,hp} `saved`{}（盾屍擋下） `shoot`{kind} `warn`{kind,move}
- `wave`{n,max} `clear`{n} `offer`{} `gear`{id} `elite`{name,relic} `boss`{name} `bossPhase`{n} `bossFall`{} `dead`{by} `win`{}

## view/index.js（美術）
```js
export function createView(canvas, {quality:'high'|'mid'|'low'}) // → view
view.resize(w,h,dpr); view.setQuality(q)
view.render(g, events, dt, {alpha, menu:boolean, shake:0..1, flash:boolean, numbers:boolean}) // events＝這一幀新發生的
view.project(x,y,z) // → {x,y,visible} CSS 像素，給 UI 用
view.pick(px,py)    // → {x,z} 地面座標，給滑鼠瞄準用
view.stats()        // → {calls,tris}
```
## audio/index.js
```js
export function createAudio() // → {unlock(), setVolumes({master,music,sfx}), event(e, g), update(g, dt), scene('title'|'battle'|'boss'|'win'|'dead'), mute(bool)}
```
## input.js、ui/index.js、main.js（外殼）
```js
createInput(canvas, root) // → {read(g, view) → cmd, mode:'mouse'|'touch'|'pad', on(name,fn)}
createUI(root, api)       // HUD、標題、三選一、暫停、設定、死亡、勝利
```
`window.__dw = {g, view, audio, step(n), start(opts)}` 供測試用。

### 補充（第六班整合時加）
- audio 另有 `pause(bool)`（音樂變悶、拖行聲停）、`status()`（除錯），並接受 `{type:'click'}`、`{type:'hover'}` 事件
- sim 的 `burst.kind` 另有 `pot`（火罐）、`guillotine`（斷頭閘）；一般敵人從地裡爬出也會發 `rise`
