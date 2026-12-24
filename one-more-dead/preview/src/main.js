import * as T from 'three';
import * as G from './gfx.js';
import {paint,logo,snd,svg} from './ui.js';
const {sm,rnd}=G,$=s=>document.querySelector(s),V=(x,y,z)=>new T.Vector3(x,y,z);
const RM=matchMedia('(prefers-reduced-motion: reduce)').matches;
const r=new T.WebGLRenderer({canvas:$('#c'),antialias:false,powerPreference:'high-performance'});r.autoClear=true;r.outputColorSpace=T.LinearSRGBColorSpace;r.setClearColor(0,1);
const scene=new T.Scene(),cam=new T.PerspectiveCamera(40,1,.5,300),post=new G.Post(r),M=G.mats(),U=M.U;
const add=(g,m,p=[0,0,0],s=1,ry=0,par=scene)=>{const o=new T.Mesh(g,m);o.position.set(...p);typeof s==='number'?o.scale.setScalar(s):o.scale.set(...s);o.rotation.y=ry;o.frustumCulled=false;par.add(o);return o};
// ── 兵種 ──
const COL={spear:{e:[.62,.035,.03],g:[.025,.27,.24]},horse:{e:[.62,.24,.02],g:[.05,.15,.27]},bow:{e:[.22,.07,.29],g:[.17,.17,.13]}};
const GEO={spear:G.spearGeo(),horse:G.horseGeo(),bow:G.bowGeo()};
class Army{constructor(t,n){this.t=t;const g=new T.InstancedBufferGeometry();const s=GEO[t];for(const k in s.attributes)g.setAttribute(k,s.attributes[k]);for(const k of['iP','iA','iB']){this[k]=new T.InstancedBufferAttribute(new Float32Array(n*4),4);this[k].setUsage(T.DynamicDrawUsage);g.setAttribute(k,this[k])}
  this.g=g;this.k=0;const o={inst:1,horse:t==='horse',...COL[t]};this.m=new T.Mesh(g,M.mk(o));this.s=new T.Mesh(g,M.mk({...o,shadow:1}));for(const m of[this.m,this.s]){m.frustumCulled=false;scene.add(m)}this.s.renderOrder=2}
  put(x,y,z,ry,team,fall,walk,glow,aim,seed,ph,sc){const k=this.k++;this.iP.setXYZW(k,x,y,z,ry);this.iA.setXYZW(k,team,fall,walk,glow);this.iB.setXYZW(k,aim,seed,ph,sc)}
  flush(){this.g.instanceCount=this.k;for(const k of['iP','iA','iB'])this[k].needsUpdate=true}}
