import * as T from 'three';
import * as G from './gfx.js';
import {DATA,BASE} from './data.js';
import {paint,logo,snd,svg,digits} from './ui.js';
const {sm,rnd}=G,$=s=>document.querySelector(s),V=(x,y,z)=>new T.Vector3(x,y,z);
const RM=matchMedia('(prefers-reduced-motion: reduce)').matches;
const r=new T.WebGLRenderer({canvas:$('#c'),antialias:false,powerPreference:'high-performance'});r.autoClear=true;r.outputColorSpace=T.LinearSRGBColorSpace;r.setClearColor(0,1);
const scene=new T.Scene(),cam=new T.PerspectiveCamera(40,1,.5,300),post=new G.Post(r),M=G.mats(),U=M.U;
const add=(g,m,p=[0,0,0],s=1,ry=0,par=scene)=>{const o=new T.Mesh(g,m);o.position.set(...p);typeof s==='number'?o.scale.setScalar(s):o.scale.set(...s);o.rotation.y=ry;o.frustumCulled=false;par.add(o);return o};
// ── 兵種 ──
const COL={spear:{e:[.62,.035,.03],g:[.015,.19,.22]},horse:{e:[.62,.24,.02],g:[.30,.40,.50]},bow:{e:[.24,.07,.32],g:[.20,.25,.07]}};
const GEO={spear:G.spearGeo(),horse:G.horseGeo(),bow:G.bowGeo()},LOW={spear:G.spearGeo(.5),horse:G.horseGeo(.42),bow:G.bowGeo(.5)},SHD={spear:G.spearGeo(.3),horse:G.horseGeo(.3),bow:G.bowGeo(.3)};
const TRI=g=>g.attributes.position.count/3;
// 三段細緻度：近的用完整模型，中距離用低模，遠的用一張面片；影子一律用低模
class Army{constructor(t,hi,lo,ns=hi+lo){this.t=t;this.c=[GEO,LOW,SHD].map(g=>TRI(g[t]));const o={inst:1,horse:t==='horse',...COL[t]},m=M.mk(o),sh=M.mk({...o,shadow:1});this.hi=this.set(GEO[t],hi,m);this.lo=this.set(LOW[t],lo,m);this.sh=this.set(SHD[t],ns,sh,2)}
  set(s,n,m,ro=0){const g=new T.InstancedBufferGeometry(),q={g,k:0,n};for(const k in s.attributes)g.setAttribute(k,s.attributes[k]);for(const k of['iP','iA','iB']){q[k]=new T.InstancedBufferAttribute(new Float32Array(n*4),4);q[k].setUsage(T.DynamicDrawUsage);g.setAttribute(k,q[k])}q.m=new T.Mesh(g,m);q.m.frustumCulled=false;q.m.renderOrder=ro;scene.add(q.m);return q}
  w(q,x,y,z,ry,team,fall,walk,glow,aim,seed,ph,sc){if(q.k>=q.n)return;const k=q.k++;q.iP.setXYZW(k,x,y,z,ry);q.iA.setXYZW(k,team,fall,walk,glow);q.iB.setXYZW(k,aim,seed,ph,sc)}
  put(x,y,z,ry,team,fall,walk,glow,aim,seed,ph,sc,far=false){const dx=x-cam.position.x,dy=1.5-cam.position.y,dz=z-cam.position.z,px=pxK*sc/Math.sqrt(dx*dx+dy*dy+dz*dz);if(dz>-1)return;
    const hi=px>Q.hi*(far?1.05:1)&&used<budget*capHi&&this.hi.k<this.hi.n;if(far===2||far&&!hi&&(px<Q.imp||this.lo.k>=Q.lo||used>budget*.96)){const w=this.t==='horse'?3.6:2.4;IMP.add(x,y-.12*sc,z,3.8*sc,5.45*sc,'spear horse bow'.split(' ').indexOf(this.t)+(team>.5?3:0),glow,seed);if(y>-1)BLOB.add(x,.03,z+.5,w*.7,2.2,0,.55*Math.min(1,1+y),0);return}
    const a=[x,y,z,ry,team,fall,walk,glow,aim,seed,ph,sc];this.w(hi?this.hi:this.lo,...a);used+=hi?this.c[0]:this.c[1];if(y>-1.2&&this.sh.k<this.sh.n){this.w(this.sh,...a);used+=this.c[2]}}
  reset(){this.hi.k=this.lo.k=this.sh.k=0}
  flush(){for(const q of[this.hi,this.lo,this.sh]){q.g.instanceCount=q.k;q.m.visible=q.k>0;for(const k of['iP','iA','iB'])q[k].needsUpdate=true}}}
// 三角形預算：先敵、再我、最後復活的人；快滿了就先收掉完整模型，再改用面片。場景本身約 4 萬
let pxK=800,used=0,budget=1,capHi=1;
// 畫質檔位：連續掉幀就往下一檔
const LV=[{s:1,keep:1,hi:92,imp:46,lo:150,aa:4,dof:1},{s:.8,keep:.7,hi:125,imp:60,lo:100,aa:4,dof:1},{s:.66,keep:.45,hi:170,imp:72,lo:60,aa:2,dof:0},{s:.5,keep:.3,hi:240,imp:84,lo:40,aa:0,dof:0}];let lv=0,Q=LV[0];
const A={spear:new Army('spear',46,170),horse:new Army('horse',8,170,84),bow:new Army('bow',40,170)};
const atlas=bakeAtlas(),IMP=new G.Quads(900,M.imp(atlas),1),BLOB=new G.Quads(900,M.blob,2),BEAM=new G.Quads(500,M.beam,19);scene.add(IMP.m,BLOB.m,BEAM.m);
function bakeAtlas(){const w=192,h=288,rt=new T.WebGLRenderTarget(w*6,h,{samples:4});const c=new T.OrthographicCamera(-1.9,1.9,5.35,-.1,.1,60),s=new T.Scene();c.position.set(0,6,20);c.lookAt(0,0,0);const sv=[U.uMoon.value.clone(),U.uFill.value];U.uMoon.value.set(8,30,-40);U.uFill.value=1.9;r.setRenderTarget(rt);r.setClearColor(0,0);r.clear();r.autoClear=false;
  ['spear','horse','bow'].forEach((t,i)=>{for(const k of[0,1]){const m=M.mk({...COL[t],horse:t==='horse',team:k});m.uniforms.uThumb.value=1;const o=new T.Mesh(LOW[t],m);o.frustumCulled=false;o.rotation.y=k?Math.PI:0;s.add(o);rt.viewport.set((i+k*3)*w,0,w,h);rt.scissor.set((i+k*3)*w,0,w,h);rt.scissorTest=true;r.setRenderTarget(rt);r.render(s,c);s.remove(o)}});
  r.autoClear=true;r.setRenderTarget(null);r.setClearColor(0,1);U.uMoon.value.copy(sv[0]);U.uFill.value=sv[1];return rt.texture}
