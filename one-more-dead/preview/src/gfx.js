import * as T from 'three';
export const rnd=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
export const sm=(a,b,x)=>{x=Math.min(1,Math.max(0,(x-a)/(b-a)));return x*x*(3-2*x)};
const V=(x,y,z)=>new T.Vector3(x,y,z);
// 材質編號：0 鐵 1 旗布 2 骨／膚 3 皮木 4 發光 5 馬 6 法袍 7 金 8 石 9 窗火
export class Build{
  constructor(){this.p=[];this.n=[];this.m=[];this.a=[];this.v=[]}
  add(g,mat,part=0,piv=[0,0,0],mx){
    if(mx)g.applyMatrix4(mx);if(g.index)g=g.toNonIndexed();
    const P=g.attributes.position.array,N=g.attributes.normal.array;
    for(let i=0;i<P.length;i++){this.p.push(P[i]);this.n.push(N[i])}
    for(let i=0;i<P.length/3;i++){this.m.push(mat);this.a.push(part);this.v.push(...piv)}return this}
  limb(a,b,r1,r2,mat,part,piv,seg=7){a=V(...a);b=V(...b);const d=b.clone().sub(a),l=d.length();
    const g=new T.CylinderGeometry(r2,r1,l,seg,1);
    const q=new T.Quaternion().setFromUnitVectors(V(0,1,0),d.normalize());
    return this.add(g,mat,part,piv,new T.Matrix4().compose(a.add(b).multiplyScalar(.5),q,V(1,1,1)))}
  ball(c,s,mat,part,piv,d=8){return this.add(new T.SphereGeometry(1,d,Math.max(5,d-2)),mat,part,piv,new T.Matrix4().compose(V(...c),new T.Quaternion(),V(...s)))}
  box(c,s,mat,part,piv,r=[0,0,0]){return this.add(new T.BoxGeometry(...s),mat,part,piv,new T.Matrix4().compose(V(...c),new T.Quaternion().setFromEuler(new T.Euler(...r)),V(1,1,1)))}
  cone(c,r,h,mat,part,piv,seg=7,e=[0,0,0]){return this.add(new T.ConeGeometry(r,h,seg),mat,part,piv,new T.Matrix4().compose(V(...c),new T.Quaternion().setFromEuler(new T.Euler(...e)),V(1,1,1)))}
  tris(arr,mat,part,piv){const g=new T.BufferGeometry();const o=[];for(let i=0;i<arr.length;i+=9){const t=arr.slice(i,i+9);o.push(...t,...t.slice(0,3),...t.slice(6,9),...t.slice(3,6))}
    g.setAttribute('position',new T.Float32BufferAttribute(o,3));g.computeVertexNormals();return this.add(g,mat,part,piv)}
  // 撕裂布幔：上緣與下緣兩排點
  cloak(prof,mat,part,piv,{a0=0,a1=6.283,seg=14,rag=.2,seed=1,cx=0,cz=0,sq=.75}={}){const R=rnd(seed),out=[];const pts=[];
    for(let i=0;i<=seg;i++){const a=a0+(a1-a0)*i/seg,f=1+(i%2?.09:-.07),col=[];prof.forEach(([r,y],k)=>{const last=k===prof.length-1;const yy=last?y+(i%2?rag*R():0):y;const ff=1+(f-1)*k/(prof.length-1)*1.6;col.push([cx+Math.sin(a)*r*ff,yy,cz+Math.cos(a)*r*ff*sq])});pts.push(col)}
    for(let i=0;i<seg;i++)for(let k=0;k<prof.length-1;k++){const a=pts[i][k],b=pts[i+1][k],c=pts[i][k+1],d=pts[i+1][k+1];out.push(...a,...c,...b,...b,...c,...d)}
    return this.tris(out,mat,part,piv)}
  geo(){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(this.p,3));g.setAttribute('normal',new T.Float32BufferAttribute(this.n,3));g.setAttribute('aMat',new T.Float32BufferAttribute(this.m,1));g.setAttribute('aPart',new T.Float32BufferAttribute(this.a,1));g.setAttribute('aPiv',new T.Float32BufferAttribute(this.v,3));return g}
}
function man(b,o={}){const y=o.y||0,z=o.z||0,seat=o.seat;const hip=y+.95;
  if(!seat)for(const s of[-1,1]){const pt=s<0?1:2,pv=[s*.11,hip,0];
    b.limb([s*.11,hip,z],[s*.13,y+.5,z+.04],.105,.075,3,pt,pv);b.limb([s*.13,y+.5,z+.04],[s*.14,y+.06,z-.02],.085,.06,0,pt,pv);b.box([s*.14,y+.05,z+.07],[.11,.1,.27],0,pt,pv)}
  b.limb([0,hip-.05,z],[0,hip+.28,z],.17,.15,3);b.limb([0,hip+.24,z],[0,hip+.56,z],.16,.225,o.robe?1:0,0,[0,0,0],8);
  b.ball([0,hip+.56,z],[.235,.09,.15],o.robe?1:0);b.limb([0,hip+.58,z],[0,hip+.7,z],.07,.065,2);
  b.ball([0,hip+.8,z+.01],[.095,.125,.11],2);
  for(const s of[-1,1])b.ball([s*.037,hip+.8,z+.105],[.02,.016,.02],4,0,[0,0,0],5);
}
export function spearGeo(){const b=new Build();man(b);
  b.cloak([[.17,1.0],[.24,.75],[.27,.5]],1,0,[0,0,0],{rag:.12,seed:3,seg:12});
  b.cone([0,1.93,0],.14,.34,0,0,[0,0,0],8);b.limb([0,1.72,0],[0,1.8,0],.15,.14,0,0,[0,0,0],8);b.box([0,1.74,.13],[.03,.17,.03],0);
  for(const s of[-1,1])b.ball([s*.27,1.52,0],[.13,.1,.14],0);
  b.limb([-.27,1.48,0],[-.34,1.22,.14],.06,.05,3);b.limb([-.34,1.22,.14],[-.24,1.15,.34],.05,.045,0);
  // 塔盾
  const S=[];const sh=(x,y)=>[-.2+x,1.02+y,.46-x*x*1.1];const row=[[.0,.62],[.34,.5],[.36,.0],[.24,-.42],[0,-.72]];
  for(let i=0;i<4;i++){const[a,ay]=row[i],[c,cy]=row[i+1];S.push(...sh(0,ay),...sh(a,ay),...sh(c,cy),...sh(0,ay),...sh(c,cy),...sh(0,cy),...sh(0,ay),...sh(-c,cy),...sh(-a,ay),...sh(0,ay),...sh(0,cy),...sh(-c,cy))}
  b.tris(S,1);b.ball([-.2,1.06,.48],[.09,.09,.06],0);b.box([-.2,1.0,.47],[.045,1.2,.03],0);b.box([-.2,1.2,.44],[.6,.045,.04],0);
  const pv=[.3,1.4,.05];b.limb([.27,1.48,0],[.4,1.2,.05],.06,.05,3,3,pv);b.limb([.4,1.2,.05],[.42,1.3,.3],.05,.045,0,3,pv);
  b.limb([.42,.1,.3],[.42,3.5,.3],.024,.02,3,3,pv,5);b.cone([.42,3.72,.3],.075,.5,0,3,pv,4);b.box([.42,3.45,.3],[.2,.04,.04],0,3,pv);
  b.tris([.42,3.35,.3,.42,2.9,.3,1.02,3.05,.22],1,4,[.42,3.1,.3]);return b.geo()}