const A={spear:new Army('spear',420),horse:new Army('horse',200),bow:new Army('bow',320)};
// ── 共用遠景 ──
const sky=add(new T.PlaneGeometry(900,300),M.sky,[0,60,-190]);sky.renderOrder=-5;
const gr=add(new T.PlaneGeometry(400,260),M.ground,[0,0,-80]);gr.rotation.x=-Math.PI/2;
const wall=M.mk({team:0,e:[.7,.04,.03]});const castle=add(G.castleGeo(),M.mk({fogK:.8,e:[.7,.04,.03]}),[0,2,-78],1.25);
const kingM=M.mk({team:0,fogK:.62});const king=add(G.kingGeo(),kingM,[0,0,-104],20);
const ridge=(z,h,s)=>{const R=rnd(s),t=[];let y=h;for(let x=-90;x<90;x+=3){const n=h*(.4+R()*.9);t.push(x,-2,z,x+3,-2,z,x,y,z,x,y,z,x+3,-2,z,x+3,n,z);y=n}const b=new G.Build();b.tris(t,8);return add(b.geo(),wall)};ridge(-66,2.6,3);ridge(-52,1.5,9);
const bg=new T.Group(),tg=new T.Group();scene.add(bg,tg);
const wood=M.mk({team:0}),dead=M.mk({team:1});
const trees=[1,2,3].map(s=>G.treeGeo(s*7));
[[-13,-22,1.1,0],[14,-26,1.25,1],[-19,-38,1.3,2],[21,-42,1.4,0],[-10.5,-3,.8,1],[10.8,-1,.85,2]].forEach(([x,z,s,k])=>add(trees[k],wood,[x,0,z],s,x,bg));
add(G.debrisGeo(5,R=>[(R()-.5)*30,-22+R()*40]),wood,[0,0,0],1,0,bg);const grave=G.graveGeo();[[-9.5,2,.9],[9.4,4,1],[-6.8,-4,.7],[7,-5.5,.7],[3.9,-17,.8],[-3.6,-18,.8]].forEach(([x,z,s],i)=>{const g=add(grave,wood,[x,0,z],s,(i%3-1)*.3,bg);g.rotation.z=(i%2-.5)*.25});
// 標題
const rock=new T.SphereGeometry(1,72,48);{const p=rock.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i);const k=1+.16*Math.sin(x*5+z*3)+.1*Math.sin(y*9+x*7)+.045*Math.sin(x*23+y*17)+.03*Math.sin(z*31-y*37+x*9);p.setXYZ(i,x*k*2.6,Math.min(.62,y*k)*1.25,z*k*1.9)}rock.computeVertexNormals()}
add(new G.Build().add(rock,8).geo(),wood,[0,0,0],1,0,tg);const necroG=G.necroGeo();const necro=add(necroG,dead,[0,.74,.1],1,0,tg);
add(trees[0],wood,[-4.6,0,-3],1,.4,tg);add(trees[2],wood,[5.2,0,-6],1.1,2,tg);add(G.debrisGeo(9,R=>{const x=(R()-.5)*16;return[x,Math.abs(x)<2.2?-14+R()*9:-12+R()*14.6]}),wood,[0,0,0],1,0,tg);[[-2.5,2.2,.8],[2.7,1.6,.9]].forEach(([x,z,s])=>add(grave,wood,[x,0,z],s,x*.2,tg));
const bn=add(necroG,dead,[2.3,0,6.0],1.3,Math.PI,bg);
// 霧
const fogs=[];const fg=(z,h,w,c,a,s,sp,par)=>{const f=add(new T.PlaneGeometry(w,h),M.fog(c,a,s,sp),[0,h*.42,z],1,0,par);f.renderOrder=10+z*.01;fogs.push(f)};
fg(-58,15,200,[.20,.04,.03],.75,.07,.02,scene);fg(-34,8,120,[.13,.03,.034],.5,.12,.03,scene);fg(-17,3.6,60,[.075,.026,.035],.45,.25,-.04,bg);fg(-4,2.2,50,[.04,.028,.045],.35,.35,.05,bg);fg(3.5,2,40,[.035,.10,.11],.4,.4,-.05,bg);
fg(-9,4,40,[.07,.022,.028],.55,.3,.04,tg);fg(-2.4,2.2,20,[.03,.12,.12],.5,.5,-.06,tg);fg(1.9,1.5,14,[.02,.05,.06],.6,.6,.05,tg);
const P=new G.Pts(3000),DU=new G.Pts(500,false);scene.add(P.m,DU.m);
// ── 陣形（固定種子）──
const R0=rnd(42),J=k=>(R0()-.5)*k;
const block=(t,cx,cz,cols,rows,dx,dz)=>{const o=[];for(let j=0;j<rows;j++)for(let i=0;i<cols;i++)o.push({t,x:cx+(i-(cols-1)/2)*dx+J(dx*.28)+(j%2)*dx*.3,z:cz+j*dz+J(dz*.25),s:R0(),sc:.96+R0()*.12});return o};
const GX=[-5.7,0,5.7],GT=['spear','horse','bow'];
const foes=[block('spear',GX[0],-9.8,5,4,.92,1.15),block('horse',GX[1],-9.6,4,2,1.45,2.5),block('bow',GX[2],-9.8,5,3,1.0,1.3)];
const allies=[...block('spear',-3.9,2.6,6,5,.98,1.45),...block('horse',4.3,2.4,3,3,1.6,2.8),...block('bow',0,1.4,3,3,1.0,1.4),...block('spear',7.4,3.4,2,3,1,1.6)];
allies.forEach(a=>{a.c=false});allies.slice().sort((a,b)=>a.z-b.z).slice(0,18).forEach((a,i)=>{a.c=true;a.i=i});
const royal=[];for(let j=0;j<4;j++)for(let i=0;i<24;i++)royal.push({t:GT[(i/8|0)],x:(i-11.5)*1.75+J(.8),z:-34-j*3+J(1),s:R0(),sc:1.25});
const extra=[];for(let i=0;i<64;i++){const a=R0()*6.28,d=1.2+Math.sqrt(R0())*5.2;extra.push({ox:Math.cos(a)*d*1.25,oz:Math.sin(a)*d*.75,s:R0(),sc:1})}
const host=[];for(let j=0;j<11;j++)for(let i=0;i<13+j;i++){const x=(i-(12+j)/2)*1.25+J(.6),z=-3.6-j*1.7+J(.6);const k=R0();if(Math.abs(x)>1.1||j>2)host.push({t:k<.55?'spear':k<.72?'horse':'bow',x,z,s:R0(),sc:1})}
// ── 狀態 ──
let mode='title',time=0,ft=-1,sel=1,W,H,dpr,st,shake=0,fade=0,cues=0,manual=false,camK=0;
const DATA=[{t:'spear',n:36,m:3,af:418},{t:'horse',n:26,m:21,af:858},{t:'bow',n:52,m:7,af:667}],NAME={spear:'槍',horse:'騎',bow:'弓'},MINE=313,KING=372,HIT=.82;
const lit=(i,x,y,z,rad,c,k)=>{U.uLp.value[i].set(x,y,z,rad);U.uLc.value[i].set(c[0]*k,c[1]*k,c[2]*k)};
const TEAL=[.12,1.25,.92],FIRE=[1.7,.55,.14];
function warp(t){return t<HIT?t:t<HIT+.12?HIT+(t-HIT)*.12:t-.105}
function step(dt){time+=dt;U.uTime.value=time;for(const k in A)A[k].k=0;P.reset();DU.reset();
  bg.visible=mode!=='title';tg.visible=!bg.visible;king.visible=mode!=='title';
  shake*=Math.exp(-dt*7);if(ft>=0){ft+=dt}
  const f=ft<0?-1:warp(ft);
  mode==='title'?title():battle(f);
  for(const k in A)A[k].flush();P.flush();DU.flush()}