// ── 共用遠景 ──
const sky=add(new T.PlaneGeometry(900,300),M.sky,[0,60,-190]);sky.renderOrder=-5;
const gr=add(new T.PlaneGeometry(400,260),M.ground,[0,0,-80]);gr.rotation.x=-Math.PI/2;
const wall=M.mk({team:0,e:[.7,.04,.03]});const castle=add(G.castleGeo(),M.mk({fogK:.8,e:[.7,.04,.03]}),[0,2,-78],1.25);
const kingM=M.mk({team:0,fogK:.46});const king=add(G.kingGeo(),kingM,[0,0,-104],20);
const ridge=(z,h,s)=>{const R=rnd(s),t=[];let y=h;for(let x=-90;x<90;x+=3){const n=h*(.4+R()*.9);t.push(x,-2,z,x+3,-2,z,x,y,z,x,y,z,x+3,-2,z,x+3,n,z);y=n}const b=new G.Build();b.tris(t,8);return add(b.geo(),wall)};ridge(-66,2.6,3);ridge(-52,1.5,9);
const bg=new T.Group(),tg=new T.Group();scene.add(bg,tg);
const wood=M.mk({team:0}),dead=M.mk({team:1});
const trees=[1,2,3].map(s=>G.treeGeo(s*7));
[[-13,-22,1.1,0],[14,-26,1.25,1],[-19,-38,1.3,2],[21,-42,1.4,0],[-10.5,-3,.8,1],[10.8,-1,.85,2]].forEach(([x,z,s,k])=>add(trees[k],wood,[x,0,z],s,x,bg));
add(G.debrisGeo(5,R=>[(R()-.5)*30,-22+R()*40]),wood,[0,0,0],1,0,bg);const grave=G.graveGeo();
{const b=new G.Build(),R=rnd(31),gp=grave.attributes;for(let i=0;i<30;i++){const x=(R()-.5)*24,z=-14+R()*21;if(Math.abs(z+9)<3&&Math.abs(Math.abs(x)-2.85)>.7||z>0&&Math.abs(x)<6)continue;const h=.55+R()*.5,a=(R()-.5)*.5;if(R()<.55){b.box([x,h*.6,z],[.11,h*1.5,.11],3,0,[0,0,0],[a*.4,a,a]);b.box([x,h*.95,z],[.6,.1,.1],3,0,[0,0,0],[a*.4,a,a])}else b.box([x,h*.4,z],[.62,h,.17],8,0,[0,0,0],[a*.4,a,a*.5]);b.ball([x,.0,z+.55],[.5,.14,.75],8,0,[0,0,0],6)}add(b.geo(),wood,[0,0,0],1,0,bg)}
const crack=add(new T.PlaneGeometry(60,50),M.crack,[0,.05,-2]);crack.rotation.x=-Math.PI/2;crack.renderOrder=3;
[[-9.5,2,.9],[9.4,4,1],[-6.8,-4,.7],[7,-5.5,.7],[3.9,-17,.8],[-3.6,-18,.8]].forEach(([x,z,s],i)=>{const g=add(grave,wood,[x,0,z],s,(i%3-1)*.3,bg);g.rotation.z=(i%2-.5)*.25});
// 標題
const rock=new T.SphereGeometry(1,48,30);{const p=rock.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i);const k=1+.16*Math.sin(x*5+z*3)+.1*Math.sin(y*9+x*7)+.045*Math.sin(x*23+y*17)+.03*Math.sin(z*31-y*37+x*9);p.setXYZ(i,x*k*2.6,Math.min(.62,y*k)*1.25,z*k*1.9)}rock.computeVertexNormals()}
add(new G.Build().add(rock,8).geo(),wood,[0,0,0],1,0,tg);const necroG=G.necroGeo();const necro=add(necroG,dead,[0,.74,.1],1,0,tg);
add(trees[0],wood,[-4.6,0,-3],1,.4,tg);add(trees[2],wood,[5.2,0,-6],1.1,2,tg);add(G.debrisGeo(9,R=>{const x=(R()-.5)*16;return[x,Math.abs(x)<2.2?-14+R()*9:-12+R()*14.6]}),wood,[0,0,0],1,0,tg);[[-2.5,2.2,.8],[2.7,1.6,.9]].forEach(([x,z,s])=>add(grave,wood,[x,0,z],s,x*.2,tg));
const bn=add(necroG,dead,[2.3,0,6.0],1.3,Math.PI,bg);
// 霧
const fogs=[];const fg=(z,h,w,c,a,s,sp,par)=>{const f=add(new T.PlaneGeometry(w,h),M.fog(c,a,s,sp),[0,h*.42,z],1,0,par);f.renderOrder=10+z*.01;fogs.push(f)};
fg(-58,15,200,[.20,.04,.03],.75,.07,.02,scene);fg(-27,6,130,[.30,.135,.125],.62,.09,.03,scene);fg(-20.5,3.8,90,[.26,.115,.11],.5,.13,-.03,bg);fg(-4,2.2,50,[.04,.028,.045],.35,.35,.05,bg);fg(3.5,2,40,[.035,.10,.11],.4,.4,-.05,bg);
fg(-9,4,40,[.07,.022,.028],.55,.3,.04,tg);fg(-2.4,2.2,20,[.03,.12,.12],.5,.5,-.06,tg);fg(1.9,1.5,14,[.02,.05,.06],.6,.6,.05,tg);
const P=new G.Pts(3000),DU=new G.Pts(500,false);scene.add(P.m,DU.m);
// ── 陣形（固定種子）──
const R0=rnd(42),J=k=>(R0()-.5)*k;
const block=(t,cx,cz,cols,rows,dx,dz)=>{const o=[];for(let j=0;j<rows;j++)for(let i=0;i<cols;i++)o.push({t,x:cx+(i-(cols-1)/2)*dx+J(dx*.28)+(j%2)*dx*.3,z:cz+j*dz+J(dz*.25),s:R0(),sc:.96+R0()*.12});return o};
const GX=[-6.2,0,6.2],GT=['spear','horse','bow'];
// 場上人數就是介面上的數字：34、22、28 對 46。陣形各有輪廓：槍密集成林、騎高大疏開、弓散開錯落
const take=(l,n)=>l.slice(0,n),big=l=>{for(const u of l)u.sc*=1.24;return l};
const foes=[block('spear',GX[0]-.1,-11.7,7,5,.60,.80).slice(-34),big(block('horse',GX[1]-.3,-17.2,5,5,1.28,2.05).slice(-22)),block('bow',GX[2]+.1,-14.6,5,6,1.02,1.25).slice(-28)];
const allies=[...take(block('spear',-3.7,2.3,8,5,.66,.95),37),...big(block('horse',4.5,1.2,2,2,2.0,3.3)),...[[.0,-.6],[1.35,.5],[2.75,-.7],[.55,2.5],[2.35,2.3]].map(([x,z])=>({t:'bow',x,z,s:R0(),sc:1.08}))];
allies.forEach(a=>{a.c=false});allies.slice().sort((a,b)=>a.z-b.z).forEach((a,i)=>{a.k=i;if(i<18){a.c=true;a.i=i}});allies.sort((a,b)=>b.z-a.z);
// 國王本隊只當背景：稀疏的暗剪影
const royal=[];for(let i=0;i<42;i++)royal.push({t:GT[Math.floor((i%14)/14*2.99)],x:((i%14)-6.5)*2.9+J(1.2)+((i/14|0)%2)*1.4,z:-33-(i/14|0)*5+J(1),s:R0(),sc:1.3});
// 軍旗
const flags=[];GT.forEach((t,i)=>{const g=G.bannerGeo(t);const mk=(team,x,z,s,ry)=>{const o=add(g,M.mk({...COL[t],team}),[x,0,z],s,ry,bg);flags.push({o,i,team,ry});return o};mk(0,GX[i]+[-2.5,-3.2,2.6][i],[-8.4,-8.6,-9.4][i],.78,0);mk(1,[-6.0,5.9,-.7][i],[.2,.2,-1.4][i],.66,0)});
// 可以爬起來的墓：依離震央的距離排好，要幾個就起幾個
let extra=[];function graves(gx,n,k){const cx=k===2?0:gx*[.5,.45][k],[z0,z1,w0,sl]=[[-10,.5,6.6,0],[-10,8.5,7.5,0],[-19,13.5,15,.62]][k];
  for(let sp=1.5;;sp*=.97){const R=rnd(77),o=[];let j=0;for(let z=z0;z<z1;z+=sp*1.12,j++){const hw=sl?Math.min(w0,(23-z)*sl):w0;for(let x=-hw+(j%2)*sp*.5;x<=hw;x+=sp){const X=cx+x+(R()-.5)*.6*sp,Z=z+(R()-.5)*.6*sp;if(GX.some(g=>g!==gx&&Math.abs(X-g)<3.3&&Z<-6.6&&Z>-15))continue;if(Math.hypot(X-2.3,Z-6)<1.1)continue;const d=Math.hypot(X-gx,(Z+7)*1.1);o.push({x:X,z:Z,d,s:R(),sc:(.94+R()*.14)*(DATA[sel].t==='horse'?1.2:1)})}}if(o.length>=n){o.sort((a,b)=>a.d-b.d);const far=o[o.length-1].d;extra=o.filter((_,i)=>Math.floor((i+1)*n/o.length)>Math.floor(i*n/o.length));extra.far=far;extra.sort((a,b)=>b.z-a.z);return}}}