export function bowGeo(){const b=new Build();man(b,{robe:1});
  b.cloak([[.2,1.45],[.25,1.0],[.36,.42],[.42,.18]],1,4,[0,1.4,0],{a0:1.1,a1:5.18,rag:.3,seed:5,seg:12});
  b.cloak([[.03,2.02],[.14,1.93],[.165,1.75],[.24,1.5],[.33,1.38]],1,0,[0,0,0],{a0:.55,a1:5.73,rag:.05,seed:4,seg:12,sq:1});
  b.limb([.1,1.0,-.26],[-.2,1.62,-.24],.08,.095,3);for(let i=0;i<4;i++)b.limb([-.2+i*.03,1.6,-.24],[-.27+i*.05,1.86,-.24],.012,.02,2,0,[0,0,0],4);
  // 朝天拉弓
  const pv=[0,1.48,0],d=[-.12,.62,.78];const L=(t)=>[-.2+d[0]*t,1.48+d[1]*t,d[2]*t+.03];
  b.limb([-.22,1.48,0],L(.72),.06,.045,3,3,pv);b.limb([.24,1.48,0],[.32,1.5,-.24],.06,.05,3,3,pv);b.limb([.32,1.5,-.24],[-.06,1.62,.02],.05,.045,0,3,pv);
  const c=L(.74);const N=12;let prev=null;for(let i=0;i<=N;i++){const a=(i/N-.5)*2,off=-.42*a*a;const q=[c[0]+a*.2,c[1]+a*.92+off*.62,c[2]-a*.62+off*.78];if(prev)b.limb(prev,q,.034-.016*Math.abs(a),.034-.016*Math.abs(a),2,3,pv,5);prev=q}
  const e=(a)=>[c[0]+a*.2,c[1]+a*.92-.42*.62,c[2]-a*.62-.42*.78];b.limb(e(-1),[-.06,1.62,.02],.007,.007,2,3,pv,3);b.limb(e(1),[-.06,1.62,.02],.007,.007,2,3,pv,3);
  b.limb([-.06,1.62,.02],L(1.02),.013,.013,3,3,pv,4);b.ball(L(1.05),[.055,.075,.055],4,3,pv,6);b.ball(L(1.13),[.035,.075,.035],4,3,pv,5);
  return b.geo()}
