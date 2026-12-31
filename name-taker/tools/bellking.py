"""喪鐘王：圖生 3D 的身體與鐘頭（各跑一次 tools/hero_bake.py）合成一張貼圖、綁到共用骨架，加披風、鐘舌、鐘槌，寫出 assets/bellking.glb 與三張貼圖。
用法：python tools/bellking.py <身體烘焙資料夾> <鐘頭烘焙資料夾> <身體圖> <鐘頭圖>"""
import sys
sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from models import *
from PIL import Image
BAKED = 9; BODY, HEAD, ART_B, ART_H = sys.argv[1:5]; HOT = (1, .50, .14); KH = .85; HY = 1.60   # 鐘頭縮放、鐘口高度
load = lambda d: (lambda D: (D['V'].astype(float), D['F'].astype(int), D['UV'].astype(float)))(np.load(f'{d}/low.npz'))
Vb, Fb, Ub = load(BODY); Vh, Fh, Uh = load(HEAD); Ub[..., 1] = 1 - Ub[..., 1]; Uh[..., 1] = 1 - Uh[..., 1]

# ---------- 骨架：關節位置照這個模型量的 ----------
rig = Rig(BASE); rig.grip = {}
P = dict(hips=(0, .96, 0), spine=(0, 1.08, 0), chest=(0, 1.19, 0), neck=(0, 1.53, 0), head=(0, 1.60, 0))
for s, x in (('L', 1), ('R', -1)):
    P |= {'clav' + s: (x * .05, 1.45, 0), 'uarm' + s: (x * .245, 1.44, -.005), 'farm' + s: (x * .435, 1.185, -.005), 'hand' + s: (x * .570, .985, .055), 'thigh' + s: (x * .145, .90, 0), 'shin' + s: (x * .205, .50, .02), 'foot' + s: (x * .235, .115, -.06), 'toe' + s: (x * .265, .035, .10)}
    rig.grip[s] = norm(np.array([-x * .25, .25, .93])); P['palm' + s] = (x * .590, .895, .075)
rig.pos = {k: np.array(v, float) for k, v in P.items()}; P = rig.pos; ix = rig.names.index

# ---------- 身體權重：盔甲是硬塊。先分組，組內才過渡；跨組的面切掉（重建外殼時黏在一起的），裡面另外墊鎖甲 ----------
W = heat(Vb, Fb, rig) ** 2.2; x, y, z = Vb.T; ax = np.abs(x); L_ = x > 0
arm = ax > np.interp(y, [.75, 1.0, 1.2, 1.3, 1.36, 1.38], [.42, .40, .275, .245, .235, .155]); rad = np.hypot(ax - np.interp(y, [.5, .9], [.205, .16]), z)
knee = (y < .69) & (z > .07) & (ax > .09); tas = ~arm & (y > .62) & (y < .98) & (rad > .125) & ~knee; leg = ~arm & ~tas & (y < .95) & ((ax > .055) | (y < .60)); cloth = (ax < .125) & (np.abs(z) > .145) & (y < .78); tas &= ~cloth; leg &= ~cloth
grp = np.where(cloth, 7, np.where(arm, 1, np.where(leg, 3, np.where(tas, 5, 0)))) + np.where((arm | leg) & ~cloth & L_, 1, 0); print('各組點數', np.bincount(grp, minlength=8))
BONES = {0: ('hips', 'spine', 'chest'), 5: ('hips',), 7: ('hips',)}
for i, s in ((1, 'R'), (2, 'L')): BONES[i] = tuple(n + s for n in ('clav', 'uarm', 'farm', 'hand')); BONES[i + 2] = tuple(n + s for n in ('thigh', 'shin', 'foot', 'toe'))
keep = np.zeros_like(W)
for g_, bs in BONES.items(): keep[np.ix_(grp == g_, [ix(n) for n in bs])] = 1
W = W * keep + keep * 1e-5; W /= W.sum(1, keepdims=True)
def blend(k, d):
    """把 k（0..1）比例的權重換成 d 指定的骨頭"""
    global W
    T = np.zeros_like(W)
    for n, v in d.items(): T[:, ix(n)] += v
    W = W * (1 - k)[:, None] + T * k[:, None]
for i, (s, sx) in ((1, ('R', -1)), (2, ('L', 1))):
    d = np.stack([x * sx - .245, y - 1.44], 1) @ norm(np.array([.19, -.255])); blend((grp == i) * (1 - sm(.07, .15, d)), {'clav' + s: .5, 'uarm' + s: .5})   # 肩甲整塊跟鎖骨與上臂各半