const host=[];for(let j=0;j<11;j++)for(let i=0;i<13+j;i++){const x=(i-(12+j)/2)*1.25+J(.6),z=-3.6-j*1.7+J(.6);const k=R0();if(Math.abs(x)>1.1||j>2)host.push({t:k<.55?'spear':k<.72?'horse':'bow',x,z,s:R0(),sc:1})}
// ── 狀態 ──
let mode='title',time=0,ft=-1,sel=1,W,H,dpr,st,shake=0,fade=0,cues=0,manual=false,camK=0;
const NAME={spear:'槍',horse:'騎',bow:'弓'},HIT=.82;let quiet=false;
// 三級演出：hit 撞上、fac 逐條倍率落下、ts 復活那一拍、end 收場。K 把真實秒數換成戰場時間（同一段動作，快慢與停頓不同）
const TIER=[{hit:.5,fac:[.86,1.02],ts:1.3,end:2.7,cnt:.5,amp:.4,crane:0,big:false,K:[[0,0],[.5,.82],[.58,.84],[1.3,2.55],[2.7,4.2]]},
 {hit:.5,fac:[1.12],ts:1.5,end:3.3,cnt:.75,amp:.85,crane:.55,big:true,K:[[0,0],[.5,.82],[.6,.84],[1.5,2.55],[3.3,4.6]]},
 {hit:.5,fac:[1.02,1.3],ts:1.75,end:3.95,cnt:1.05,amp:1.5,crane:1,big:true,K:[[0,0],[.5,.82],[.62,.84],[1.2,2.05],[1.45,2.3],[1.75,2.55],[3.95,4.9]]}];
let C=TIER[0];
const lit=(i,x,y,z,rad,c,k)=>{U.uLp.value[i].set(x,y,z,rad);U.uLc.value[i].set(c[0]*k,c[1]*k,c[2]*k)};
const TEAL=[.12,1.25,.92],FIRE=[1.7,.55,.14];
function warp(t){const K=C.K;for(let i=1;i<K.length;i++)if(t<=K[i][0]){const[a,b]=K[i-1],[c,d]=K[i];return b+(d-b)*(t-a)/(c-a)}return K[K.length-1][1]}
function step(dt){time+=dt;U.uTime.value=time;for(const k in A)A[k].reset();P.keep=DU.keep=Q.keep;P.reset();DU.reset();IMP.reset();BLOB.reset();BEAM.reset();used=0;budget=ft>=0?200000:mode==='title'?115000:118000;pxK=3.6*Math.min(st.h,430)/(2*Math.tan(cam.fov*Math.PI/360))*cam.zoom;
  bg.visible=mode!=='title';tg.visible=!bg.visible;king.visible=mode!=='title';
  shake*=Math.exp(-dt*7);if(ft>=0){ft+=dt}
  const f=ft<0?-1:warp(ft);
  mode==='title'?title():battle(f);
  for(const k in A)A[k].flush();P.flush();DU.flush();IMP.flush();BLOB.flush();BEAM.flush()}