const flame=(x,y,z,s,c,k=5,sd=0)=>{for(let i=0;i<k;i++){const a=(time*1.5+i/k+sd)%1;P.add(x+Math.sin(time*5+i*2+sd*9)*.05*s*a*2,y+a*.75*s,z,s*(.62-.5*a),c[0]*(1-a),c[1]*(1-a),c[2]*(1-a),1)}};
const embers=(n,w,z0,z1,top)=>{for(let i=0;i<n;i++){const q=(i*.6180339)%1,h=(i*.7548776)%1,s=(i*.5698402)%1;const l=(time*(.05+.07*s)+h)%1;const b=.35+.65*Math.abs(Math.sin(time*3+i));P.add((q-.5)*w+Math.sin(time*.6+i)*.9,l*top,z0+(z1-z0)*s,.05+.06*h,2.6*b*(1-l),.75*b*(1-l),.14*b,1)}};
function title(){U.uMoon.value.set(st.land?-16:3,st.land?34:37,-150);M.skyU.uMr.value=st.land?26:27;U.uFogD.value.valueOf;U.uFogD.value=.014;
  castle.position.set(st.land?-34:-16,3,-88);castle.scale.setScalar(.95);
  for(const h of host){const w=.0;A[h.t].put(h.x*(st.land?1.5:1),0,h.z,Math.sin(h.s*9)*.12,1,0,w,.12,h.t==='bow'?-.35:0,h.s,h.s*9,h.sc)}
  const n=necro.position,sx=n.x+.67,sy=n.y+2.72;flame(sx,sy,.5,.62,[.2,2.1,1.5],8);lit(0,sx,sy+.1,1.1,5.5,TEAL,1.5);lit(1,-2.5,2.6,-4,8,TEAL,.55);lit(2,3.4,2.6,-7,9,TEAL,.5);lit(3,-1.2,1.1,2.6,5,[.5,.62,.95],.32);lit(4,0,4,-12,14,TEAL,.4);for(let i=5;i<8;i++)lit(i,0,-50,0,1,FIRE,0);
  for(const s of[-1,1])P.add(n.x+s*.037,2.612,.27,.17,.15,1.5,1.1,1),P.add(n.x+s*.037,2.612,.27,.05,1.2,3,2.4,1);
  for(let i=0;i<34;i++){const a=(time*.16+i*.618)%1,t=i*2.399+time*.4+a*4;const d=(1-a)*2.4+.1;P.add(sx+Math.cos(t)*d,.4+(sy-.2)*a,.4+Math.sin(t)*d*.8,.12,.12*a,1.3*a,.95*a,1)}
  for(let i=0;i<host.length;i+=5){const h=host[i];if(h.t!=='horse')P.add(h.x*(st.land?1.5:1),1.75,h.z+.2,.5,.02,.28,.2,1)}
  embers(70,16,-16,3,7);
  const o=Math.sin(time*.22);if(st.land)cam.position.set(1.1+o*.25,1.15,7.4);else cam.position.set(o*.22,1.0,7.2);look(st.land?1.9:.0,st.land?2.05:2.75,-2);
  post.co.uniforms.fo.value.set(2.5,4.6,24,120)}
