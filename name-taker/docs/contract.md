# 模組介面（要改先問老闆）

ES modules，esbuild 打包成單一 `index.html`（file:// 可開，不可 fetch）。貼圖 `import url from '…webp'`（dataurl）、模型 `import bytes from '…glb'`（Uint8Array）。共用貼圖從 `../../../studio/cc0-textures/` import。
`src/sim/**` 不可碰 DOM／three／Date／Math.random。單位公尺，地面 x（右）、z（往鏡頭），y 向上。角度 `a`：朝向 (sin a, cos a)，模型正面 +z，直接當 rotation.y。鏡頭固定斜俯視，從 +z 往 −z 看，螢幕上＝−z、右＝+x。

## sim/index.js
```js
export const STEP = 1/60;
export function createGame({seed=1, names=[] /*已奪的名，['toll']*/, relics=[], at /*測試用：'boss'|'finale'|波數*/}={})
export function step(g, cmd)   // 固定 1/60 秒；g.freeze>0 只倒數停頓
export function drain(g)       // 取走並清空 g.events
export { RELICS, COMBOS, SKILLS, KINDS, MOVES } from './data.js' // 物件 id→{name,desc,...}（繁中）；MOVES＝頭目招式名
```
cmd：`{mx,mz /*長度≤1*/, tx,tz /*瞄準的地面座標*/, bolt,dash,rain,raise,name,roll,use}`；bolt 按住＝true，其餘只在按下那步 true（sim 內 0.18 秒輸入緩衝）。

## g（畫面只讀）。會動的東西都有 x,z 與上一步的 px,pz（畫面用 alpha 內插）
```js
g.t, g.freeze, g.phase // 'wave'|'relic'|'bossIntro'|'boss'|'take'（頭目跪下等你撕名）|'taking'（撕名演出，phaseT/phaseDur）|'finale'|'win'|'dead'
g.phaseT, g.phaseDur, g.wave /*1..3*/, g.waveMax, g.kills, g.combo, g.comboT
g.arena = {hw:15, hh:11, pillars:[{x,z,r}], braziers:[{x,z}]}
g.player = {x,z,px,pz,a,hp,hpMax,act,actT,actDur,inv, tx,tz,
  relics:[id], combos:[id], cd:{bolt:{n,max,t,dur}, dash:{t,dur,again /*回斬剩餘秒*/}, rain:{t,dur}, raise:{t,dur}, name:{t,dur,id /*null|'toll'*/}, roll:{n,max,t,dur}}}
  // act: 'idle'|'run'|'bolt'|'dash'|'rain'|'raise'|'name'|'roll'|'hurt'|'take'|'dead'；t＝剩餘秒，0＝可用
  // bolt 時仍可移動（vx,vz 有值就下半身跑）
g.enemies = [{id,kind,x,z,px,pz,y,a,hp,hpMax,act,actT,actDur,move,stun,burn,flash,shieldUp,elite,name,scale}]
  // act: 'spawn'|'walk'|'idle'|'windup'|'attack'|'recover'|'hurt'|'stun'|'kneel'
  // 頭目也在 g.enemies（kind 'bellking'），另有 g.boss 指向它：move: 'slam'|'sweep'|'rings'|'bells'|'dome'|'knock'，phase 1..3，dome 0..1
g.thralls = [{id,x,z,px,pz,a,act /*'spawn'|'walk'|'attack'|'idle'*/,actT,actDur,t,dur}]
g.corpses = [{id,kind,x,z,a,t,dur,power,dx,dz}] // 倒地屍體，畫面放倒地動作；過 dur 沉下去
g.rains  = [{id,x,z,r,t,dur,follow,small}]
g.walls  = [{id,x1,z1,x2,z2,t,dur,charged /*雷火牆放電剩餘秒*/}]
g.rings  = [{id,x,z,r,rMax,w,hostile}]      // 擴散音波（頭目 hostile:true，玩家喪鐘 false）
g.bells  = [{id,x,z,t,dur,hostile,big}]      // 正在落下／立著的鐘
g.shots  = [{id,x,z,px,pz,y,vx,vz}]          // 魂彈
g.warns  = [{id,shape /*'circle'|'cone'|'line'*/,x,z,a,r,arc /*全角*/,len,w,t,dur}]
g.drops  = [{id,relic,x,z,t,near /*0..1 站著多久*/}]
g.web    = [{x1,z1,x2,z2}] // 雷網
```
t 沒註明都是「已經過秒數」。敵人死亡立刻離開 g.enemies 進 g.corpses。

## 事件（每個都有 type,x,z）
- `cast`{skill} `noCd`{skill} `bolt`{pts:[{x,z,y}],source:'player|rod|rain|web|wall'}（一道折線）`dashStart` `dashEnd`{x0,z0,back} `rainStart`{id} `fireball`{r}（拖天火）`inferno`{pts}（焚圈多邊形）`raise`{n} `thrallDie` `blast`{r}（面具爆炸）
- `tollDrop`{hostile} `toll`{n:1..3,hostile}
- `hit`{id,kind,dmg,source,crit} `multi`{n,source}（一招≥4 人）`block`{id} `shieldBreak`{id} `die`{id,kind,elite,dx,dz,power,source} `spawn`{id,kind}
- `hurt`{dmg,hp} `roll` `shoot` `warn`{move} `land`{move,r}（敵人招式落地）
- `wave`{n,max} `clear`{n} `drop`{relic} `relic`{id} `combo`{id} `boss` `bossMove`{move} `bossPhase`{n} `domeBreak` `domeBurst` `bossKneel` `take`{id}（開始撕）`taken`{id}（到手）`finale` `win` `dead`{by}

## view/index.js（美術乙）
```js
createView(canvas,{quality:'high'|'mid'|'low'}) → {ready:Promise, resize(w,h,dpr), setQuality(q), render(g, events, dt, {alpha, menu:boolean, shake:0..1, flash:boolean, numbers:boolean}), project(x,y,z)→{x,y,visible}, pick(px,py)→{x,z}, stats()→{calls,tris}}
```
menu:true＝標題鏡頭（主角特寫站在場景裡，人在畫面右半，左半留給字）。
## view/actors.js（美術甲）：所有人物
```js
createActors(scene,{quality}) → {ready:Promise, update(g, dt, alpha, {menu}), event(e, g), setQuality(q), hero:Object3D, bossHead:Object3D, dispose()}
```
材質都用 MeshStandardMaterial，吃場景的燈與陰影；actors 不自己加燈。
## audio/index.js
```js
createAudio() → {unlock(), setVolumes({master,music,sfx}), event(e,g), update(g,dt), scene('title'|'battle'|'boss'|'win'|'dead'), pause(bool), mute(bool)}
```
另接受 `{type:'click'}`、`{type:'hover'}`。
## input.js、ui/index.js、save.js、main.js（外殼）
createInput(canvas,root) → {read(g,view)→cmd, mode, on}；createUI(root,api)。`window.__nt = {g, view, audio, state, step(n,cmd), start(opts)}` 供測試。
