"""主角「墮落王子」：圖生 3D 的低模（tools/hero_bake.py 的輸出）綁到共用骨架，加披風、碎冠、大劍，寫出 assets/hero.glb 與三張貼圖。
用法：python tools/hero.py <hero_bake 的輸出資料夾> <全身圖>"""
import sys, heapq
sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from models import *
from PIL import Image
BAKED = 9; SRC, ART = sys.argv[1:3]
D = np.load(f'{SRC}/low.npz'); V, F, UV = D['V'].astype(float), D['F'].astype(int), D['UV'].astype(float)

# ---------- 骨架：關節位置照這個模型量的 ----------
def make_rig():
    r = Rig(BASE); r.grip = {}
    P = dict(hips=(0, 1.0, .045), spine=(0, 1.13, .045), chest=(0, 1.24, .05), neck=(0, 1.575, .035), head=(0, 1.69, .05))
    for s, x in (('L', 1), ('R', -1)):
        P |= {'clav' + s: (x * .035, 1.50, .05), 'uarm' + s: (x * .200, 1.495, .032), 'farm' + s: (x * .345, 1.235, .052), 'hand' + s: (x * .432, 1.02, .130), 'thigh' + s: (x * .105, .97, .045), 'shin' + s: (x * .136, .545, .045), 'foot' + s: (x * .172, .115, .022), 'toe' + s: (x * .195, .035, .095)}
        r.grip[s] = norm(np.array([-x * .25, .25, .93])); P['palm' + s] = (x * .448, .935, .160)
    r.pos = {k: np.array(v, float) for k, v in P.items()}; return r

def heat(V, F, rig):
    """Blender 的熱擴散自動權重。"""
    ob = to_bpy(Mesh(V, F)); ar = bpy.data.armatures.new('a'); ao_ = bpy.data.objects.new('a', ar); bpy.context.collection.objects.link(ao_); bpy.context.view_layer.objects.active = ao_; bpy.ops.object.mode_set(mode='EDIT'); P = rig.pos
    tail = dict(hips=P['spine'], spine=P['chest'], chest=P['neck'], neck=P['head'], head=P['head'] + [0, .2, 0])
    for s in 'LR': tail |= {'clav' + s: P['uarm' + s], 'uarm' + s: P['farm' + s], 'farm' + s: P['hand' + s], 'hand' + s: P['palm' + s] + (P['palm' + s] - P['hand' + s]) * .8, 'thigh' + s: P['shin' + s], 'shin' + s: P['foot' + s], 'foot' + s: P['toe' + s], 'toe' + s: P['toe' + s] + [0, 0, .06]}
    for n in rig.names: b = ar.edit_bones.new(n); b.head = P[n]; b.tail = tail[n]
    bpy.ops.object.mode_set(mode='OBJECT'); bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); ao_.select_set(True); bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    W = np.zeros((len(V), len(rig.names))); gi = {g.index: rig.names.index(g.name) for g in ob.vertex_groups}
    for v in ob.data.vertices:
        for g in v.groups: W[v.index, gi[g.group]] = g.weight
    ok = W.sum(1) > .01; print('自動權重沒涵蓋的點', (~ok).sum(), '/', len(V)); kd = KDTree(ok.sum()); I = np.where(ok)[0]; [kd.insert(V[i], int(i)) for i in I]; kd.balance()
    for i in np.where(~ok)[0]: W[i] = W[kd.find(V[i])[1]]
    return W / W.sum(1, keepdims=True)

def flood(V, F, seeds):
    """沿著表面走，每個點離哪一組種子最近。"""
    adj = [[] for _ in V]
    for a, b in {tuple(sorted(e)) for f in F.tolist() for e in ((f[0], f[1]), (f[1], f[2]), (f[2], f[0]))}: d = float(np.linalg.norm(V[a] - V[b])); adj[a].append((b, d)); adj[b].append((a, d))
    best = np.full(len(V), np.inf); lab = np.zeros(len(V), int); q = []
    for l, ids in enumerate(seeds):
        for i in ids: best[i] = 0; lab[i] = l; q.append((0., int(i)))
    heapq.heapify(q)
    while q:
        d, i = heapq.heappop(q)
        if d > best[i]: continue
        for j, w in adj[i]:
            if d + w < best[j]: best[j] = d + w; lab[j] = lab[i]; heapq.heappush(q, (d + w, j))
    return lab