function look(x,y,z){cam.lookAt(x,y,z)}
function battle(f){const prog=f<0?0:sm(2.2,2.6,f);const S=st;U.uFogD.value=.0095;
  U.uMoon.value.set(S.land?4:4,S.land?30:38.5,-150);M.skyU.uMr.value=S.land?17:21;castle.position.set(0,1,-78);castle.scale.setScalar(S.land?.55:.66);
  const ks=(S.land?10.4:13.4)*(1+.05*prog)*(1+.006*Math.sin(time*.8));king.scale.setScalar(ks);king.position.set(0,1.5,-101);
  {const e=1+.25*Math.sin(time*1.7)+prog*.8,Y=1.5+ks*1.935;for(const s of[-1,1])P.add(s*ks*.07,Y,-97,4.2*e,1.5,.34,.05,1),P.add(s*ks*.07,Y,-97,1.5,3,1.2,.3,1)}
  // 國王軍（遠景火把海）
  for(const u of royal){A[u.t].put(u.x,0,u.z,0,0,0,0,0,0,u.s,u.s*9,u.sc);if(u.s<.3)flame(u.x+.4,3.2,u.z,1.0,[1.6,.5,.1],2,u.s)}
  // 敵軍三群
  const e=DATA[sel],gx=GX[sel],gz=-9;let idx=0;
  foes.forEach((g,gi)=>{const on=f>=0&&gi===sel;g.forEach((u,i)=>{let x=u.x,y=0,z=u.z,ry=0,team=0,fall=0,walk=0,glow=0,aim=u.t==='bow'?-.1+.08*Math.sin(time+u.s*9):u.t==='horse'?.55:0,ph=u.s*9;
     if(on){const front=(-6.2-u.z)*.045,d=front+u.s*.16,k=f-HIT-d;const br=sm(.2,.7,f);if(u.t==='spear')aim=br*1.0;
       if(k>0){const kn=1-Math.exp(-k*5);x+=(u.s-.5)*2.4*kn;z-=(.7+u.s*1.5)*kn;y+=Math.max(0,Math.sin(Math.min(1,k/.42)*Math.PI))*(.35+u.s*.75);fall=sm(0,.36,k);aim=u.t==='spear'?1-fall*.6:aim*(1-fall)}
       const d2=u.s*.34,rs=sm(1.72+d2,2.2+d2,f);team=sm(1.45+d2,1.95+d2,f);fall*=1-rs;y+=rs<1&&rs>0?Math.sin(rs*Math.PI)*.12:0;glow=sm(1.3+d2,1.6+d2,f)*(1-.9*sm(2.3,3,f));
       const tn=sm(2.15+d2,2.6+d2,f);ry=Math.PI*tn*(u.s>.5?1:-1);const mv=sm(2.4+d2,3.5+d2,f);z+=mv*3.4;walk=tn*(1-sm(3.2,3.6+d2,f));ph+=f*13;if(rs>.6)aim=u.t==='bow'?-.25:0;
       // 魂火：從死靈法師的杖頭鑽進屍體
       const s0=.98+u.s*.42,wt=(f-s0)/.62;for(let q=0;q<13;q++){const a=wt-q*.028;if(a>0&&a<1){const b=a*a*(3-2*a),sx=1.43,sy=3.4,sz=5.5;const mx=(sx+x)/2+(u.s-.5)*9,my=4.4+u.s*2.6,mz=(sz+z)/2;const c=1-b;const X=c*c*sx+2*c*b*mx+b*b*x,Y=c*c*sy+2*c*b*my+b*b*.35,Z=c*c*sz+2*c*b*mz+b*b*z;const g=(1-q/13);P.add(X,Y,Z,.62*g+.1,.10*g,1.15*g,.85*g,1)}}
       const bu=f-s0-.6;if(bu>0&&bu<.55)for(let q=0;q<7;q++){const a=q/7*6.28+u.s*9,w=bu/.55;P.add(x+Math.cos(a)*w*.9,.3+w*(1.6+(q%3)*.5),z+Math.sin(a)*w*.6,.34*(1-w)+.05,.1*(1-w),1.6*(1-w),1.15*(1-w),1)}
       if(glow>.1&&u.t!=='x')P.add(x,.8,z+.2,2.2,.02*glow,.22*glow,.17*glow,1)
     }else if(f>=0){ry=(gi-sel)*0}
     A[u.t].put(x,y,z,ry,team,fall,walk,glow,aim,u.s,ph,u.sc)});
    if(!(on&&f>.7))for(const o of[-1.9,1.9])flame(g===foes[1]?gx*0+o*1.55:GX[gi]+o*1.35,2.0,-7.6,.0001,FIRE,0)});
  // 倍增：×21 落下時整片墳地一起爬出來
  if(f>2.45)for(let i=0;i<Math.min(extra.length,e.m*3);i++){const u=extra[i],t0=2.5+Math.hypot(u.ox,u.oz)*.075+u.s*.12,k=sm(t0,t0+.42,f);if(k<=0)continue;const x=gx*.55+u.ox,z=-4.6+u.oz;A[e.t].put(x,-2.3*(1-k),z,Math.PI+(u.s-.5)*.4,1,0,0,1-.9*sm(t0+.3,t0+1,f),e.t==='bow'?-.25:0,u.s,u.s*9,1);
      const w=f-t0;if(w<.5)for(let q=0;q<3;q++)DU.add(x+(q-1)*.5,.25+w*1.3,z+.3,.9+w*1.6,.09,.14,.14,.42*(1-w*2));P.add(x,.4+k,z,1.6*(1-sm(t0+.1,t0+.6,f))+.001,.03,.4,.3,1)}
  // 我軍
  for(const u of allies){let x=u.x,z=u.z,walk=0,ry=Math.PI,aim=u.t==='bow'?-.2:0,ph=u.s*9;if(f>=0&&u.c){const k=Math.min(1,f/HIT),q=Math.pow(k,1.9);const tx=gx+((u.i%8)-3.5)*.72,tz=-6.4+(u.i>>3)*1.25;const bk=sm(2.35,3.4,f);let m=q*(1-bk);x+=(tx-x)*m;z+=(tz-z)*m;if(f>HIT){const th=(1-Math.exp(-(f-HIT)*4.2))*(1-bk),sd=(u.i%8)<4?-1:1;x+=sd*th*(1.7-.2*Math.abs((u.i%8)-3.5));z-=th*(5.4+u.s*1.2)};walk=f<HIT?1:bk>0&&bk<1?.6:.12*(1-bk);aim=u.t==='bow'?-.2:sm(.1,.6,f)*(1-sm(1.3,1.8,f))*(u.t==='horse'?.75:1.1);ry+=Math.sin(bk*Math.PI)*.9;ph+=f*17;if(f<HIT+.1&&f>.15&&u.i%2==0)DU.add(x,.35,z+.9,1.5,.12,.07,.065,.3)}
    A[u.t].put(x,0,z,ry,1,0,walk,.06,aim,u.s,ph,u.sc)}
  const tx=1.43,ty=3.4,tz=5.5;const cast=f<0?0:sm(.85,1.1,f)*(1-sm(1.9,2.6,f));flame(tx,ty-.1,tz,.75+cast*.9,[.2,2.1,1.5],8);
  bn.rotation.y=Math.PI+Math.sin(time*.5)*.05;
  // 打擊
  let fl=0;if(f>=HIT){const h=f-HIT;fl=Math.exp(-h*13);if(h<.9)for(let i=0;i<120;i++){const a=(i*.618%1)*6.28,s=(i*.7548%1),v=3+s*9,g=(i*.5698%1);const x=gx+((i%9)-4)*.5+Math.cos(a)*v*h*.8,y=1.1+(2+g*5)*h-8*h*h,z=-7.2+Math.sin(a)*v*h*.5;if(y>0)P.add(x,y,z,.15*(1-h)+.03,4*(1-h),1.7*(1-h),.5*(1-h),1)}
    if(h<1.5)for(let i=0;i<46;i++){const a=(i*.618%1)*6.28,s=(i*.7548%1),q=1-Math.exp(-h*4);DU.add(gx+((i%7)-3)*.7+Math.cos(a)*q*(1.5+s*2.6),.3+q*(.4+s*1.5),-7.4+Math.sin(a)*q*1.8,1.1+q*2.3,.24,.12,.10,.30*(1-h/1.5))}}
  const s2=f-2.55,ring=s2>0?Math.exp(-s2*4):0;if(s2>0&&s2<.7)for(let i=0;i<110;i++){const a=i/110*6.283,q=(1-Math.exp(-s2*4))*9;P.add(gx*.6+Math.cos(a)*q,.25+.1*Math.sin(i*7),-5+Math.sin(a)*q*.8,.8*(1-s2/.7),.06,.9*(1-s2/.7),.66*(1-s2/.7),1)}
  // 光：杖、三處敵方火盆、我軍魂火、撞擊閃光
  const fk=.9+.1*Math.sin(time*11)+.06*Math.sin(time*17);
  lit(0,tx,ty+.3,tz-1,8.5+cast*3,TEAL,.95+cast*1.2);lit(1,-5,3.2,1,7,TEAL,.28);lit(2,5.5,3.2,1,7,TEAL,.28);
  for(let i=0;i<3;i++){const x=GX[i]*(i==1?1:1.0),ox=i==1?0:0;const off=f>=0&&i===sel?1-sm(HIT,HIT+.3,f):1;lit(3+i,x+ox,2.5,-6.3,6.6,FIRE,1.0*fk*off)}
  lit(6,gx,2,-7,14,[2.6,1.3,.6],fl*1.9);const sg=f<0?0:sm(1.3,1.9,f);lit(7,gx*.8,2.4,-7+sg*1.5,11,TEAL,sg*(1.0+ring*2.2)*(1-.7*sm(2.9,3.5,f)));
  for(const[x,z]of[[-3.05,-6.9],[3.05,-6.9],[-9.0,-7],[9.0,-7]]){flame(x,1.0,z,1.15,[2.2,.72,.14],8,x*.1);P.add(x,1.3,z,3.2,.34,.10,.025,1)}
  embers(110,30,-22,10,9);
  for(let i=0;i<26;i++){const a=(time*.12+i*.618)%1;P.add((i*.7548%1-.5)*17+Math.sin(time+i)*.4,a*3.2,2+(i*.57%1)*7,.13,.04*(1-a),.8*(1-a),.6*(1-a),1)}
  const pu=f<0?0:sm(0,.75,f)*(1-sm(2.0,2.7,f));const o=Math.sin(time*.25)*.25;const sh=RM?0:shake;const L=S.land;
  cam.position.set(o+gx*.55*pu+Math.sin(time*71)*sh*.3,(L?6.6:7.7)-.9*pu+Math.sin(time*83)*sh*.25,(L?18.8:17.6)-5*pu);look(gx*.8*pu,(L?4.0:4.2)-(L?2.9:3.0)*pu,-9);const zm=1+(L?.3:.42)*pu;if(Math.abs(cam.zoom-zm)>1e-4){cam.zoom=zm;cam.updateProjectionMatrix()}
  post.co.uniforms.fo.value.set(5.5,9.5,42,130);post.co.uniforms.fl.value=RM?0:fl*.035+ring*.02;post.co.uniforms.ab.value=RM?0:shake*.006}