const flame=(x,y,z,s,c,k=5,sd=0)=>{for(let i=0;i<k;i++){const a=(time*1.5+i/k+sd)%1;P.add(x+Math.sin(time*5+i*2+sd*9)*.05*s*a*2,y+a*.75*s,z,s*(.62-.5*a),c[0]*(1-a),c[1]*(1-a),c[2]*(1-a),1)}};
const embers=(n,w,z0,z1,top)=>{for(let i=0;i<n;i++){const q=(i*.6180339)%1,h=(i*.7548776)%1,s=(i*.5698402)%1;const l=(time*(.05+.07*s)+h)%1;const b=.35+.65*Math.abs(Math.sin(time*3+i));P.add((q-.5)*w+Math.sin(time*.6+i)*.9,l*top,z0+(z1-z0)*s,.05+.06*h,2.6*b*(1-l),.75*b*(1-l),.14*b,1)}};
function title(){capHi=.5;crack.visible=false;post.co.uniforms.gs.value=post.co.uniforms.rb.value=0;U.uMoon.value.set(st.land?-16:3,st.land?34:37,-150);M.skyU.uMr.value=st.land?26:27;U.uFogD.value.valueOf;U.uFogD.value=.014;
  castle.position.set(st.land?-34:-16,3,-88);castle.scale.setScalar(.95);
  for(const h of host){const w=.0;A[h.t].put(h.x*(st.land?1.5:1),0,h.z,Math.sin(h.s*9)*.12,1,0,w,.12,h.t==='bow'?-.35:0,h.s,h.s*9,h.sc,true)}
  const n=necro.position,sx=n.x+.67,sy=n.y+2.72;flame(sx,sy,.5,.62,[.2,2.1,1.5],8);lit(0,sx,sy+.1,1.1,5.5,TEAL,1.5);lit(1,-2.5,2.6,-4,8,TEAL,.55);lit(2,3.4,2.6,-7,9,TEAL,.5);lit(3,-1.2,1.1,2.6,5,[.5,.62,.95],.32);lit(4,0,4,-12,14,TEAL,.4);for(let i=5;i<8;i++)lit(i,0,-50,0,1,FIRE,0);
  for(const s of[-1,1])P.add(n.x+s*.036,2.616,.25,.06,.03,.38,.27,1);
  for(let i=0;i<34;i++){const a=(time*.16+i*.618)%1,t=i*2.399+time*.4+a*4;const d=(1-a)*2.4+.1;P.add(sx+Math.cos(t)*d,.4+(sy-.2)*a,.4+Math.sin(t)*d*.8,.12,.12*a,1.3*a,.95*a,1)}
  for(let i=0;i<host.length;i+=5){const h=host[i];if(h.t!=='horse')P.add(h.x*(st.land?1.5:1),1.75,h.z+.2,.5,.02,.28,.2,1)}
  embers(70,16,-16,3,7);
  const o=Math.sin(time*.22);if(st.land)cam.position.set(1.1+o*.25,1.15,7.4);else cam.position.set(o*.22,1.0,7.2);look(st.land?1.9:.0,st.land?2.05:2.75,-2);
  post.co.uniforms.fo.value.set(2.5,4.6,24,120)}