export function horseGeo(){const b=new Build();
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
  b.ball([-.36,1.95,.12],[.07,.3,.24],1,0,[0,0,0],8);return b.geo()}
export function necroGeo(){const b=new Build();
  b.cloak([[.13,1.72],[.27,1.55],[.3,1.15],[.4,.6],[.62,.02]],6,4,[0,1.6,0],{rag:.12,seed:21,seg:26,sq:.85});
  b.cloak([[.2,1.66],[.4,1.5],[.5,1.0],[.66,.45],[.82,.12]],6,4,[0,1.6,0],{a0:.75,a1:5.53,rag:.4,seed:22,seg:22,cz:-.05});
  b.cloak([[.03,2.13],[.12,2.06],[.165,1.88],[.17,1.72],[.3,1.55]],6,0,[0,0,0],{a0:.75,a1:5.53,rag:.02,seed:23,seg:16,sq:1.05});
  b.ball([0,1.86,.03],[.092,.12,.1],2,0,[0,0,0],12);b.box([0,1.755,.09],[.085,.05,.07],2);for(const s of[-1,1]){b.ball([s*.037,1.87,.122],[.021,.019,.014],4,0,[0,0,0],7);b.ball([s*.037,1.87,.112],[.04,.042,.02],3,0,[0,0,0],7);}
  // 骨角冠
  for(const s of[-1,1]){let p=[s*.09,2.0,-.02];[[.24,2.16,-.06,.03],[.32,2.36,-.04,.024],[.28,2.6,.02,.015],[.2,2.74,.05,.006]].forEach(([x,y,z,r],i)=>{const q=[s*x,y,z];b.limb(p,q,r+.009,r,2,0,[0,0,0],6);p=q;if(i==1){b.limb(q,[s*.46,2.5,0],.02,.005,2)}if(i==0)b.limb(q,[s*.38,2.2,.02],.02,.005,2)})
   b.ball([s*.31,1.56,0],[.16,.1,.15],2,0,[0,0,0],9);for(let i=0;i<3;i++)b.cone([s*(.33+i*.05),1.66-i*.03,-.04+i*.03],.025,.2,2,0,[0,0,0],5,[0,0,-s*(.3+i*.35)])}
  for(let i=0;i<4;i++){b.limb([0,1.42-i*.075,.215],[.15-i*.012,1.4-i*.085,.17],.014,.01,2,0,[0,0,0],4);b.limb([0,1.42-i*.075,.215],[-.15+i*.012,1.4-i*.085,.17],.014,.01,2,0,[0,0,0],4)}
  b.limb([.3,1.52,0],[.5,1.3,.18],.1,.09,6);b.limb([.5,1.3,.18],[.62,1.46,.36],.09,.06,6);b.ball([.63,1.48,.37],[.045,.05,.045],2);
  b.limb([.6,0,.38],[.66,2.35,.38],.024,.02,3,0,[0,0,0],6);b.ball([.67,2.46,.38],[.085,.11,.1],2,0,[0,0,0],10);for(const s of[-1,1]){b.ball([.67+s*.034,2.46,.47],[.02,.022,.016],4,0,[0,0,0],6);let p=[.67+s*.05,2.36,.38];[[.2,2.5],[.24,2.72],[.12,2.95]].forEach(([x,y])=>{const q=[.67+s*x,y,.38];b.limb(p,q,.022,.013,2,0,[0,0,0],5);p=q})}
  b.ball([.67,2.72,.38],[.075,.1,.075],4,0,[0,0,0],8);b.cone([.67,2.88,.38],.06,.22,4,0,[0,0,0],8);
  b.limb([-.3,1.52,0],[-.52,1.26,.16],.1,.09,6);b.limb([-.52,1.26,.16],[-.62,1.2,.46],.09,.06,6);for(let i=0;i<5;i++)b.limb([-.62,1.2,.46],[-.72+i*.05,1.3+(i%2)*.02,.58],.016,.006,2,0,[0,0,0],4);
  return b.geo()}