rig = make_rig(); P = rig.pos; W = heat(V, F, rig); ix = rig.names.index
x, y, z = V.T; ax = np.abs(x); lerp1 = lambda yy, a: np.interp(yy, [.035, .115, .545, .97], a)
leg = np.hypot(ax - lerp1(y, [.18, .172, .136, .105]), z - lerp1(y, [.05, .03, .045, .045]))
armpart = W[:, [ix(n + s) for n in ('uarm', 'farm', 'hand') for s in 'LR']].sum(1) > .5
low_ = (y < 1.03) & ~armpart
lab = flood(V, F, [np.where(low_ & ((y < .40) | ((leg < .088) & (y < .80))))[0], np.where(low_ & (leg > .125) & (y > .43) & (y < .80))[0], np.where((y >= 1.03) | armpart)[0]])
coat = (lab == 1) & low_ & ~((ax < .13) & (z > .07) & (y > .60));   # 背心的兩片短前擺貼著大腿走 print('大衣點', coat.sum())
# 領子跟胸口走，不要跟頭轉
col = (y < 1.665) & (y > 1.47) & (np.hypot(x, z - .035) > .088) & ~armpart & (W[:, ix('head')] < .9); k = (W[:, ix('head')] + W[:, ix('neck')]) * col; W[:, ix('head')] *= ~col; W[:, ix('neck')] *= ~col; W[:, ix('chest')] += k
# 兩腿各跟各的
for s, sx in (('L', 1), ('R', -1)):
    o = 'R' if s == 'L' else 'L'; m_ = (lab == 0) & (x * sx > .02) & (y < .88)
    for n in ('thigh', 'shin', 'foot', 'toe'): W[m_, ix(n + s)] += W[m_, ix(n + o)]; W[m_, ix(n + o)] = 0
# 大衣下襬：六條布料骨鏈，前、側、後各一對
YS = (.90, .74, .58); ANG = dict(coatA=38, coatB=92, coatC=150); a = np.degrees(np.arctan2(x, z - .045)); names = {}
for nm, g in ANG.items():
    for s, sx in (('L', 1), ('R', -1)):
        pts = []
        for yy in YS:
            c = coat & (np.abs(y - yy) < .05) & (np.abs(a - sx * g) < 22); q = V[c].mean(0) if c.sum() > 3 else np.array([sx * .2 * math.sin(math.radians(g)), yy, .045 + .18 * math.cos(math.radians(g))]); pts.append((q[0], yy, q[2]))
        chain(rig, nm + s, 'hips', pts); names[nm + s] = pts
W = np.hstack([W, np.zeros((len(V), len(rig.names) - W.shape[1]))]); ix = rig.names.index
body_w = W.copy(); drop_ = sm(.99, .84, y) if False else 1 - sm(.84, .99, y); ga = np.array(list(ANG.values()), float)
C_ = np.zeros_like(W)
for s, sx in (('L', 1), ('R', -1)):
    side = (x * sx > 0)
    for i, nm in enumerate(ANG):
        wa = np.interp(np.abs(a), ga, np.eye(3)[i]) * side; nodes = [.98, .84, .68, .50]
        for j, b in enumerate(['hips'] + [f'{nm}{s}_{q}' for q in range(3)]): C_[:, ix(b)] += wa * np.interp(-y, [-n for n in nodes], np.eye(4)[j])
    # 前片帶一點大腿，抬腿時不會穿出來
    f_ = side * np.interp(np.abs(a), [30, 80, 110], [.45, .22, 0]) * drop_; C_ *= (1 - f_)[:, None]; C_[:, ix('thigh' + s)] += f_
mix = (coat * drop_)[:, None]; W = body_w * (1 - mix) + C_ * mix
# 權重沿表面抹順一點，接縫不會折
E_ = np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); E_ = np.vstack([E_, E_[:, ::-1]]); cnt = np.bincount(E_[:, 0], minlength=len(V))[:, None]
for _ in range(2): Q = np.zeros_like(W); np.add.at(Q, E_[:, 0], W[E_[:, 1]]); W = W * .5 + Q / np.maximum(cnt, 1) * .5
W /= W.sum(1, keepdims=True)
UV[..., 1] = 1 - UV[..., 1]
hero = Mesh(V, F, UV, layer=BAKED, color=(1, 1, 1)); hero.S[:] = -1; hero.W = {n: W[:, i] for i, n in enumerate(rig.names)}