function look(x,y,z){cam.lookAt(x,y,z)}
function battle(f){const S=st,d=DATA[sel],on0=f>=0,tr=ft,Ts=C.ts,a0=on0?tr-Ts:-9;U.uFogD.value=.0095;const prog=a0<0?0:sm(0,.4,a0);
  U.uMoon.value.set(4,S.land?26:21,-150);M.skyU.uMr.value=S.land?17:21;castle.position.set(0,1,-78);castle.scale.setScalar(S.land?.5:.5);
  const ks=(S.land?10.4:11.4)*(1+.05*prog)*(1+.006*Math.sin(time*.8));king.scale.setScalar(ks);king.position.set(0,S.land?-.5:-6.8,-101);
  {const e=1+.25*Math.sin(time*1.7)+prog*.8,Y=(S.land?-.5:-6.8)+ks*1.935;for(const s of[-1,1])P.add(s*ks*.07,Y,-97,2.0*e,.9,.16,.03,1),P.add(s*ks*.07,Y,-97,.8,3,1.0,.25,1)}
  for(const u of royal){A[u.t].put(u.x,0,u.z,0,0,0,0,0,0,u.s,u.s*9,u.sc,2);if(u.s<.16)flame(u.x+.4,3.2,u.z,.8,[1.1,.4,.1],2,u.s)}
  const gk=on0?[.24,.6,1][d.tier]:1;U.uEg.value=[.35,.7,1][d.tier];for(const q of flags){const k=on0?(q.team?0:q.i===sel?sm(HIT,HIT+.4,f):0):0;q.o.rotation.x=-1.45*k;q.o.rotation.y=q.ry+.16*Math.sin(time*1.6+q.i*2+q.team);q.o.visible=k<1&&!(on0&&q.team&&f>1&&C.big)}
  const gx=GX[sel];capHi=.34;
  foes.forEach((g,gi)=>{const on=on0&&gi===sel;g.forEach(u=>{let x=u.x,y=0,z=u.z,ry=u.t==='horse'?(on?1-sm(1.4,2,f):1)*(.42+.14*u.s):0,team=0,fall=0,walk=0,glow=0,aim=u.t==='bow'?-.1+.08*Math.sin(time+u.s*9):u.t==='horse'?.55:0,ph=u.s*9;
     if(on){const front=(-7.2-u.z)*.03,k=f-HIT-front-u.s*.16;const br=sm(.2,.7,f);if(u.t==='spear')aim=br;
       if(k>0){const kn=1-Math.exp(-k*5);x+=(u.s-.5)*2.4*kn;z-=(.7+u.s*1.5)*kn;y+=Math.max(0,Math.sin(Math.min(1,k/.42)*Math.PI))*(.35+u.s*.75);fall=sm(0,.36,k);aim=u.t==='spear'?1-fall*.6:aim*(1-fall)}
       const d2=u.s*.34,rs=sm(1.72+d2,2.2+d2,f);team=sm(1.45+d2,1.95+d2,f);fall*=1-rs;y+=rs<1&&rs>0?Math.sin(rs*Math.PI)*.12:0;glow=sm(1.3+d2,1.6+d2,f)*(1-.9*sm(2.6,3.3,f));
       const tn=sm(2.15+d2,2.6+d2,f);ry+=Math.PI*tn*(u.s>.5?1:-1);const mv=sm(2.4+d2,3.5+d2,f);z+=mv*2.2;walk=tn*(1-sm(3.2,3.6+d2,f));ph+=f*13;if(rs>.6)aim=u.t==='bow'?.32:-.12*sm(3,3.4,f);
       // 魂火：從死靈法師的杖頭鑽進屍體
       const s0=.98+u.s*.42,wt=(f-s0)/.62;for(let q=0;q<11;q++){const a=wt-q*.03;if(a>0&&a<1){const b=a*a*(3-2*a),sx=1.43,sy=3.4,sz=5.5;const mx=(sx+x)/2+(u.s-.5)*9,my=4.4+u.s*2.6,mz=(sz+z)/2;const c=1-b;const X=c*c*sx+2*c*b*mx+b*b*x,Y=c*c*sy+2*c*b*my+b*b*.35,Z=c*c*sz+2*c*b*mz+b*b*z;const g=(1-q/11);P.add(X,Y,Z,.62*g+.1,.10*g,1.15*g,.85*g,1)}}
       const bu=f-s0-.6;if(bu>0&&bu<.6)BEAM.add(x,0,z+.1,1.1,2+bu*9,0,(1-bu/.6)*.8*gk,u.s);
       if(glow>.1&&d.tier)P.add(x,.8,z+.2,1.8,.02*glow,.20*glow*gk,.15*glow*gk,1)
     }
     A[u.t].put(x,y,z,ry,team,fall,walk,glow*gk,aim,u.s,ph,u.sc)});
    if(DATA[gi].trait&&!(on&&f>.7))for(const o of[-1,1])flame(GX[gi]+o*2.5,3.0+.12*Math.sin(time*2+o),-8.6,.62,[.2,2.0,1.45],5,o*.3)});
  capHi=.72;
  // 我軍：前排衝鋒；戰損的人真的倒下、沉進土裡，等著被一起叫起來
  const lost=on0?d.lost:0;for(const u of allies){let x=u.x,y=0,z=u.z,walk=0,ry=Math.PI-(u.t==='horse'?.62*(1-(u.c&&on0?sm(0,.3,f):0)):0),fall=0,team=1,aim=u.t==='bow'?-.2:0,ph=u.s*9;const die=u.k<lost;if(on0&&u.c){const k=Math.min(1,f/HIT),q=Math.pow(k,1.9);const tx=gx+((u.i%8)-3.5)*.72,tz=-6.8+(u.i>>3)*1.25;const bk=die?0:sm(2.35,3.4,f);let m=q*(1-bk);x+=(tx-x)*m;z+=(tz-z)*m;if(f>HIT){const th=(1-Math.exp(-(f-HIT)*4.2))*(1-bk),sd=(u.i%8)<4?-1:1;x+=sd*th*(1.7-.2*Math.abs((u.i%8)-3.5));z-=th*(die?1.5:4.4+u.s*1.2)};walk=f<HIT?1:bk>0&&bk<1?.6:.12*(1-bk);aim=u.t==='bow'?-.2:sm(.1,.6,f)*(1-sm(1.3,1.8,f))*(u.t==='horse'?.75:1.1);ry+=Math.sin(bk*Math.PI)*.9;ph+=f*17;if(f<HIT+.1&&f>.15&&u.i%2==0)DU.add(x,.35,z+.9,1.5,.12,.07,.065,.3)}
    if(die&&on0){const t0=HIT+.04+u.s*.3;fall=sm(t0,t0+.35,f);walk*=1-fall;y=-1.6*sm(1.9,2.5,f);if(y<-1.55)continue}
    if(a0>.5&&C.crane===1&&!die)y+=Math.abs(Math.sin(a0*7+u.s*3))*.16*sm(1.3,1.5,a0);
    A[u.t].put(x,y,z,ry,team,fall,walk,.05+.5*gk*gk*sm(0,.2,a0)*(1-sm(.3,1,a0)),aim,u.s,ph,u.sc)}
  capHi=.86;
  // 復活：一圈一圈往外，每個座標真的站起一個人（人數＝收編數）
  const wv=(C.cnt+.12)/(extra.far||10),late=C.end-Ts-.55;if(a0>0)for(const u of extra){const t0=Math.min(late,u.d*wv+u.s*.1),w=a0-t0;if(w<=0)continue;const k=Math.min(1,w/.38),e=1-Math.pow(1-k,3),hop=C.crane===1&&a0>1.35?Math.abs(Math.sin((a0-1.35)*7+u.d*.35))*.22*sm(1.35,1.5,a0):0;
      A[d.t].put(u.x,-2.5*(1-e)+Math.sin(k*Math.PI)*.35+hop,u.z,Math.PI+(u.s-.5)*.4-(d.t==='horse'?.5:0),1,.42*(1-sm(.12,.45,w)),0,(1-.88*sm(.2,.8,w))*gk,d.t==='bow'?.32:-.14*sm(.4,.7,w),u.s,u.s*9,u.sc,true);
      if(w<.5){if(C.big)BEAM.add(u.x,0,u.z,.85,(C.crane===1?6.5:4)*(.4+w*2),0,(1-w*2)*(C.crane===1?.85:.6),u.s);DU.add(u.x,.3+w*1.4,u.z+.3,1.1+w*1.8,.09,.13,.13,.42*(1-w*2));for(let q=0;q<3;q++)P.add(u.x+Math.sin(u.s*40+q*2)*w*1.6,.3+w*(4+q)-7*w*w,u.z,.17,.10,1.1*(1-w*2),.8*(1-w*2),1)}}
  const tx=1.43,ty=3.4,tz=5.5;const cast=f<0?0:sm(.85,1.1,f)*(1-sm(.5,1.3,a0))*(.45+.55*gk);flame(tx,ty-.1,tz,.75+cast*(.9+.7*C.crane),[.2,2.1,1.5],8);
  bn.rotation.y=Math.PI+Math.sin(time*.5)*.05;
  // 打擊
  let fl=0;if(f>=HIT){const h=f-HIT;fl=Math.exp(-h*13);if(h<.9)for(let i=0;i<120;i++){const a=(i*.618%1)*6.28,s=(i*.7548%1),v=3+s*9,g=(i*.5698%1);const x=gx+((i%9)-4)*.5+Math.cos(a)*v*h*.8,y=1.1+(2+g*5)*h-8*h*h,z=-7.6+Math.sin(a)*v*h*.5;if(y>0)P.add(x,y,z,.15*(1-h)+.03,4*(1-h),1.7*(1-h),.5*(1-h),1)}
    if(h<1.5)for(let i=0;i<46;i++){const a=(i*.618%1)*6.28,s=(i*.7548%1),q=1-Math.exp(-h*4);DU.add(gx+((i%7)-3)*.7+Math.cos(a)*q*(1.5+s*2.6),.3+q*(.4+s*1.5),-7.8+Math.sin(a)*q*1.8,1.1+q*2.3,.24,.12,.10,.30*(1-h/1.5))}}
  // 復活那一拍：先壓暗，再從震央炸開地裂與光柱
  const hold=C.crane*(on0?sm(C.fac[C.fac.length-1]-.1,Ts-.12,tr)*(1-sm(Ts-.02,Ts+.05,tr)):0),ring=a0>0?Math.exp(-a0*4):0;
  M.crackU.uC0.value.set(gx,0,-7);crack.visible=on0&&f>1.3;M.crackU.uR.value=a0<0?sm(1.3,2.5,f)*2.6:2.6+a0/wv*(C.big?1:.55);M.crackU.uI.value=(a0<0?sm(1.3,2.2,f)*.55:.4+.5*C.crane+ring*.9)*(1-.72*sm(.9,1.8,a0))*(.35+.65*gk);
  if(a0>0&&a0<1.1&&C.big){const q=1-a0/1.1,z=C.crane===1?1:.55;BEAM.add(gx,0,-7,5.5*z*(1+a0),46*z,1,q*q*1.3*z,.3);BEAM.add(gx,0,-6.9,2.2*z,60*z,0,q*1.1,.7);if(C.crane===1)for(let i=0;i<8;i++){const a=i*.785+.3,R=3+a0*13;BEAM.add(gx+Math.cos(a)*R,0,-7+Math.sin(a)*R*.7,1.6,15*q,i%2,q,i)}}
  if(a0>0&&a0<.8){const n=C.crane===1?260:C.big?140:50;for(let i=0;i<n;i++){const a=(i*.618%1)*6.283,s=i*.7548%1,g=i*.5698%1,v=(4+s*12)*(.5+C.amp*.4);P.add(gx+Math.cos(a)*v*a0,.5+(3+g*9)*a0*(.6+C.amp*.4)-9*a0*a0,-7+Math.sin(a)*v*a0*.7,.24*(1-a0),i%3?.15:2.4,(i%3?1.8:1.4)*(1-a0),(i%3?1.3:.4)*(1-a0),1)}}
  // 光：杖、三處敵方火盆、我軍魂火、撞擊閃光
  const fk=.9+.1*Math.sin(time*11)+.06*Math.sin(time*17);
  lit(0,tx,ty+.3,tz-1,8.5+cast*3,TEAL,.95+cast*1.2);lit(1,-5,3.2,1,7+6*prog*C.crane,TEAL,.28+.12*prog*C.crane);lit(2,5.5,3.2,1,7+6*prog*C.crane,TEAL,.28+.12*prog*C.crane);
  for(let i=0;i<3;i++){const off=on0&&i===sel?1-sm(HIT,HIT+.3,f):1;lit(3+i,GX[i],2.5,-6.6,6.8,FIRE,1.0*fk*off)}
  lit(6,gx,2+ring*2,-7,14+ring*10,ring>.02?TEAL:[2.6,1.3,.6],fl*1.9+ring*C.amp*2.2);const sg=f<0?0:sm(1.3,1.9,f);lit(7,gx*.8,2.6,-7+sg*1.5,11+C.crane*5*prog,TEAL,sg*gk*(1.0+ring*1.2)*(1-.75*sm(.6,1.6,a0)));
  for(const[x,z]of[[-3.05,-6.9],[3.05,-6.9],[-9.0,-7],[9.0,-7]]){flame(x,1.0,z,1.15,[2.2,.72,.14],8,x*.1);P.add(x,1.3,z,3.2,.34,.10,.025,1)}
  embers(110,30,-22,10,9);
  for(let i=0;i<26;i++){const a=(time*.12+i*.618)%1;P.add((i*.7548%1-.5)*17+Math.sin(time+i)*.4,a*3.2,2+(i*.57%1)*7,.13,.04*(1-a),.8*(1-a),.6*(1-a),1)}
  const cr=a0<0?0:C.crane*(1-Math.pow(1-Math.min(1,a0/1.1),3)),pu=f<0?0:sm(0,.75,f)*(1-sm(-.04,.5,a0)*(C.big?1:.55));const o=Math.sin(time*.25)*.25;const sh=RM?0:shake;const L=S.land;
  cam.position.set(o+gx*.55*pu+Math.sin(time*71)*sh*.3,(L?7.9:9.3)-(L?1.8:2.2)*pu+(L?3.2:3.0)*cr+Math.sin(time*83)*sh*.25,(L?18.8:17.6)-5*pu+(L?1:2.2)*cr);cam.lookAt(gx*.8*pu,(L?4.0:3.0)-(L?2.9:1.9)*pu-(L?3.4:4.6)*cr,-9);cam.rotateZ((RM?0:1)*(.03*pu*Math.sign(gx||1)+Math.sin(time*61)*sh*.006));const zm=1+(L?.3:.42)*pu+.28*hold;if(Math.abs(cam.zoom-zm)>1e-4){cam.zoom=zm;cam.updateProjectionMatrix()}
  const X=post.co.uniforms;X.fo.value.set(5.5,9.5,42,130);X.fl.value=RM?0:fl*.035+(a0>0?Math.exp(-a0*16)*.12*C.amp:0);X.ab.value=RM?0:shake*.006;X.gs.value=hold*.9;X.rb.value=RM||a0<0?0:Math.exp(-a0*5)*Math.min(1,C.amp*.75);X.lo.value=1-Q.dof;X.ct.value.set((S.x+S.w/2)/W,1-(S.y+S.h*.62)/H)}
