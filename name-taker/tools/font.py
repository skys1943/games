# 取 Yuji Boku 子集：python3 tools/font.py <原字型 woff2> src/ui/brush.woff2 tools/font-chars.txt
# 原字型沒有的字，用同字型的部件拼（你、砸、拖、啃、殮、攔、撿、榭、哪、丟）；沉、牆、吞、焰等異體字借日文字形。其他缺字回退系統襯線。
import io, sys
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.recordingPen import DecomposingRecordingPen, RecordingPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen

src, out, chars = sys.argv[1:4]
font = TTFont(src)
cmap = font.getBestCmap()
glyphs = font.getGlyphSet()


def contours(ch, lo, hi):
    pen = DecomposingRecordingPen(glyphs)
    glyphs[cmap[ord(ch)]].draw(pen)
    found, cur = [], []
    for op in pen.value:
        cur.append(op)
        if op[0] in ('closePath', 'endPath'):
            one = RecordingPen()
            one.value = cur
            box = BoundsPen(None)
            one.replay(box)
            if lo <= (box.bounds[0] + box.bounds[2]) / 2 < hi:
                found.append((one, box.bounds))
            cur = []
    return found


def compose(ch, parts):
    pen = TTGlyphPen(None)
    for part, lo, hi, x0, y0, x1, y1 in parts:
        got = contours(part, lo, hi)
        bx0, by0 = min(b[0] for _, b in got), min(b[1] for _, b in got)
        bx1, by1 = max(b[2] for _, b in got), max(b[3] for _, b in got)
        sx, sy = (x1 - x0) / (bx1 - bx0), (y1 - y0) / (by1 - by0)
        for one, _ in got:
            one.replay(TransformPen(pen, (sx, 0, 0, sy, x0 - bx0 * sx, y0 - by0 * sy)))
    name = 'uni%04X' % ord(ch)
    glyph = pen.glyph()
    font['glyf'][name] = glyph
    glyph.recalcBounds(font['glyf'])
    font['hmtx'][name] = (1000, glyph.xMin)
    if 'vmtx' in font:
        font['vmtx'][name] = (1000, 0)
    for t in font['cmap'].tables:
        if t.isUnicode():
            t.cmap[ord(ch)] = name


compose('你', [('作', 0, 390, 30, -60, 400, 800), ('弥', 480, 1000, 380, -50, 975, 800)])
compose('砸', [('砂', 0, 480, 20, -20, 440, 770), ('匝', 0, 1000, 430, -30, 985, 760)])
compose('拖', [('批', 0, 380, 20, -65, 420, 800), ('施', 480, 1000, 430, -50, 990, 800)])
compose('啃', [('呼', 0, 280, 10, 215, 385, 610), ('肯', 0, 1000, 350, -75, 990, 800)])  # 口字旁取自「呼」，把整個「口」壓扁會細得像缺字
compose('殮', [('殉', 0, 300, 15, -40, 450, 770), ('劍', 0, 500, 395, -70, 990, 800)])
compose('撿', [('批', 0, 380, 20, -65, 420, 800), ('劍', 0, 500, 400, -70, 990, 800)])
compose('攔', [('批', 0, 380, 20, -65, 400, 800), ('欄', 400, 1000, 400, -60, 985, 790)])
compose('榭', [('柱', 0, 400, 15, -70, 400, 800), ('謝', 380, 1000, 385, -60, 990, 790)])
compose('哪', [('呼', 0, 280, 10, 215, 320, 610), ('那', 0, 1000, 330, -70, 990, 790)])
compose('丟', [('ノ', 0, 1000, 190, 640, 790, 810), ('去', 0, 1000, 40, -60, 960, 690)])
for want, have in ('沉沈', '錄録', '牆墻', '說説', '擊撃', '吞呑', '焰焔', '啞唖'):
    for t in font['cmap'].tables:
        if t.isUnicode() and ord(want) not in t.cmap and ord(have) in t.cmap:
            t.cmap[ord(want)] = t.cmap[ord(have)]
font.setGlyphOrder(font.getGlyphOrder())
tmp = io.BytesIO()
font.flavor = None
font.save(tmp)
tmp.seek(0)
font = TTFont(tmp)
text = set(open(chars, encoding='utf8').read()) - {'\n'}
print('缺字：', ''.join(sorted(c for c in text if ord(c) not in font.getBestCmap())) or '無')
opt = subset.Options()
opt.flavor = 'woff2'
opt.layout_features = []
opt.hinting = False
opt.name_IDs = [0, 1, 2, 13, 14]
sub = subset.Subsetter(opt)
sub.populate(text=''.join(text))
sub.subset(font)
subset.save_font(font, out, opt)
