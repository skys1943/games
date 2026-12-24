import * as T from 'three';
export const rnd=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
export const sm=(a,b,x)=>{x=Math.min(1,Math.max(0,(x-a)/(b-a)));return x*x*(3-2*x)};
const V=(x,y,z)=>new T.Vector3(x,y,z);
// 材質編號：0 鐵 1 旗布 2 骨／膚 3 皮木 4 發光 5 馬 6 法袍 7 金 8 石 9 窗火 10 盾面 11 全黑（眼窩） 12 魂弓 13 旗上圖案
// q 是細緻度：1 近看用，.5 左右給中距離（段數減半、小零件省略）
export class Build{
  constructor(q=1){this.q=q;this.p=[];this.n=[];this.m=[];this.a=[];this.v=[]}
  add(g,mat,part=0,piv=[0,0,0],mx){
    if(mx)g.applyMatrix4(mx);if(g.index)g=g.toNonIndexed();
    const P=g.attributes.position.array,N=g.attributes.normal.array;
    for(let i=0;i<P.length;i++){this.p.push(P[i]);this.n.push(N[i])}
    for(let i=0;i<P.length/3;i++){this.m.push(mat);this.a.push(part);this.v.push(...piv)}return this}
  limb(a,b,r1,r2,mat,part,piv,seg=7,cap=false){if(this.q<1){if(Math.max(r1,r2)<(this.q<.4?.02:.018))return this;seg=Math.max(3,Math.round(seg*this.q))}a=V(...a);b=V(...b);const d=b.clone().sub(a),l=d.length();
    const g=new T.CylinderGeometry(r2,r1,l,seg,1,!cap);
    const q=new T.Quaternion().setFromUnitVectors(V(0,1,0),d.normalize());
    return this.add(g,mat,part,piv,new T.Matrix4().compose(a.add(b).multiplyScalar(.5),q,V(1,1,1)))}
  ball(c,s,mat,part,piv,d=8){let e=Math.max(5,d-2);if(this.q<1){if(mat!==4&&Math.max(...s)<.05||this.q<.4&&Math.max(...s)<.15)return this;d=mat===4?3:Math.max(4,Math.round(d*this.q));e=mat===4?2:Math.max(3,d-1)}return this.add(new T.SphereGeometry(1,d,e),mat,part,piv,new T.Matrix4().compose(V(...c),new T.Quaternion(),V(...s)))}
  box(c,s,mat,part,piv,r=[0,0,0]){if(this.q<.4&&Math.max(...s)<.7)return this;return this.add(new T.BoxGeometry(...s),mat,part,piv,new T.Matrix4().compose(V(...c),new T.Quaternion().setFromEuler(new T.Euler(...r)),V(1,1,1)))}
  cone(c,r,h,mat,part,piv,seg=7,e=[0,0,0]){if(this.q<1)seg=Math.max(3,Math.round(seg*this.q));return this.add(new T.ConeGeometry(r,h,seg,1,true),mat,part,piv,new T.Matrix4().compose(V(...c),new T.Quaternion().setFromEuler(new T.Euler(...e)),V(1,1,1)))}
  tris(arr,mat,part,piv){const g=new T.BufferGeometry();const o=[];for(let i=0;i<arr.length;i+=9){const t=arr.slice(i,i+9);o.push(...t,...t.slice(0,3),...t.slice(6,9),...t.slice(3,6))}
    g.setAttribute('position',new T.Float32BufferAttribute(o,3));g.computeVertexNormals();return this.add(g,mat,part,piv)}
  // 撕裂布幔：上緣與下緣兩排點
  cloak(prof,mat,part,piv,{a0=0,a1=6.283,seg=14,rag=.2,seed=1,cx=0,cz=0,sq=.75}={}){if(this.q<1)seg=Math.max(this.q<.4?4:6,Math.round(seg*this.q));const R=rnd(seed),out=[];const pts=[];
    for(let i=0;i<=seg;i++){const a=a0+(a1-a0)*i/seg,f=1+(i%2?.09:-.07),col=[];prof.forEach(([r,y],k)=>{const last=k===prof.length-1;const yy=last?y+(i%2?rag*R():0):y;const ff=1+(f-1)*k/(prof.length-1)*1.6;col.push([cx+Math.sin(a)*r*ff,yy,cz+Math.cos(a)*r*ff*sq])});pts.push(col)}
    for(let i=0;i<seg;i++)for(let k=0;k<prof.length-1;k++){const a=pts[i][k],b=pts[i+1][k],c=pts[i][k+1],d=pts[i+1][k+1];out.push(...a,...c,...b,...b,...c,...d)}
    return this.tris(out,mat,part,piv)}
  // 用體素估遮蔽：縫隙、腋下、盔沿變暗，外露的稜角偏亮
  bake(cell=.11){const G=new Set(),p=this.p,n=this.n,k=(x,y,z)=>(Math.floor(x/cell)+99)*40000+(Math.floor(y/cell)+99)*200+Math.floor(z/cell)+99;
    for(let i=0;i<p.length;i+=9){const c=[0,1,2].map(a=>(p[i+a]+p[i+3+a]+p[i+6+a])/3);G.add(k(...c));for(let v=0;v<3;v++){const q=i+v*3,r=i+((v+1)%3)*3;G.add(k(p[q],p[q+1],p[q+2]));for(const f of[.33,.66])G.add(k(p[q]+(p[r]-p[q])*f,p[q+1]+(p[r+1]-p[q+1])*f,p[q+2]+(p[r+2]-p[q+2])*f))}}
    const D=[];for(let a=-2;a<=2;a++)for(let b=-2;b<=2;b++)for(let c=-2;c<=2;c++){const l=Math.hypot(a,b,c);if(l>.5&&l<2.6)D.push([a/l,b/l,c/l,l])}
    this.o=[];const M=new Map();for(let i=0;i<p.length;i+=3){const id=[p[i],p[i+1],p[i+2],n[i],n[i+1],n[i+2]].map(v=>v.toFixed(2)).join();let o=M.get(id);if(o===undefined){let s=0,t=0;const bx=p[i]+n[i]*cell*.6,by=p[i+1]+n[i+1]*cell*.6,bz=p[i+2]+n[i+2]*cell*.6;for(const[a,b,c,l]of D){const d=a*n[i]+b*n[i+1]+c*n[i+2];if(d<.25)continue;const w=d/l;t+=w;if(G.has(k(bx+a*l*cell,by+b*l*cell,bz+c*l*cell)))s+=w}o=Math.max(0,1-1.5*s/t);M.set(id,o)}this.o.push(this.a[i/3]===9?o*.42:o)}return this}
  geo(){const g=new T.BufferGeometry();g.setAttribute('aAO',new T.Float32BufferAttribute(this.o||new Float32Array(this.p.length/3).fill(.8),1));g.setAttribute('position',new T.Float32BufferAttribute(this.p,3));g.setAttribute('normal',new T.Float32BufferAttribute(this.n,3));g.setAttribute('aMat',new T.Float32BufferAttribute(this.m,1));g.setAttribute('aPart',new T.Float32BufferAttribute(this.a,1));g.setAttribute('aPiv',new T.Float32BufferAttribute(this.v,3));return g}
}
function man(b,o={}){const y=o.y||0,z=o.z||0,seat=o.seat;const hip=y+.95;
  if(!seat)for(const s of[-1,1]){const pt=s<0?1:2,pv=[s*.11,hip,0];
    b.limb([s*.11,hip,z],[s*.13,y+.5,z+.04],.105,.075,3,pt,pv);b.limb([s*.13,y+.5,z+.04],[s*.14,y+.06,z-.02],.085,.06,0,pt,pv);b.box([s*.14,y+.05,z+.07],[.11,.1,.27],0,pt,pv)}
  b.limb([0,hip-.05,z],[0,hip+.28,z],.17,.15,3);b.limb([0,hip+.24,z],[0,hip+.56,z],.16,.225,o.robe?1:0,0,[0,0,0],8);
  b.ball([0,hip+.56,z],[.235,.09,.15],o.robe?1:0);b.limb([0,hip+.58,z],[0,hip+.7,z],.07,.065,2);
  b.ball([0,hip+.8,z+.01],[.095,.125,.11],2,o.robe?8:0,[0,hip+.72,0]);
  for(const s of[-1,1])b.ball([s*.037,hip+.8,z+.105],[.02,.016,.02],4,o.robe?8:0,[0,hip+.72,0],5);
}
export function spearGeo(q=1){const b=new Build(q);man(b);
  b.cloak([[.17,1.0],[.24,.75],[.27,.5]],1,0,[0,0,0],{rag:.12,seed:3,seg:12});
  b.cone([0,1.93,0],.14,.34,0,0,[0,0,0],8);b.limb([0,1.72,0],[0,1.8,0],.15,.14,0,0,[0,0,0],8);b.box([0,1.74,.13],[.03,.17,.03],0);
  for(const s of[-1,1])b.ball([s*.27,1.52,0],[.13,.1,.14],0);
  b.limb([-.27,1.48,0],[-.34,1.22,.14],.06,.05,3);b.limb([-.34,1.22,.14],[-.24,1.15,.34],.05,.045,0);
  // 塔盾
  const S=[];const sh=(x,y)=>[-.2+x,1.02+y,.46-x*x*1.1];const row=[[.0,.62],[.34,.5],[.36,.0],[.24,-.42],[0,-.72]];
  for(let i=0;i<4;i++){const[a,ay]=row[i],[c,cy]=row[i+1];S.push(...sh(0,ay),...sh(a,ay),...sh(c,cy),...sh(0,ay),...sh(c,cy),...sh(0,cy),...sh(0,ay),...sh(-c,cy),...sh(-a,ay),...sh(0,ay),...sh(0,cy),...sh(-c,cy))}
  b.tris(S,10);b.ball([-.2,1.06,.48],[.09,.09,.06],0);b.box([-.2,1.0,.47],[.045,1.2,.03],0);b.box([-.2,1.2,.44],[.6,.045,.04],0);
  const pv=[.3,1.4,.05];b.limb([.27,1.48,0],[.4,1.2,.05],.06,.05,3,3,pv);b.limb([.4,1.2,.05],[.42,1.3,.3],.05,.045,0,3,pv);
  b.limb([.42,.1,.3],[.42,4.35,.3],.028,.024,3,3,pv,5);b.cone([.42,4.68,.3],.10,.72,0,3,pv,4);b.box([.42,4.32,.3],[.24,.05,.05],0,3,pv);
  b.tris([.42,4.25,.3,.42,3.95,.3,.70,4.02,.24],1,4,[.42,4.1,.3]);
  if(q===1){b.limb([0,1.86,0],[0,1.9,0],.155,.15,7,0,[0,0,0],9);b.limb([0,1.0,0],[0,1.09,0],.2,.19,3,0,[0,0,0],9);b.box([0,1.05,.17],[.09,.09,.04],7);for(const s of[-1,1]){b.limb([s*.27,1.46,0],[s*.29,1.5,0],.155,.14,7,0,[0,0,0],8);b.limb([s*.13,.52,.03],[s*.13,.6,.05],.1,.09,0,s<0?1:2,[s*.11,.95,0],6)}b.tris([0,2.1,.05,0,2.32,-.1,0,1.9,-.2, 0,2.1,.05,0,1.9,-.2,0,1.86,-.12],1)}
  return b.bake().geo()}