// ── 版面 ──
function size(){W=innerWidth;H=innerHeight;dpr=Math.min(2,devicePixelRatio||1);if(W>1000)dpr=Math.min(dpr,1.5);dpr=Math.max(Math.min(dpr,.75),dpr*Q.s);r.setPixelRatio(dpr);r.setSize(W,H);post.size(Math.round(W*dpr),Math.round(H*dpr));
  const land=W/H>1.05;document.body.classList.toggle('land',land);let q=mode==='title'?{x:0,y:0,width:W,height:H}:$('#stage').getBoundingClientRect();st={land,...{x:q.x,y:q.y,w:q.width,h:q.height}};
  const a=st.w/st.h;const hf=mode==='title'?(land?0:33):(land?0:40),vf=mode==='title'?38:33;cam.fov=hf?2*Math.atan(Math.tan(hf*Math.PI/360)/a)*180/Math.PI:Math.max(vf,2*Math.atan(Math.tan(41*Math.PI/360)/a)*180/Math.PI);if(mode==='title'&&!land)cam.fov=Math.max(cam.fov,46);
  cam.aspect=a;cam.setViewOffset(st.w,st.h,-st.x,-st.y,W,H);cam.updateProjectionMatrix();P.m.material.uniforms.uH.value=DU.m.material.uniforms.uH.value=st.h*dpr*(land?.5:1);paint();document.documentElement.style.setProperty('--dn',H-$('#ap').getBoundingClientRect().bottom-10+'px')}