export function kingGeo(){const b=new Build();
  b.cloak([[.16,1.75],[.62,1.55],[.8,1.0],[1.05,-.3]],6,0,[0,0,0],{seg:28,rag:.1,seed:31,sq:.6});
  b.limb([0,1.0,.1],[0,1.55,.1],.3,.42,0,0,[0,0,0],10);
  for(const s of[-1,1]){b.ball([s*.56,1.56,.02],[.27,.2,.25],0,0,[0,0,0],12);b.ball([s*.64,1.42,.04],[.24,.16,.24],0,0,[0,0,0],12);for(let i=0;i<3;i++)b.cone([s*(.48+i*.12),1.78-i*.05,0],.045,.3,0,0,[0,0,0],5,[0,0,-s*(.15+i*.3)])
   b.limb([s*.62,1.4,.05],[s*.6,.95,.3],.13,.11,0);b.limb([s*.6,.95,.3],[s*.1,.82,.5],.11,.09,0)}
  b.limb([0,1.62,.03],[0,1.75,.03],.14,.13,0);b.ball([0,1.92,.04],[.165,.21,.18],0,0,[0,0,0],14);b.box([0,1.83,.2],[.05,.24,.05],0);b.cone([0,1.73,.13],.13,.24,0,0,[0,0,0],6,[Math.PI,0,0]);
  for(const s of[-1,1])b.box([s*.07,1.93,.205],[.105,.04,.03],4,0,[0,0,0],[0,0,s*.22]);
  b.limb([0,2.02,.03],[0,2.1,.03],.2,.21,7,0,[0,0,0],12);for(let i=0;i<9;i++){const a=i/9*6.283;const h=i%2?.24:.4;b.cone([Math.sin(a)*.2,2.1+h/2,.03+Math.cos(a)*.2],.05,h,7,0,[0,0,0],4)}
  b.box([0,.2,.56],[.13,1.5,.05],0);b.box([0,.98,.56],[.62,.08,.1],7);b.limb([0,1.0,.56],[0,1.3,.56],.035,.035,3);b.ball([0,1.34,.56],[.07,.07,.07],7);
  return b.geo()}
export function castleGeo(){const b=new Build(),R=rnd(77);
  const tower=(x,z,r,h,sp)=>{b.limb([x,0,z],[x,h,z],r*1.12,r,8,0,[0,0,0],10);b.limb([x,h,z],[x,h+r*.5,z],r*1.05,r*1.28,8,0,[0,0,0],10);for(let i=0;i<8;i++){const a=i/8*6.28;b.box([x+Math.sin(a)*r*1.18,h+r*.7,z+Math.cos(a)*r*1.18],[r*.4,r*.5,r*.4],8)}if(sp)b.cone([x,h+r*.5+sp/2,z],r*1.02,sp,8,0,[0,0,0],9);
    for(let i=0;i<h/2.2;i++)if(R()<.75){const a=(R()-.5)*1.8;b.box([x+Math.sin(a)*r*1.03,1.5+i*2.1,z+Math.cos(a)*r*1.03],[.26,.75,.26],9)}
    if(sp){b.limb([x,h+sp,z],[x,h+sp+3,z],.06,.04,3);b.tris([x,h+sp+3,z,x,h+sp+1.7,z,x+2.6,h+sp+2.2,z],1,4,[x,h+sp+2,z])}};
  tower(0,-3,2.6,17,9);tower(-4.2,-1,1.7,13,7);tower(4.4,-1,1.9,11,6.5);tower(-8.5,1,1.9,8.5,5.5);tower(8.8,1,1.7,9.5,6);tower(-14,2,2,6.5,0);tower(14,2,2,6.5,0);tower(-2.4,2,1.1,9,5);tower(2.2,2.6,1.2,7.5,4.5);tower(-21,2,1.8,5.6,4);tower(21,2,1.8,5.6,4);
  for(const[x0,x1,h]of[[-21,-14,4],[-14,-8.5,5],[-8.5,8.8,6],[8.8,14,5],[14,21,4]]){b.box([(x0+x1)/2,h/2,2],[x1-x0,h,1.6],8);for(let x=x0+.5;x<x1;x+=1.1)b.box([x,h+.35,2.6],[.6,.8,.5],8);for(let x=x0+1;x<x1;x+=2.3)if(R()<.6)b.box([x,h+.2,2.95],[.2,.35,.2],9)}
  b.box([0,2,2.95],[3,4,.3],3);b.box([0,1.7,3.15],[1.7,3.1,.1],9);b.ball([0,-4,0],[34,6,11],8,0,[0,0,0],14);return b.geo()}
export function treeGeo(seed){const b=new Build(),R=rnd(seed);const go=(p,d,l,r,n)=>{let q=p;for(let i=0;i<3;i++){const e=[q[0]+d[0]*l/3,q[1]+d[1]*l/3,q[2]+d[2]*l/3];b.limb(q,e,r*(1-i*.17),r*(.83-i*.17),3,0,[0,0,0],6);q=e;d=[d[0]+(R()-.5)*.5,d[1]+(R()-.35)*.25,d[2]+(R()-.5)*.35]}
   if(n>0)for(let i=0;i<(n>2?3:2);i++)go(q,[d[0]*.6+(R()-.5)*1.7,.35+R()*.55,(R()-.5)*.8],l*(.62+R()*.2),r*.52,n-1)};go([0,-.2,0],[(R()-.5)*.4,1,0],3,.32,5);return b.geo()}