export function bowGeo(q=1){const b=new Build(q);man(b,{robe:1});
  b.cloak([[.2,1.45],[.25,1.0],[.36,.42],[.42,.18]],1,4,[0,1.4,0],{a0:1.1,a1:5.18,rag:.3,seed:5,seg:12});
  b.cloak([[.03,2.02],[.14,1.93],[.165,1.75],[.24,1.5],[.33,1.38]],1,7,[0,1.52,0],{a0:.55,a1:5.73,rag:.05,seed:4,seg:12,sq:1});
  b.limb([.1,1.0,-.26],[-.2,1.62,-.24],.08,.095,3);for(let i=0;i<4;i++)b.limb([-.2+i*.03,1.6,-.24],[-.27+i*.05,1.86,-.24],.012,.02,2,0,[0,0,0],4);
  // 大弓側面朝外：不管從前從後看都是一個發亮的 D
  const pv=[0,1.48,0],B=(a)=>[-.40-.46*(1-a*a),1.42+a*1.16,.24];
  b.limb([-.22,1.48,0],[-.55,1.44,.16],.065,.05,3,3,pv);b.limb([-.55,1.44,.16],B(0),.05,.045,2,3,pv);b.limb([.24,1.48,0],[.16,1.36,.24],.06,.05,3,3,pv);b.limb([.16,1.36,.24],[-.30,1.42,.24],.05,.045,0,3,pv);
  const N=q<.4?4:q<1?6:12;let prev=null;for(let i=0;i<=N;i++){const a=(i/N-.5)*2,p=B(a),r=.056-.026*Math.abs(a);if(prev)b.limb(prev,p,r,r,12,3,pv,5);prev=p}
  b.limb(B(-1),[-.32,1.42,.24],.019,.019,12,3,pv,3);b.limb(B(1),[-.32,1.42,.24],.019,.019,12,3,pv,3);
  if(q===1){b.limb([0,1.0,0],[0,1.08,0],.2,.195,3,0,[0,0,0],9);b.box([.05,1.04,.17],[.08,.08,.04],7);b.limb([.17,1.5,.12],[-.14,1.05,.17],.03,.03,3);b.limb([-.38,1.46,.08],[-.55,1.44,.16],.068,.058,0,3,pv,7)}
  return b.bake().geo()}
export function horseGeo(q=1){const b=new Build(q);
  b.ball([0,1.22,-.1],[.33,.37,.82],5,0,[0,0,0],12);b.ball([0,1.3,.52],[.3,.38,.36],5,0,[0,0,0],10);b.ball([0,1.32,-.66],[.33,.36,.36],5,0,[0,0,0],10);
  b.limb([0,1.4,.62],[0,2.0,1.08],.26,.15,5,0,[0,0,0],9);b.limb([0,2.06,1.04],[0,1.7,1.46],.15,.085,5,0,[0,0,0],8);b.ball([0,1.68,1.47],[.09,.09,.1],5);
  b.limb([0,2.12,1.09],[0,1.76,1.5],.12,.07,0,0,[0,0,0],6);b.cone([0,2.0,1.36],.03,.3,0,0,[0,0,0],5,[1.1,0,0]);
  for(const s of[-1,1]){b.cone([s*.08,2.24,1.0],.04,.18,5);b.ball([s*.1,1.98,1.2],[.028,.025,.03],4,0,[0,0,0],5)}
  b.tris([0,2.26,.98,0,1.65,.5,0,1.85,.42, 0,2.26,.98,0,1.85,.42,0,2.2,.72],3,4,[0,1.6,.6]);
  b.limb([0,1.45,-.98],[0,1.25,-1.25],.07,.1,3,4,[0,1.45,-.98],6);b.limb([0,1.25,-1.25],[0,.55,-1.32],.1,.02,3,4,[0,1.45,-.98],6);
  for(const s of[-1,1])for(const f of[0,1]){const z=f?.55:-.68,pt=(s>0)===(f>0)?5:6,pv=[s*.2,1.1,z];
    b.limb([s*.2,1.15,z],[s*.21,.62,z+(f?.06:.0)],.13,.075,5,pt,pv);b.limb([s*.21,.62,z+(f?.06:0)],[s*.21,.1,z-.04],.062,.05,5,pt,pv);b.cone([s*.21,.08,z],.09,.18,0,pt,pv)}
  // 馬衣
  b.cloak([[.36,1.5],[.43,1.15],[.47,.72]],1,0,[0,0,0],{sq:2.35,cz:-.08,rag:.16,seed:8,seg:20});
  b.box([0,1.62,-.1],[.42,.1,.55],3);
  man(b,{y:.72,z:-.08,seat:1});
  for(const s of[-1,1]){b.limb([s*.16,1.68,-.08],[s*.4,1.36,.16],.11,.09,0);b.limb([s*.4,1.36,.16],[s*.42,.92,.02],.085,.06,0);b.ball([s*.29,2.24,-.08],[.15,.12,.16],0)}
  b.limb([0,2.42,-.08],[0,2.62,-.07],.15,.12,0,0,[0,0,0],8);b.ball([0,2.62,-.07],[.125,.09,.13],0);b.tris([0,2.72,.06,0,3.02,-.16,0,2.68,-.5, 0,2.72,.06,0,2.68,-.5,0,2.55,-.24],1,0);
  b.cloak([[.2,2.26],[.32,1.75],[.44,1.25]],1,4,[0,2.2,-.1],{a0:1.9,a1:4.4,cz:-.14,rag:.35,seed:9,seg:9,sq:1.5});
  const pv=[.34,2.1,0];b.limb([.3,2.24,-.08],[.44,1.96,.02],.065,.055,0,3,pv);b.limb([.44,1.96,.02],[.44,1.98,.3],.055,.05,0,3,pv);
  b.limb([.44,1.3,-.5],[.44,3.7,1.6],.035,.022,3,3,pv,5);b.limb([.44,1.88,.02],[.44,2.0,.12],.1,.04,0,3,pv);b.cone([.44,3.86,1.74],.06,.42,0,3,pv,4,[.72,0,0]);
  b.tris([.44,3.6,1.5,.44,3.2,1.16,.6,2.95,1.95-.95],1,4,[.44,3.4,1.3]);
  b.ball([-.36,1.95,.12],[.07,.3,.24],10,0,[0,0,0],8);
  if(q===1){b.limb([0,1.62,.74],[0,1.72,.82],.225,.21,7,0,[0,0,0],9);b.limb([0,2.44,-.08],[0,2.48,-.08],.158,.155,7,0,[0,0,0],9);for(const s of[-1,1]){b.limb([s*.08,1.8,1.42],[s*.25,1.98,.35],.014,.014,3,0,[0,0,0],4);b.limb([s*.4,1.34,.17],[s*.4,1.44,.1],.12,.11,7,0,[0,0,0],6)}}
  return b.bake().geo()}