// ── 版面 ──
function size(){W=innerWidth;H=innerHeight;dpr=Math.min(2,devicePixelRatio||1);if(W>1000)dpr=Math.min(dpr,1.5);r.setPixelRatio(dpr);r.setSize(W,H);post.size(Math.round(W*dpr),Math.round(H*dpr));
  const land=W/H>1.05;document.body.classList.toggle('land',land);let q=mode==='title'?{x:0,y:0,width:W,height:H}:$('#stage').getBoundingClientRect();st={land,...{x:q.x,y:q.y,w:q.width,h:q.height}};
  const a=st.w/st.h;const hf=mode==='title'?(land?0:33):(land?0:44),vf=mode==='title'?38:33;cam.fov=hf?2*Math.atan(Math.tan(hf*Math.PI/360)/a)*180/Math.PI:Math.max(vf,2*Math.atan(Math.tan(41*Math.PI/360)/a)*180/Math.PI);if(mode==='title'&&!land)cam.fov=Math.max(cam.fov,46);
  cam.aspect=a;cam.setViewOffset(st.w,st.h,-st.x,-st.y,W,H);cam.updateProjectionMatrix();P.m.material.uniforms.uH.value=DU.m.material.uniforms.uH.value=st.h*dpr*(land?.5:1);paint()}