function degrade(){if(lv>=LV.length-1)return false;Q=LV[++lv];if(post.main.samples!==Q.aa){post.main.samples=Q.aa;post.main.dispose()}size();return true}
// 看每幀間隔：約 0.7 秒都低於 37fps 就降一檔；降了沒變快（例如系統鎖 30fps）就退回並停手
let bad=0,calm=60,sum=0,cnt=0,was=0,stop=false;function watch(ms){if(stop||ms>1500)return;if(calm>0){calm--;sum=cnt=0;return}sum+=ms;cnt++;bad=ms>27?bad+1:Math.max(0,bad-2);
  if(was&&cnt>=24){if(sum/cnt>was*.92&&sum/cnt<40){stop=true;Q=LV[--lv];post.main.samples=Q.aa;post.main.dispose();size()}was=0}
  if(bad>=26&&!was){const a=sum/cnt;bad=0;calm=20;if(degrade())was=a;else stop=true}}

function tags(){if(mode!=='battle')return;document.querySelectorAll('.tag').forEach((t,i)=>{const v=V(GX[i],i==1?5.0:4.7,-9.6).project(cam);const x=Math.min(st.w-46,Math.max(46,(v.x*.5+.5)*W-st.x)),y=(-v.y*.5+.5)*H-st.y;t.style.transform=`translate(${x}px,${y}px) translate(-50%,-100%)`;t.style.opacity=ft>.2?0:1})}
// 縮圖：用同一套模型打棚燈
function thumb(cv,geo,mat,{y=1,z=5,ry=.5,w=300,h=300,fov=30,cy=1}={}){const s=new T.Scene();const o=new T.Mesh(geo,mat);o.rotation.y=ry;o.frustumCulled=false;s.add(o);const c=new T.PerspectiveCamera(fov,w/h,.1,50);c.position.set(0,y,z);c.lookAt(0,cy,0);
  const rt=new T.WebGLRenderTarget(w,h,{samples:4,type:T.UnsignedByteType});const sv=[U.uMoon.value.clone(),U.uFill.value];U.uMoon.value.set(26,24,-14);U.uFill.value=2.1;mat.uniforms.uThumb.value=1;for(let i=0;i<8;i++)lit(i,0,-99,0,1,FIRE,0);lit(0,-2.2,y+.6,2.4,6,[1.2,.9,.7],.8);
  r.setRenderTarget(rt);r.setClearColor(0,0);r.clear();r.render(s,c);const b=new Uint8Array(w*h*4);r.readRenderTargetPixels(rt,0,0,w,h,b);r.setRenderTarget(null);r.setClearColor(0,1);U.uMoon.value.copy(sv[0]);U.uFill.value=sv[1];mat.uniforms.uThumb.value=0;rt.dispose();
  cv.width=w;cv.height=h;const x=cv.getContext('2d'),d=x.createImageData(w,h);for(let j=0;j<h;j++)for(let i=0;i<w;i++){const s=((h-1-j)*w+i)*4,t=(j*w+i)*4,a=b[s+3];for(let k=0;k<3;k++)d.data[t+k]=a?Math.min(255,255*Math.pow(b[s+k]/a,1/2.1)*1.06):0;d.data[t+3]=a}x.putImageData(d,0,0)}
const num=(el,a,b,t)=>{const v=Math.round(a+(b-a)*t);if(el._v!==v){el._v=v;el.textContent=v}};
const put=(q,o)=>document.querySelectorAll(q+' .u span').forEach(e=>{const v=String(o[e.dataset.t]);if(e.lastChild.textContent!==v)e.lastChild.textContent=v});
function odds(o){const e=$('#od');const v=o.join();if(e._v===v)return;e._v=v;e.className=o[0]>o[1]?'win':'';e.innerHTML=`${o[0]>o[1]?'會贏':'會輸'} ${o[0]}：${o[1]}`}
function hud(){const d=DATA[sel],on=ft>=0,a0=on?ft-C.ts:-9;const B=document.body.classList;B.toggle('busy',on);B.toggle('cine',on&&C.big);
  const k=on?1-Math.pow(1-Math.min(1,Math.max(0,a0/C.cnt)),1.5):0,done=a0>=C.cnt,cut=on&&ft>C.hit+.05;num($('#mine'),cut?d.left:BASE.mine,d.after,Math.max(0,k));$('#mine').classList.toggle('pop',a0>0&&!done);$('#ap').classList.toggle('mid',cut&&!done);
  if(a0>0)num($('#gain b'),d.n,d.gain,k);
  const kg=a0>C.cnt+.12;num($('#king'),BASE.king,d.king,kg?1:0);put('#ap',done?d.army:BASE.army);put('#kp',kg?d.kingArmy:BASE.kingArmy);const T0=done?d.army:BASE.army,top=Object.keys(T0).reduce((a,b)=>T0[b]>T0[a]?b:a);document.querySelectorAll('#ap .u span').forEach(e=>e.classList.toggle('main',e.dataset.t===top));
  odds(kg?d.odds:BASE.odds);$('#od').classList.toggle('pop',kg&&a0<C.cnt+.4);
  $('#mul').classList.toggle('on',a0>=0);$('#gain').classList.toggle('on',a0>.12);$('#skip').classList.toggle('on',on&&ft>.3&&ft<C.end-.6);
  document.querySelectorAll('#fac span').forEach((e,i)=>e.classList.toggle('on',on&&ft>=C.fac[i]));$('#fac').classList.toggle('hit',a0>=0);
  if(on){const lvl=TIER.indexOf(C);
    if(cues<1){cues=1;snd.fight()}if(cues<2&&ft>=C.hit){cues=2;snd.hit();shake=.8}if(cues<3&&ft>C.hit+.18){cues=3;snd.souls(C.ts-C.hit-.25)}
    if(cues<4&&ft>=C.fac[0]){cues=4;snd.factor(0,lvl);shake=Math.max(shake,.25*(lvl+1))}if(cues<5&&C.fac[1]&&ft>=C.fac[1]){cues=5;snd.factor(1,lvl);shake=Math.max(shake,.3*(lvl+1))}
    if(cues<6&&a0>=0){cues=6;snd.stamp(lvl,C.cnt);shake=C.amp;navigator.vibrate?.(lvl===2?[40,30,120]:lvl?60:20)}if(cues<7&&kg){cues=7;snd.verdict(d.odds[0]>d.odds[1])}
    fade=sm(C.end-.18,C.end,ft);if(ft>=C.end){ft=-1;cues=0}}else fade=Math.max(0,fade-.06);post.co.uniforms.dk.value=fade}