// 軍旗：槍＝直長方旗、騎＝燕尾橫旗、弓＝三角旗，正反面都有兵種圖案
export function bannerGeo(t){const b=new Build();b.limb([0,0,0],[0,6.3,0],.055,.045,3,0,[0,0,0],6);b.cone([0,6.5,0],.10,.42,7,0,[0,0,0],4);const P={spear:[[0,6.1],[0,3.3],[.62,2.95],[1.24,3.3],[1.24,6.1]],horse:[[0,6.1],[0,4.4],[2.5,4.2],[1.8,5.22],[2.5,6.25]],bow:[[0,6.2],[0,4.0],[2.4,5.1]]}[t];
  const flat=(p,z,m)=>{const s=new T.Shape();p.forEach(([x,y],i)=>i?s.lineTo(x,y):s.moveTo(x,y));const g=new T.ShapeGeometry(s);g.translate(0,0,z);b.add(g,m)};flat(P,0,1);
  const E={spear:[[.62,5.75],[.92,5.05],[.71,5.05],[.71,3.65],[.53,3.65],[.53,5.05],[.32,5.05]],horse:[[.35,4.6],[.42,5.1],[.2,5.0],[.08,5.2],[.55,5.75],[.7,5.98],[.85,5.72],[1.25,5.4],[1.35,4.6]],bow:[[.2,4.5],[.75,4.72],[.98,5.0],[1.45,5.0],[1.45,4.88],[1.75,5.1],[1.45,5.32],[1.45,5.2],[.98,5.2],[.75,5.48],[.2,5.7],[.6,5.35],[.75,5.1],[.6,4.85]]}[t];for(const z of[-.05,.05])flat(E,z,13);return b.geo()}
export function necroGeo(){const b=new Build();
  b.cloak([[.13,1.72],[.27,1.55],[.3,1.15],[.4,.6],[.62,.02]],6,4,[0,1.6,0],{rag:.12,seed:21,seg:26,sq:.85});
  b.cloak([[.2,1.66],[.4,1.5],[.5,1.0],[.66,.45],[.82,.12]],6,4,[0,1.6,0],{a0:.75,a1:5.53,rag:.4,seed:22,seg:22,cz:-.05});
  b.cloak([[.03,2.13],[.12,2.06],[.165,1.88],[.17,1.72],[.3,1.55]],6,0,[0,0,0],{a0:.75,a1:5.53,rag:.02,seed:23,seg:16,sq:1.05});
  // 骷髏臉：顱骨、顴骨、下顎、深眼窩、鼻洞、齒列；part 9 是兜帽裡的陰影
  {const O=[0,0,0];b.ball([0,1.885,.03],[.088,.098,.1],2,9,O,16);b.ball([0,1.835,.075],[.062,.055,.055],2,9,O,10);b.limb([0,1.80,.075],[0,1.742,.082],.052,.036,2,9,O,10,true);
   for(const s of[-1,1]){b.ball([s*.052,1.845,.098],[.026,.016,.022],2,9,O,8);b.ball([s*.036,1.878,.112],[.025,.027,.022],11,9,O,9);b.ball([s*.036,1.876,.133],[.0085,.0085,.006],4,0,O,6);b.limb([s*.012,1.913,.128],[s*.062,1.905,.108],.011,.006,2,9,O,5)}
   b.cone([0,1.838,.126],.013,.034,11,9,O,3);b.box([0,1.795,.124],[.066,.007,.012],11,9);for(let i=-2;i<=2;i++)b.box([i*.014,1.795,.126],[.0035,.03,.010],11,9)}
  // 骨角冠
  for(const s of[-1,1]){let p=[s*.135,2.02,-.05];[[.24,2.16,-.06,.03],[.32,2.36,-.04,.024],[.28,2.6,.02,.015],[.2,2.74,.05,.006]].forEach(([x,y,z,r],i)=>{const q=[s*x,y,z];b.limb(p,q,r+.009,r,2,0,[0,0,0],6);p=q;if(i==1){b.limb(q,[s*.46,2.5,0],.02,.005,2)}if(i==0)b.limb(q,[s*.38,2.2,.02],.02,.005,2)})
   b.ball([s*.31,1.56,0],[.16,.1,.15],2,0,[0,0,0],9);for(let i=0;i<3;i++)b.cone([s*(.33+i*.05),1.66-i*.03,-.04+i*.03],.025,.2,2,0,[0,0,0],5,[0,0,-s*(.3+i*.35)])}
  b.limb([.3,1.52,0],[.5,1.3,.18],.1,.09,6);b.limb([.5,1.3,.18],[.62,1.46,.36],.09,.06,6);b.ball([.63,1.48,.37],[.045,.05,.045],2);
  b.limb([.6,0,.38],[.66,2.35,.38],.024,.02,3,0,[0,0,0],6);b.ball([.67,2.46,.38],[.085,.11,.1],2,0,[0,0,0],10);for(const s of[-1,1]){b.ball([.67+s*.034,2.46,.47],[.02,.022,.016],4,0,[0,0,0],6);let p=[.67+s*.05,2.36,.38];[[.2,2.5],[.24,2.72],[.12,2.95]].forEach(([x,y])=>{const q=[.67+s*x,y,.38];b.limb(p,q,.022,.013,2,0,[0,0,0],5);p=q})}
  b.ball([.67,2.72,.38],[.075,.1,.075],4,0,[0,0,0],8);b.cone([.67,2.88,.38],.06,.22,4,0,[0,0,0],8);
  b.limb([-.3,1.52,0],[-.52,1.26,.16],.1,.09,6);b.limb([-.52,1.26,.16],[-.62,1.2,.46],.09,.06,6);for(let i=0;i<5;i++)b.limb([-.62,1.2,.46],[-.72+i*.05,1.3+(i%2)*.02,.58],.016,.006,2,0,[0,0,0],4);
  return b.bake().geo()}
export function kingGeo(){const b=new Build();
  b.cloak([[.16,1.75],[.62,1.55],[.8,1.0],[1.05,-.3]],6,0,[0,0,0],{seg:28,rag:.1,seed:31,sq:.6});
  b.limb([0,1.0,.1],[0,1.55,.1],.3,.42,0,0,[0,0,0],10);
  for(const s of[-1,1]){b.ball([s*.56,1.56,.02],[.27,.2,.25],0,0,[0,0,0],12);b.ball([s*.64,1.42,.04],[.24,.16,.24],0,0,[0,0,0],12);for(let i=0;i<3;i++)b.cone([s*(.48+i*.12),1.78-i*.05,0],.045,.3,0,0,[0,0,0],5,[0,0,-s*(.15+i*.3)])
   b.limb([s*.62,1.4,.05],[s*.6,.95,.3],.13,.11,0);b.limb([s*.6,.95,.3],[s*.1,.82,.5],.11,.09,0)}
  b.limb([0,1.62,.03],[0,1.75,.03],.14,.13,0);b.ball([0,1.92,.04],[.165,.21,.18],0,0,[0,0,0],14);b.box([0,1.83,.2],[.05,.24,.05],0);b.cone([0,1.73,.13],.13,.24,0,0,[0,0,0],6,[Math.PI,0,0]);
  for(const s of[-1,1])b.box([s*.07,1.93,.205],[.105,.04,.03],4,0,[0,0,0],[0,0,s*.22]);
  b.limb([0,2.02,.03],[0,2.1,.03],.2,.21,7,0,[0,0,0],12);for(let i=0;i<9;i++){const a=i/9*6.283;const h=i%2?.24:.4;b.cone([Math.sin(a)*.2,2.1+h/2,.03+Math.cos(a)*.2],.05,h,7,0,[0,0,0],4)}
  b.box([0,.2,.56],[.13,1.5,.05],0);b.box([0,.98,.56],[.62,.08,.1],7);b.limb([0,1.0,.56],[0,1.3,.56],.035,.035,3);b.ball([0,1.34,.56],[.07,.07,.07],7);
  return b.bake(.09).geo()}