export function debrisGeo(seed,zone){const b=new Build(),R=rnd(seed);
  for(let i=0;i<150;i++){const[x,z]=zone(R),s=.06+R()*R()*.35;const g=new T.IcosahedronGeometry(s,0);g.scale(1+R(),.6,1);g.rotateY(R()*6);g.translate(x,s*.15,z);b.add(g,8)}
  for(let i=0;i<30;i++){const[x,z]=zone(R),t=(R()-.5)*.8,u=(R()-.5)*.6,h=.9+R()*1.6;if(R()<.5){b.limb([x,-.1,z],[x+t*h,h,z+u*h],.025,.02,3,0,[0,0,0],4);b.cone([x+t*h,h+.1,z+u*h],.05,.3,0,0,[0,0,0],4)}else{b.limb([x,-.1,z],[x+t,.85,z+u],.012,.05,0,0,[0,0,0],4);b.limb([x+t-.18,.86,z+u],[x+t+.18,.84,z+u],.025,.025,0);b.limb([x+t,.85,z+u],[x+t*1.25,1.08,z+u*1.25],.02,.02,3)}}
  for(let i=0;i<34;i++){const[x,z]=zone(R);b.ball([x,.08,z],[.1,.1,.12],2,0,[0,0,0],7);b.limb([x+.2,.04,z],[x+.6,.05,z+.2],.03,.03,2)}
  for(let i=0;i<120;i++){const[x,z]=zone(R);const t=[];for(let k=0;k<4;k++){const a=R()*6,l=.15+R()*.35;t.push(x+k*.05,0,z,x+k*.05+.04,0,z,x+k*.05+Math.sin(a)*.2,l,z+Math.cos(a)*.15)}b.tris(t,3,0)}
  return b.geo()}
export function graveGeo(){const b=new Build();b.box([0,.6,0],[.8,1.3,.2],8);b.limb([0,1.22,-.1],[0,1.22,.1],.4,.4,8,0,[0,0,0],14);b.box([0,.95,.11],[.09,.6,.03],3);b.box([0,1.08,.11],[.36,.09,.03],3);b.box([0,.04,.0],[1.1,.16,.5],8);return b.geo()}
export const relics={crown(){const b=new Build();b.limb([0,.3,0],[0,.75,0],.55,.62,7,0,[0,0,0],16);for(let i=0;i<8;i++){const a=i/8*6.283;b.cone([Math.sin(a)*.6,1.1,Math.cos(a)*.6],.17,.75,7,0,[0,0,0],4);b.cone([Math.sin(a+.4)*.55,.16,Math.cos(a+.4)*.55],.09,.34,2,0,[0,0,0],5,[Math.PI,0,0])}b.ball([0,.55,.6],[.13,.13,.08],4);return b.geo()},
 coffin(){const b=new Build();const sh=new T.Shape();[[-.3,1.5],[.3,1.5],[.5,1.05],[.28,0],[-.28,0],[-.5,1.05]].forEach(([x,y],i)=>i?sh.lineTo(x,y):sh.moveTo(x,y));b.add(new T.ExtrudeGeometry(sh,{depth:.34,bevelSize:.05,bevelThickness:.05,bevelSegments:1}),3);b.box([0,.95,.42],[.1,.85,.06],7);b.box([0,1.12,.42],[.45,.1,.06],7);for(const s of[-1,1])b.ball([s*.33,.5,.4],[.05,.05,.04],0);return b.geo()},
 pact(){const b=new Build();b.cloak([[.5,1.45],[.42,1.1],[.5,.7],[.44,.15]],2,0,[0,0,0],{a0:-1,a1:1,seg:8,sq:.4,rag:.12,seed:6});b.limb([-.52,1.47,.12],[.52,1.47,.12],.09,.09,3);b.ball([.12,.42,.24],[.17,.17,.07],4);for(let i=0;i<4;i++)b.box([0,1.2-i*.17,.22],[.5-i*.06,.035,.03],3);return b.geo()}};