function tags(){if(mode!=='battle')return;document.querySelectorAll('.tag').forEach((t,i)=>{const v=V(GX[i],i==1?4.7:4.6,-9).project(cam);const x=(v.x*.5+.5)*W,y=(-v.y*.5+.5)*H;t.style.transform=`translate(${x}px,${y}px) translate(-50%,-100%)`;t.style.opacity=ft>.2?0:1})}
// 縮圖：用同一套模型打棚燈
function thumb(cv,geo,mat,{y=1,z=5,ry=.5,w=300,h=300,fov=30,cy=1}={}){const s=new T.Scene();const o=new T.Mesh(geo,mat);o.rotation.y=ry;o.frustumCulled=false;s.add(o);const c=new T.PerspectiveCamera(fov,w/h,.1,50);c.position.set(0,y,z);c.lookAt(0,cy,0);
  const rt=new T.WebGLRenderTarget(w,h,{samples:4,type:T.UnsignedByteType});const sv=[U.uMoon.value.clone(),U.uFill.value];U.uMoon.value.set(26,24,-14);U.uFill.value=2.1;mat.uniforms.uThumb.value=1;for(let i=0;i<8;i++)lit(i,0,-99,0,1,FIRE,0);lit(0,-2.2,y+.6,2.4,6,[1.2,.9,.7],.8);
  r.setRenderTarget(rt);r.setClearColor(0,0);r.clear();r.render(s,c);const b=new Uint8Array(w*h*4);r.readRenderTargetPixels(rt,0,0,w,h,b);r.setRenderTarget(null);r.setClearColor(0,1);U.uMoon.value.copy(sv[0]);U.uFill.value=sv[1];mat.uniforms.uThumb.value=0;rt.dispose();
  cv.width=w;cv.height=h;const x=cv.getContext('2d'),d=x.createImageData(w,h);for(let j=0;j<h;j++)for(let i=0;i<w;i++){const s=((h-1-j)*w+i)*4,t=(j*w+i)*4,a=b[s+3];for(let k=0;k<3;k++)d.data[t+k]=a?Math.min(255,255*Math.pow(b[s+k]/a,1/2.1)*1.06):0;d.data[t+3]=a}x.putImageData(d,0,0)}