export function castleGeo(){const b=new Build(),R=rnd(77);
  const tower=(x,z,r,h,sp)=>{b.limb([x,0,z],[x,h,z],r*1.12,r,8,0,[0,0,0],10);b.limb([x,h,z],[x,h+r*.5,z],r*1.05,r*1.28,8,0,[0,0,0],10);for(let i=0;i<8;i++){const a=i/8*6.28;b.box([x+Math.sin(a)*r*1.18,h+r*.7,z+Math.cos(a)*r*1.18],[r*.4,r*.5,r*.4],8)}if(sp)b.cone([x,h+r*.5+sp/2,z],r*1.02,sp,8,0,[0,0,0],9);
    for(let i=0;i<h/2.2;i++)if(R()<.75){const a=(R()-.5)*1.8;b.box([x+Math.sin(a)*r*1.03,1.5+i*2.1,z+Math.cos(a)*r*1.03],[.26,.75,.26],9)}
    if(sp){b.limb([x,h+sp,z],[x,h+sp+3,z],.06,.04,3);b.tris([x,h+sp+3,z,x,h+sp+1.7,z,x+2.6,h+sp+2.2,z],1,4,[x,h+sp+2,z])}};
  tower(0,-3,2.6,17,9);tower(-4.2,-1,1.7,13,7);tower(4.4,-1,1.9,11,6.5);tower(-8.5,1,1.9,8.5,5.5);tower(8.8,1,1.7,9.5,6);tower(-14,2,2,6.5,0);tower(14,2,2,6.5,0);tower(-2.4,2,1.1,9,5);tower(2.2,2.6,1.2,7.5,4.5);tower(-21,2,1.8,5.6,4);tower(21,2,1.8,5.6,4);
  for(const[x0,x1,h]of[[-21,-14,4],[-14,-8.5,5],[-8.5,8.8,6],[8.8,14,5],[14,21,4]]){b.box([(x0+x1)/2,h/2,2],[x1-x0,h,1.6],8);for(let x=x0+.5;x<x1;x+=1.1)b.box([x,h+.35,2.6],[.6,.8,.5],8);for(let x=x0+1;x<x1;x+=2.3)if(R()<.6)b.box([x,h+.2,2.95],[.2,.35,.2],9)}
  b.box([0,2,2.95],[3,4,.3],3);b.box([0,1.7,3.15],[1.7,3.1,.1],9);b.ball([0,-4,0],[34,6,11],8,0,[0,0,0],14);return b.geo()}
export function treeGeo(seed){const b=new Build(),R=rnd(seed);const go=(p,d,l,r,n)=>{let q=p;for(let i=0;i<3;i++){const e=[q[0]+d[0]*l/3,q[1]+d[1]*l/3,q[2]+d[2]*l/3];b.limb(q,e,r*(1-i*.17),r*(.83-i*.17),3,0,[0,0,0],n>3?6:n>1?4:3);q=e;d=[d[0]+(R()-.5)*.5,d[1]+(R()-.35)*.25,d[2]+(R()-.5)*.35]}
   if(n>0)for(let i=0;i<(n>2?3:2);i++)go(q,[d[0]*.6+(R()-.5)*1.7,.35+R()*.55,(R()-.5)*.8],l*(.62+R()*.2),r*.52,n-1)};go([0,-.2,0],[(R()-.5)*.4,1,0],3,.32,5);return b.geo()}
export function debrisGeo(seed,zone){const b=new Build(),R=rnd(seed);
  for(let i=0;i<150;i++){const[x,z]=zone(R),s=.06+R()*R()*.35;const g=new T.IcosahedronGeometry(s,0);g.scale(1+R(),.6,1);g.rotateY(R()*6);g.translate(x,s*.15,z);b.add(g,8)}
  for(let i=0;i<30;i++){const[x,z]=zone(R),t=(R()-.5)*.8,u=(R()-.5)*.6,h=.9+R()*1.6;if(R()<.5){b.limb([x,-.1,z],[x+t*h,h,z+u*h],.025,.02,3,0,[0,0,0],4);b.cone([x+t*h,h+.1,z+u*h],.05,.3,0,0,[0,0,0],4)}else{b.limb([x,-.1,z],[x+t,.85,z+u],.012,.05,0,0,[0,0,0],4);b.limb([x+t-.18,.86,z+u],[x+t+.18,.84,z+u],.025,.025,0);b.limb([x+t,.85,z+u],[x+t*1.25,1.08,z+u*1.25],.02,.02,3)}}
  for(let i=0;i<34;i++){const[x,z]=zone(R);b.ball([x,.08,z],[.1,.1,.12],2,0,[0,0,0],5);b.limb([x+.2,.04,z],[x+.6,.05,z+.2],.03,.03,2)}
  for(let i=0;i<120;i++){const[x,z]=zone(R);const t=[];for(let k=0;k<4;k++){const a=R()*6,l=.15+R()*.35;t.push(x+k*.05,0,z,x+k*.05+.04,0,z,x+k*.05+Math.sin(a)*.2,l,z+Math.cos(a)*.15)}b.tris(t,3,0)}
  return b.geo()}
export function graveGeo(){const b=new Build();b.box([0,.6,0],[.8,1.3,.2],8);b.limb([0,1.22,-.1],[0,1.22,.1],.4,.4,8,0,[0,0,0],14,true);b.box([0,.95,.11],[.09,.6,.03],3);b.box([0,1.08,.11],[.36,.09,.03],3);b.box([0,.04,.0],[1.1,.16,.5],8);return b.geo()}
export const relics={crown(){const b=new Build();b.limb([0,.3,0],[0,.75,0],.55,.62,7,0,[0,0,0],16,true);for(let i=0;i<8;i++){const a=i/8*6.283;b.cone([Math.sin(a)*.6,1.1,Math.cos(a)*.6],.17,.75,7,0,[0,0,0],4);b.cone([Math.sin(a+.4)*.55,.16,Math.cos(a+.4)*.55],.09,.34,2,0,[0,0,0],5,[Math.PI,0,0])}b.ball([0,.55,.6],[.13,.13,.08],4);return b.geo()},
 coffin(){const b=new Build();const sh=new T.Shape();[[-.3,1.5],[.3,1.5],[.5,1.05],[.28,0],[-.28,0],[-.5,1.05]].forEach(([x,y],i)=>i?sh.lineTo(x,y):sh.moveTo(x,y));b.add(new T.ExtrudeGeometry(sh,{depth:.34,bevelSize:.05,bevelThickness:.05,bevelSegments:1}),3);b.box([0,.95,.42],[.1,.85,.06],7);b.box([0,1.12,.42],[.45,.1,.06],7);for(const s of[-1,1])b.ball([s*.33,.5,.4],[.05,.05,.04],0);return b.geo()},
 spite(){const b=new Build();let p=[-.1,.1,0];for(let i=0;i<7;i++){const a=i/6,q=[Math.sin(a*2.6)*.28-.1,.1+a*1.35,0];b.limb(p,q,.1,.09,2,0,[0,0,0],7);b.ball(q,[.17-.05*a,.09,.15],2,0,[0,0,0],8);if(i>0&&i<6)for(const s of[-1,1])b.cone([q[0]+s*.27,q[1]+.05,0],.05,.42,2,0,[0,0,0],5,[0,0,-s*(1.2+a*.2)]);p=q}b.cone([p[0]+.02,p[1]+.2,0],.1,.4,2);b.ball([.05,.75,.16],[.1,.1,.08],4);return b.bake(.08).geo()},
 pact(){const b=new Build();b.cloak([[.5,1.45],[.42,1.1],[.5,.7],[.44,.15]],2,0,[0,0,0],{a0:-1,a1:1,seg:8,sq:.4,rag:.12,seed:6});b.limb([-.52,1.47,.12],[.52,1.47,.12],.09,.09,3);b.ball([.12,.42,.24],[.17,.17,.07],4);for(let i=0;i<4;i++)b.box([0,1.2-i*.17,.22],[.5-i*.06,.035,.03],3);return b.geo()}};