const LIB=`
uniform float uTime;uniform vec3 uMoon;uniform vec3 uFogC;uniform float uFogD;uniform vec4 uLp[8];uniform vec3 uLc[8];uniform float uFill;
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*ns(p);p=p*2.03+17.;a*=.5;}return s;}
vec3 pts(vec3 p,vec3 n){vec3 s=vec3(0);for(int i=0;i<8;i++){vec3 d=uLp[i].xyz-p;float r=uLp[i].w;float l=length(d);float a=max(0.,1.-l/r);s+=uLc[i]*a*a*(.35+.65*max(0.,dot(n,d/max(l,.01))));}return s;}
`;
export function mats(){
 const U={uTime:{value:0},uMoon:{value:V(0,30,-140)},uFogC:{value:new T.Color(.105,.026,.032)},uFogD:{value:.011},uLp:{value:Array.from({length:8},()=>new T.Vector4(0,0,0,1))},uLc:{value:Array.from({length:8},()=>V(0,0,0))},uFill:{value:1}};
 const vs=LIB+`attribute float aMat,aPart;attribute vec3 aPiv;
 #ifdef INST
 attribute vec4 iP,iA,iB;
 #endif
 varying vec3 vN,vW;varying float vM,vH;varying vec4 vA;varying float vSeed;uniform float uShadow,uHorse;
 mat3 rx(float a){float c=cos(a),s=sin(a);return mat3(1,0,0,0,c,s,0,-s,c);}mat3 ry(float a){float c=cos(a),s=sin(a);return mat3(c,0,-s,0,1,0,s,0,c);}mat3 rz(float a){float c=cos(a),s=sin(a);return mat3(c,s,0,-s,c,0,0,0,1);}
 void main(){vec3 p=position,n=normal;vM=aMat;vH=p.y;
 #ifdef INST
  vec4 P=iP,A=iA,B=iB;
 #else
  vec4 P=vec4(0),A=vec4(0),B=vec4(0,0,0,1);A.x=UTEAM;
 #endif
  // A: 陣營, 倒地, 步伐, 魂光  B: 放平武器, 亂數, 相位, 縮放
  float sw=sin(B.z)*A.z;float an=0.;vSeed=B.y;
  if(aPart>.5&&aPart<1.5)an=sw*.7;else if(aPart>1.5&&aPart<2.5)an=-sw*.7;else if(aPart>2.5&&aPart<3.5)an=B.x*(uHorse>.5?.62:1.15);else if(aPart>4.5&&aPart<5.5)an=sw*.95;else if(aPart>5.5)an=-sw*.95;
  if(aPart>3.5&&aPart<4.5){vec3 d=p-aPiv;float k=length(d)*.16;p.x+=sin(uTime*2.6+d.y*2.+B.y*20.+d.x*3.)*k*.55;p.z+=sin(uTime*2.1+d.y*2.5+B.y*9.)*k*.6-A.z*k*1.2;}
  else if(an!=0.){mat3 m=rx(an);p=m*(p-aPiv)+aPiv;n=m*n;}
  p.y+=abs(sin(B.z))*A.z*.09;p.x+=sin(uTime*1.3+B.y*30.)*.012*p.y;
  p*=B.w;
  if(A.y>.001){float s=B.y>.5?1.:-1.;mat3 m=uHorse>.5?rz(A.y*1.45*s):ry((B.y-.5)*1.6)*rx(-A.y*1.5);p=m*p;n=m*n;p.y+=A.y*(uHorse>.5?.3:.16);}
  mat3 r=ry(P.w);p=r*p;n=r*n;p+=P.xyz;vec4 w=modelMatrix*vec4(p,1.);vN=normalize(mat3(modelMatrix)*n);vW=w.xyz;vA=A;
  if(uShadow>.5){vec3 L=normalize(vec3(uMoon.x*.35-w.x*.6,38.,-52.));w.xyz-=L*(max(w.y,0.)/L.y);w.y=.025;vW=w.xyz;}
  gl_Position=projectionMatrix*viewMatrix*w;}`;
 const fs=LIB+`varying vec3 vN,vW;varying float vM,vH;varying vec4 vA;varying float vSeed;uniform float uShadow,uThumb,uFogK;uniform vec3 uE,uG;
 void main(){float dist=length(cameraPosition-vW);float fg=(1.-exp(-dist*uFogD-max(0.,dist-30.)*uFogD*.5))*uFogK;
  if(uShadow>.5){gl_FragColor=vec4(.004,.003,.008,.46*(1.-fg));return;}
  vec3 n=normalize(vN),v=normalize(cameraPosition-vW);if(dot(n,v)<0.)n=-n;if(uThumb<.5||vM>7.5&&vM<8.5){float q=(vM>7.5&&vM<8.5)?.5:.16;n=normalize(n+(vec3(ns(vW.xy*6.+vW.z*5.),ns(vW.yz*6.+3.),ns(vW.zx*6.+7.))-.5)*q);}float t=clamp(vA.x,0.,1.);float g=ns(vW.xy*9.+vW.z*7.+vSeed*40.);
  // 收編：由下往上燒過去
  t=smoothstep(0.,.12,t*1.15-.0-(vH/3.2)*.5-g*.15+ (t>.99?1.:0.));
  vec3 c;float sp=.0,em=0.;
  if(vM<.5){c=mix(vec3(.23,.19,.19),vec3(.19,.24,.27),t);sp=1.;}
  else if(vM<1.5){c=mix(uE,uG,t);c*=.75+.5*g;}
  else if(vM<2.5)c=mix(vec3(.46,.29,.21),vec3(.80,.78,.64),max(t,uThumb*0.));
  else if(vM<3.5)c=mix(vec3(.12,.075,.055),vec3(.085,.08,.075),t);
  else if(vM<4.5){c=mix(vec3(3.4,1.05,.16),vec3(.35,3.2,2.35),t);em=1.;}
  else if(vM<5.5)c=mix(vec3(.13,.085,.075),vec3(.36,.38,.35)*(.45+.55*g),t);
  else if(vM<6.5)c=vec3(.055,.06,.085)*(.7+.6*g);
  else if(vM<7.5){c=vec3(.62,.36,.10);sp=1.3;}
  else if(vM<8.5)c=vec3(.13,.115,.13)*(.55+.9*fbm(vW.xy*1.3+vW.z));
  else{c=vec3(3.2,1.1,.25)*(.7+.5*sin(uTime*3.+vW.x*9.+vW.y*5.));em=1.;}
  vec3 L=normalize(uMoon-vW);float nl=dot(n,L);float ndv=clamp(dot(n,v),0.,1.);
  vec3 lit=c*(vec3(.12,.14,.23)*(.55+.45*n.y)+uFill*vec3(.62,.70,1.0)*max(0.,dot(n,normalize(vec3(-.55,.75,.75))))*.40);
  lit+=c*vec3(2.0,.55,.27)*max(0.,nl)*.75;
  float rim=pow(1.-ndv,2.6)*smoothstep(-.25,.5,nl+.25);lit+=mix(vec3(2.3,.62,.30),vec3(1.5,.9,.72),t)*rim*mix(.5,.30,t);
  vec3 pl=pts(vW,n);lit+=c*pl*1.7+pl*pow(1.-ndv,3.)*.25;
  vec3 h=normalize(L+v);lit+=sp*vec3(1.6,.55,.33)*pow(max(dot(n,h),0.),26.)*.9;lit+=sp*vec3(.5,.62,.85)*pow(max(dot(n,normalize(normalize(vec3(-.5,.8,.7))+v)),0.),30.)*.55*uFill;
  if(uThumb<.5)lit*=mix(.30,1.,smoothstep(-.1,1.5,vW.y));
  if(uThumb<.5&&em<.5)lit*=mix(1.,(.62+.5*fract(vSeed*7.3))*mix(.22,1.12,smoothstep(.5,1.75,vH))*mix(.55,1.05,smoothstep(21.,12.,dist)),t*step(.001,vSeed));
  float edge=smoothstep(.0,.5,vA.x)*(1.-smoothstep(.55,1.,vA.x));
  lit+=vec3(.1,1.5,1.05)*(vA.w*(.16+1.1*pow(1.-ndv,2.))+edge*g*1.6);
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
  gl_FragColor=vec4(c,1.);}`});
 const fog=(col,a,sc,sp)=>new T.ShaderMaterial({uniforms:{...U,uC:{value:V(...col)},uA:{value:a},uS:{value:sc},uSp:{value:sp}},transparent:true,depthWrite:false,vertexShader:`varying vec2 vU;varying vec3 vW;void main(){vU=uv;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
 fragmentShader:LIB+`varying vec2 vU;varying vec3 vW;uniform vec3 uC;uniform float uA,uS,uSp;void main(){vec2 p=vW.xy*uS+vec2(uTime*uSp,vW.z);float f=fbm(p*vec2(.5,1.)+fbm(p*.7)*.9);float a=smoothstep(.28,.85,f)*smoothstep(0.,.18,vU.y)*smoothstep(1.,.25,vU.y)*uA*smoothstep(0.,.1,vU.x)*smoothstep(1.,.9,vU.x);vec3 c=uC+pts(vW,vec3(0,1,0))*.13;gl_FragColor=vec4(c,a);}`});
 return{U,skyU,mk,ground,sky,fog}}
export class Pts{constructor(n,blend=true){this.n=n;this.g=new T.BufferGeometry();this.p=new Float32Array(n*3);this.c=new Float32Array(n*4);this.s=new Float32Array(n);
  this.g.setAttribute('position',new T.BufferAttribute(this.p,3));this.g.setAttribute('aC',new T.BufferAttribute(this.c,4));this.g.setAttribute('aS',new T.BufferAttribute(this.s,1));this.k=0;
  this.m=new T.Points(this.g,new T.ShaderMaterial({uniforms:{uH:{value:800}},transparent:true,depthWrite:false,blending:blend?T.AdditiveBlending:T.NormalBlending,vertexShader:`attribute vec4 aC;attribute float aS;varying vec4 vC;uniform float uH;void main(){vC=aC;vec4 v=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;gl_PointSize=min(400.,aS*uH*projectionMatrix[1][1]*.5/-v.z);}`,
  fragmentShader:blend?`varying vec4 vC;void main(){float d=length(gl_PointCoord-.5)*2.;float a=max(0.,1.-d);gl_FragColor=vec4(vC.rgb*(a*a+pow(a,6.)*2.),vC.a);}`:`varying vec4 vC;void main(){float d=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,.1,d);gl_FragColor=vec4(vC.rgb,vC.a*a);}`}));this.m.frustumCulled=false;this.m.renderOrder=blend?20:15}
  reset(){this.k=0}add(x,y,z,s,r,g,b,a=1){if(this.k>=this.n)return;const k=this.k++;this.p.set([x,y,z],k*3);this.c.set([r,g,b,a],k*4);this.s[k]=s}
  flush(){this.g.setDrawRange(0,this.k);for(const a of['position','aC','aS'])this.g.attributes[a].needsUpdate=true}}
export class Post{constructor(r){this.r=r;this.sc=new T.Scene();this.cam=new T.OrthographicCamera(-1,1,1,-1,0,1);this.q=new T.Mesh(new T.PlaneGeometry(2,2));this.sc.add(this.q);
  const o={type:T.HalfFloatType,depthBuffer:false};this.main=new T.WebGLRenderTarget(4,4,{type:T.HalfFloatType,samples:4,depthTexture:new T.DepthTexture(4,4)});this.a=new T.WebGLRenderTarget(4,4,o);this.b=new T.WebGLRenderTarget(4,4,o);this.c=new T.WebGLRenderTarget(4,4,o);this.d=new T.WebGLRenderTarget(4,4,o);
  const v=`varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}`;
  this.bl=new T.ShaderMaterial({uniforms:{t:{value:null},d:{value:new T.Vector2()},br:{value:0}},depthTest:false,vertexShader:v,fragmentShader:`varying vec2 u;uniform sampler2D t;uniform vec2 d;uniform float br;void main(){vec3 s=vec3(0);float w=0.;for(int i=-5;i<=5;i++){float g=exp(-float(i*i)/12.);vec3 c=clamp(texture2D(t,u+d*float(i)).rgb,vec3(0.),vec3(6.));if(br>.5)c=c*smoothstep(.55,1.5,max(c.r,max(c.g,c.b)));s+=c*g;w+=g;}gl_FragColor=vec4(s/w,1.);}`});
  this.co=new T.ShaderMaterial({uniforms:{t:{value:null},a:{value:null},b:{value:null},z:{value:null},nf:{value:new T.Vector2(.5,300)},fo:{value:new T.Vector4(10,16,70,200)},tm:{value:0},fl:{value:0},dk:{value:0},px:{value:new T.Vector2()},ab:{value:0}},depthTest:false,vertexShader:v,
  fragmentShader:`varying vec2 u;uniform sampler2D t,a,b,z;uniform vec2 nf,px;uniform vec4 fo;uniform float tm,fl,dk,ab;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
  vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
  void main(){vec2 q=u+(u-.5)*0.;float d=texture2D(z,q).r;float n=nf.x,f=nf.y;float l=n*f/(f-d*(f-n));float c=max(smoothstep(fo.y,fo.x,l),smoothstep(fo.z,fo.w,l)*.75);
   vec2 e=(u-.5)*ab;vec3 s=vec3(texture2D(t,u+e).r,texture2D(t,u).g,texture2D(t,u-e).b);s=mix(s,texture2D(a,u).rgb,c);s+=texture2D(b,u).rgb*.85;s+=fl;
   s=aces(s*1.08);s=pow(s,vec3(1./2.2));s=mix(s,s*s*(3.-2.*s),.35);float vg=length((u-.5)*vec2(1.,.9));s*=1.-smoothstep(.38,.85,vg)*.55;s+=(h(u*917.+fract(tm))-.5)*.028;gl_FragColor=vec4(s*(1.-dk),1.);}`})}
 size(w,h){this.main.setSize(w,h);const a=Math.max(4,w>>2),b=Math.max(4,h>>2);this.a.setSize(a,b);this.b.setSize(a,b);this.c.setSize(a>>1,b>>1);this.d.setSize(a>>1,b>>1);this.w=w;this.h=h}
 pass(m,to){this.q.material=m;this.r.setRenderTarget(to);this.r.render(this.sc,this.cam)}
 render(s,c){const r=this.r,B=this.bl.uniforms;r.setRenderTarget(this.main);r.render(s,c);const W=this.a.width,H=this.a.height;
  B.br.value=0;B.t.value=this.main.texture;B.d.value.set(.45/W,0);this.pass(this.bl,this.b);B.t.value=this.b.texture;B.d.value.set(0,.45/H);this.pass(this.bl,this.a);
  B.br.value=1;B.t.value=this.a.texture;B.d.value.set(2/W,0);this.pass(this.bl,this.d);B.br.value=0;B.t.value=this.d.texture;B.d.value.set(0,2/H);this.pass(this.bl,this.c);
  const U=this.co.uniforms;U.t.value=this.main.texture;U.a.value=this.a.texture;U.b.value=this.c.texture;U.z.value=this.main.depthTexture;this.pass(this.co,null)}}