# ---------- 貼圖：金色裂紋與眼睛從原圖正面投影回來 ----------
def textures():
    col = np.asarray(Image.open(f'{SRC}/color.png').convert('RGB')).astype(float); mr = np.asarray(Image.open(f'{SRC}/mr.png').convert('RGB')).astype(float); R = len(col)
    art = np.asarray(Image.open(ART).convert('RGB')).astype(float); fg = np.abs(art - art[4:30, 4:30].mean((0, 1))).max(2) > 60; ys, xs = np.where(fg); x0, x1 = np.percentile(xs, [.02, 99.98]); y0, y1 = np.percentile(ys, [.02, 99.98]); print('原圖人物範圍', x0, x1, y0, y1)
    hot = ((art[..., 0] > 175) & (art[..., 1] > 125) & (art[..., 0] - art[..., 2] > 85) & (art[..., 1] - art[..., 2] > 45)).astype(float)
    glow = np.zeros((R, R)); fn = Mesh(V, F).fnormals(); fn = norm(fn); c = V[F].mean(1)
    want = (fn[:, 2] > .05) & (((c[:, 1] > 1.36) & (np.abs(c[:, 0]) < .085) & (c[:, 1] < 1.80)) | ((c[:, 0] > .38) & (c[:, 1] < 1.03)))
    for t in np.where(want)[0]:
        q = UV[t] * R; lo = np.floor(q.min(0)).astype(int); hi = np.ceil(q.max(0)).astype(int) + 1; gx, gy = np.meshgrid(np.arange(lo[0], hi[0]) + .5, np.arange(lo[1], hi[1]) + .5); A = np.array([q[1] - q[0], q[2] - q[0]]).T; dt = np.linalg.det(A)
        if abs(dt) < 1e-9: continue
        b = np.stack([gx - q[0, 0], gy - q[0, 1]], -1) @ np.linalg.inv(A).T; w0 = 1 - b.sum(-1); ins = (b.min(-1) > -.08) & (w0 > -.08)
        if not ins.any(): continue
        p = w0[ins, None] * V[F[t, 0]] + b[ins][:, :1] * V[F[t, 1]] + b[ins][:, 1:] * V[F[t, 2]]
        px = x0 + (p[:, 0] - V[:, 0].min()) / np.ptp(V[:, 0]) * (x1 - x0); py = y1 - p[:, 1] / V[:, 1].max() * (y1 - y0); g = hot[np.clip(py, 0, len(art) - 1).astype(int), np.clip(px, 0, art.shape[1] - 1).astype(int)]
        iy, ix_ = np.clip(gy[ins].astype(int), 0, R - 1), np.clip(gx[ins].astype(int), 0, R - 1); glow[iy, ix_] = np.maximum(glow[iy, ix_], g)
    for _ in range(2): glow = np.maximum.reduce([glow] + [np.roll(glow, s, ax_) * .8 for s in (1, -1) for ax_ in (0, 1)])
    gap = mr.max(2) < 8; mr[gap] = (0, 215, 200); col[gap] = np.median(col[~gap], 0)   # 空白處填滿，縮小貼圖時接縫不會滲色
    print('發光像素', int((glow > .5).sum())); g = glow[..., None]; col = col * (1 - g) + np.array((255, 190, 80)) * g
    im = lambda A_, n: Image.fromarray(np.clip(A_, 0, 255).astype('u1')).resize((n, n), Image.LANCZOS)
    im(col, 2048).save(os.path.join(OUT, 'hero-color.webp'), quality=84, method=6); im(np.stack([glow * 255, mr[..., 1], mr[..., 2]], -1), 1024).save(os.path.join(OUT, 'hero-arm.webp'), quality=84, method=6); im(np.asarray(Image.open(f'{SRC}/normal.png').convert('RGB')), 1024).save(os.path.join(OUT, 'hero-normal.webp'), quality=88, method=6)

# ---------- 披風、碎冠、大劍 ----------
def cape():
    rows = [(1.590, .125, .10, .120, .03), (1.545, .225, .12, .165, .02, .3), (1.42, .275, .14, .205, .01, .8), (1.20, .295, .14, .245, 0, 1.2), (.90, .325, .14, .305, -.02, 1.7), (.52, .37, .14, .375, -.04, 2.1)]; R = np.array([r[:5] for r in rows])
    def at(deg, yy): r_ = [np.interp(-yy, -R[:, 0], R[:, i]) for i in range(1, 5)]; t = math.radians(deg); return (math.sin(t) * r_[0], yy, r_[3] + r_[2] * math.cos(t))
    cols = [('capeC', 150), ('capeB', 190), ('capeA', 230)]
    for n, d in cols: chain(rig, n, 'chest', [at(d, yy) for yy in (1.42, 1.15, .88, .64)])
    m = wrap(lerp_rows(rows, 20), 40, .034, 8, 7, arc=(138, 246), layer=CLOTH, color=(.42, .06, .055), smooth=65); m = tatter(m, .76, 9, 6.5, .06); fray(m, .35); chain_w(m, rig, [(n, math.radians(d)) for n, d in cols], 'chest'); return mottle(m, .16, 9)