const LIB=`
uniform float uTime;uniform vec3 uMoon;uniform vec3 uFogC;uniform float uFogD;uniform vec4 uLp[8];uniform vec3 uLc[8];uniform float uFill,uEg;
uniform sampler2D uNz;
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return textureLod(uNz,(i+f+.5)/256.,0.).r;}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*ns(p);p=p*2.03+17.;a*=.5;}return s;}
vec3 pts(vec3 p,vec3 n){vec3 s=vec3(0);for(int i=0;i<8;i++){vec3 d=uLp[i].xyz-p;float r=uLp[i].w;float l=length(d);float a=max(0.,1.-l/r);s+=uLc[i]*a*a*(.35+.65*max(0.,dot(n,d/max(l,.01))));}return s;}
`;
export function mats(){
 const nz=new Uint8Array(65536),NR=rnd(5);for(let i=0;i<65536;i++)nz[i]=NR()*255;const nt=new T.DataTexture(nz,256,256,T.RedFormat);nt.wrapS=nt.wrapT=T.RepeatWrapping;nt.minFilter=nt.magFilter=T.LinearFilter;nt.needsUpdate=true;
 const U={uNz:{value:nt},uTime:{value:0},uMoon:{value:V(0,30,-140)},uFogC:{value:new T.Color(.112,.046,.054)},uFogD:{value:.011},uLp:{value:Array.from({length:8},()=>new T.Vector4(0,0,0,1))},uLc:{value:Array.from({length:8},()=>V(0,0,0))},uFill:{value:1},uEg:{value:1}};
 const vs=LIB+`attribute float aMat,aPart,aAO;attribute vec3 aPiv;
 #ifdef INST
 attribute vec4 iP,iA,iB;
 #endif
 varying vec3 vN,vW,vP;varying float vM,vH,vAO;varying vec4 vA;varying float vSeed;uniform float uShadow,uHorse;
 mat3 rx(float a){float c=cos(a),s=sin(a);return mat3(1,0,0,0,c,s,0,-s,c);}mat3 ry(float a){float c=cos(a),s=sin(a);return mat3(c,0,-s,0,1,0,s,0,c);}mat3 rz(float a){float c=cos(a),s=sin(a);return mat3(c,s,0,-s,c,0,0,0,1);}
 void main(){vec3 p=position,n=normal;vM=aMat;vH=p.y;vP=p;vAO=aAO;
 #ifdef INST
  vec4 P=iP,A=iA,B=iB;
 #else
  vec4 P=vec4(0),A=vec4(0),B=vec4(0,0,0,1);A.x=UTEAM;
 #endif
  // A: 陣營, 倒地, 步伐, 魂光  B: 放平武器, 亂數, 相位, 縮放
  float sw=sin(B.z)*A.z;float an=0.;vSeed=B.y;
  if(aPart>.5&&aPart<1.5)an=sw*.7;else if(aPart>1.5&&aPart<2.5)an=-sw*.7;else if(aPart>2.5&&aPart<3.5)an=B.x*(uHorse>.5?.62:1.15);else if(aPart>4.5&&aPart<5.5)an=sw*.95;else if(aPart>5.5&&aPart<6.5)an=-sw*.95;
  if(aPart>3.5&&aPart<4.5){vec3 d=p-aPiv;float k=length(d)*.16;p.x+=sin(uTime*2.6+d.y*2.+B.y*20.+d.x*3.)*k*.55;p.z+=sin(uTime*2.1+d.y*2.5+B.y*9.)*k*.6-A.z*k*1.2;}
  else if(an!=0.){mat3 m=rx(an);p=m*(p-aPiv)+aPiv;n=m*n;}
  if(aPart>6.5&&aPart<7.5)p=mix(p,aPiv+(p-aPiv)*vec3(1.05,.16,1.05),step(.5,A.x)); // 亡靈掀掉兜帽，露出頭骨
  else if(aPart>7.5&&aPart<8.5)p=mix(p,aPiv+(p-aPiv)*1.5,step(.5,A.x));
  p.y+=abs(sin(B.z))*A.z*.09;p.x+=sin(uTime*1.3+B.y*30.)*.012*p.y;
  p*=B.w;
  if(A.y>.001){float s=B.y>.5?1.:-1.;mat3 m=uHorse>.5?rz(A.y*1.45*s):ry((B.y-.5)*1.6)*rx(-A.y*1.5);p=m*p;n=m*n;p.y+=A.y*(uHorse>.5?.3:.16);}
  mat3 r=ry(P.w);p=r*p;n=r*n;p+=P.xyz;vec4 w=modelMatrix*vec4(p,1.);vN=normalize(mat3(modelMatrix)*n);vW=w.xyz;vA=A;
  if(uShadow>.5){vec3 L=normalize(vec3(uMoon.x*.35-w.x*.6,38.,-52.));w.xyz-=L*(max(w.y,0.)/L.y);w.y=.025;vW=w.xyz;}
  gl_Position=projectionMatrix*viewMatrix*w;}`;
 const fs=LIB+`varying vec3 vN,vW,vP;varying float vM,vH,vAO;varying vec4 vA;varying float vSeed;uniform float uShadow,uThumb,uFogK;uniform vec3 uE,uG;
 vec3 env(vec3 r){float h=r.y;vec3 c=mix(vec3(.30,.075,.05),vec3(.075,.09,.16),smoothstep(.0,.65,h));c=mix(c,vec3(.02,.014,.018),smoothstep(.02,-.18,h));return c+vec3(.85,.30,.15)*exp(-h*h*26.)*.55;}
 void main(){float dist=length(cameraPosition-vW);float fg=(1.-exp(-dist*uFogD-max(0.,dist-30.)*uFogD*.5))*uFogK;
  if(uShadow>.5){gl_FragColor=vec4(.004,.003,.008,.5*(1.-fg));return;}
  if(vM>10.5&&vM<11.5){gl_FragColor=vec4(.006,.004,.008,1.);return;}
  vec3 n=normalize(vN),v=normalize(cameraPosition-vW);if(dot(n,v)<0.)n=-n;
  bool stone=vM>7.5&&vM<8.5;float near=uThumb>.5?1.:1.-smoothstep(9.,30.,dist);
  vec3 P=vP+vSeed*7.;float g1=ns(P.xy*9.+P.z*7.),g2=mix(.5,ns(P.yz*23.+P.x*19.),.25+.75*near);
  if(stone)n=normalize(n+(vec3(ns(vW.xy*6.+vW.z*5.),ns(vW.yz*6.+3.),ns(vW.zx*6.+7.))-.5)*.5);
  float t=clamp(vA.x,0.,1.);t=smoothstep(0.,.12,t*1.15-(vH/3.2)*.5-g1*.15+(t>.99?1.:0.));
  vec3 c;float em=0.,metal=0.,spw=20.,spk=0.,sheen=0.,wrap=0.;float ao=mix(.30,1.,vAO);
  if(vM<.5||vM>6.5&&vM<7.5){ // 鐵／金：拉絲、鏽、稜角磨亮
    float sc=mix(.5,ns(vec2(P.x*13.+P.z*13.,P.y*90.)),near),rs=smoothstep(.52,.78,g1*.6+g2*.4+(1.-vAO)*.25);
    bool au=vM>6.5;c=au?vec3(.60,.35,.11):mix(vec3(.19,.17,.18),vec3(.15,.20,.22),t);
    float wear=smoothstep(.72,1.,vAO)*smoothstep(.35,.7,g2)*(.3+.7*near);c=mix(c,au?vec3(.95,.68,.32):vec3(.50,.47,.46),wear*.6);
    c=mix(c,au?vec3(.16,.08,.03):mix(vec3(.17,.065,.03),vec3(.06,.13,.11),t),rs*.8);c*=.72+.5*sc;
    metal=(1.-rs*.85)*(.5+.5*sc);spw=mix(16.,46.,sc);spk=metal*(au?1.1:.75);n=normalize(n+(vec3(g1,g2,sc)-.5)*.22*near);}
  else if(vM>11.5&&vM<12.5){c=mix(vec3(1.9,.80,.22),vec3(.85,1.9,.55),t)*.8;em=1.;}
  else if(vM>12.5){c=mix(vec3(.95,.72,.45),vec3(.72,.92,.80),t);}
  else if(vM<1.5||vM>9.5){ // 布：直向皺褶、織紋、下襬磨損；盾面另加鐵邊與紋章
    c=mix(uE,uG,t);float fold=ns(vec2(P.x*17.+P.z*13.,P.y*1.6+3.));float wv=sin(vP.x*260.+vP.z*260.)*sin(vP.y*260.);wv*=near*(1.-clamp(fwidth(vP.y)*120.,0.,1.));
    if(t>.5&&vM<1.5&&uThumb<.5&&ns(P.xy*8.+P.z*8.)>mix(.60,.93,smoothstep(.35,1.5,vP.y)))discard;c=mix(c,vec3(.13,.11,.085),t*step(.6,fract(vSeed*13.7))*.4);c*=.50+.75*fold;c*=1.+wv*.16;float wr=smoothstep(.62,.82,g1);c=mix(c,vec3(dot(c,vec3(.4)))*1.25+.02,wr*.45);
    n=normalize(n+vec3(fold-.5,0.,g2-.5)*.7);sheen=1.;wrap=.35;
    if(vM>9.5){vec2 q=vec2(vP.x+.2,vP.y-1.04);float b=max(abs(q.x)/(.36-max(0.,-q.y)*.34),abs(q.y+.05)/.63);float rim=smoothstep(.80,.84,b);float em1=max(smoothstep(.055,.04,abs(q.x)),smoothstep(.055,.04,abs(q.y-.14)));
      vec3 bone=mix(vec3(.62,.44,.26),vec3(.52,.62,.54),t);c=mix(c*(.8+.4*g2),bone*(.55+.5*g1),em1*.75*smoothstep(.3,.5,g2+.15));c=mix(c,vec3(.25,.235,.23)*(.6+.8*g2),rim);sheen=1.-rim;spk=rim*.5;metal=rim*.5;
      float cut=smoothstep(.02,.0,abs(q.x*.7+q.y*.6-.1+.05*g1))+smoothstep(.012,.0,abs(q.x*.9-q.y*.5+.06));c*=1.-.6*min(1.,cut);}}
  else if(vM<2.5){ // 骨／膚：裂縫、陳年黃漬
    c=mix(vec3(.42,.25,.18),vec3(.74,.70,.55),t);float cr=smoothstep(.055,.0,abs(ns(P.xy*15.+P.z*11.)-.5));c*=1.-cr*.55*max(t,.3);c=mix(c,vec3(.30,.20,.10),smoothstep(.5,.85,g1)*.55);wrap=.45;ao*=ao;c*=mix(.35,1.,smoothstep(.0,.55,vAO));}
  else if(vM<3.5){float gr=ns(vec2(P.x*40.+P.z*40.,P.y*5.));c=mix(vec3(.125,.072,.045),vec3(.085,.075,.066),t)*(.55+.85*gr);c=mix(c,vec3(.27,.18,.12),smoothstep(.8,1.,vAO)*smoothstep(.55,.8,g2)*.6*near);spk=.10;spw=9.;}
  else if(vM<4.5){c=mix(vec3(3.4,1.05,.16),vec3(.35,3.2,2.35),t);em=1.;}
  else if(vM<5.5){float hr=ns(vec2(P.z*50.+P.x*20.,P.y*14.));float rib=.5+.5*sin(vP.z*26.);c=mix(vec3(.12,.072,.058)*(.6+.8*hr),vec3(.27,.29,.26)*(.35+.5*g1+.35*rib*smoothstep(1.7,1.2,vP.y)),t);spk=.22*(1.-t);spw=14.;wrap=.2;}
  else if(vM<6.5){float fold=ns(vec2(P.x*15.+P.z*12.,P.y*1.3));c=vec3(.052,.058,.090)*(.45+1.1*fold);c=mix(c,vec3(.14,.12,.11),smoothstep(.45,.0,vP.y)*g1*.7);n=normalize(n+vec3(fold-.5,0.,g2-.5)*.7);sheen=.9;wrap=.3;}
  else if(vM<8.5)c=vec3(.13,.115,.13)*(.55+.9*fbm(vW.xy*1.3+vW.z));
  else{c=vec3(3.2,1.1,.25)*(.7+.5*sin(uTime*3.+vW.x*9.+vW.y*5.));em=1.;}
  vec3 L=normalize(uMoon-vW);float nl=dot(n,L);float ndv=clamp(dot(n,v),0.,1.);vec3 K=normalize(vec3(-.55,.75,.75));float nk=max(0.,(dot(n,K)+wrap)/(1.+wrap));
  vec3 lit=c*ao*(vec3(.13,.15,.24)*(.55+.45*n.y)+uFill*vec3(.62,.70,1.0)*nk*nk*.62)*(1.-metal*.45);
  lit+=c*vec3(2.0,.55,.27)*max(0.,(nl+wrap*.5)/(1.+wrap*.5))*.75*mix(.6,1.,ao);
  float rk=pow(1.-ndv,3.4)*smoothstep(-.25,.5,nl+.25)*mix(.35,1.,ao)*(.55+.9*g2);lit+=mix(vec3(2.5,.66,.30),vec3(1.7,1.0,.78),t)*rk*mix(.62,.42,t);
  lit+=c*sheen*pow(1.-ndv,2.5)*(vec3(.55,.60,.85)*uFill*.9+vec3(.9,.3,.2)*max(0.,nl+.4));
  vec3 pl=pts(vW,n);lit+=c*pl*1.7*mix(.5,1.,ao)+pl*pow(1.-ndv,3.)*.22;
  if(metal>0.){vec3 r=reflect(-v,n);lit+=env(r)*(uThumb>.5?1.9:1.3)*metal*ao*mix(vec3(1),c*3.,.45)+pl*metal*.10;}
  lit+=spk*ao*(vec3(1.7,.6,.36)*pow(max(dot(n,normalize(L+v)),0.),spw)+vec3(.62,.74,1.)*uFill*.75*pow(max(dot(n,normalize(K+v)),0.),spw));
  if(uThumb<.5)lit*=mix(.30,1.,smoothstep(-.1,1.5,vW.y));
  if(uThumb<.5&&em<.5)lit*=mix(1.,(.62+.5*fract(vSeed*7.3))*mix(.22,1.12,smoothstep(.5,1.75,vH))*mix(.62,1.05,smoothstep(21.,12.,dist)),t*step(.001,vSeed));
  float edge=smoothstep(.0,.5,vA.x)*(1.-smoothstep(.55,1.,vA.x));
  lit+=vec3(.1,1.5,1.05)*(vA.w*(.10+1.1*pow(1.-ndv,2.))+edge*g1*1.6*uEg);
  if(em>.5)lit=c*(.8+.25*sin(uTime*9.+vSeed*50.))*(1.-vA.y*.95*(1.-t));
  vec3 fc=uFogC*(1.+.9*max(0.,dot(-v,normalize(uMoon-cameraPosition))));
  gl_FragColor=vec4(mix(lit,fc,uThumb>.5?0.:fg*(em>.5?.55:1.)),1.);if(uThumb>.5)gl_FragColor.rgb/=max(1.,max(gl_FragColor.r,max(gl_FragColor.g,gl_FragColor.b)));}`;
 const mk=(o={})=>new T.ShaderMaterial({uniforms:{...U,uShadow:{value:o.shadow?1:0},uHorse:{value:o.horse?1:0},uThumb:{value:0},uFogK:{value:o.fogK??1},uE:{value:V(...(o.e||[.55,.045,.035]))},uG:{value:V(...(o.g||[.04,.32,.29]))}},defines:{...(o.inst?{INST:1}:{}),UTEAM:(o.team||0).toFixed(1)},vertexShader:vs,fragmentShader:fs,side:T.DoubleSide,transparent:!!o.shadow,depthWrite:!o.shadow});
 const ground=new T.ShaderMaterial({uniforms:U,vertexShader:`varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
 fragmentShader:LIB+`varying vec3 vW;float H(vec2 p){return fbm(p*.55)*1.1+fbm(p*2.6)*.35+ns(p*9.)*.06;}
 void main(){vec2 p=vW.xz;float d=length(cameraPosition-vW);float e=.03+d*.004;float h=H(p);vec3 n=normalize(vec3(h-H(p+vec2(e,0)),e*1.5,h-H(p+vec2(0,e))));
  float wet=smoothstep(.62,.42,h)*smoothstep(.35,.6,fbm(p*.16+3.));n=normalize(mix(n,vec3(0,1,0),wet*.9));
  vec3 c=mix(vec3(.085,.062,.058),vec3(.17,.12,.10),smoothstep(.4,1.1,h));c=mix(c,vec3(.02,.018,.024),wet);
  vec3 v=normalize(cameraPosition-vW),L=normalize(uMoon-vW);
  vec3 lit=c*(vec3(.16,.18,.28)+vec3(2.2,.6,.32)*max(0.,dot(n,L))*.6+pts(vW+vec3(0,.05,0),n)*3.2);
  vec3 r=reflect(-v,n);float s=max(dot(r,L),0.);lit+=vec3(2.6,.62,.28)*(pow(s,18.)*.10+wet*(pow(s,60.)*1.3+pow(s,9.)*.16));
  lit+=wet*pts(vW,vec3(0,1,0))*.10;
  float fg=1.-exp(-d*uFogD-max(0.,d-30.)*uFogD*.5);vec3 fc=uFogC*(1.+.9*max(0.,dot(-v,normalize(uMoon-cameraPosition))));gl_FragColor=vec4(mix(lit,fc,fg),1.);}`});
 const skyU={...U,uMr:{value:20}};
 const sky=new T.ShaderMaterial({uniforms:skyU,depthWrite:false,vertexShader:`varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
 fragmentShader:LIB+`varying vec3 vW;uniform float uMr;void main(){vec2 q=(vW.xy-uMoon.xy)/uMr;float r=length(q);float y=vW.y/90.;
  vec3 c=mix(vec3(.12,.026,.032),vec3(.010,.010,.024),smoothstep(-.05,.75,y));c+=vec3(.75,.16,.07)*exp(-r*1.0)*.55;
  vec2 u=vW.xy*.022;float cl=fbm(u*vec2(1.,2.3)+vec2(uTime*.012,0.)+fbm(u*2.)*.8);float cl2=fbm(u*vec2(2.2,5.)+vec2(uTime*.02,4.));
  float m=smoothstep(1.,.975,r);if(r<1.){float z=sqrt(1.-r*r);vec2 s=q/(1.+z*.4);float cr=fbm(s*3.2+5.);float cr2=fbm(s*9.+2.);float mar=smoothstep(.42,.62,cr);
    vec3 mc=mix(vec3(2.1,.62,.27),vec3(.78,.13,.06),mar)*(.72+.5*cr2)*(.42+.62*z);mc*=mix(.35,1.,smoothstep(-1.15,.35,q.y+q.x*.25));c=mix(c,mc,m);}
  float cm=smoothstep(.40,.70,cl)*.93;vec3 cc=mix(vec3(.022,.014,.026),vec3(.85,.2,.09),exp(-r*1.25)*smoothstep(.85,.45,cl)*.9);c=mix(c,cc,cm*(r<1.?.62*smoothstep(.95,-.5,q.y):1.));
  c+=vec3(.5,.12,.05)*smoothstep(.5,.8,cl2)*exp(-r*1.4)*.35;
  c=mix(c,uFogC*(1.25+.5*exp(-r*1.2)),smoothstep(.17,.0,y)*.75*(1.-m*.75));
  gl_FragColor=vec4(c,1.);}`});
 const fog=(col,a,sc,sp)=>new T.ShaderMaterial({uniforms:{...U,uC:{value:V(...col)},uA:{value:a},uS:{value:sc},uSp:{value:sp}},transparent:true,depthWrite:false,vertexShader:`varying vec2 vU;varying vec3 vW;void main(){vU=uv;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
 fragmentShader:LIB+`varying vec2 vU;varying vec3 vW;uniform vec3 uC;uniform float uA,uS,uSp;void main(){vec2 p=vW.xy*uS+vec2(uTime*uSp,vW.z);float f=fbm(p*vec2(.5,1.)+fbm(p*.7)*.9);float a=smoothstep(.28,.85,f)*smoothstep(0.,.18,vU.y)*smoothstep(1.,.25,vU.y)*uA*smoothstep(0.,.1,vU.x)*smoothstep(1.,.9,vU.x);vec3 c=uC+pts(vW,vec3(0,1,0))*.13;gl_FragColor=vec4(c,a);}`});
 const qv=`attribute vec4 iP,iQ;varying vec2 vU;varying vec4 vQ;varying vec3 vW;void main(){vU=uv;vQ=iQ;vec3 p=iP.xyz;
 #ifdef FLAT
 p+=vec3((uv.x-.5)*iP.w,0.,(uv.y-.5)*iQ.x);
 #else
 p+=vec3((uv.x-.5)*iP.w,uv.y*iQ.x,0.);
 #endif
 vW=p;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`;
 const imp=tex=>new T.ShaderMaterial({uniforms:{...U,tx:{value:tex}},vertexShader:qv,fragmentShader:LIB+`varying vec2 vU;varying vec4 vQ;varying vec3 vW;uniform sampler2D tx;void main(){vec4 s=texture2D(tx,vec2((vU.x+vQ.y)/6.,vU.y));if(s.a<.45)discard;float ally=step(2.5,vQ.y);vec3 c=s.rgb/s.a;c=pow(c,vec3(1.25));
  vec3 lit=c*mix(vec3(1.05,.62,.55),vec3(.62,.80,.86),ally)*mix(.10,1.05,smoothstep(.1,.52,vU.y))*(.7+.5*fract(vQ.w*7.3));lit+=c*pts(vec3(vW.x,1.4,vW.z),vec3(0,.6,.8))*1.5+vec3(.1,1.5,1.05)*vQ.z*(.12+.5*c.g);
  float d=length(cameraPosition-vW);float fg=1.-exp(-d*uFogD-max(0.,d-30.)*uFogD*.5);float back=smoothstep(-22.,-28.,vW.z)*(1.-ally);lit=mix(lit,vec3(dot(lit,vec3(.33)))*vec3(.62,.40,.42),back*.85)*(1.-.55*back);gl_FragColor=vec4(mix(lit,uFogC*1.25,mix(fg,.52,back)),1.);}`});
 const beam=new T.ShaderMaterial({uniforms:U,transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,vertexShader:qv,fragmentShader:LIB+`varying vec2 vU;varying vec4 vQ;varying vec3 vW;void main(){float x=abs(vU.x-.5)*2.;float a=(pow(1.-x,2.5)*.55+pow(1.-x,14.)*1.5)*pow(1.-vU.y,1.6)*smoothstep(0.,.03,vU.y);a*=.55+.9*ns(vec2(vU.x*5.+vQ.w*9.,vU.y*7.-uTime*6.));vec3 c=mix(vec3(.08,1.25,.9),vec3(1.7,1.15,.4),vQ.y);gl_FragColor=vec4(c*a*vQ.z,1.);}`});
 const blob=new T.ShaderMaterial({uniforms:U,transparent:true,depthWrite:false,defines:{FLAT:1},vertexShader:qv,fragmentShader:`varying vec2 vU;varying vec4 vQ;void main(){float d=length(vU-.5)*2.;gl_FragColor=vec4(.004,.003,.008,smoothstep(1.,.2,d)*vQ.z);}`,side:T.DoubleSide});
 const crackU={...U,uC0:{value:V(0,0,0)},uR:{value:0},uI:{value:0}};
 const crack=new T.ShaderMaterial({uniforms:crackU,transparent:true,depthWrite:false,blending:T.AdditiveBlending,vertexShader:`varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,fragmentShader:LIB+`varying vec3 vW;uniform vec3 uC0;uniform float uR,uI;void main(){vec2 p=vW.xz;vec2 w=p*.62+vec2(ns(p*1.3),ns(p*1.3+9.))*.55;float r=length((p-uC0.xz)*vec2(1.,1.2));vec2 iw=floor(w),fw=fract(w);float f1=9.,f2=9.;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 o=vec2(i,j);vec2 q=o+vec2(ns((iw+o)*3.+.5),ns((iw+o)*3.+77.5))-fw;float d=dot(q,q);if(d<f1){f2=f1;f1=d;}else if(d<f2)f2=d;}float ed=sqrt(f2)-sqrt(f1);float th=.03+.05*ns(p*2.);float l=smoothstep(th,.0,ed)*smoothstep(.25,.5,ns(p*.8+4.));float gl=smoothstep(.35,.0,ed)*.13;float in1=smoothstep(uR,uR-1.6,r);float wave=exp(-pow((r-uR)*1.1,2.));vec3 c=vec3(.10,1.5,1.05);float k=(l*1.5+gl)*in1*(.45+1.6*exp(-max(0.,uR-r)*.35))+wave*(.35+.8*ns(p*3.));gl_FragColor=vec4(c*k*uI*exp(-length(cameraPosition-vW)*.018),1.);}`});
 return{U,skyU,mk,ground,sky,fog,imp,beam,blob,crack,crackU}}
export class Quads{constructor(n,mat,order=0){const g=this.g=new T.InstancedBufferGeometry(),q=new T.PlaneGeometry(1,1);g.index=q.index;g.setAttribute('position',q.attributes.position);g.setAttribute('uv',q.attributes.uv);for(const k of['iP','iQ']){this[k]=new T.InstancedBufferAttribute(new Float32Array(n*4),4);this[k].setUsage(T.DynamicDrawUsage);g.setAttribute(k,this[k])}this.n=n;this.k=0;this.m=new T.Mesh(g,mat);this.m.frustumCulled=false;this.m.renderOrder=order}
  reset(){this.k=0}add(x,y,z,w,h,a,b,c){if(this.k>=this.n)return;this.iP.setXYZW(this.k,x,y,z,w);this.iQ.setXYZW(this.k++,h,a,b,c)}
  flush(){this.g.instanceCount=this.k;this.m.visible=this.k>0;this.iP.needsUpdate=this.iQ.needsUpdate=true}}
export class Pts{constructor(n,blend=true){this.n=n;this.g=new T.BufferGeometry();this.p=new Float32Array(n*3);this.c=new Float32Array(n*4);this.s=new Float32Array(n);
  this.g.setAttribute('position',new T.BufferAttribute(this.p,3));this.g.setAttribute('aC',new T.BufferAttribute(this.c,4));this.g.setAttribute('aS',new T.BufferAttribute(this.s,1));this.k=0;
  this.m=new T.Points(this.g,new T.ShaderMaterial({uniforms:{uH:{value:800}},transparent:true,depthWrite:false,blending:blend?T.AdditiveBlending:T.NormalBlending,vertexShader:`attribute vec4 aC;attribute float aS;varying vec4 vC;uniform float uH;void main(){vC=aC;vec4 v=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;gl_PointSize=min(400.,aS*uH*projectionMatrix[1][1]*.5/-v.z);}`,
  fragmentShader:blend?`varying vec4 vC;void main(){float d=length(gl_PointCoord-.5)*2.;float a=max(0.,1.-d);gl_FragColor=vec4(vC.rgb*(a*a+pow(a,6.)*2.),vC.a);}`:`varying vec4 vC;void main(){float d=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,.1,d);gl_FragColor=vec4(vC.rgb,vC.a*a);}`}));this.m.frustumCulled=false;this.m.renderOrder=blend?20:15}
  keep=1;reset(){this.k=0;this.c0=0}add(x,y,z,s,r,g,b,a=1){if(this.k>=this.n||this.keep<1&&((this.c0=(this.c0||0)+1)*.618)%1>this.keep)return;const k=this.k++;this.p.set([x,y,z],k*3);this.c.set([r,g,b,a],k*4);this.s[k]=s}
  flush(){this.g.setDrawRange(0,this.k);for(const a of['position','aC','aS'])this.g.attributes[a].needsUpdate=true}}
export class Post{constructor(r){this.r=r;this.sc=new T.Scene();this.cam=new T.OrthographicCamera(-1,1,1,-1,0,1);this.q=new T.Mesh(new T.PlaneGeometry(2,2));this.sc.add(this.q);
  const o={type:T.HalfFloatType,depthBuffer:false};this.main=new T.WebGLRenderTarget(4,4,{type:T.HalfFloatType,samples:4,depthTexture:new T.DepthTexture(4,4)});this.a=new T.WebGLRenderTarget(4,4,o);this.b=new T.WebGLRenderTarget(4,4,o);this.c=new T.WebGLRenderTarget(4,4,o);this.d=new T.WebGLRenderTarget(4,4,o);
  const v=`varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}`;
  this.bl=new T.ShaderMaterial({uniforms:{t:{value:null},d:{value:new T.Vector2()},br:{value:0}},depthTest:false,vertexShader:v,fragmentShader:`varying vec2 u;uniform sampler2D t;uniform vec2 d;uniform float br;void main(){vec3 s=vec3(0);float w=0.;for(int i=-5;i<=5;i++){float g=exp(-float(i*i)/12.);vec3 c=clamp(texture2D(t,u+d*float(i)).rgb,vec3(0.),vec3(6.));if(br>.5)c=c*smoothstep(.55,1.5,max(c.r,max(c.g,c.b)));s+=c*g;w+=g;}gl_FragColor=vec4(s/w,1.);}`});
  this.co=new T.ShaderMaterial({uniforms:{t:{value:null},a:{value:null},b:{value:null},z:{value:null},nf:{value:new T.Vector2(.5,300)},fo:{value:new T.Vector4(10,16,70,200)},tm:{value:0},fl:{value:0},dk:{value:0},gs:{value:0},rb:{value:0},lo:{value:0},ct:{value:new T.Vector2(.5,.6)},px:{value:new T.Vector2()},ab:{value:0}},depthTest:false,vertexShader:v,
  fragmentShader:`varying vec2 u;uniform sampler2D t,a,b,z;uniform vec2 nf,px;uniform vec4 fo;uniform float tm,fl,dk,ab,gs,rb,lo;uniform vec2 ct;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
  vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
  void main(){vec2 q=u+(u-.5)*0.;float d=texture2D(z,q).r;float n=nf.x,f=nf.y;float l=n*f/(f-d*(f-n));float c=max(smoothstep(fo.y,fo.x,l),smoothstep(fo.z,fo.w,l)*.75);
   vec2 e=(u-.5)*ab;vec3 s=vec3(texture2D(t,u+e).r,texture2D(t,u).g,texture2D(t,u-e).b);s=mix(s,texture2D(a,u).rgb,c*(1.-lo));if(rb>.002){vec3 z2=vec3(0);for(int i=0;i<8;i++)z2+=texture2D(a,u+(ct-u)*float(i)*rb*.045).rgb;s=mix(s,z2/8.*1.25,min(.8,rb*1.4));}s+=texture2D(b,u).rgb*.85;s+=fl;
   float lu=dot(s,vec3(.3,.5,.2));float tl=smoothstep(.0,.25,s.g-s.r);s=mix(s,vec3(lu)*vec3(.22,.24,.34)*mix(1.,3.,tl)+s*tl*.8,gs);s=aces(s*1.08);s=pow(s,vec3(1./2.2));s=mix(s,s*s*(3.-2.*s),.35);float vg=length((u-.5)*vec2(1.,.9));s*=1.-smoothstep(.38,.85,vg)*.55;s+=(h(u*917.+fract(tm))-.5)*.028;gl_FragColor=vec4(s*(1.-dk),1.);}`})}
 size(w,h){this.main.setSize(w,h);const a=Math.max(4,w>>2),b=Math.max(4,h>>2);this.a.setSize(a,b);this.b.setSize(a,b);this.c.setSize(a>>1,b>>1);this.d.setSize(a>>1,b>>1);this.w=w;this.h=h}
 pass(m,to){this.q.material=m;this.r.setRenderTarget(to);this.r.render(this.sc,this.cam)}
 render(s,c){const r=this.r,B=this.bl.uniforms;r.setRenderTarget(this.main);r.render(s,c);const W=this.a.width,H=this.a.height;
  B.br.value=0;B.t.value=this.main.texture;B.d.value.set(.45/W,0);this.pass(this.bl,this.b);B.t.value=this.b.texture;B.d.value.set(0,.45/H);this.pass(this.bl,this.a);
  B.br.value=1;B.t.value=this.a.texture;B.d.value.set(2/W,0);this.pass(this.bl,this.d);B.br.value=0;B.t.value=this.d.texture;B.d.value.set(0,2/H);this.pass(this.bl,this.c);
  const U=this.co.uniforms;U.t.value=this.main.texture;U.a.value=this.a.texture;U.b.value=this.c.texture;U.z.value=this.main.depthTexture;this.pass(this.co,null)}}