q = sm(-.10, .10, x); low = np.interp(y, [.70, .95], [.45, .05]) * (grp == 5); T = np.zeros_like(W); T[:, ix('hips')] = 1 - low; T[:, ix('thighL')] = low * q; T[:, ix('thighR')] = low * (1 - q); W[grp == 5] = T[grp == 5]
gf = grp[Fb]; same = (gf == gf[:, :1]).all(1) | ((gf == 7) | (gf == 5) | (gf == 0)).all(1); print('切掉的面', (~same).sum()); Fb = Fb[same]; Ub = Ub[same]
# 前後兩片紅布：布料骨鏈
for nm, sz in (('tabF', 1), ('tabB', -1)):
    pts = [(0, yy, sz * .195) for yy in (.76, .66, .57)]; chain(rig, nm, 'hips', pts); W = np.hstack([W, np.zeros((len(Vb), 3))]); ix = rig.names.index
    c = (grp == 7) & (z * sz > 0); nodes = ['hips'] + [f'{nm}_{i}' for i in range(3)]; print(nm, '布料點', c.sum()); W[c] = 0
    for j, b in enumerate(nodes): W[c, ix(b)] = np.interp(-y[c], [-.77, -.71, -.61, -.53], np.eye(4)[j])
E_ = np.vstack([Fb[:, [0, 1]], Fb[:, [1, 2]], Fb[:, [2, 0]]]); E_ = np.vstack([E_, E_[:, ::-1]]); cnt = np.bincount(E_[:, 0], minlength=len(Vb))[:, None]
for _ in range(2): Q = np.zeros_like(W); np.add.at(Q, E_[:, 0], W[E_[:, 1]]); W = W * .5 + Q / np.maximum(cnt, 1) * .5
W /= W.sum(1, keepdims=True)

# ---------- 貼圖：身體在左 2/3，鐘頭在右 1/3（直向拉長）；裂縫的火光從原圖正面投影回來 ----------
def texels(V, F, UV, R):
    """逐三角形列出每個貼圖像素對應的模型位置"""
    for t in range(len(F)):
        q = UV[t] * R; lo = np.floor(q.min(0)).astype(int); hi = np.ceil(q.max(0)).astype(int) + 1; gx, gy = np.meshgrid(np.arange(lo[0], hi[0]) + .5, np.arange(lo[1], hi[1]) + .5); A = np.array([q[1] - q[0], q[2] - q[0]]).T; dt = A[0, 0] * A[1, 1] - A[0, 1] * A[1, 0]
        if abs(dt) < 1e-9: continue
        dx, dy = gx - q[0, 0], gy - q[0, 1]; b1 = (A[1, 1] * dx - A[0, 1] * dy) / dt; b2 = (-A[1, 0] * dx + A[0, 0] * dy) / dt; b0 = 1 - b1 - b2; ins = (b0 > -.08) & (b1 > -.08) & (b2 > -.08)
        if ins.any(): yield t, np.clip(gy[ins].astype(int), 0, R - 1), np.clip(gx[ins].astype(int), 0, R - 1), b0[ins, None] * V[F[t, 0]] + b1[ins, None] * V[F[t, 1]] + b2[ins, None] * V[F[t, 2]]
def art(path, V):
    a = np.asarray(Image.open(path).convert('RGB')).astype(float); fg = np.abs(a - a[4:30, 4:30].mean((0, 1))).max(2) > 60; ys, xs = np.where(fg); x0, x1 = np.percentile(xs, [.02, 99.98]); y0, y1 = np.percentile(ys, [.02, 99.98])
    return a, lambda p: (np.clip(y1 - (p[:, 1] - V[:, 1].min()) / np.ptp(V[:, 1]) * (y1 - y0), 0, len(a) - 1).astype(int), np.clip(x0 + (p[:, 0] - V[:, 0].min()) / np.ptp(V[:, 0]) * (x1 - x0), 0, a.shape[1] - 1).astype(int))
def maps(d):
    g = lambda n: np.asarray(Image.open(f'{d}/{n}.png').convert('RGB')).astype(float); c, m, n = g('color'), g('mr'), g('normal'); gap = m.max(2) < 8; m[gap] = (0, 200, 200); c[gap] = np.median(c[~gap], 0); return c, m, n