def crown():
    r = np.random.default_rng(4); out = []; c = np.array([0, 1.835, .035]); n = 8
    for i in range(n):
        a0 = 2 * math.pi * i / n + .2; half = r.uniform(.20, .30); dy = r.uniform(-.016, .022); rad = .178 + r.uniform(-.006, .012); A = np.linspace(-half, half, 7); hgt = r.uniform(.035, .060)
        rows = [[(math.sin(a0 + t) * rad * k_, h0 + top * hgt * (1 if top > 0 else .5) * max(0, 1 - abs(t) / half * 1.25), math.cos(a0 + t) * rad * k_) for t in A] for k_, h0, top in ((1.02, 0, -1), (1.03, .010, 0), (1.0, .024, 0), (1.03, .032, 1))]
        g = grid(np.array(rows), layer=METAL, color=(.74, .50, .19), smooth=35); g.C[7:21] = (.22, .13, .07); g.G[:] = .32; Mesh_flip_out(g, np.zeros(3)); g = solid(g, .009); g.rot('z', r.uniform(-14, 14), (math.sin(a0) * rad, .02, 0)).move(c + [0, dy, 0]); out.append(g)
    return join(out).rot('x', -13, c).rigid('head')
def greatsword():
    L = 1.30; ys = np.array([0, .05, .12, .45, .85, 1.08, 1.20, L]); w = np.array([.050, .060, .055, .058, .064, .060, .040, .001]); th = .010; rows = []
    for yy, h in zip(ys, w): rows.append([(-h, yy, 0), (-h * .62, yy, th), (0, yy, th * .55), (h * .62, yy, th), (h, yy, 0), (h * .62, yy, -th), (0, yy, -th * .55), (-h * .62, yy, -th)])
    bl = fixout(grid(np.array(rows), True, layer=METAL, color=(.24, .23, .25), smooth=20)); e = np.arange(len(bl.V)) % 4 == 0; bl.C[e] = (1, .62, .26); bl.G[e] = .45; r = np.random.default_rng(3); cr = []
    for sd in (1, -1):
        yy = .06; xx = 0.
        while yy < 1.12:
            y2 = yy + r.uniform(.05, .10); x2 = float(np.clip(xx + r.uniform(-.03, .03), -.028, .028)); segs = [((xx, yy), (x2, y2), .0032)]
            if r.random() < .6: segs.append(((x2, y2), (x2 + r.choice([-1, 1]) * r.uniform(.015, .03), y2 + r.uniform(.015, .045)), .002))
            for p, q, h in segs:
                p, q = np.array(p), np.array(q); n_ = norm(np.array([-(q - p)[1], (q - p)[0]])) * h; cr.append(Mesh([(u[0], u[1], sd * .0112) for u in (p - n_, p + n_, q + n_, q - n_)], [[0, 2, 1], [0, 3, 2]] if sd > 0 else [[0, 1, 2], [0, 2, 3]], layer=SMOOTH, color=(1, .50, .14)).glow(1))
            yy, xx = y2, x2
    gd = [tube([(0, -.01, 0), (sx * .06, .005, 0), (sx * .12, .045, 0), (sx * .165, .11, 0)], [.022, .018, .013, .001], 6, flat=.7, layer=METAL, color=(.72, .52, .24)) for sx in (1, -1)] + [tube([(sx * .03, .0, 0), (sx * .075, .07, 0), (sx * .085, .15, 0)], [.014, .010, .001], 5, flat=.7, layer=METAL, color=(.30, .25, .22)) for sx in (1, -1)]
    gr = tube([(0, yy, 0) for yy in np.linspace(-.34, -.01, 10)], [.014, .017, .015, .017, .015, .017, .015, .017, .015, .018], 8, layer=LEATHER, color=(.14, .09, .07)); pm = tube([(0, -.42, 0), (0, -.385, 0), (0, -.35, 0), (0, -.33, 0)], [.001, .022, .026, .014], 6, layer=METAL, color=(.72, .52, .24))
    return weapon(join([bl, gr, pm] + gd + cr).rot('y', 55).move((0, .11, 0)), rig)   # 劍身轉個角度：俯視鏡頭才看得到寬面
rig.add('wpn', 'handR', P['palmR'])
parts = [cape(), crown(), greatsword()]; m = join([hero] + parts); ao(m, 20, .35, .6); 
# 倒影等效果直接讀頂點色，所以頂點色放貼圖的顏色；環境遮蔽改放 _misc.z，材質自己乘
n_ = len(V); tex = np.asarray(Image.open(f'{SRC}/color.png').convert('RGB')) / 255.; vu = np.zeros((n_, 2)); vu[F.reshape(-1)] = UV.reshape(-1, 2); px = np.clip((vu * len(tex)).astype(int), 0, len(tex) - 1)
m.CL = np.zeros(len(m.V)); m.CL[:n_] = m.AO[:n_]; m.AO[:n_] = 1; m.C[:n_] = tex[px[:, 1], px[:, 0]]; m.C = np.clip(m.C, 0, 1)
textures(); export(m, rig, 'hero', uvd=5)