const num=(el,a,b,t)=>{el.textContent=Math.round(a+(b-a)*t)};
function hud(){const f=ft<0?-1:warp(ft),d=DATA[sel];document.body.classList.toggle('busy',f>=0);
  const k=f<0?0:sm(2.55,3.15,f);num($('#mine'),MINE,d.af,k);$('#mine').classList.toggle('pop',k>0&&k<1);const rest=DATA.reduce((s,q,i)=>s+(i===sel?0:q.n),0);num($('#king'),KING,KING+rest,f<0?0:sm(3.1,3.5,f));
  const G2=k>.3?d.n*d.m:0,my={spear:214,horse:38,bow:61};if(k>.3){my.spear-=MINE+G2-d.af;my[d.t]+=G2}const top=Object.keys(my).reduce((a,b)=>my[b]>my[a]?b:a);document.querySelectorAll('#ap .u span').forEach(e=>{const t=e.dataset.t;e.lastChild.textContent=my[t];e.classList.toggle('main',t===top)});const kk=f>3.3,kv={spear:96,horse:168,bow:108};if(kk)DATA.forEach((q,i)=>{if(i!==sel)kv[q.t]+=q.n});document.querySelectorAll('#kp .u span').forEach(e=>{e.lastChild.textContent=kv[e.dataset.t]});const on=f>2.52;$('#mul').classList.toggle('on',on);$('#gain').classList.toggle('on',f>1.75);
  if(f>=0){if(cues<1&&f>=0){cues=1;snd.fight()}if(cues<2&&f>=HIT){cues=2;snd.hit();shake=1}if(cues<3&&f>1.0){cues=3;snd.souls()}if(cues<4&&f>1.75){cues=4;snd.rise()}if(cues<5&&f>2.55){cues=5;snd.stamp();shake=.7}
    fade=f>5.3?sm(5.3,5.6,f):0;if(f>5.65){ft=-1;$('#mul').classList.remove('on')}}else fade=Math.max(0,fade-.05);post.co.uniforms.dk.value=fade}