def bake_body():
    c, m, n = maps(BODY); R = len(c); g = np.zeros((R, R)); a, at = art(ART_B, Vb); hot = ((a[..., 0] > 150) & (a[..., 0] - a[..., 2] > 85) & (a[..., 1] > 55) & (a[..., 0] - a[..., 1] > 50)).astype(float); fn = norm(Mesh(Vb, Fb).fnormals()); ce = Vb[Fb].mean(1)
    want = (fn[:, 2] > .05) & (ce[:, 1] > 1.06) & (ce[:, 1] < 1.52) & (np.abs(ce[:, 0]) < .24)
    for t, iy, jx, p in texels(Vb, Fb, Ub, R):
        if want[t]: r_, c_ = at(p); g[iy, jx] = np.maximum(g[iy, jx], hot[r_, c_])
    return c, m, n, g
def bake_head():
    c, m, n = maps(HEAD); R = len(c); g = np.zeros((R, R)); a, at = art(ART_H, Vh); from scipy import ndimage as nd; dk = a.max(2) < 38; yy_, xx_ = np.mgrid[:len(a), :a.shape[1]]; dk &= np.abs(xx_ - a.shape[1] / 2) < a.shape[1] * .16
    lab, k_ = nd.label(nd.binary_dilation(dk, iterations=2)); big = 1 + np.argmax(nd.sum(dk, lab, range(1, k_ + 1))); dep = nd.distance_transform_edt(dk & (lab == big)); px_ = np.ptp(np.where(np.abs(a - a[4:30, 4:30].mean((0, 1))).max(2) > 60)[0]) / 1.286; fn = norm(Mesh(Vh, Fh).fnormals()); ce = Vh[Fh].mean(1); inner = ((fn * ce)[:, [0, 2]].sum(1) < 0) & (np.hypot(ce[:, 0], ce[:, 2]) < np.interp(ce[:, 1], [0, .1, .2, .4, .7, .85, .9], [.46, .445, .385, .30, .28, .26, .10])) & (ce[:, 1] < .9) & (ce[:, 1] > .02)
    print('鐘內三角形', inner.sum())
    for t, iy, jx, p in texels(Vh, Fh, Uh, R):
        if inner[t]:   # 裡面：焦黑，越往上越像餘燼
            e = np.exp(-((p[:, 1] - .52) / .24) ** 2); v = np.clip(noise(p, 9, 5) * .5 + .5, 0, 1); g[iy, jx] = np.clip(.16 + .62 * e * (.45 + .75 * v), 0, .82); c[iy, jx] = np.array((52, 26, 17)) * (.6 + .8 * v[:, None])
        elif fn[t, 2] > .2 and .44 < ce[t, 1] < .92 and -.06 < ce[t, 0] < .20:   # 往上延伸的細裂縫
            r_, c_ = at(p); u = dep[r_, c_] / px_; on = u > 0; g[iy, jx] = np.maximum(g[iy, jx], on * np.clip(.74 - u * 22, .42, .74)); c[iy[on], jx[on]] = (46, 22, 14)   # 邊緣亮、中間暗，像往裡燒
    return c, m, n, g
