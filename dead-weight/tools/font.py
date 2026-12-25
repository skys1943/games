# 取 Yuji Boku：補缺字（同字型的部件拼）、取子集
import sys
from fontTools.ttLib import TTFont
from fontTools import subset
from fontTools.pens.recordingPen import DecomposingRecordingPen, RecordingPen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.svgPathPen import SVGPathPen
src,out,js,chars=sys.argv[1:5]
f=TTFont(src);c=f.getBestCmap();gs=f.getGlyphSet()
def cons(ch,lo=0,hi=1000):
  p=DecomposingRecordingPen(gs);gs[c[ord(ch)]].draw(p);r=[];cur=[]
  for op in p.value:
    cur.append(op)
    if op[0] in('closePath','endPath'):
      q=RecordingPen();q.value=cur;b=BoundsPen(None);q.replay(b)
      m=(b.bounds[0]+b.bounds[2])/2
      if lo<=m<hi:r.append((q,b.bounds))
      cur=[]
  return r
def box(r): B=[b for _,b in r];return min(b[0] for b in B),min(b[1] for b in B),max(b[2] for b in B),max(b[3] for b in B)
def make(ch,parts):
  pen=TTGlyphPen(None)
  for src,lo,hi,tx0,ty0,tx1,ty1 in parts:
    r=cons(src,lo,hi);x0,y0,x1,y1=box(r);sx=(tx1-tx0)/(x1-x0);sy=(ty1-ty0)/(y1-y0)
    print(ch,src,len(r),(x0,y0,x1,y1))
    for q,_ in r:q.replay(TransformPen(pen,(sx,0,0,sy,tx0-x0*sx,ty0-y0*sy)))
  n='uni%04X'%ord(ch);g=pen.glyph();f['glyf'][n]=g;g.recalcBounds(f['glyf']);f['hmtx'][n]=(1000,g.xMin)
  if 'vmtx' in f:f['vmtx'][n]=(1000,0)
  for t in f['cmap'].tables:
    if t.isUnicode():t.cmap[ord(ch)]=n
hand=('批',0,380,20,-65,420,800)
make('扯',[hand,('止',0,1000,400,-20,975,740)])
make('拖',[hand,('施',480,1000,430,-50,990,800)])
make('砍',[('砂',0,480,20,-20,455,770),('欠',0,1000,400,-55,985,800)])
make('砸',[('砂',0,480,20,-20,440,770),('匝',0,1000,430,-30,985,760)])
make('你',[('作',0,390,30,-60,400,800),('弥',480,1000,380,-50,975,800)])
make('垮',[('地',0,360,10,30,360,740),('誇',470,1000,350,-60,985,790)])
make('丟',[('一',0,1000,170,700,830,815),('去',0,1000,30,-50,970,690)])
make('甩',[('用',0,1000,20,40,880,780),('し',0,1000,470,-70,985,330)])
for a,b in('鐮鎌','橫横','擊撃','錄録'):
  for t in f['cmap'].tables:
    if t.isUnicode() and ord(b) in t.cmap:t.cmap[ord(a)]=t.cmap[ord(b)]
f.setGlyphOrder(f.getGlyphOrder())
import io;tmp=io.BytesIO();f.flavor=None;f.save(tmp);tmp.seek(0);f=TTFont(tmp)
gs=f.getGlyphSet();c=f.getBestCmap()
if js!='-':
  o='';
  for ch in '死人很重':
    p=SVGPathPen(gs);gs[c[ord(ch)]].draw(p);o+=f"  {ch}: '{p.getCommands()}',\n"
  open(js,'w').write("// 標題字形取自 Yuji Boku 的輪廓（轉成 SVG path；座標 y 向上、1000 單位）\n// Copyright 2021 The Yuji Project Authors，SIL Open Font License 1.1，全文見 licenses/YujiBoku-OFL.txt\nexport const GLYPH = {\n"+o+"};\n")
txt=set(open(chars).read())-set('\n')
print('缺',''.join(x for x in sorted(txt) if ord(x) not in c))
o=subset.Options();o.flavor='woff2';o.layout_features=[];o.hinting=False;o.name_IDs=[0,1,2,13,14]
s=subset.Subsetter(o);s.populate(text=''.join(txt));s.subset(f);subset.save_font(f,out,o)