function pick(i){if(mode!=='battle')return;sel=i;ft=0;cues=0;fade=0;const d=DATA[i];$('#mul b').textContent='×'+d.m;$('#gain b').textContent='+'+(d.n*d.m);document.querySelectorAll('.card').forEach((c,k)=>c.classList.toggle('sel',k===i));snd.on()}
function start(){snd.on();snd.tap();$('#wipe').classList.add('on');setTimeout(()=>{enter()},manual?0:380)}
function enter(){mode='battle';document.body.classList.add('battle');size();time=20;$('#wipe').classList.remove('on')}
document.querySelectorAll('.card').forEach((c,i)=>{c.onclick=()=>pick(i)});$('#go').onclick=start;$('#mute').onclick=()=>{const v=$('#mute').classList.toggle('off');$('#mute').setAttribute('aria-pressed',v);snd.on();snd.mute(v)};
let tt;document.querySelectorAll('.btn').forEach(b=>b.onclick=()=>{snd.on();snd.tap();const t=$('#toast');t.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('on'),1400)});
addEventListener('keydown',e=>{if(mode==='title'&&(e.key==='Enter'||e.key===' ')&&document.activeElement!==$('#go'))start();else if('123'.includes(e.key))pick(+e.key-1)});
document.querySelectorAll('[data-ic]').forEach(e=>{e.innerHTML=svg(e.dataset.ic)});
thumb($('#t0'),GEO.spear,M.mk(COL.spear),{ry:.45,z:6.2,y:1.8,cy:1.72,w:260,h:300,fov:34});thumb($('#t1'),GEO.horse,M.mk({...COL.horse,horse:1}),{ry:.95,z:7,y:1.7,cy:1.68,w:260,h:300,fov:33});thumb($('#t2'),GEO.bow,M.mk(COL.bow),{ry:.75,z:5,y:1.5,cy:1.36,w:260,h:300,fov:33});
thumb($('#tk'),G.kingGeo(),M.mk(),{ry:-.3,z:4.2,y:1.75,cy:1.9,w:260,h:260,fov:23});thumb($('#tn'),necroG,M.mk({team:1}),{ry:.3,z:4,y:1.9,cy:2.08,w:260,h:260,fov:21});
['crown','coffin','pact'].forEach((k,i)=>thumb($('#r'+i),G.relics[k](),M.mk({team:0}),{ry:.35,z:4,y:1.5,cy:[.65,.75,.8][i],w:160,h:160,fov:28}));
addEventListener('resize',size);
const frame=dt=>{step(dt);hud();cam.updateMatrixWorld();tags();post.co.uniforms.tm.value=time;post.render(scene,cam)};
let last=0,slow=0;function loop(t){requestAnimationFrame(loop);if(manual||document.hidden){last=t;return}const dt=Math.min(.05,(t-last)/1000||.016);last=t;frame(dt)}
Promise.all([document.fonts.load('100px Brush','殺一個多'),document.fonts.load('700 20px "Serif TC"','國王')]).then(()=>{logo($('#logo'));size();document.body.classList.add('ready');requestAnimationFrame(loop)});
if(location.hash==='#shot')window.__pv={A,DU,P,post,cam,go(){manual=true},frame,enter,pick,seek(t){while(ft<t)frame(Math.min(.05,t-ft+1e-4))},tris:()=>Object.keys(A).reduce((s,k)=>s+A[k].k*2*GEO[k].attributes.position.count/3,0)|0};