B_, H_ = bake_body(), bake_head(); print('發光像素', [int((q[3] > .5).sum()) for q in (B_, H_)]); OUTW = 2048; RH = OUTW * 2 // 3 // 4 * 4; WB = RH; OUTW = WB + RH // 2
def save(name, imgs, k, q):
    sz = lambda n: int(n * k); im = Image.new('RGB', (sz(OUTW), sz(RH)))
    for i, (a, (x0, w)) in enumerate(zip(imgs, ((0, WB), (WB, RH // 2)))): im.paste(Image.fromarray(np.clip(a, 0, 255).astype('u1')).resize((sz(w), sz(RH)), Image.LANCZOS), (sz(x0), 0))
    im.save(os.path.join(OUT, f'bellking-{name}.webp'), quality=q, method=6)
def spread(g):
    for _ in range(2): g = np.maximum.reduce([g] + [np.roll(g, s, a) * .8 for s in (1, -1) for a in (0, 1)])
    return g
G_ = [spread(B_[3]), H_[3]]; hotc = lambda c, g: c * (1 - .8 * g[..., None]) + np.array((255, 150, 60)) * .8 * g[..., None]; C2 = [hotc(B_[0], G_[0]), H_[0]]
save('color', C2, 1, 84); save('normal', [B_[2], H_[2]], .75, 88); save('arm', [np.stack([g * 255, q[1][..., 1], q[1][..., 2]], -1) for g, q in zip(G_, (B_, H_))], .75, 86)

# ---------- 組合 ----------
def vcol(V, F, UV, tex): vu = np.zeros((len(V), 2)); vu[F.reshape(-1)] = UV.reshape(-1, 2); q = np.clip((vu * len(tex)).astype(int), 0, len(tex) - 1); return np.clip(tex[q[:, 1], q[:, 0]] / 255, 0, 1)
def baked(V, F, UV, tex, u0, u1): m = Mesh(V, F, UV * [u1 - u0, 1] + [u0, 0], layer=BAKED, color=(1, 1, 1)); m.S[:] = -1; m.C = vcol(V, F, UV, tex); return m
SP = WB / OUTW; body_ = baked(Vb, Fb, Ub, C2[0], 0, SP); body_.W = {n: W[:, i] for i, n in enumerate(rig.names)}
hx = np.array([0, HY, 0]); rig.add('bell', 'head', hx + [0, .02, 0]); rig.add('clap', 'bell', hx + [0, .62, 0]); head_ = baked(Vh * KH + hx, Fh, Uh, C2[1], SP, 1).rigid('bell')
IRN = (.30, .24, .18); clap = join([tube([(0, .66, 0), (0, .16, 0)], [.020, .032], 8, layer=METAL, color=IRN), ball((.085, .105, .085), 14, 9, layer=METAL, color=(.26, .19, .13)).move((0, .09, 0)), ball((.04, .05, .04), 8, 6, layer=METAL, color=IRN).move((0, -.045, 0))]).move(hx).rigid('clap')
core = ball((.10, .13, .10), 12, 8, layer=SMOOTH, color=HOT).move(hx + [0, .46, 0]).rigid('bell').glow(1)
def lining():
    """盔甲縫隙裡看到的鎖甲"""
    K = dict(layer=MAIL, color=(.13, .12, .11)); t = tube([(0, .86, 0), (0, 1.05, 0), (0, 1.25, 0), (0, 1.42, 0), (0, 1.56, 0)], [.15, .15, .18, .17, .10], 14, **K); yy = t.V[:, 1]; t.V[:, 2] *= .8; out = [t.weights({'hips': 1 - sm(.95, 1.1, yy), 'spine': sm(.95, 1.1, yy) * (1 - sm(1.12, 1.28, yy)), 'chest': sm(1.12, 1.28, yy)})]
    for s in 'LR':
        for a, b, r in (('uarm', 'farm', .072), ('thigh', 'shin', .088)): p, q = P[a + s], P[b + s]; out.append(tube([p, (p + q) / 2, q], [r * 1.1, r, r * .9], 10, **K).rigid(a + s))
    return join(out)
def cape():
    rows = lerp_rows([(1.50, .25, .1, .235, .0), (1.42, .31, .1, .27, .0, .4), (1.2, .36, .1, .30, 0, 1), (.8, .43, .1, .37, -.02, 1.5), (.16, .54, .1, .47, -.05, 2)], 20)
    for nm, x_ in (('capeA', -.27), ('capeB', 0), ('capeC', .27)): chain(rig, nm, 'chest', [(x_ * (1 + .15 * i), yy, -(zz + .05 * (x_ == 0))) for i, (yy, zz) in enumerate(((1.40, .22), (1.05, .30), (.70, .36), (.38, .41)))])
    m = wrap(rows, 46, .035, 9, 31, arc=(104, 256), layer=CLOTH, color=(.30, .075, .06), smooth=65); m = tatter(m, .64, 31, 6, .13); fray(m, .5); chain_w(m, rig, [('capeC', math.pi - .8), ('capeB', math.pi), ('capeA', math.pi + .8)], 'chest'); return mottle(m, .14, 7)
rig.add('wpn', 'handR', P['palmR']); ham = weapon(bell_hammer(HOT), rig)
m = join([body_, head_, clap, core, cape(), ham, lining()]); ao(m, 20, .35, .6); n_ = len(Vb) + len(Vh); m.CL = np.zeros(len(m.V)); m.CL[:n_] = m.AO[:n_]; m.AO[:n_] = 1; print('三角形', len(m.F)); export(m, rig, 'bellking', uvd=5)