function pick(i){if(mode!=='battle'||ft>=0&&!manual)return;sel=i;ft=0;cues=0;fade=0;const d=DATA[i];C=TIER[d.tier];graves(GX[i],d.gain-d.n,d.tier);document.body.dataset.tier=d.tier;digits($('#mul canvas'),'×'+d.mult,d.tier,st.w,st.h);$('#gain').innerHTML=`殺 ${d.n}，多 <b>${d.n}</b>`;$('#gain b')._v=null;$('#fac').innerHTML=d.fac.map(([n,x])=>`<span>${n}<b>×${x}</b></span>`).join('');document.querySelectorAll('.card').forEach((c,k)=>c.classList.toggle('sel',k===i));snd.on()}
// 演出中點任何地方：直接看結果
function skip(e){if(ft<0||ft<.12||ft>C.end-.6)return;ft=C.end-.6;cues=6;snd.cut();shake=.2}
addEventListener('pointerdown',e=>{if(!e.target.closest('#mute'))skip()});
function start(){snd.on();snd.tap();$('#wipe').classList.add('on');setTimeout(()=>{enter()},manual?0:380)}
function enter(){mode='battle';document.body.classList.add('battle');size();time=20;$('#wipe').classList.remove('on')}
document.querySelectorAll('.card').forEach((c,i)=>{c.onclick=()=>pick(i)});$('#go').onclick=start;$('#mute').onclick=()=>{const v=$('#mute').classList.toggle('off');$('#mute').setAttribute('aria-pressed',v);snd.on();snd.mute(v)};
let tt;document.querySelectorAll('.btn,.rl').forEach(b=>b.onclick=()=>{if(ft>=0)return;snd.on();snd.tap();const t=$('#toast');t.innerHTML=b.dataset.tip||'樣板只演收編，請點上面的羊皮卡';t.style.bottom=innerHeight-$('#row').getBoundingClientRect().top+8+'px';t.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('on'),b.dataset.tip?3200:1400)});
addEventListener('keydown',e=>{if(mode==='title'&&(e.key==='Enter'||e.key===' ')&&document.activeElement!==$('#go'))start();else if(ft>=0)skip();else if('123'.includes(e.key))pick(+e.key-1)});
document.querySelectorAll('[data-ic]').forEach(e=>{e.innerHTML=svg(e.dataset.ic)});
thumb($('#t0'),GEO.spear,M.mk(COL.spear),{ry:.45,z:6.2,y:1.8,cy:1.72,w:260,h:300,fov:34});thumb($('#t1'),GEO.horse,M.mk({...COL.horse,horse:1}),{ry:.95,z:7,y:1.7,cy:1.68,w:260,h:300,fov:33});thumb($('#t2'),GEO.bow,M.mk(COL.bow),{ry:.75,z:5,y:1.5,cy:1.36,w:260,h:300,fov:33});
thumb($('#tk'),G.kingGeo(),M.mk(),{ry:-.3,z:4.2,y:1.75,cy:1.9,w:260,h:260,fov:23});thumb($('#tn'),necroG,M.mk({team:1}),{ry:.3,z:4,y:1.9,cy:2.08,w:260,h:260,fov:21});
addEventListener('resize',size);
r.info.autoReset=false;const frame=dt=>{step(dt);hud();cam.updateMatrixWorld();tags();post.co.uniforms.tm.value=time;if(quiet)return;r.info.reset();post.render(scene,cam)};
let last=0,slow=0;function loop(t){requestAnimationFrame(loop);if(manual||document.hidden){last=t;return}watch(t-last);const dt=Math.min(ft>=0?.1:.05,(t-last)/1000||.016);last=t;frame(dt)}
Promise.all([document.fonts.load('100px Brush','殺一個多'),document.fonts.load('700 20px "Serif TC"','國王')]).then(()=>{logo($('#logo'));size();document.body.classList.add('ready');requestAnimationFrame(loop)});
if(location.hash==='#shot')window.__pv={A,DU,P,post,cam,go(){manual=true},frame,enter,pick,seek(t){while(ft<t)frame(Math.min(.05,t-ft+1e-4))},quiet(v){quiet=v},LV,level:()=>lv,watch,skip,ft:()=>ft,
  // 整個場景、含影子與後製，上一幀真正送出的三角形
  tris:()=>r.info.render.triangles,detail:()=>({hi:Object.fromEntries(Object.entries(A).map(([k,a])=>[k,[a.hi.k,a.lo.k,a.sh.k]])),face:Object.fromEntries(Object.keys(A).map(k=>[k,[TRI(GEO[k]),TRI(LOW[k]),TRI(SHD[k])]])),imp:IMP.k,beam:BEAM.k,pts:P.k,dpr,buf:[r.domElement.width,r.domElement.height]})};
