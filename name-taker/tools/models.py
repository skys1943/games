# 產生〈奪名者〉所有人物：python3.13 tools/models.py [hero thrall crawler ghoul shield caster bellking scribe inkling binder nameless statue thief]
import sys
from models_lib import *

BONEW = (.66, .61, .52); RAG = (.42, .39, .33); STEEL = (.47, .47, .48); IRON = (.27, .27, .28); HIDE = (.27, .19, .13); BLACK = (.05, .05, .055); PALE = (.84, .80, .71); BRONZE = (.52, .37, .17); GOLD = (.62, .47, .22)

def mottle(m, amt=.18, f=9, seed=1, warm=None):
    k = noise(m.V, f, seed)[:, None]; m.C = np.clip(m.C * (1 + amt * k), 0, 1)
    if warm is not None: t = sm(.1, 1, noise(m.V, f * .6, seed + 5))[:, None]; m.C = m.C * (1 - t) + np.asarray(warm) * t
    return m
def dirt(m, y0=0., y1=.6, c=(.13, .10, .075), k=.75):
    t = (1 - sm(y0, y1, m.V[:, 1] + .08 * noise(m.V, 7, 3)))[:, None] * k; m.C = m.C * (1 - t) + np.asarray(c) * t; return m
def edge(m, ring_t, k=1.45):
    """參數曲面邊緣磨亮：ring_t 為 0..1 的沿長度座標。"""
    e = np.clip(np.maximum(1 - ring_t / .1, (ring_t - .9) / .1), 0, 1)[:, None]; m.C = np.clip(m.C * (1 + (k - 1) * e), 0, 1); return m

def plate(p0, p1, out, prof, arc=100, n=9, th=.007, ridge=0., layer=METAL, color=STEEL, bend=0., rim=.004):
    """包在 p0→p1 這一節外面的甲片；prof [(t,r)]，out 為甲片正面方向，arc 為半角（度，180＝整圈）。"""
    p0, p1 = np.asarray(p0, float), np.asarray(p1, float); d = p1 - p0; ax = norm(d); o = np.asarray(out, float); o = norm(o - ax * (o @ ax)); s = np.cross(ax, o); rows = []
    full = arc >= 180; A = np.linspace(-math.pi, math.pi, n, endpoint=False) if full else np.radians(np.linspace(-arc, arc, n))
    for i, (t, r) in enumerate(prof):
        e = rim if i in (0, len(prof) - 1) else 0
        rows.append([p0 + d * t + (r + e + ridge * max(0, 1 - abs(a) / .5)) * (math.cos(a) * o + math.sin(a) * s) + o * bend * t * t for a in A])
    m = grid(np.array(rows), full, layer=layer, color=color, smooth=40); T = np.repeat(np.linspace(0, 1, len(prof)), n); edge(m, T)
    m = Mesh_flip_out(m, (p0 + p1) / 2); return solid(m, th) if th else m
def Mesh_flip_out(m, c):
    P = m.V[m.F].mean(1) - c
    if np.einsum('ij,ij->', P, m.fnormals()) < 0:
        m.F = m.F[:, ::-1]
        if m.UV is not None: m.UV = m.UV[:, ::-1]
    return m

def wrap(rows, n=28, pleat=0., pf=9, seed=0, arc=None, twist=0., **k):
    """繞身體的布／帶：rows [(y,rx,rzf,rzb,zc,打褶幅度倍率)]；arc=(a0,a1) 度，0＝正前方，沒給就一整圈。"""
    A = np.linspace(0, 2 * math.pi, n, endpoint=False) if arc is None else np.radians(np.linspace(arc[0], arc[1], n)); P = []; SH = []; r = np.random.default_rng(seed); ph = r.uniform(0, 6, 3)
    for i, w in enumerate(rows):
        y, rx, rf, rb, zc = w[:5]; g = w[5] if len(w) > 5 else 0
        q = 1 + g * pleat * (np.sin(A * pf + ph[0]) + .6 * np.sin(A * pf * 1.7 + ph[1] + i * twist) + .3 * np.sin(A * pf * 3.1 + ph[2]))
        P.append(np.stack([np.sin(A) * rx * q, np.full(n, y) + 0 * A, zc + np.where(np.cos(A) > 0, rf, rb) * np.cos(A) * q], 1)); SH.append(np.clip(.80 + (q - 1) / max(pleat * 1.6, 1e-6) * .28, .45, 1.15) if pleat and g else np.ones(n))
    m = grid(np.array(P), arc is None, **k); m.t = np.repeat(np.linspace(0, 1, len(rows)), n); m.a = np.tile(A, len(rows)); m.C = np.clip(m.C * np.concatenate(SH)[:, None], 0, 1); return Mesh_flip_out(m, m.V.mean(0))

def lerp_rows(keys, n):
    keys = np.array([list(k) + [0] * (6 - len(k)) for k in keys], float); t = np.linspace(0, 1, len(keys)); x = np.linspace(0, 1, n); return np.stack([np.interp(x, t, keys[:, i]) for i in range(6)], 1)

def tatter(m, start=.72, seed=0, freq=7., holes=.0, power=1.):
    """撕破下襬：每一欄縮到不同長度，形成尖條與缺口，再挖幾個破洞。"""
    R, C = m.shape; r = np.random.default_rng(seed); P = m.V.reshape(R, C, 3); K = m.C.reshape(R, C, 3); A = m.a.reshape(R, C)[0]; T = np.linspace(0, 1, R); ph = r.uniform(0, 9, 4)
    h = .55 + .30 * np.sin(A * freq + ph[0]) + .20 * np.sin(A * freq * 2.3 + ph[1]); saw = np.where(np.arange(C) % 2, 1, 0) * r.uniform(.1, 1, C); h = np.clip(h * .75 + .34 * saw - .1, 0, 1) ** power
    deep = r.random(C) < .10; h[deep] = -.35; hem = start + (1 - start) * h; s0 = max(.15, start - .35); Q = np.zeros_like(P); KC = np.zeros_like(K); TT = np.zeros((R, C))
    for j in range(C):
        t = np.where(T < s0, T, s0 + (T - s0) * (hem[j] - s0) / (1 - s0)); TT[:, j] = T
        for c in range(3): Q[:, j, c] = np.interp(t, T, P[:, j, c]); KC[:, j, c] = np.interp(t, T, K[:, j, c])
    F0 = np.linalg.norm(m.fnormals()); close = len(m.F) == (R - 1) * C * 2; o = grid(Q, close, layer=int(m.L[0]), smooth=65); o.C = KC.reshape(-1, 3)
    if np.einsum('ij,ij->', o.fnormals(), m.fnormals()) < 0:
        o.F = o.F[:, ::-1]; o.UV = o.UV[:, ::-1]
    o.t, o.a = TT.reshape(-1), np.tile(A, R); o.W = m.W
    if holes:
        c = o.V[o.F].mean(1); t = o.t[o.F].mean(1); keep = ~((noise(c, 6, seed + 2) > 1.0 - holes) & (t > .4) & (t < .93)); idx = np.unique(o.F[keep]); ta, aa = o.t[idx], o.a[idx]; o = drop(o, keep); o.t, o.a = ta, aa
    return o
def stain(m, k=.6, seed=0, c=(.23, .165, .11), f=3.2):
    """大塊水漬、泥與舊血。"""
    n = noise(m.V, f, seed); t = sm(.15, 1.0, n)[:, None] * k; m.C = m.C * (1 - t) + np.asarray(c) * m.C.mean(1, keepdims=True) * 1.9 * t; e = np.exp(-((n - .22) / .07) ** 2)[:, None]; m.C *= 1 - .28 * e; return m
def fray(m, dark=.45): m.C = m.C * (1 - dark * sm(.55, 1, m.t + .1 * noise(m.V, 11, 2)))[:, None]; return m

def chain(rig, name, parent, pts):
    p = parent
    for i, q in enumerate(pts): rig.add(f'{name}_{i}', p, q); p = f'{name}_{i}'
def chain_w(m, rig, cols, parent_w, y_of=None):
    """cols：[(鏈名, 基準角或 x)]，依 a（角度）在鏈間內插、依高度在節間內插。parent_w：固定在哪根骨頭。"""
    W = {}; A = np.array([c[1] for c in cols]); a = np.clip(m.a, A.min(), A.max())
    for ci, (cn, ca) in enumerate(cols):
        wa = np.interp(a, A, np.eye(len(cols))[ci]); J = [n for n in rig.names if n.startswith(cn + '_')]; Y = np.array([rig.pos[j][1] for j in J]); ys = np.concatenate([[Y[0] + .05], (Y[:-1] + Y[1:]) / 2 if len(Y) > 1 else [], []]) if False else Y
        nodes = [parent_w] + J; yy = np.concatenate([[Y[0] + .04], Y - np.append(np.diff(-Y), -np.diff(Y)[-1] if len(Y) > 1 else .2) * .5])
        o = np.argsort(yy); E = np.eye(len(nodes))
        for ni, nn in enumerate(nodes): W[nn] = W.get(nn, 0) + wa * np.interp(m.V[:, 1], yy[o], E[ni][o])
    m.W = W; return m

def weapon(m, rig, bone='wpn', hand='R'):
    """武器建模座標：Y＝往尖端、X＝刃口、Z＝劍身面；原點＝握把中心。擺到拳頭裡。"""
    Y = rig.grip[hand]; f = norm(rig.pos['palm' + hand] - rig.pos['farm' + hand]); X = norm(f - Y * (f @ Y)); Z = np.cross(X, Y); m.basis(X, Y, Z, rig.pos['palm' + hand]); return m.rigid(bone)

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

def belt(y, rx, rf, rb, zc, h=.045, color=HIDE, n=28, bone=None, tilt=0., layer=LEATHER):
    m = wrap([(y + h / 2, rx, rf, rb, zc), (y + h / 2 - .004, rx + .008, rf + .008, rb + .008, zc), (y - h / 2 + .004, rx + .008, rf + .008, rb + .008, zc), (y - h / 2, rx, rf, rb, zc)], n, layer=layer, color=color, smooth=40)
    m.V[:, 1] += tilt * m.V[:, 0]; return m.weights(bone or {'hips': .6, 'spine': .4})

def skull(b, rig, tris=520, color=BONEW, socket=BLACK, jaw=.0, eye=0.):
    """把人頭塑成骷髏：挖眼窩、鼻洞、凹頰、齒縫。"""
    h = b.copy(); h = drop(h, (h.W['head'][h.F].min(1) > .5)); top = h.V[:, 1].max(); s = (top - rig.pos['head'][1]) / .168; c = np.array([0, top - .118 * s, h.V[:, 2].max() - .02 * s])
    V = h.V; h.color(color); h.L[:] = BONE
    for sx in (-1, 1):
        e = c + np.array([sx * .034, .012, -.012]) * s; r = np.linalg.norm((V - e) / np.array([1.1, .95, 1.6]), axis=1) / s; k = 1 - sm(.012, .027, r); V[:, 2] -= k * .034 * s; h.C = h.C * (1 - k[:, None]) + np.asarray(socket) * k[:, None]; h.G = np.maximum(h.G, eye * (1 - sm(.004, .015, r)))
        q = c + np.array([sx * .06, -.062, -.035]) * s; k = 1 - sm(.0, .035, np.linalg.norm(V - q, axis=1) / s); V[:, 0] -= sx * k * .018 * s; h.C *= (1 - .45 * k)[:, None]
        q = c + np.array([sx * .056, -.018, -.02]) * s; k = 1 - sm(.0, .02, np.linalg.norm((V - q) * [1, 1.6, 1], axis=1) / s); V[:, 0] += sx * k * .007 * s
    q = c + np.array([0, -.03, .012]) * s; k = 1 - sm(.006, .02, np.linalg.norm((V - q) * [1.5, .75, .7], axis=1) / s); V[:, 2] -= k * .026 * s; h.C *= (1 - .85 * k)[:, None]
    q = c + np.array([0, -.068, .0]) * s; k = (1 - sm(.026, .04, np.abs(V[:, 0]) / s)) * (1 - sm(.010, .018, np.abs(V[:, 1] - q[1]) / s)) * (V[:, 2] > q[2] - .03 * s); h.C *= (1 - k * (.35 + .35 * np.sin(V[:, 0] / s * 700)))[:, None]; h.C *= (1 - .7 * k * (1 - sm(.001, .004, np.abs(V[:, 1] - q[1]) / s)))[:, None]
    ear = (np.abs(V[:, 0]) > .073 * s); V[ear, 0] = np.sign(V[ear, 0]) * .073 * s
    h.S[:] = math.cos(math.radians(60)); return decimate(h, tris).weights({'head': 1})

def finish(m, rig, name, scale=1., rays=26, dist=.4, strength=.8, clean=0.):
    cube_uv(m) if m.UV is None else None
    ao(m, rays, dist, strength)
    if scale != 1:
        m.V = m.V * scale; m.UV = m.UV * scale; rig.pos = {k: v * scale for k, v in rig.pos.items()}
    export(m, rig, name, clean=clean)

def boot(rig, s, w=.052, L=1., layer=LEATHER, color=HIDE, n=12, hi=.10):
    """有鞋跟、鞋底、鞋頭的靴子。"""
    a = rig.pos['foot' + s]; sx = 1 if s == 'L' else -1; Z = [(-.088, .02, .035, .0), (-.080, .036, .085, 0), (-.045, .043, hi + .02, 0), (.0, .044, hi + .015, 0), (.045, .046, .088, 0), (.095, .054, .066, .004), (.140, .053, .052, .006), (.180, .040, .040, .010), (.200, .016, .026, .014)]; R = []
    for z, hw, h, y0 in Z:
        row = []
        for t in np.linspace(0, 2 * math.pi, n, endpoint=False):
            c, q = math.cos(t), math.sin(t); y = y0 + h * (.5 + .5 * c); y = max(y0, y - .012 * (1 - abs(c)) * 0); row.append((a[0] + sx * z * .12 + hw * (w / .052) * np.sign(q) * abs(q) ** .7, y, a[2] + z * L))
        R.append(row)
    m = grid(R, True, layer=layer, color=color, smooth=50); cap(m, np.arange(n), True); cap(m, np.arange(n) + (len(Z) - 1) * n); fixout(m); sole = m.V[:, 1] < .014; m.C[sole] *= .45; k = sm(.09, .14, m.V[:, 2] - a[2]); return m.weights({'foot' + s: 1 - k, 'toe' + s: k})

# ================= 主角 =================
def sword(rig):
    L = 1.02; ys = np.array([0, .06, .3, .62, .86, .95, L]); w = np.array([.030, .031, .029, .026, .022, .015, .001]); th = .0065; rows = []
    for y, x in zip(ys, w): rows.append([(-x, y, 0), (-x * .45, y, th), (0, y, th * .45), (x * .45, y, th), (x, y, 0), (x * .45, y, -th), (0, y, -th * .45), (-x * .45, y, -th)])
    bl = fixout(grid(np.array(rows), True, layer=SMOOTH, color=(.74, .76, .80), smooth=20)); e = np.abs(bl.V[:, 0]) > w[0] * .8; bl.C[e] = (.95, .97, 1.)
    ru = []; r = np.random.default_rng(5); y = .07
    while y < .8:   # 名紋：血槽裡一筆一畫的刻文
        h = r.uniform(.028, .05); u = .0062
        strokes = [[(-u, y), (-u, y + h)], [(-u, y + h * r.uniform(.4, 1)), (u, y + h * r.uniform(.3, .9))], [(u, y + h * r.uniform(0, .3)), (u, y + h)]]
        for a, b in strokes[:r.integers(2, 4)]:
            a, b = np.array(a), np.array(b); d = b - a; q = np.array([-d[1], d[0]]); q = q / (np.linalg.norm(q) + 1e-9) * .0013; pts = [a - q, a + q, b + q, b - q]
            for z in (1, -1): ru.append(Mesh([(p[0], p[1], z * .0058) for p in pts], [[0, 1, 2], [0, 2, 3]] if z < 0 else [[0, 2, 1], [0, 3, 2]], layer=SMOOTH, color=(.75, .9, 1)).glow(1))
        y += h + .014
    gd = grid(np.array([[(x, -.012 + .045 * abs(x) ** 1.0 * abs(x) / .12 + r_ * math.sin(a), r_ * 1.2 * math.cos(a)) for a in np.linspace(0, 2 * math.pi, 7, endpoint=False)] for x, r_ in [(-.128, .002), (-.125, .013), (-.11, .009), (-.03, .010), (0, .016), (.03, .010), (.11, .009), (.125, .013), (.128, .002)]]), True, layer=METAL, color=(.42, .38, .30)); fixout(gd)
    gr = tube([(0, y, 0) for y in np.linspace(-.24, -.01, 8)], [.013, .0155, .014, .0155, .014, .0155, .014, .016], 8, layer=LEATHER, color=(.16, .10, .07)); pm = ball((.026, .026, .018), 10, 6, layer=METAL, color=(.45, .40, .30)); pm.move((0, -.262, 0))
    return weapon(join([bl, gd, gr, pm] + ru).move((0, .10, 0)), rig)

def hero():
    b, rig = body(.72, .45, tris=0); hi = b; parts = []
    chain(rig, 'capeA', 'chest', [(-.17, 1.40, -.12), (-.21, 1.05, -.20), (-.26, .70, -.27), (-.30, .38, -.33)])
    chain(rig, 'capeB', 'chest', [(0, 1.40, -.15), (0, 1.05, -.25), (0, .70, -.33), (0, .38, -.40)])
    chain(rig, 'capeC', 'chest', [(.17, 1.40, -.12), (.21, 1.05, -.20), (.26, .70, -.27), (.30, .38, -.33)])
    chain(rig, 'tabF', 'hips', [(0, .95, .17), (0, .72, .20), (0, .50, .22)])
    rig.add('wpn', 'handR', rig.pos['palmR'])
    y = b.V[:, 1]; b.color((.13, .125, .13)); hw = b.W['head'] + b.W['neck'] * .5; arm = b.W['uarmL'] + b.W['uarmR'] + b.W['farmL'] + b.W['farmR']; tor = b.W['chest'] + b.W['spine'] + b.W['clavL'] + b.W['clavR']
    vl = np.full(len(b.V), CLOTH); vl[(tor + arm) > .5] = MAIL; vl[(b.W['handL'] + b.W['handR'] + b.W['footL'] + b.W['footR'] + b.W['shinL'] + b.W['shinR']) > .5] = LEATHER; vl[hw > .5] = SKIN
    b.C[vl == MAIL] = (.34, .34, .36); b.C[vl == LEATHER] = (.21, .15, .11); b.C[vl == CLOTH] = (.17, .15, .14); b.C[vl == SKIN] = (.085, .07, .065)
    b.L = vl[b.F[:, 0]]; d = np.where(vl == MAIL, .009, np.where(vl == LEATHER, .010, np.where(vl == CLOTH, .014, 0))); hands = (b.W['handL'] + b.W['handR']) > .5; d[hands] = .005; inflate(b, d)
    fz = b.V[b.W['head'] > .5]; zf = fz[:, 2].max() + .002
    keep = ~((hw[b.F].min(1) > .6) & ((b.V[b.F].mean(1)[:, 2] < .02) | (b.V[b.F].mean(1)[:, 1] > rig.pos['head'][1] - .135))); keep &= (b.W['footL'] + b.W['footR'] + b.W['toeL'] + b.W['toeR'])[b.F].min(1) < .6; b = drop(b, keep)
    parts.append(mottle(decimate(b, 2300), .12, 12))
    # 鎖甲裙
    sk = wrap(lerp_rows([(1.02, .175, .165, .12, .01, 0), (.92, .215, .18, .15, .015, .4), (.78, .245, .20, .185, .02, 1), (.64, .265, .215, .21, .02, 1.3)], 7), 36, .035, 8, layer=MAIL, color=(.36, .36, .38)); sk = tatter(sk, .86, 3, 9)
    s = sk.V[:, 0]; ty = np.clip((1.0 - sk.V[:, 1]) / .3, 0, 1) * .62; sk.weights({'hips': 1 - ty, 'thighL': ty * sm(-.12, .12, s), 'thighR': ty * (1 - sm(-.12, .12, s))}); parts.append(sk)
    # 前擺與後擺布
    def flap(z0, z1, hw0, hw1, y0, y1, ch, seed, col):
        P = [[(x * (hw0 + (hw1 - hw0) * t), y0 + (y1 - y0) * t, z0 + (z1 - z0) * t - .16 * abs(x) ** 2 * (hw0) * np.sign(z0) * 3 * .5 + .012 * math.sin(x * 7 + seed) * t) for x in np.linspace(-1, 1, 11)] for t in np.linspace(0, 1, 13)]
        m = grid(P, layer=CLOTH, color=col, smooth=60); m.t = np.repeat(np.linspace(0, 1, 13), 11); m.a = np.tile(np.linspace(-1, 1, 11), 13); m = tatter(m, .74, seed, 5); return m
    f1 = flap(.185, .235, .105, .125, 1.0, .42, 'tabF', 2, tuple(np.array(BONEW) * 1.12)); Mesh_flip_out(f1, np.array([0, .7, 0])); fray(f1); f1.a = f1.a * 0; chain_w(f1, rig, [('tabF', 0)], 'hips'); parts.append(f1)
    f2 = flap(.172, .215, .15, .175, 1.0, .5, 'tabF', 5, (.20, .10, .09)); Mesh_flip_out(f2, np.array([0, .7, 0])); fray(f2); chain_w(f2, rig, [('tabF', 0)], 'hips'); parts.append(f2)
    # 皮帶、斜背帶、小包
    parts += [belt(1.0, .178, .170, .125, .012, .06), belt(.955, .195, .176, .138, .012, .035, (.20, .13, .09), tilt=.22)]
    bk = box(.07, .06, .016, .25, layer=METAL, color=GOLD).move((0, 1.0, .192)).rigid('hips'); parts.append(bk)
    for x, w in ((.17, .075), (-.185, .06)): parts.append(join([box(w, .085, .05, .3, layer=LEATHER, color=(.25, .17, .11)), box(w * 1.06, .035, .056, .3, layer=LEATHER, color=(.33, .23, .15)).move((0, .03, .003)), box(.014, .02, .012, .2, layer=METAL, color=GOLD).move((0, .012, .03))]).rot('y', 40 * np.sign(x)).move((x, .92, .115)).rigid('hips'))
    a0 = np.linspace(0, 1, 15); strap = []
    for t in a0:
        an = -2.2 + t * 6.28; yy = 1.30 + .185 * math.sin(an); strap.append(((.165 + .035 * sm(1.2, 1.45, yy)) * math.sin(an) * 1.0, yy, .045 + (.125 if math.cos(an) > 0 else .125) * math.cos(an)))
    st = np.array(strap); n_ = norm(st - st.mean(0)); st = st * [1, 1, 1] + n_ * .012; tg = norm(np.gradient(st, axis=0)); sd = norm(np.cross(tg, n_)); sg = grid(np.stack([st - sd * .024, st + n_ * .006, st + sd * .024], 1), layer=LEATHER, color=(.24, .16, .11)); Mesh_flip_out(sg, st.mean(0)); parts.append(skin_from(solid(sg, .006), hi, 4, ['chest', 'spine', 'hips', 'clavL', 'clavR']))
    # 胸甲片：小型胸板
    cp = wrap([(1.47, .10, .10, .1, .03), (1.42, .145, .128, .1, .045), (1.33, .165, .148, .1, .05), (1.24, .150, .150, .1, .045), (1.17, .125, .135, .1, .04)], 13, arc=(-72, 72), layer=METAL, color=(.40, .40, .42)); cp.V[:, 2] += .012 * np.exp(-(cp.V[:, 0] / .03) ** 2); edge(cp, cp.t); parts.append(solid(cp, .008).weights({'chest': .85, 'spine': .15}))
    # 四肢甲
    P = rig.pos
    for s, sx in (('L', 1), ('R', -1)):
        u, f, h, t, k, a = P['uarm' + s], P['farm' + s], P['hand' + s], P['thigh' + s], P['shin' + s], P['foot' + s]; out = np.array([sx * .75, .75, -.05]); big = 1.12 if s == 'L' else .98
        for q, (t0, t1, r0, r1, ar) in enumerate([(-.28, .10, .062, .112, 118), (.02, .30, .108, .100, 108), (.24, .50, .098, .086, 100), (.44, .68, .085, .072, 92)]):
            d = f - u; m = plate(u + d * t0, u + d * t1, out, [(0, r0 * big), (.35, (r0 * .4 + r1 * .6 + .008) * big), (.8, (r1 + .004) * big), (1, r1 * big + .002)], ar, 11, .007, ridge=.008 if q == 0 else .004, color=(.44, .44, .47)); w = [.35, .6, .85, 1][q]; parts.append(m.weights({'uarm' + s: w, 'clav' + s: 1 - w}))
        d = h - f; bo = norm(np.array([sx * .8, .5, -.35])); parts.append(plate(f + d * .10, f + d * .92, bo, [(0, .062), (.12, .058), (.5, .052), (.85, .042), (1, .047)], 150, 13, .006, ridge=.006, color=(.40, .40, .43)).rigid('farm' + s))
        parts.append(plate(f + d * .16, f + d * .24, bo, [(0, .064), (.5, .068), (1, .064)], 180, 14, 0, layer=LEATHER, color=HIDE).rigid('farm' + s)); parts.append(plate(f + d * .70, f + d * .78, bo, [(0, .052), (.5, .056), (1, .051)], 180, 14, 0, layer=LEATHER, color=HIDE).rigid('farm' + s))
        el = ball((.05, .05, .04), 10, 6, layer=METAL, color=(.50, .50, .52)).move(f + norm(f - (u + h) / 2) * .028); parts.append(el.weights({'uarm' + s: .5, 'farm' + s: .5}))
        d = a - k; parts.append(plate(k + d * .10, k + d * .86, (sx * .1, 0, 1), [(0, .070), (.1, .072), (.35, .070), (.75, .056), (1, .062)], 105, 11, .006, ridge=.010, color=(.37, .37, .40)).rigid('shin' + s))
        parts.append(plate(k + d * -.08, k + d * .10, (sx * .1, 0, 1), [(0, .055), (.4, .078), (.7, .078), (1, .06)], 95, 9, .007, ridge=.014, color=(.52, .52, .55)).weights({'shin' + s: .55, 'thigh' + s: .45}))
        parts.append(boot(rig, s, .047, .98, color=(.17, .115, .08))); parts.append(plate(k + d * -.0, a + [0, -.01, 0], (0, 0, 1), [(0, .068), (.3, .066), (.7, .052), (1, .050)], 180, 14, 0, layer=LEATHER, color=(.24, .165, .12), rim=0).rigid('shin' + s))
        parts.append(plate(h - (P['palm' + s] - h) * .1, h + (P['palm' + s] - h) * 1.05, np.cross(P['palm' + s] - h, rig.grip[s]) * (1 if s == 'R' else -1), [(0, .036), (.3, .046), (.7, .048), (1, .040)], 75, 7, .005, color=(.50, .50, .53)).rigid('hand' + s))
        for z, r in ((.30, .072), (.72, .060)): parts.append(plate(k + d * z, k + d * (z + .06), (0, 0, -1), [(0, r), (.5, r + .004), (1, r)], 180, 12, 0, layer=LEATHER, color=(.17, .11, .08)).rigid('shin' + s))
        parts.append(plate(k + d * -.02, k + d * .10, (0, 0, -1), [(0, .074), (.5, .080), (1, .070)], 180, 14, 0, layer=LEATHER, color=(.24, .165, .12)).rigid('shin' + s))
    # 無名的面具：一張沒有五官的骨白臉，只有兩道細縫，裂痕從額頭劃過左眼
    cy = P['head'][1] + .052; hy = lambda v: .098 - .205 * v
    def hx_(y): return .074 * math.sqrt(max(0, 1 - abs((y - .014) / .125) ** 2.6)) * (1 - .42 * float(sm(.02, -.11, y)))
    def fzz(x, y): return zf - .055 * min(1.2, abs(x) / (hx_(y) + .004)) ** 2.2 - .028 * ((y - .005) / .09) ** 2 + .013 * math.exp(-(x / .009) ** 2) * float(sm(.05, .0, y) * sm(-.045, -.028, y)) - .010 * math.exp(-((y - .020) / .013) ** 2) * math.exp(-((abs(x) - .032) / .02) ** 2)
    fm = grid(np.array([[((hx_(hy(v)) + .002) * u, cy + hy(v), fzz((hx_(hy(v)) + .002) * u, hy(v))) for u in np.linspace(-1, 1, 25)] for v in np.linspace(0, 1, 25)]), layer=BONE, color=(.78, .75, .67), smooth=60); Mesh_flip_out(fm, np.array([0, cy, zf - .2])); Y_ = fm.V[:, 1] - cy
    fm.C *= (1 - .34 * sm(.045, .075, np.abs(fm.V[:, 0])) - .22 * sm(-.03, -.10, Y_))[:, None]; mk = [solid(fm, .006)]
    def lens(pts, h, dz, col, g=0): return Mesh_flip_out(grid(np.array([[(x, cy + y + k * q, fzz(x, y) + dz) for k in (1, 0, -1)] for (x, y), q in zip(pts, h)]), layer=SMOOTH, color=col), np.array([0, cy, zf - .2])).glow(g)
    for sx in (-1, 1):
        e = [(sx * x, .022 + .20 * (x - .032)) for x in np.linspace(.011, .056, 9)]; q = np.sin(np.linspace(.12, 3.02, 9)); mk += [lens(e, q * .0088, .0016, (.03, .03, .035)), lens(e[2:-2], q[2:-2] ** 3 * .0032, .0028, (.75, .92, 1), 1)]
    c_ = [(.018, .098), (.022, .075), (.030, .062), (.026, .046), (.033, .030), (.030, .010), (.037, -.010), (.033, -.028), (.038, -.046)]; mk.append(lens(c_, [.004] * 9, .0014, (.08, .07, .06))); mk[-1].V[0::3, 0] -= .0016; mk[-1].V[2::3, 0] += .0016
    parts.append(join(mk).rigid('head'))
    # 兜帽
    H = P['head'] + [0, .045, 0]; rings = [(.166, .092, .120, .130, .000), (.176, .108, .142, .148, .004), (.152, .118, .158, .160, .010), (.100, .122, .160, .178, .008), (.03, .130, .154, .19, .002), (-.04, .124, .136, .19, -.008), (-.10, .104, .108, .17, -.024), (-.150, .078, .078, .13, -.050), (-.195, .052, .052, .08, -.085), (-.235, .032, .032, .045, -.130), (-.262, .017, .018, .022, -.180), (-.275, .004, .004, .005, -.225)]; R = []; HC = []; hn = 32
    for i, (z, rx, ru_, rd, dy) in enumerate(rings):
        row = []
        for a in np.linspace(0, 2 * math.pi, hn, endpoint=False):
            c_, s_ = math.cos(a), math.sin(a); up = max(0, c_); seam = max(0, 1 - abs(((a + math.pi) % (2 * math.pi)) - math.pi) / .13); fd = math.sin(a * 6 + i * .55 + .8) * .55 + math.sin(a * 11 - i * .8) * .45; am = .030 * min(1, i / 3) * (1.2 - .5 * up)
            q = 1 + am * fd; row.append((rx * s_ * (1 - .20 * max(0, -c_)) * (1 - .30 * up ** 2) * q, H[1] + dy + (ru_ if c_ > 0 else rd) * c_ * q + .030 * up ** 5 * (1.3 if i < 4 else .7) + .004 * seam, H[2] - .02 + z + (.050 * up ** 4 - .012 * (1 - up) if i < 2 else 0)))
            HC.append((.80 + .34 * fd * min(1, i / 2)) * (1 - .30 * seam) * (.62 if i < 2 else 1))
        R.append(row)
    ho = grid(np.array(R), True, layer=CLOTH, color=PALE, smooth=60); ho.C = np.clip(ho.C * np.array(HC)[:, None], 0, 1); Mesh_flip_out(ho, H); nr = len(ho.V); top = np.array(R)[:, 0]; ho = solid(ho, .011); inn = np.arange(len(ho.V)) >= nr; ho.C[inn] = (.055, .048, .046)
    def hoodw(m): ty = sm(1.50, 1.64, m.V[:, 1]); return m.weights({'head': ty, 'chest': 1 - ty})
    parts.append(stain(hoodw(ho), .22, 4))
    st_ = []   # 頂縫的粗線
    for u in np.linspace(.9, 8.6, 17):
        i = int(u); c0 = top[i] + (top[i + 1] - top[i]) * (u - i); tw = .011; st_.append(tube([c0 + [-tw, .001, .004], c0 + [0, .008, 0], c0 + [tw, .001, -.004]], .0022, 3, False, layer=LEATHER, color=(.16, .11, .08)))
    parts.append(hoodw(join(st_)))
    sc = wrap([(1.625, .088, .098, .095, .045, .2), (1.640, .108, .125, .115, .045, .6), (1.615, .130, .152, .135, .042, 1), (1.575, .142, .160, .142, .038, 1), (1.540, .134, .145, .135, .035, .8), (1.515, .110, .115, .12, .03, .3)], 34, .05, 5, 14, twist=.7, layer=CLOTH, color=tuple(np.array(PALE) * .86), smooth=70); skin_from(sc, hi, 6, ['chest', 'neck', 'clavL', 'clavR']); parts.append(stain(mottle(sc, .14, 16), .25, 9))
    # 肩披與兩層長斗篷
    ma = wrap(lerp_rows([(1.615, .085, .11, .08, .03), (1.575, .125, .125, .105, .025, .3), (1.535, .185, .140, .130, .022, .6), (1.48, .235, .155, .15, .02, 1), (1.39, .285, .185, .185, .02, 1.3), (1.26, .305, .20, .215, .02, 1.6)], 13), 60, .038, 8, 4, layer=CLOTH, color=PALE, smooth=65); ma = tatter(ma, .72, 8, 6); fray(ma, .25); stain(ma, .25, 6); mw = skin_from(ma, hi, 6, ['chest', 'clavL', 'clavR', 'uarmL', 'uarmR', 'neck']); parts.append(mottle(mw, .08, 10))
    cols = [('capeC', math.pi - .85), ('capeB', math.pi), ('capeA', math.pi + .85)]
    def cloak(seed, y1, k, col, a, st, n=44, r=18):
        rows = lerp_rows([(1.545, .15, .1, .105, .01), (1.47, .22, .1, .150, .01, .3), (1.30, .245, .1, .185, 0, .8), (1.0, .285, .1, .235, -.01, 1.2), (.65, .335, .1, .30, -.03, 1.6), (y1, .38, .1, .34, -.05, 2)], r); rows[:, 1] += k; rows[:, 3] += k
        m = wrap(rows, n, .032, 9, seed, arc=(180 - a, 180 + a), layer=CLOTH, color=col, smooth=65); m.C *= (1 - .22 * (np.sin(m.a * 9 + np.random.default_rng(seed).uniform(0, 6, 3)[0]) < -.3))[:, None]; m = tatter(m, st, seed, 6.5, .05); fray(m, .2); mud = sm(.68, 1.08, m.t + .16 * noise(m.V, 5, seed))[:, None] * .6; m.C = m.C * (1 - mud) + np.array((.20, .145, .10)) * mud; stain(m, .22, seed); chain_w(m, rig, cols, 'chest'); return mottle(m, .12, 12)
    parts += [cloak(11, .19, .012, PALE, 98, .84, 52), cloak(12, .12, -.014, tuple(np.array(PALE) * .72), 88, .88, 32, 13)]
    bk = []; q0, q1 = np.array([-.20, 1.545, -.215]), np.array([.235, .80, -.345]); d = q1 - q0; Lh = norm(np.cross(d, (0, 0, 1)))
    sb = tube([q0 + d * t for t in (0, .03, .5, .95, 1)], [.034, .040, .036, .028, .012], 8, flat=.42, layer=LEATHER, color=(.20, .125, .085)); bk.append(sb)
    for t in (.02, .20, .62, .95): bk.append(tube([q0 + d * (t - .018), q0 + d * t, q0 + d * (t + .018)], [.043, .046, .043] if t < .9 else [.032, .034, .022], 8, flat=.46, layer=METAL, color=(.50, .40, .24)))
    parts.append(join(bk).weights({'chest': .8, 'spine': .2}))
    ys = grid(np.array([[(x, 1.405 + .05 * abs(x) / .25 + dy + .02 * math.cos(x * 9), -.208 + .30 * x * x + dz) for dy, dz in ((.024, 0), (0, -.008), (-.024, 0))] for x in np.linspace(-.235, .235, 13)]), layer=LEATHER, color=(.23, .15, .10)); Mesh_flip_out(ys, np.array([0, 1.4, 1.])); parts.append(solid(ys, .008).weights({'chest': 1})); rn = np.random.default_rng(11)
    for i, x in enumerate((-.175, -.115, -.055, .005, .065, .125, .18)):
        ln = .06 + .05 * rn.random(); h = .085 + .04 * rn.random(); w = .040 + .010 * rn.random(); c0 = np.array([x, 1.395 + .04 * abs(x) / .25, -.225 + .30 * x * x]); c1 = c0 + [rn.uniform(-.01, .01), -ln, -.020]; pl = [box(w, h, .010, .3, layer=BONE, color=tuple(np.array((.60, .55, .43)) * rn.uniform(.75, 1.05))).move(c1 + [0, -h / 2, 0]), tube([c0, c1 + [0, -.004, 0]], .004, 4, False, layer=LEATHER, color=(.13, .09, .07))]
        for g in range(3): yy = c1[1] - h * (.24 + .24 * g); lit = i == 3; pl.append(box(w * rn.uniform(.35, .65), .0065, .004, .1, layer=SMOOTH, color=(.55, .85, 1) if lit else (.07, .05, .04)).move((c1[0] + rn.uniform(-.004, .004), yy, c1[2] - .0065)).glow(.7 if lit else 0)); pl.append(box(.006, h * .16, .004, .1, layer=SMOOTH, color=(.55, .85, 1) if lit else (.07, .05, .04)).move((c1[0] + rn.uniform(-.01, .01), yy, c1[2] - .0065)).glow(.7 if lit else 0))
        parts.append(join(pl).rot('z', rn.uniform(-9, 9), c0).weights({'chest': .55, 'capeB_0': .45}))
    # 領口飾釦與名牌鏈
    for sx in (-1, 1): parts.append(ball((.022, .022, .012), 10, 6, layer=METAL, color=GOLD).move((sx * .085, 1.50, .152)).rigid('chest'))
    parts.append(sword(rig)); m = dirt(join(parts), 0, .75, k=.55); m.C[m.G > .5] = (.8, .95, 1); finish(m, rig, 'hero', clean=.7)

# ================= 小怪共用 =================
def anatomy(b, k=1.6, it=14, dark=9., lim=.012):
    """把起伏放大：凸的更凸更亮、凹的更凹更暗，人體才有筋骨。"""
    n = len(b.V); F = b.F; I = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); I = np.vstack([I, I[:, ::-1]]); cnt = np.bincount(I[:, 0], minlength=n)[:, None]; S = b.V.copy()
    for _ in range(it): A = np.zeros_like(S); np.add.at(A, I[:, 0], S[I[:, 1]]); S = .5 * S + .5 * A / cnt
    fn = b.fnormals(); vn = np.zeros_like(b.V)
    for i in range(3): np.add.at(vn, F[:, i], fn)
    vn = norm(vn); c = np.clip(((b.V - S) * vn).sum(1), -lim, lim); hd = (b.W['handL'] + b.W['handR'] + b.W['footL'] + b.W['footR'] + b.W['toeL'] + b.W['toeR']); c = c * (1 - .85 * np.clip(hd, 0, 1)); b.V = b.V + vn * (c * k)[:, None]; b.C = np.clip(b.C * (1 + np.clip(c * dark * 9, -.72, .5))[:, None], 0, 1); return b
def husk(muscle, weight, tris, skin, extra=None, height=1.75, curl=20, ribs=.006, eye=.9):
    b, rig = body(muscle, weight, extra=extra, tris=0, height=height, curl=curl); V = b.V; ch = b.W['chest'] + b.W['spine']
    fr = np.sin((V[:, 1] + .35 * np.abs(V[:, 0])) * 175) ; k = ch * sm(1.02, 1.1, V[:, 1]) * (1 - sm(1.38, 1.46, V[:, 1])) * sm(.02, .05, np.abs(V[:, 0])); inflate(b, ribs * fr * k); b.color(skin); b.C *= (1 - .33 * k * (fr < -.2))[:, None]
    bel = np.exp(-((V[:, 1] - 1.08) / .07) ** 2) * (V[:, 2] > .02) * ch; V[:, 2] -= .045 * bel; b.C *= (1 - .3 * bel)[:, None]
    b.L[:] = SKIN; mottle(b, .25, 11, 2, (.15, .10, .085)); r = sm(.55, 1.2, noise(b.V, 4.5, 21))[:, None] * .6; b.C = b.C * (1 - r) + np.array((.17, .05, .04)) * r; anatomy(b); return b, rig
def headless(b, tris): b = drop(b, b.W['head'][b.F].min(1) <= .55); return decimate(b, tris)
def claws(rig, m_hi, s, L=.07, col=(.12, .10, .08), r=.008, n=4):
    p = rig.pos['palm' + s]; f = norm(p - rig.pos['hand' + s]); g = rig.grip[s]; o = []
    for i in range(n):
        q = p + g * (.030 - .02 * i) + f * .035; o.append(tube([q, q + f * L * .55 + (0, -.008, 0), q + f * L + np.array([0, -.03, 0])], [r, r * .8, .001], 4, False, layer=BONE, color=col))
    return join(o).rigid('hand' + s)
def surf(b, x, y, side=-1, off=.007):
    V = b.V; f = (V[:, 2] - .02) * side > 0; d = (V[:, 0] - x) ** 2 + (V[:, 1] - y) ** 2 + (~f) * 9; i = np.argsort(d)[:3]; return np.array([x, y, V[i, 2].mean() + side * off])
def ribs(b, y0, dy, n, side=-1, col=(.62, .57, .46), x1=.125, r=.0085, drop_=.055):
    """皮開肉綻：先把底下染成暗紅，再放一排肋骨。"""
    V = b.V; m = ((V[:, 2] - .02) * side > 0) * sm(y0 - n * dy - .03, y0 - n * dy + .02, V[:, 1]) * (1 - sm(y0 + .0, y0 + .04, V[:, 1])) * (1 - sm(x1 * .8, x1 * 1.1, np.abs(V[:, 0]))) * (b.W['chest'] + b.W['spine']); t = np.clip(m, 0, 1)[:, None]; b.C = b.C * (1 - t) + np.array((.13, .035, .03)) * t; b.V[:, 2] -= side * .010 * m; o = []
    for i in range(n):
        for sx in (-1, 1):
            y = y0 - i * dy; p = [surf(b, sx * (.014 + (x1 - .014) * q), y - drop_ * q, side, .010 if q < .9 else .002) for q in (0, .35, .7, 1)]; o.append(tube(p, [r * 1.1, r, r * .9, r * .5], 3, False, layer=BONE, color=col).weights({'chest': float(y > 1.2), 'spine': float(y <= 1.2)}))
    return o
def bands(p0, p1, r0, r1, n, col, bone, seed=0):
    """一圈圈歪斜的裹布，留一截鬆脫的布頭。"""
    o = []; r = np.random.default_rng(seed); p0, p1 = np.asarray(p0), np.asarray(p1); d = p1 - p0
    for i in range(n):
        t = (i + .15) / n; w = .62 / n; q = r0 + (r1 - r0) * t; a = norm(np.cross(d, r.normal(size=3))) * q * .35; b0 = plate(p0 + d * t - a * .3, p0 + d * (t + w) + a * .3, (0, .3, 1), [(0, q), (.5, q * 1.10), (1, q * .98)], 180, 7, 0, layer=CLOTH, color=tuple(np.array(col) * r.uniform(.7, 1.15)), rim=0); o.append(b0)
    e = p0 + d * r.uniform(.3, .7); s_ = norm(np.cross(d, (0, 0, 1))) * .022; o.append(Mesh([e - s_, e + s_, e + s_ * .8 + [.01, -.10, -.03], e - s_ * .7 + [0, -.08, -.04], e + [.01, -.19, -.05]], [[0, 1, 2], [0, 2, 3], [3, 2, 4]], layer=CLOTH, color=tuple(np.array(col) * .8))); return join(o).rigid(bone)
def rag(rig, rows, n, seed, col, start, bones, freq=6., pleat=.05, holes=.1, body_=None, arc=None, th=0, layer=CLOTH):
    m = wrap(rows, n, pleat, 7, seed, arc=arc, layer=layer, color=col, smooth=65); m = tatter(m, start, seed, freq, holes); fray(m, .5); mottle(m, .16, 9, seed)
    if body_ is not None: skin_from(m, body_, 5, bones)
    else: m.weights(bones)
    return m

# ================= 亡僕（骷髏）=================
def thrall():
    b, rig = body(.3, .1, tris=0, height=1.74, curl=30); P = rig.pos; hi = b; parts = [skull(b, rig, 400, (.72, .70, .58), eye=1.)]; B = (.62, .59, .47)
    def bone(a, c, r, w, n=5): a, c = np.asarray(a), np.asarray(c); return tube([a + (c - a) * t for t in (0, .07, .2, .8, .93, 1)], [r * 1.1, r * 1.75, r, r * .95, r * 1.7, r * 1.1], n, layer=BONE, color=B).rigid(w)
    for s, sx in (('L', 1), ('R', -1)):
        parts += [bone(P['uarm' + s], P['farm' + s], .015, 'uarm' + s), bone(P['thigh' + s] + [sx * .015, 0, 0], P['shin' + s], .020, 'thigh' + s), bone(P['shin' + s] + [0, 0, .008], P['foot' + s] + [0, .01, 0], .016, 'shin' + s), bone([sx * .015, 1.47, .1], P['uarm' + s] + [0, .012, 0], .010, 'clav' + s, 4)]
        d = P['hand' + s] - P['farm' + s]; q = norm(np.cross(d, (0, 0, 1))) * .012
        parts += [bone(P['farm' + s] + q, P['hand' + s] + q * .8, .009, 'farm' + s, 4), bone(P['farm' + s] - q, P['hand' + s] - q * .8, .008, 'farm' + s, 4)]
        parts.append(decimate(drop(hi.copy().color(B), hi.W['hand' + s][hi.F].min(1) > .6), 110).rigid('hand' + s)); parts[-1].L[:] = BONE
        parts.append(tube([P['foot' + s] + [0, 0, -.045], P['foot' + s] + [0, -.02, .03], P['toe' + s] + [0, .015, 0], P['toe' + s] + [0, .006, .07]], [.018, .024, .026, .010], 6, flat=.55, layer=BONE, color=B).weights({'foot' + s: 1}))
        for i in range(6):   # 肋骨
            y = 1.44 - i * .043; w = (.085, .115, .13, .135, .132, .122, .105)[i]; fr = 1 if i < 5 else .72; A = np.linspace(0, math.pi * .93 * fr, 7); pts = [(sx * (.012 + w * math.sin(a) ** .8 if a > 0 else .012), y + .02 - .06 * (a / math.pi) - .015 * math.sin(a), .045 - .095 * math.cos(a)) for a in A]
            parts.append(tube(pts, .0085, 3, False, layer=BONE, color=tuple(np.array(B) * (1 - .04 * i))).weights({'chest': 1 if i < 5 else .6, 'spine': 0 if i < 5 else .4}))
        parts.append(solid(plate([sx * .10, 1.44, -.055], [sx * .085, 1.28, -.06], (0, 0, -1), [(0, .05), (.4, .045), (1, .012)], 60, 4, 0, layer=BONE, color=B, rim=0), .006).weights({'chest': .7, 'clav' + s: .3}))
        parts.append(tube([(sx * .015, 1.0, -.03), (sx * .075, 1.05, -.02), (sx * .125, 1.03, .03), (sx * .115, .97, .06), (sx * .07, .90, .04), (sx * .02, .92, .06)], [.02, .034, .024, .022, .02, .012], 6, flat=.5, layer=BONE, color=B).rigid('hips'))
    sp = tube([(0, y, -.045 + .025 * math.sin((y - 1) * 5)) for y in np.linspace(.96, 1.60, 21)], [.014 if i % 2 else .023 for i in range(21)], 5, layer=BONE, color=B); sp.weights({'hips': 1 - sm(1., 1.1, sp.V[:, 1]), 'spine': sm(1., 1.1, sp.V[:, 1]) * (1 - sm(1.16, 1.25, sp.V[:, 1])), 'chest': sm(1.16, 1.25, sp.V[:, 1]) * (1 - sm(1.5, 1.56, sp.V[:, 1])), 'neck': sm(1.5, 1.56, sp.V[:, 1])}); parts.append(sp)
    parts.append(tube([(0, 1.44, .135), (0, 1.36, .145), (0, 1.27, .14)], [.016, .013, .008], 5, layer=BONE, color=B).rigid('chest'))
    core = ball((.05, .07, .045), 8, 6, layer=SMOOTH, color=(.3, .9, .5)).move((0, 1.33, .04)).rigid('chest').glow(.8); parts.append(core)
    parts.append(rag(rig, lerp_rows([(1.60, .07, .07, .07, .01), (1.53, .16, .10, .10, .01, .5), (1.42, .22, .13, .13, .01, 1), (1.22, .24, .14, .16, .01, 1.6)], 7), 26, 5, (.25, .27, .24), .45, ['chest', 'clavL', 'clavR', 'uarmL', 'uarmR'], 5, body_=hi))
    chain(rig, 'ragF', 'hips', [(0, .95, .10), (0, .70, .13)]); chain(rig, 'ragB', 'hips', [(0, .95, -.10), (0, .70, -.14)])
    r = wrap(lerp_rows([(1.05, .108, .07, .075, .0), (.95, .15, .105, .11, .01, .5), (.70, .19, .16, .17, .01, 1.5), (.45, .22, .19, .21, .01, 2)], 9), 26, .05, 7, 9, layer=CLOTH, color=(.23, .25, .21), smooth=65); r = tatter(r, .45, 9, 4.5, .15); fray(r); r.a = np.abs(((r.a + math.pi) % (2 * math.pi)) - math.pi); chain_w(r, rig, [('ragF', .3), ('ragB', 2.8)], 'hips'); parts.append(r); parts.append(belt(1.02, .118, .08, .085, .0, .045, (.18, .12, .08), 14))
    rig.add('wpn', 'handR', P['palmR']); bl = fixout(grid([[(-.022 * w, y, 0), (0, y, .006), (.022 * w, y, 0), (0, y, -.006)] for y, w in ((.05, 1), (.3, 1.1), (.52, .9), (.70, .1))], True, layer=METAL, color=(.40, .36, .30))); parts.append(weapon(join([bl, tube([(-.07, .05, 0), (.07, .05, 0)], .011, 5, layer=METAL, color=IRON), tube([(0, -.09, 0), (0, .05, 0)], .014, 5, layer=LEATHER, color=HIDE)]), rig))
    m = mottle(join(parts), .1, 8); m.C[m.G > .5] = (.5, 1, .6); finish(dirt(m, 0, .5), rig, 'thrall', dist=.25)

# ================= 爬屍 =================
def crawler():
    b, rig = husk(.25, .0, 0, (.33, .285, .235), height=1.7, curl=8, ribs=.008); P = rig.pos; hi = b
    for s in 'LR': stretch(b, rig, 'farm' + s, 1.12, .82); stretch(b, rig, 'uarm' + s, 1.08, .85)
    C0 = np.array([0, P['head'][1] + .05, .1]); sk = skull(b, rig, 430, (.50, .45, .37), eye=1.); jw = sk.V[:, 1] < sk.V[:, 1].min() + .045; sk.V[jw] += [.012, -.022, .012]; sk.C[jw] *= .7
    open_ = ribs(b, 1.43, .052, 5); cut = b.V[b.F].mean(1); w = b.W['shinR'] + b.W['footR'] + b.W['toeR']; wa = b.W['farmL'] + b.W['handL']; stump = (P['shinR'] * .72 + P['footR'] * .28)[1]; ta = (cut - P['farmL']) @ norm(P['handL'] - P['farmL'])
    blood = (1 - sm(0, .16, b.V[:, 1] - stump)) * (b.W['shinR'] > .5) + sm(.05, .11, (b.V - P['farmL']) @ norm(P['handL'] - P['farmL'])) * (b.W['farmL'] > .5); blood = np.clip(blood, 0, 1)[:, None] * .85; b.C = b.C * (1 - blood) + np.array((.16, .03, .025)) * blood
    b = drop(b, ~((w[b.F].max(1) > .5) & (cut[:, 1] < stump + .03 * noise(cut, 30, 1))) & ~((wa[b.F].max(1) > .5) & (ta > .13 + .02 * noise(cut, 40, 2)))); b = headless(b, 1250); parts = [sk, b] + open_
    e = P['footR'] * .5 + P['shinR'] * .5; parts.append(tube([P['shinR'] * .7 + P['footR'] * .3, e + (P['footR'] - P['shinR']) * .10], [.018, .008], 4, layer=BONE, color=(.65, .6, .48)).rigid('shinR'))
    d = P['handL'] - P['farmL']; pd = norm(np.cross(d, (0, 1, 0))) * .013   # 斷臂露出兩根尖骨，拿來爬
    for k, L in ((1, 1.42), (-1, 1.18)): parts.append(tube([P['farmL'] + d * .35 + pd * k, P['farmL'] + d * .8 + pd * k, P['farmL'] + d * L + pd * k * .4], [.015, .012, .001], 4, False, layer=BONE, color=(.66, .61, .48)).rigid('farmL'))
    for i, y in enumerate(np.linspace(.98, 1.48, 8)): z = surf(b, 0, y)[2]; parts.append(tube([(0, y, z + .012), (0, y - .012, z - .040)], [.016, .003], 4, False, layer=BONE, color=(.62, .57, .46)).weights({'chest': float(y > 1.2), 'spine': float(y <= 1.2)}))
    parts.append(claws(rig, hi, 'R', .15, r=.011)); parts.append(bands(P['farmR'], P['handR'], .046, .036, 3, (.30, .27, .22), 'farmR', 3)); parts.append(bands(P['uarmL'] * .5 + P['farmL'] * .5, P['farmL'], .052, .046, 2, (.27, .23, .19), 'uarmL', 5)); parts.append(bands(P['thighL'] * .45 + P['shinL'] * .55, P['shinL'] * .75 + P['footL'] * .25, .080, .062, 3, (.26, .22, .18), 'thighL', 7))
    parts.append(rag(rig, lerp_rows([(1.12, .150, .13, .10, .02), (.95, .20, .16, .14, .02, .8), (.45, .27, .19, .20, .03, 1.8)], 7), 22, 7, (.25, .20, .165), .35, ['hips', 'thighL', 'thighR', 'spine'], 5, body_=hi, pleat=.07)); parts.append(rag(rig, lerp_rows([(1.60, .075, .08, .085, .02), (1.52, .17, .10, .115, .015, .8), (1.24, .20, .14, .16, .01, 1.8)], 5), 16, 17, (.29, .265, .225), .35, ['chest', 'clavL', 'clavR', 'neck'], 5, body_=hi, pleat=.07, arc=(40, 250)))
    m = join(parts); m.C[m.G > .5] = (.55, 1, .7); finish(dirt(m, 0, .5, (.10, .06, .045)), rig, 'crawler', dist=.3)

# ================= 啃骨鬼 =================
def ghoul():
    b, rig = husk(.62, .05, 0, (.40, .20, .155), height=1.86, curl=6, extra={'torso/torso-vshape-incr': .7, 'neck/neck-scale-vert-incr': .6}, ribs=.009); P = rig.pos; hi = b
    for s in 'LR': stretch(b, rig, 'uarm' + s, 1.18, 1.0); stretch(b, rig, 'farm' + s, 1.42, 1.0); h = b.W['hand' + s][:, None]; b.V += h * (b.V - P['hand' + s]) * .45
    V = b.V; hump = np.exp(-((V[:, 1] - 1.50) / .13) ** 2 - (V[:, 0] / .17) ** 2) * (V[:, 2] < .03) * (b.W['chest'] + b.W['clavL'] + b.W['clavR'] + b.W['neck'] * .6); V[:, 2] -= .10 * hump; V[:, 1] += .03 * hump; c = np.array([0, P['head'][1] + .055, V[(b.W['head'] > .5), 2].max() - .03]); jaw = b.W['head'] * (1 - sm(c[1] - .035, c[1] - .005, V[:, 1])) * sm(0, .08, V[:, 2]); V[:, 1] -= jaw * .035; V[:, 2] += jaw * .02; m_ = b.W['head'] * (1 - sm(.0, .022, np.abs(V[:, 1] - (c[1] - .035)))) * (np.abs(V[:, 0]) < .042) * sm(.09, .12, V[:, 2]); V[:, 2] -= m_ * .035; b.C *= (1 - .92 * m_)[:, None]
    for sx in (-1, 1): r = np.linalg.norm(V - [sx * .033, c[1] + .055, c[2] + .01], axis=1); k = 1 - sm(.01, .026, r); V[:, 2] -= .02 * k; b.C *= (1 - .9 * k)[:, None]; b.G = np.maximum(b.G, 1 - sm(.006, .014, r))
    open_ = ribs(b, 1.40, .056, 4, col=(.66, .58, .42)); parts = [decimate(b, 1500)] + open_
    for s in 'LR': parts.append(claws(rig, hi, s, .24, col=(.09, .07, .06), r=.014))
    for sy in (0, 1): parts += [tube([(x, c[1] - .012 - .045 * sy, c[2] + .012 - abs(x) * .5), (x, c[1] - .032 - .012 * sy, c[2] + .016 - abs(x) * .5)], [.005, .001], 3, False, layer=BONE, color=(.8, .75, .6)).rigid('head') for x in np.linspace(-.03, .03, 5)]
    for s, sx in (('L', 1), ('R', -1)):
        parts.append(bands(P['farm' + s] * .7 + P['hand' + s] * .3, P['hand' + s], .055, .042, 2, (.30, .27, .23), 'farm' + s, 3 + sx)); eb = P['farm' + s]; o_ = norm(eb - (P['uarm' + s] + P['hand' + s]) / 2); parts.append(tube([eb, eb + o_ * .07, eb + o_ * .15 + [0, .05, 0]], [.026, .015, .001], 4, False, layer=BONE, color=(.58, .5, .37)).rigid('farm' + s))
    for x, h_ in ((-.13, .11), (-.09, .15), (.10, .09)): q = surf(hi, x, 1.50); parts.append(tube([q + [0, -.02, .02], q + [x * .3, h_ * .6, -.05], q + [x * .5, h_, -.03]], [.020, .012, .001], 4, False, layer=BONE, color=(.58, .5, .37)).rigid('chest'))
    parts.append(rag(rig, lerp_rows([(1.61, .085, .09, .13, .0), (1.52, .20, .12, .19, .0, .8), (1.18, .24, .17, .22, .0, 1.8)], 6), 16, 27, (.26, .235, .20), .35, ['chest', 'clavL', 'clavR', 'uarmR', 'neck'], 5, body_=hi, pleat=.07, arc=(150, 330)))
    for i, y in enumerate(np.linspace(1.12, 1.6, 7)): zz = surf(hi, 0, y)[2]; parts.append(tube([(0, y, zz + .015), (0, y - .01, zz - .075)], [.022, .002], 4, False, layer=BONE, color=(.55, .5, .4)).weights({'chest': float(y > 1.28), 'spine': float(y <= 1.28)}))
    parts.append(rag(rig, lerp_rows([(1.10, .155, .15, .09, .02), (.95, .20, .165, .14, .02, .6), (.50, .27, .21, .22, .03, 1.7)], 7), 22, 3, (.19, .165, .15), .3, ['hips', 'thighL', 'thighR'], 5, body_=hi)); parts.append(belt(1.06, .165, .155, .105, .02, .04, (.16, .10, .07), 16))
    # 剪影：外彎的一對大角、背上往兩側張開的骨刺，跟爬屍與墨童分得開
    HORN = (.62, .54, .40)
    for sx in (-1, 1):
        o = P['head'] + [sx * .055, .150, .0]; parts.append(tube([o, o + [sx * .09, .06, -.02], o + [sx * .20, .07, -.05], o + [sx * .29, .15, -.04], o + [sx * .31, .28, .02], o + [sx * .26, .38, .07]], [.040, .038, .032, .025, .015, .001], 6, False, layer=BONE, color=HORN).rigid('head'))
        for y, L, up_ in ((1.52, .50, .34), (1.40, .46, .16), (1.28, .36, .02)):
            q = surf(hi, sx * .085, y); parts.append(tube([q + [0, 0, .03], q + [sx * L * .35, up_ * .5, -.13], q + [sx * L * .72, up_ * .95, -.20], q + [sx * L, up_ * 1.5, -.18]], [.030, .025, .015, .001], 5, False, layer=BONE, color=tuple(np.array(HORN) * .9)).weights({'chest': float(y > 1.3), 'spine': float(y <= 1.3)}))
    m = join(parts); m.C[m.G > .5] = (1, .75, .35); red = sm(.3, 1, noise(m.V, 5, 9)) * (m.V[:, 1] > .9); m.C *= 1 - np.outer(red * .5, (.35, 1, 1)); finish(dirt(m, 0, .45), rig, 'ghoul', dist=.32)

# ================= 盾屍 =================
def shield():
    b, rig = husk(.72, .55, 0, (.36, .34, .29), height=1.88, curl=55, ribs=0, eye=0); P = rig.pos; hi = b; b.L[:] = CLOTH; arms = b.W['uarmL'] + b.W['uarmR'] + b.W['chest'] + b.W['spine']; b.L[arms[b.F[:, 0]] > .5] = MAIL; b.C[arms > .5] = (.24, .22, .20); inflate(b, .012); b = drop(b, (b.W['footL'] + b.W['footR'] + b.W['toeL'] + b.W['toeR'])[b.F].min(1) < .6); parts = [headless(b, 850)]; R1 = (.42, .33, .26)
    cp = wrap([(1.52, .11, .11, .10, .02), (1.45, .185, .15, .13, .03), (1.32, .215, .185, .15, .035), (1.18, .195, .185, .135, .03), (1.08, .185, .16, .125, .02)], 14, layer=METAL, color=R1, smooth=40); edge(cp, cp.t); parts.append(cp.weights({'chest': .8, 'spine': .2}))
    fa = wrap([(1.08, .19, .17, .135, .02), (.95, .235, .20, .175, .02), (.80, .255, .215, .20, .02)], 14, layer=METAL, color=(.36, .28, .23), smooth=30); edge(fa, fa.t); s_ = sm(-.15, .15, fa.V[:, 0]); k = (fa.V[:, 1] < .9) * .45; parts.append(fa.weights({'hips': 1 - k, 'thighL': k * s_, 'thighR': k * (1 - s_)}))
    he = lathe([(.02, .238), (.085, .226), (.122, .185), (.134, .10), (.138, .02), (.134, -.05), (.118, -.12)], 14, layer=METAL, color=(.44, .36, .29), smooth=35); he.V[:, 2] *= 1.12; he.V[:, 2] += .02 * np.exp(-(he.V[:, 0] / .025) ** 2) * (he.V[:, 2] > 0); he.move(P['head'] + [0, .02, .035]); parts.append(he.rigid('head'))
    for sx in (-1, 1): parts.append(box(.058, .014, .02, .2, layer=SMOOTH, color=(.02, .02, .02)).rot('y', sx * 18).move(P['head'] + [sx * .042, .115, .178]).rigid('head')); parts.append(ball((.012, .006, .006), 5, 4, layer=SMOOTH, color=(1, .5, .2)).move(P['head'] + [sx * .04, .115, .186]).rigid('head').glow(1))
    parts.append(tube([P['head'] + [0, .20, -.10], P['head'] + [0, .275, .02], P['head'] + [0, .20, .165]], [.012, .02, .012], 4, layer=METAL, color=IRON).rigid('head'))
    for s, sx in (('L', 1), ('R', -1)):
        u, f, h, k_, a = P['uarm' + s], P['farm' + s], P['hand' + s], P['shin' + s], P['foot' + s]; d = f - u
        for t0, t1, r0, r1 in ((-.25, .22, .08, .135), (.15, .55, .12, .105)): parts.append(plate(u + d * t0, u + d * t1, (sx, .8, 0), [(0, r0), (.6, r1 + .01), (1, r1)], 115, 8, 0, color=R1).weights({'uarm' + s: .7, 'clav' + s: .3}))
        parts.append(boot(rig, s, .058, 1.05, METAL, (.34, .27, .22), 8)); parts.append(plate(f + (h - f) * .1, f + (h - f) * .95, (sx, .3, 0), [(0, .07), (.5, .06), (1, .055)], 180, 8, 0, color=(.36, .29, .24)).rigid('farm' + s)); parts.append(plate(k_ + (a - k_) * -.08, k_ + (a - k_) * .9, (0, 0, 1), [(0, .08), (.12, .092), (.5, .075), (1, .075)], 180, 8, 0, color=(.36, .29, .24)).rigid('shin' + s))
    rig.add('shd', 'handL', P['palmL']); rig.add('wpn', 'handR', P['palmR'])
    A = np.linspace(-1, 1, 9); Y = [-.66, -.56, -.2, .2, .5, .62]; Wd = [.24, .30, .33, .33, .31, .26]; sg = grid([[(x * w, y, .13 * (1 - x * x) + .0) for x in A] for y, w in zip(Y, Wd)], layer=WOOD, color=(.40, .30, .22), smooth=50); Mesh_flip_out(sg, np.array([0, 0, -1.])); sg = solid(sg, .035); pc = [sg]
    for y in (-.5, 0, .48): pc.append(solid(Mesh_flip_out(grid([[(x * np.interp(y, Y, Wd) * 1.03, y + dy, .13 * (1 - x * x) + .010) for x in A] for dy in (-.035, .035)], layer=METAL, color=(.42, .35, .29), smooth=30), np.array([0, 0, -1.])), .012, True))
    for x in (-1, 1): pc.append(tube([(x * w * 1.01, y, .0) for y, w in zip(Y, Wd)], .017, 4, layer=METAL, color=(.40, .32, .26)))
    pc.append(ball((.10, .10, .06), 10, 5, layer=METAL, color=(.50, .42, .34)).move((0, .02, .15))); [pc.append(tube([(x * .23, y, .09), (x * .23, y, .15)], [.014, .002], 4, False, layer=METAL, color=IRON)) for x in (-1, 1) for y in (-.5, .48)]
    sh = join(pc); sh.move(P['palmL'] + [0, 0, .10]).rigid('shd'); parts.append(sh)
    ma = join([tube([(0, -.28, 0), (0, .42, 0)], .017, 5, layer=WOOD, color=(.26, .18, .12)), box(.13, .17, .13, .3, layer=METAL, color=(.38, .33, .29)).move((0, .46, 0))] + [tube([(math.cos(a) * .05, .46 + y, math.sin(a) * .05), (math.cos(a) * .125, .46 + y, math.sin(a) * .125)], [.02, .001], 4, False, layer=METAL, color=(.45, .4, .35)) for a in (0, 1.57, 3.14, 4.71) for y in (-.04, .05)]); parts.append(weapon(ma, rig))
    parts.append(rag(rig, lerp_rows([(.86, .225, .20, .18, .02), (.55, .26, .23, .22, .02, 1), (.32, .28, .24, .25, .02, 1.4)], 5), 20, 12, (.22, .12, .10), .4, ['hips', 'thighL', 'thighR', 'shinL', 'shinR'], 5, body_=hi))
    finish(dirt(mottle(join(parts), .16, 7, 4, (.30, .16, .08)), 0, .5), rig, 'shield', dist=.3)

# ================= 咒祭 =================
def caster():
    b, rig = husk(.3, .05, 0, (.40, .37, .33), height=1.9, curl=45, ribs=0); P = rig.pos; hi = b; hd = skull(b, rig, 420, (.62, .58, .48), eye=1.); parts = [hd]; RB = (.30, .17, .24); hands = drop(b.copy(), (b.W['handL'] + b.W['handR'])[b.F].max(1) > .4); parts.append(decimate(hands, 300))
    chain(rig, 'robeF', 'hips', [(0, .90, .16), (0, .50, .22)]); chain(rig, 'robeB', 'hips', [(0, .90, -.13), (0, .50, -.20)])
    r = wrap(lerp_rows([(1.60, .075, .085, .075, .01), (1.53, .175, .115, .11, .01, .2), (1.42, .215, .15, .135, .015, .4), (1.2, .185, .155, .12, .02, .5), (1.05, .175, .15, .12, .02, .6), (.8, .22, .19, .17, .02, 1.3), (.4, .29, .26, .26, .01, 1.7), (-.06, .38, .35, .38, 0, 1.9)], 17), 46, .075, 9, 21, layer=CLOTH, color=RB, smooth=65); r = tatter(r, .76, 21, 7, .05); fray(r, .45)
    leg = r.copy(); aa = np.abs(((r.a + math.pi) % (2 * math.pi)) - math.pi); r.a = aa; up = r.V[:, 1]; chain_w(r, rig, [('robeF', .4), ('robeB', 2.7)], 'hips'); k = sm(.98, 1.12, up); bw = skin_from(leg, hi, 5, ['chest', 'spine', 'clavL', 'clavR', 'hips']).W; r.W = {n: r.W.get(n, 0) * (1 - k) + bw.get(n, 0) * k for n in set(r.W) | set(bw)}; parts.append(r)
    ov = wrap(lerp_rows([(1.63, .085, .10, .085, .015), (1.55, .20, .14, .13, .015, .3), (1.42, .27, .175, .17, .015, .9), (1.18, .31, .205, .22, .015, 1.6)], 9), 40, .10, 10, 22, layer=CLOTH, color=(.36, .30, .22), smooth=65); ov = tatter(ov, .62, 22, 8, .05); fray(ov, .4); parts.append(skin_from(ov, hi, 5, ['chest', 'clavL', 'clavR', 'uarmL', 'uarmR', 'neck']))
    st = grid([[(x * .06, y, z) for x in (-1, 0, 1)] for y, z in ((1.40, .20), (1.2, .19), (1.0, .185), (.78, .215), (.5, .265))], layer=CLOTH, color=(.46, .36, .20)); st.t = np.repeat(np.linspace(0, 1, 5), 3); st.a = np.zeros(15); Mesh_flip_out(st, np.zeros(3) + [0, 1, 0]); parts.append(chain_w(st, rig, [('robeF', 0)], 'chest'))
    for s, sx in (('L', 1), ('R', -1)):
        u, f, h = P['uarm' + s], P['farm' + s], P['hand' + s]; dn = np.array([0, -1, 0]); sl = plate(u, f, (sx, .4, 0), [(0, .075), (.5, .075), (1, .08)], 180, 9, 0, layer=CLOTH, color=RB, rim=0).rigid('uarm' + s); s2 = plate(f - (h - f) * .1, f + (h - f) * 1.0, (sx, .4, 0), [(0, .072), (.35, .10), (.7, .13), (1, .16)], 180, 10, 0, layer=CLOTH, color=tuple(np.array(RB) * 1.1), rim=0); s2.V[:, 1] -= .10 * sm(0, 1, np.linalg.norm(s2.V - f, axis=1) / .3) * (s2.V[:, 1] < (f + (h - f) * .6)[1]); parts += [sl, s2.rigid('farm' + s)]
    hat = wrap([(.115, .098, .115, .115, 0), (.16, .108, .12, .12, 0), (.30, .125, .10, .10, -.01), (.42, .10, .07, .07, -.02), (.53, .03, .025, .025, -.035)], 14, layer=CLOTH, color=(.42, .33, .20), smooth=45); hat.move(P['head'] + [0, -.015, .035]); parts.append(hat.rigid('head')); parts.append(wrap([(.10, .104, .12, .12, 0), (.105, .114, .128, .128, 0), (.15, .114, .128, .128, 0), (.155, .104, .12, .12, 0)], 14, layer=METAL, color=GOLD).move(P['head'] + [0, -.015, .035]).rigid('head'))
    for sx in (-1, 1): parts.append(grid([[(sx * .07 + x * .022, y, z) for x in (-1, 1)] for y, z in ((.13, -.115), (-.05, -.15), (-.25, -.16))], layer=CLOTH, color=(.40, .31, .19)).move(P['head'] + [0, 0, .02]).rigid('head'))
    rig.add('wpn', 'handR', P['palmR']); sf = [tube([(0, y, .012 * math.sin(y * 9)) for y in np.linspace(-.85, 1.0, 7)], [.014, .017, .015, .018, .015, .017, .013], 5, layer=WOOD, color=(.24, .17, .12))]
    sf.append(tube([(0, .98, 0), (.05, 1.10, 0), (.13, 1.12, 0), (.18, 1.04, 0), (.17, .97, 0)], [.013, .012, .011, .009, .006], 5, layer=METAL, color=IRON)); lx = .17
    sf.append(lathe([(.005, .97), (.05, .925), (.055, .915)], 6, layer=METAL, color=IRON).move((lx, 0, 0))); sf.append(lathe([(.052, .765), (.05, .75), (.01, .74)], 6, layer=METAL, color=IRON).move((lx, 0, 0))); sf += [tube([(lx + .048 * math.cos(a), .92, .048 * math.sin(a)), (lx + .046 * math.cos(a), .765, .046 * math.sin(a))], .006, 3, False, layer=METAL, color=IRON) for a in np.linspace(0, 6.28, 6, endpoint=False)]; sf.append(ball((.028, .055, .028), 6, 5, layer=SMOOTH, color=(.9, .5, 1)).move((lx, .84, 0)).glow(1)); parts.append(weapon(join(sf), rig))
    m = mottle(join(parts), .1, 8); m.C[(m.G > .5)] = (.85, .5, 1); finish(m, rig, 'caster', dist=.3)

# ================= 喪鐘王 =================
def bell_hammer(rune=(.6, 1, .85)):
    """鐘槌：木柄纏鐵、兩端鐘形槌頭。"""
    HM = [tube([(0, y, 0) for y in np.linspace(-.62, 1.08, 9)], [.030, .034, .031, .034, .031, .034, .032, .036, .036], 10, layer=WOOD, color=(.30, .20, .13))]
    HM += [tube([(0, y - .018, 0), (0, y + .018, 0)], .043, 10, layer=METAL, color=(.40, .33, .24)) for y in (-.6, -.3, .32, .62, .78)]; hd = lathe([(.03, .36), (.165, .355), (.195, .33), (.20, .27), (.175, .235), (.165, .12), (.150, 0), (.165, -.12), (.175, -.235), (.20, -.27), (.195, -.33), (.165, -.355), (.03, -.36)], 18, (True, True), layer=METAL, color=(.29, .27, .26), smooth=30); fixout(hd); hd.rot('z', 90).move((0, 1.0, 0)); mottle(hd, .15, 9, 3, (.17, .16, .15)); HM.append(hd)
    HM += [box(.10, .40, .40, .12, layer=METAL, color=(.32, .28, .23)).move((0, 1.0, 0)), tube([(0, 1.18, 0), (0, 1.27, 0), (0, 1.42, 0)], [.05, .04, .002], 8, layer=METAL, color=(.40, .33, .24))]
    for x in (-.29, .29):
        for q in np.linspace(0, 6.28, 9)[:-1]: HM.append(ball((.018, .018, .018), 6, 4, layer=METAL, color=GOLD).move((x, 1.0 + .2 * math.cos(q), .2 * math.sin(q))))
    for z in (.203, -.203):   # 槌身名紋
        for i in range(5): HM.append(box(.012, .20 - .03 * abs(i - 2), .006, .1, layer=SMOOTH, color=rune).move((-.032 + i * .016, 1.0, z)).glow(.9))
    return join(HM)
def bellking():
    b, rig = body(.95, .75, tris=0, height=1.85, curl=55, extra={'torso/torso-vshape-incr': .9}); V = b.V; P = rig.pos
    W_ = b.W; tor = W_['chest'] + W_['clavL'] + W_['clavR']; 
    def widen(v): return 1 + .42 * sm(1.0, 1.35, v[..., 1])
    sh = P['uarmL'][0] * .42
    armL = sum(W_[n + 'L'] for n in ('uarm', 'farm', 'hand')); armR = sum(W_[n + 'R'] for n in ('uarm', 'farm', 'hand')); core = 1 - armL - armR; V[:, 0] += core * V[:, 0] * .42 * sm(1.0, 1.35, V[:, 1]) + (armL - armR) * sh; V[:, 2] = V[:, 2] * (1 + .3 * core * sm(.9, 1.2, V[:, 1]))
    for n in P:
        if n[:-1] in ('uarm', 'farm', 'hand', 'palm'): P[n] = P[n] + [sh * (1 if n[-1] == 'L' else -1), 0, 0]
        elif n[:-1] == 'clav': P[n] = P[n] * [1.42, 1, 1.2]
    for s in 'LR': stretch(b, rig, 'uarm' + s, 1.12, 1.35); stretch(b, rig, 'farm' + s, 1.12, 1.45); h = W_['hand' + s][:, None]; V = b.V; b.V = V + h * (V - P['hand' + s]) * .45; P['palm' + s] = P['hand' + s] + (P['palm' + s] - P['hand' + s]) * 1.45; stretch(b, rig, 'thigh' + s, .96, 1.25); stretch(b, rig, 'shin' + s, .94, 1.35)
    lift = -b.V[:, 1].min(); b.V[:, 1] += lift; [P.__setitem__(n, P[n] + [0, lift, 0]) for n in P]; hi = b
    b.L[:] = MAIL; b.color((.20, .18, .15)); inflate(b, .015); parts = [headless(b, 1100)]; Y0 = P['chest'][1] - 1.218; D1 = (.27, .275, .29); D2 = (.36, .36, .375); BR = (.40, .33, .24); BZ = (.50, .40, .25)
    trim = lambda m, c=BR: m
    def rimband(p0, p1, out, r, arc, w=.02, col=BR, n=17): d = norm(np.asarray(p1) - p0); return plate(np.asarray(p0) - d * w, np.asarray(p0) + d * w, out, [(0, r), (.3, r + .010), (.7, r + .010), (1, r)], arc, n, .006, color=col, rim=0)
    # 胸甲與背甲，帶中脊與銅邊
    cu = lerp_rows([(1.56, .20, .17, .16, .02), (1.50, .30, .22, .20, .025), (1.40, .355, .275, .235, .035), (1.27, .345, .285, .225, .035), (1.14, .29, .255, .19, .03), (1.05, .265, .225, .175, .02)], 14); cu[:, 0] += Y0
    cp = wrap(cu, 32, layer=METAL, color=D2, smooth=40); fr = np.cos(cp.a) > 0; cp.V[:, 2] += .035 * np.exp(-(cp.V[:, 0] / .04) ** 2) * fr * sm(0, .3, cp.t) ; g = np.abs(np.sin(cp.t * 3.14 * 3)) ** 12; cp.C *= (1 - .35 * g * (np.abs(cp.V[:, 0]) > .05))[:, None]; edge(cp, cp.t, 1.5); parts.append(cp.weights({'chest': .8, 'spine': .2}))
    for i, (yy, rx, rf, rb) in enumerate(((1.555, .215, .185, .172), (1.055, .275, .24, .185))): parts.append(belt(yy + Y0, rx, rf, rb, .022, .045, BR, 40, 'chest' and ({'chest': 1} if i == 0 else {'spine': .6, 'hips': .4}), layer=METAL))
    # 腹甲裙：多層甲片（前後左右）
    for lv in range(3):
        y0 = 1.03 + Y0 - lv * .115
        for a in np.linspace(0, 360, 9)[:-1]:
            q = math.radians(a + (22 if lv % 2 else 0)); rx, rz = .285 + lv * .035, .235 + lv * .035; c = np.array([math.sin(q) * rx, y0, math.cos(q) * rz + .01]); o = np.array([math.sin(q), 0, math.cos(q)]); s = np.array([math.cos(q), 0, -math.sin(q)]); hw = .125 + lv * .014
            p = grid([[c + s * x * hw * w + o * (.012 - .05 * x * x + .03 * t) + np.array([0, -t * .17 - (1 - abs(x)) * .03 * (t > .9), 0]) for x in np.linspace(-1, 1, 5)] for t, w in ((0, .92), (.15, 1), (.7, 1.02), (.92, .96), (1, .90))], layer=METAL, color=D1 if lv % 2 else D2, smooth=35); edge(p, np.repeat([0, .3, .5, .97, 1], 5), 1.7); Mesh_flip_out(p, np.array([0, y0, 0])); p = solid(p, .010); kk = min(1, lv * .3 + .05) * .7; sL = float(sm(-.12, .12, c[0])); parts.append(p.weights({'hips': 1 - kk, 'thighL': kk * sL, 'thighR': kk * (1 - sL)}))
    parts.append(belt(1.0 + Y0, .295, .25, .205, .015, .075, (.20, .13, .085), 36, 'hips' and {'hips': 1}))
    # 腰間小鐘與鐵鍊
    def bell(r, h, n=16, col=BR, glow=0): p = [(r * x, h * y) for x, y in ((.05, 1.), (.32, .98), (.46, .90), (.52, .74), (.58, .5), (.70, .28), (.88, .10), (1., .02), (1.0, -.02), (.90, -.01), (.80, .08), (.55, .4))]; return lathe(p, n, layer=METAL, color=col, smooth=35)
    for an, r in ((-38, .055), (30, .07), (62, .05), (-70, .06), (150, .06), (205, .055)): q = math.radians(an); at = np.array([math.sin(q) * .345, .80 + Y0, math.cos(q) * .30]); parts.append(join([bell(r, r * 1.9, 12), tube([(0, r * 1.8, 0), (0, .17, -.0)], .010, 5, layer=METAL, color=IRON)]).move(at).weights({'hips': .7, 'thigh' + ('L' if at[0] > 0 else 'R'): .3}))
    for s, sx in (('L', 1), ('R', -1)):
        u, f, h, t, k_, a = (P[n + s] for n in ('uarm', 'farm', 'hand', 'thigh', 'shin', 'foot')); d = f - u; out = np.array([sx * .62, .95, 0.])
        # 肩甲四層＋銅邊＋尖刺
        for q, (t0, t1, r0, r1, ar) in enumerate([(-.42, .08, .09, .235, 125), (-.02, .30, .222, .212, 112), (.22, .52, .205, .185, 104), (.44, .74, .18, .155, 96)]):
            c0, c1 = u + d * t0 + [0, -.03, 0], u + d * t1 + [0, -.03, 0]; m = plate(c0, c1, out, [(0, r0), (.25, r0 * .45 + r1 * .55 + .02), (.6, r1 + .012), (.9, r1 + .004), (1, r1 + .012)], ar, 13, .012, ridge=.02 if q == 0 else .008, color=D2); w = [.3, .55, .8, 1][q]; wt = {'uarm' + s: w, 'clav' + s: 1 - w}; parts.append(m.weights(wt)); parts.append(rimband(c1, c1 + d, out, r1 + .010, ar, .014, n=11).weights(wt))
        dd = h - f; parts.append(plate(f - dd * .05, f + dd * .98, (sx, .4, -.2), [(0, .118), (.08, .125), (.35, .120), (.75, .098), (.92, .105), (1, .120)], 180, 20, 0, ridge=.012, color=D2).rigid('farm' + s))
        for z, r in ((.0, .128), (.5, .118), (.93, .122)): parts.append(rimband(f + dd * z, h, (sx, .4, 0), r, 180, .014, n=16).rigid('farm' + s))
        parts.append(tube([f + [0, 0, -.06], f + norm(f - (u + h) / 2) * .12 + [0, 0, -.06], f + norm(f - (u + h) / 2) * .24 + [0, .05, -.10]], [.10, .055, .003], 9, layer=METAL, color=D1).weights({'farm' + s: .6, 'uarm' + s: .4}))
        hp = drop(hi.copy(), hi.W['hand' + s][hi.F].min(1) > .7); inflate(hp, .012); hp.L[:] = METAL; hp.color((.30, .27, .23)); parts.append(decimate(hp, 480).rigid('hand' + s)); parts.append(plate(h, h + (P['palm' + s] - h) * 1.0, np.cross(P['palm' + s] - h, rig.grip[s]) * (1 if s == 'R' else -1), [(0, .075), (.5, .088), (1, .078)], 80, 7, .01, color=D2).rigid('hand' + s))
        d = k_ - t; parts.append(plate(t + d * .25, t + d * .95, (sx * .4, 0, 1), [(0, .165), (.5, .155), (1, .130)], 120, 13, .01, ridge=.012, color=D1).rigid('thigh' + s))
        d = a - k_; parts.append(plate(k_ + d * -.02, k_ + d * .98, (0, 0, 1), [(0, .125), (.2, .132), (.6, .115), (.88, .12), (1, .145)], 180, 18, 0, ridge=.02, color=D2).rigid('shin' + s)); parts.append(rimband(k_ + d * .02, a, (0, 0, 1), .135, 180, .016, n=18).rigid('shin' + s)); parts.append(rimband(k_ + d * .92, a, (0, 0, 1), .140, 180, .016, n=18).rigid('shin' + s))
        kn = plate(k_ + d * -.16, k_ + d * .10, (0, 0, 1), [(0, .10), (.35, .155), (.65, .155), (1, .115)], 95, 11, .012, ridge=.045, color=D2); parts.append(kn.weights({'shin' + s: .6, 'thigh' + s: .4})); to = P['toe' + s]
        parts.append(tube([a + [0, -.0, -.09], a + [0, .0, .0], (a + to) / 2 + [0, .025, .03], to + [0, .035, .02], to + [0, .01, .14]], [.075, .10, .10, .085, .035], 10, flat=.75, layer=METAL, color=D1).weights({'foot' + s: 1}))
    # 鐘頭：正面炸開一道裂口，裡面有光與鐘舌
    hx = P['neck'] + [0, .055, .03]; R0 = .50; Hh = .70; prof = [(.04, 1.0), (.18, .992), (.29, .965), (.36, .91), (.385, .82), (.385, .70), (.395, .56), (.43, .42), (.50, .29), (.61, .175), (.76, .08), (.92, .015), (.98, -.03), (.94, -.055)]; pr = []
    for (r0, y0), (r1, y1) in zip(prof[:-1], prof[1:]): pr += [(r0, y0), ((r0 + r1) / 2, (y0 + y1) / 2)]
    pr.append(prof[-1]); pr = [pr[0]] + [((1 - k) * a[0] + k * b[0], (1 - k) * a[1] + k * b[1]) for a, b in zip(pr[:-1], pr[1:]) for k in ((1,) if a[1] > .8 else (.5, 1))]; n = 46
    # 裂口直接長在網格邊緣上：每一列從裂口左緣繞到右緣，邊線才乾淨
    def half(y): return max(0., float(np.interp(y, [-.05, .1, .3, .5, .66, .78], [.62, .58, .52, .42, .25, .0]))) * (1 + .10 * math.sin(y * 31) + .07 * math.sin(y * 83 + 1))
    AN = [[half(y) + (2 * math.pi - half(y) - half(y + .02)) * u + (-.05 * math.sin(y * 14)) * (1 - 2 * abs(u - .5)) * 0 for u in np.linspace(0, 1, n)] for r_, y in pr]; be = grid([[(r_ * R0 * 1.12 * math.sin(a), y * Hh, r_ * R0 * 1.12 * math.cos(a)) for a in A] for (r_, y), A in zip(pr, AN)], layer=METAL, color=BZ, smooth=45); Mesh_flip_out(be, np.array([0, .2, 0])); be.t = np.repeat(np.linspace(0, 1, len(pr)), n); be.a = np.array(AN).reshape(-1); Yb = be.V[:, 1] / Hh
    for c0, w, am in ((.86, .020, .014), (.76, .014, .010), (.36, .016, .013), (.30, .012, .009), (.10, .022, .018)): kk = np.exp(-((Yb - c0) / w) ** 2); rr = norm(be.V * [1, 0, 1]); be.V += rr * (kk * am)[:, None]; be.C = np.clip(be.C * (1 + .5 * kk)[:, None], 0, 1)
    fig = (np.sin(be.a * 10) > .2) * np.exp(-((Yb - .5) / .10) ** 2); be.V += norm(be.V * [1, 0, 1]) * (fig * .010)[:, None]; be.C *= (1 - .28 * (np.exp(-((Yb - .5) / .12) ** 2) - fig).clip(0, 1))[:, None]
    ver = sm(.35, 1.1, noise(be.V, 7, 4) + .35 * np.exp(-((Yb - .33) / .06) ** 2))[:, None] * .5; be.C = be.C * (1 - ver) + np.array([.20, .33, .28]) * ver
    lip = np.exp(-((Yb + .01) / .035) ** 2) + .8 * (np.minimum(be.a - half(0) * 0, 2 * math.pi - be.a) < .0); be.C = np.clip(be.C * (1 + .7 * lip)[:, None], 0, 1); jag = np.zeros(len(be.V), bool); jag[np.arange(0, len(be.V), n)] = jag[np.arange(n - 1, len(be.V), n)] = True; be.C[jag & (Yb < .77)] = (.95, .80, .45)
    be.S[:] = math.cos(math.radians(40)); outer = solid(be, .026); k = np.arange(len(outer.V)) >= len(be.V); yi = outer.V[k, 1] / Hh; outer.G[k] = np.clip(.05 + .42 * np.exp(-((yi - .60) / .22) ** 2), 0, .5); outer.C[k] = (.34, .62, .50)
    cl = join([tube([(0, .62, 0), (0, .14, 0)], [.022, .034], 8, layer=METAL, color=(.45, .33, .18)), ball((.115, .125, .115), 14, 9, layer=METAL, color=(.80, .60, .28)).move((0, .06, 0)).glow(.12), ball((.045, .05, .045), 8, 6, layer=METAL, color=BZ).move((0, -.085, 0))]); rig.add('bell', 'head', hx + [0, .02, 0]); rig.add('clap', 'bell', hx + [0, .62, .0]); crown = [tube([(math.cos(q) * .085, .67, math.sin(q) * .085), (math.cos(q) * .125, .755, math.sin(q) * .125), (math.cos(q) * .10, .84, math.sin(q) * .10), (math.cos(q) * .02, .865, math.sin(q) * .02)], [.028, .030, .028, .026], 6, layer=METAL, color=BZ) for q in np.linspace(0, 6.28, 6, endpoint=False)]; crown.append(lathe([(.045, .93), (.060, .915), (.060, .85), (.045, .835)], 10, (True, True), layer=METAL, color=BZ))
    parts.append(join([outer] + crown).move(hx).rigid('bell')); parts.append(cl.move(hx).rigid('clap')); parts.append(ball((.10, .13, .10), 12, 8, layer=SMOOTH, color=(.6, 1, .85)).move(hx + [0, .40, .02]).rigid('bell').glow(1))
    parts.append(tube([P['neck'] + [0, -.12, .0], P['neck'] + [0, .03, .02], P['neck'] + [0, .11, .03]], [.13, .10, .03], 12, layer=MAIL, color=(.12, .11, .10)).weights({'neck': 1}))
    # 披風：三層破布與毛領
    for nm, x in (('capeA', -.27), ('capeB', 0), ('capeC', .27)): chain(rig, nm, 'chest', [(x, 1.42 + Y0, -.20 - .05 * (x == 0)), (x * 1.15, 1.05 + Y0, -.29 - .06 * (x == 0)), (x * 1.3, .68 + Y0, -.36 - .06 * (x == 0)), (x * 1.45, .34 + Y0, -.42 - .06 * (x == 0))])
    cols = [('capeC', math.pi - .8), ('capeB', math.pi), ('capeA', math.pi + .8)]
    for sd, y1, k, col, ar, st, nn in ((31, .10, .02, (.30, .085, .07), 80, .62, 48), (32, .03, -.015, (.16, .10, .085), 72, .74, 34)):
        rows = lerp_rows([(1.58, .24, .1, .18, .0), (1.48, .33, .1, .245, .0, .4), (1.2, .37, .1, .29, 0, 1), (.8, .44, .1, .37, -.02, 1.5), (y1, .56, .1, .48, -.05, 2)], 20); rows[:, 0] += Y0; rows[:, 1] += k; rows[:, 3] += k; m = wrap(rows, nn, .035, 9, sd, arc=(180 - ar, 180 + ar), layer=CLOTH, color=col, smooth=65); m = tatter(m, st, sd, 6, .15); fray(m, .5); chain_w(m, rig, cols, 'chest'); parts.append(mottle(m, .14, 7))
    # 肩頸：厚布領與垂鍊，不搶鐘的輪廓
    co = wrap(lerp_rows([(1.60, .20, .17, .17, .01), (1.62, .26, .22, .22, .01, .6), (1.55, .35, .27, .28, .01, 1), (1.46, .40, .30, .31, .01, 1.4), (1.34, .41, .31, .335, .01, 1.8)], 8), 40, .045, 9, 41, layer=CLOTH, color=(.25, .075, .065), smooth=65); co.V[:, 1] += Y0; co = tatter(co, .62, 41, 7); fray(co, .4); skin_from(co, hi, 6, ['chest', 'clavL', 'clavR', 'neck']); parts.append(stain(mottle(co, .16, 7), .5, 3, (.10, .07, .06)))
    for sx in (-1, 1):   # 胸前兩道鐵鍊
        pts = [np.array([sx * (.30 - .28 * t), 1.47 + Y0 - .30 * math.sin(t * math.pi * .5) , .27 + .07 * math.sin(t * math.pi * .55)]) for t in np.linspace(0, 1, 9)]
        for i in range(8): parts.append(tube([pts[i], (pts[i] + pts[i + 1]) / 2, pts[i + 1]], [.010, .021, .010], 4, flat=.4 if i % 2 else 1.6, layer=METAL, color=(.34, .31, .28)).rigid('chest'))
    # 前垂布
    chain(rig, 'tabF', 'hips', [(0, .92 + Y0, .30), (0, .62 + Y0, .34), (0, .38 + Y0, .36)]); P_ = [[(x * (.13 + .03 * t), .98 + Y0 - .72 * t, .275 + .08 * t - .05 * x * x + .012 * math.sin(x * 6) * t) for x in np.linspace(-1, 1, 11)] for t in np.linspace(0, 1, 13)]; tb = grid(P_, layer=CLOTH, color=(.30, .085, .07)); tb.t = np.repeat(np.linspace(0, 1, 13), 11); tb.a = np.tile(np.linspace(-1, 1, 11), 13); tb = tatter(tb, .74, 6, 5); Mesh_flip_out(tb, np.array([0, .6, 0])); fray(tb); chain_w(tb, rig, [('tabF', 0)], 'hips'); parts.append(tb)
    # 鐘槌：木柄纏鐵、兩端鐘形槌頭
    rig.add('wpn', 'handR', P['palmR']); parts.append(weapon(bell_hammer(), rig))
    m = join(parts); g = m.G > .6; m.C[g] = (.62, 1, .85); m = dirt(mottle(m, .07, 6), 0, .5, k=.5); finish(m, rig, 'bellking', 1, 24, .4, .8, .35)

# ================= 浸書墓：抄經王、墨童、裝訂僧 =================
WETP = (.56, .53, .41); INK = (.035, .045, .048); CIN = (.56, .085, .05); TEAL = (.35, 1., .82)
RING = lambda: [('robeB', -math.pi), ('papR', -math.pi / 2), ('robeF', 0), ('papL', math.pi / 2), ('robeB', math.pi)]
def wrapa(a): return (np.asarray(a) + math.pi) % (2 * math.pi) - math.pi
def inkhem(m, k=.85, start=.55):
    """紙與布的下襬吸了墨：越往下越黑，邊界不齊。"""
    t = sm(start, 1.0, m.t + .16 * noise(m.V, 6, 5))[:, None] * k; m.C = m.C * (1 - t) + np.asarray(INK) * t; return m
def slip(at, w, L, yaw, seed=0, n=9, col=WETP, curl=.10, out=.05, taper=1.):
    """一條垂掛的經卷：at 為上緣中心，yaw 為朝外的方向，尾端捲起、邊緣破。"""
    r = np.random.default_rng(seed); o = np.array([math.sin(yaw), 0, math.cos(yaw)]); s = np.array([math.cos(yaw), 0, -math.sin(yaw)]); P = []; ph = r.uniform(0, 6); at = np.asarray(at, float)
    for t in np.linspace(0, 1, n):
        q = at + [0, -L * t, 0] + o * (out * t + .025 * math.sin(t * 7 + ph) * t + curl * max(0, t - .82) * 3) + s * .03 * math.sin(t * 5 + ph) * t; ww = w * .5 * (1 + (taper - 1) * t)
        P.append([q + s * ww * x + o * (.012 * math.sin(x * 3 + t * 9 + ph) - .02 * x * x) + [0, (.05 * r.uniform(-1, .3) if t == 1 else 0), 0] for x in (-1, -.35, .35, 1)])
    m = grid(np.array(P), layer=PAPER, color=tuple(np.array(col) * r.uniform(.78, 1.12)), smooth=65); m.t = np.repeat(np.linspace(0, 1, n), 4); m.a = np.full(len(m.V), float(wrapa(yaw))); Mesh_flip_out(m, at - o); m.UV[:, :, 0] += r.uniform(0, 5); m.UV[:, :, 1] += r.uniform(0, 5); return m
def roll(p0, p1, r=.05, col=WETP, seed=0):
    """捲起來的經卷：紙筒、兩端木軸、中間綁繩。"""
    p0, p1 = np.asarray(p0, float), np.asarray(p1, float); d = p1 - p0; a = lambda t: p0 + d * t; rd = np.random.default_rng(seed); c = tuple(np.array(col) * rd.uniform(.75, 1.1))
    o = [tube([a(.10), a(.11), a(.5), a(.89), a(.90)], [r * .9, r, r * 1.04, r, r * .9], 9, layer=PAPER, color=c), tube([a(0), a(.03), a(.05), a(.11)], [r * .45, r * .62, r * .4, r * .4], 7, layer=WOOD, color=(.26, .15, .10)), tube([a(.89), a(.95), a(.97), a(1)], [r * .4, r * .4, r * .62, r * .45], 7, layer=WOOD, color=(.26, .15, .10)), tube([a(.44), a(.47), a(.53), a(.56)], [r * 1.05, r * 1.16, r * 1.16, r * 1.05], 9, False, layer=CLOTH, color=CIN)]
    return join(o)
def pen(L=1.5, s=1.):
    """長筆：漆黑竹桿、銅箍、吸飽墨的筆頭。Y 往筆尖。"""
    h = L / 2; o = [tube([(0, y, 0) for y in np.linspace(-h, h * .62, 9)], [.014 * s, .018 * s, .016 * s, .019 * s, .017 * s, .020 * s, .018 * s, .022 * s, .026 * s], 7, layer=WOOD, color=(.17, .10, .08))]
    for y in (-h * .96, -h * .3, h * .3, h * .6): o.append(tube([(0, y - .02, 0), (0, y, 0), (0, y + .02, 0)], [.024 * s, .030 * s, .024 * s], 7, layer=METAL, color=(.50, .40, .22)))
    br = tube([(0, h * t, 0) for t in (.60, .66, .74, .84, .93, 1.0)], [.026 * s, .046 * s, .056 * s, .044 * s, .020 * s, .001], 8, False, layer=CLOTH, color=(.06, .07, .07)); tip = br.V[:, 1] > h * .86; br.C[tip] = TEAL; br.G[tip] = .85; o.append(br); return join(o)

def scribe():
    b, rig = body(.42, .02, tris=0, height=1.98, curl=52, extra={'neck/neck-scale-vert-incr': .9}); P = rig.pos
    for s in 'LR':
        stretch(b, rig, 'uarm' + s, 1.22, .86); stretch(b, rig, 'farm' + s, 1.36, .84); stretch(b, rig, 'shin' + s, 1.10, .9); h = b.W['hand' + s][:, None]; b.V += h * (b.V - P['hand' + s]) * .32
    lift = -b.V[:, 1].min(); b.V[:, 1] += lift; [P.__setitem__(n, P[n] + [0, lift, 0]) for n in list(P)]
    b.L[:] = SKIN; b.color((.33, .36, .31)); mottle(b, .22, 10, 3, (.16, .20, .18)); anatomy(b)
    for s in 'LR':   # 手臂越往指尖越黑
        d = P['hand' + s] - P['farm' + s]; t = ((b.V - P['farm' + s]) @ d) / (d @ d); k = (sm(.25, 1.05, t + .1 * noise(b.V, 12, 4)) * (b.W['farm' + s] + b.W['hand' + s]))[:, None]; b.C = b.C * (1 - k) + np.array(INK) * k
    hi = b; Y = lambda y: y * (P['neck'][1] / 1.60)
    chain(rig, 'robeF', 'hips', [(0, 1.02, .15), (0, .66, .19), (0, .32, .23)]); chain(rig, 'robeB', 'hips', [(0, 1.02, -.15), (0, .66, -.24), (0, .30, -.36)])
    chain(rig, 'papL', 'hips', [(.20, 1.02, 0), (.27, .66, -.02), (.33, .32, -.04)]); chain(rig, 'papR', 'hips', [(-.20, 1.02, 0), (-.27, .66, -.02), (-.33, .32, -.04)])
    parts = []; arms = [(s, '') for s in 'LR'] + [(s, '2') for s in 'LR']; off = {'L': np.array([-.055, -.20, -.02]), 'R': np.array([.055, -.20, -.02])}
    for s in 'LR':
        rig.add('uarm2' + s, 'chest', P['uarm' + s] + off[s]); rig.add('farm2' + s, 'uarm2' + s, P['farm' + s] + off[s]); rig.add('hand2' + s, 'farm2' + s, P['hand' + s] + off[s])
    def arm_mesh(s, q):
        w = hi.W['uarm' + s] + hi.W['farm' + s] + hi.W['hand' + s]; a = drop(hi.copy(), w[hi.F].min(1) > .5); o = decimate(a, 760)
        if q:
            o.V = o.V + off[s]; W = {}
            for n in ('uarm', 'farm', 'hand'): W[n + '2' + s] = o.W[n + s]
            rest = 1 - sum(W.values()); W['chest'] = np.clip(rest, 0, 1); o.W = W
        return o
    tor = drop(hi.copy(), (sum(hi.W[n] for n in ('chest', 'spine', 'neck', 'clavL', 'clavR', 'hips')))[hi.F].min(1) > .5); parts.append(decimate(tor, 900)); ft = drop(hi.copy(), sum(hi.W[n + s] for n in ('shin', 'foot', 'toe') for s in 'LR')[hi.F].min(1) > .5); parts.append(decimate(ft, 500))
    for s, q in arms:
        sx = 1 if s == 'L' else -1; o = off[s] if q else np.zeros(3); u, f, h, pm = (P[n + s] + o for n in ('uarm', 'farm', 'hand', 'palm')); un, fn, hn = 'uarm' + q + s, 'farm' + q + s, 'hand' + q + s; parts.append(arm_mesh(s, q))
        # 裹臂的紙條、袖管、從前臂垂下來的經文
        parts.append(bands(u * .55 + f * .45, f, .060, .054, 3, WETP, un, 11 + sx + len(q))); bb = bands(f * .9 + h * .1, f * .35 + h * .65, .056, .044, 4, WETP, fn, 21 + sx + len(q) * 3); bb.L[:] = PAPER; parts.append(bb)
        sl = plate(u - (f - u) * .12, f, (sx, .5, 0), [(0, .098), (.3, .096), (.7, .092), (1, .125)], 180, 14, 0, layer=CLOTH, color=(.17, .23, .22), rim=0); sl.V[:, 1] -= .07 * sm(.4, 1, ((sl.V - u) @ (f - u)) / ((f - u) @ (f - u))) * (sl.V[:, 1] < ((u + f) / 2)[1]); parts.append(sl.rigid(un))
        nm = 'slv' + ('A' if s == 'L' else 'B') + (q or '1'); m0 = f * .55 + h * .45; chain(rig, nm, fn, [m0 + [0, -.03, 0], m0 + [0, -.24, -.01], m0 + [0, -.45, -.02]])
        for i, t in enumerate((.12, .36, .60, .82)):
            a = f + (h - f) * t; st = slip(a + [0, -.03, .012 * (i % 2)], .10, (.62, .74, .56, .40)[i], (0 if i % 2 else .5) * sx, 60 + i + 5 * len(q) + sx, 8); inkhem(st, .8, .5); st.a[:] = 0; parts.append(chain_w(st, rig, [(nm, 0)], fn))
        W2 = weapon(pen(1.62), rig, hn, s); W2.V = W2.V + o; parts.append(W2)
    # 濕透的長袍：窄肩、長身、拖在水裡
    rows = lerp_rows([(Y(1.62), .080, .095, .085, .012), (Y(1.54), .175, .12, .12, .01, .2), (Y(1.40), .20, .150, .135, .01, .5), (Y(1.18), .165, .150, .12, .015, .6), (Y(1.03), .165, .145, .125, .015, .7), (.80, .215, .19, .18, .0, 1.3), (.42, .29, .25, .30, -.02, 1.8), (.0, .38, .32, .46, -.05, 2.1)], 20)
    r = wrap(rows, 52, .085, 10, 21, layer=CLOTH, color=(.18, .245, .235), smooth=65); r = tatter(r, .80, 21, 7, .03); fray(r, .5); inkhem(r, .7, .6); leg = r.copy(); r.a = wrapa(r.a); up = r.V[:, 1]; chain_w(r, rig, RING(), 'hips'); k = sm(1.02, 1.18, up); bw = skin_from(leg, hi, 5, ['chest', 'spine', 'clavL', 'clavR', 'hips']).W; r.W = {n: r.W.get(n, 0) * (1 - k) + bw.get(n, 0) * k for n in set(r.W) | set(bw)}; parts.append(mottle(r, .14, 9))
    rad = lambda y: (np.interp(y, [.0, .42, .80, 1.03, 1.18], [.40, .31, .235, .185, .185]), np.interp(y, [0, .42, .8, 1.03, 1.18], [.36, .28, .21, .165, .165]))
    rn = np.random.default_rng(4)
    for lv, (y0, n, L0, L1, w) in enumerate(((1.10, 15, .62, 1.02, .15), (1.16, 13, .30, .62, .13))):   # 腰間兩層經卷
        for i in range(n):
            a = -math.pi + (i + .5 * lv) / n * 2 * math.pi + rn.uniform(-.08, .08); rx, rz = rad(y0); at = np.array([math.sin(a) * (rx + .012 + lv * .02), y0 + rn.uniform(-.02, .02), math.cos(a) * (rz + .012 + lv * .02)]); L = rn.uniform(L0, L1); st = slip(at, w * rn.uniform(.8, 1.15), L, a, 100 + lv * 40 + i, 11, out=.10 + .16 * L); inkhem(st, .9, .45); parts.append(chain_w(st, rig, RING(), 'hips'))
    parts.append(belt(1.13, .185, .165, .14, .012, .07, (.10, .08, .07), 30)); parts.append(belt(1.13, .194, .173, .147, .012, .022, CIN, 30))
    # 肩上披著攤開的長卷：從左肩垂到右腰，再拖到身後
    for sx, yy in ((1, 0), (-1, .05)):
        for i in range(4):
            a = sx * (.45 + i * .62); at = np.array([math.sin(a) * .20, Y(1.50) - yy - .02 * i, math.cos(a) * .15 + .01]); st = slip(at, .17, (.42, .60, .80, .95)[i], a, 300 + i + sx * 7, 11, out=.16); inkhem(st, .7, .6); parts.append(skin_from(st, hi, 5, ['chest', 'spine', 'clavL', 'clavR']))
    co = wrap(lerp_rows([(Y(1.66), .085, .10, .10, .01), (Y(1.64), .125, .13, .15, .0, .6), (Y(1.57), .185, .15, .18, .0, 1), (Y(1.46), .225, .165, .20, .0, 1.5)], 8), 34, .06, 8, 41, layer=PAPER, color=tuple(np.array(WETP) * .82), smooth=65); co = tatter(co, .60, 41, 7); fray(co, .45); skin_from(co, hi, 6, ['chest', 'clavL', 'clavR', 'neck']); parts.append(stain(co, .5, 3, (.12, .15, .13)))
    # 背後展開如扇的七支經卷
    c0 = np.array([0, Y(1.38), -.20]); sc = []
    for i in range(7): a = math.radians(-78 + 26 * i); L = (.80, .92, 1.0, 1.06, 1.0, .92, .80)[i]; d = np.array([math.sin(a), math.cos(a), -.22 - .05 * (i % 2)]); sc.append(roll(c0 + d * .20, c0 + d * (.20 + L), .058, seed=i))
    for i in range(6): a = math.radians(-65 + 26 * i); d = np.array([math.sin(a), math.cos(a), -.20]); st = slip(c0 + d * .74, .11, .34 + .06 * (i % 3), math.pi, 400 + i, 7, out=-.02); sc.append(inkhem(st, .8, .5))
    sc.append(tube([c0 + [-.26, .06, -.02], c0 + [0, -.06, -.03], c0 + [.26, .06, -.02]], .026, 6, layer=WOOD, color=(.20, .12, .09))); arc_ = [c0 + np.array([math.sin(a) * .62, math.cos(a) * .62, -.17]) for a in np.radians(np.linspace(-84, 84, 13))]; sc.append(tube(arc_, .017, 6, layer=METAL, color=(.46, .37, .20))); parts.append(join(sc).weights({'chest': 1}))
    # 頭：烏紗高冠、蓋臉的經紙，紙後兩點磷光
    top = hi.V[:, 1].max(); H = P['head']; fz = hi.V[hi.W['head'] > .5][:, 2].max(); parts.append(skull(hi, rig, 420, (.38, .39, .33), eye=1.))
    cap_ = wrap([(top - .085, .098, .118, .118, .02), (top - .03, .106, .122, .124, .02), (top + .08, .102, .105, .115, .005), (top + .20, .088, .080, .10, -.02), (top + .235, .06, .05, .07, -.03)], 18, layer=CLOTH, color=(.075, .085, .085), smooth=40); parts.append(cap_.rigid('head')); parts.append(wrap([(top - .09, .102, .122, .122, .02), (top - .085, .113, .132, .130, .02), (top - .04, .113, .132, .130, .02), (top - .035, .104, .122, .124, .02)], 18, layer=METAL, color=GOLD).rigid('head'))
    for sx in (-1, 1): parts.append(solid(grid([[(sx * (.09 + .36 * t), top - .02 - .10 * t * t + e * (.030 + .022 * math.sin(t * 3.1)), -.03 - .10 * t) for e in (-1, 0, 1)] for t in np.linspace(0, 1, 7)], layer=CLOTH, color=(.09, .10, .10)), .010).rigid('head'))
    rig.add('veil_0', 'head', (0, top - .07, fz + .012)); rig.add('veil_1', 'veil_0', (0, top - .25, fz + .03)); rig.add('veil_2', 'veil_1', (0, top - .42, fz + .035)); ve = slip([0, top - .06, fz + .012], .185, .52, 0, 7, 10, col=tuple(np.array(WETP) * 1.12), out=.03); inkhem(ve, .85, .62); parts.append(chain_w(ve, rig, [('veil', 0)], 'head'))
    V0 = [[(-.05, .03), (.05, .035)], [(0, .06), (0, -.07)], [(-.055, -.015), (.055, -.01)], [(-.05, -.07), (-.01, -.04)], [(.01, -.04), (.055, -.075)], [(-.045, .07), (-.02, .04)], [(.05, .08), (.025, .045)]]; mk = []   # 紙上一枚硃砂大字
    for (x0, y0), (x1, y1) in V0: d = norm(np.array([x1 - x0, y1 - y0])); q = np.array([-d[1], d[0]]) * .010; mk.append(Mesh([(x0 - q[0], y0 - q[1], 0), (x1 - q[0] * .5, y1 - q[1] * .5, 0), (x1 + q[0] * .5, y1 + q[1] * .5, 0), (x0 + q[0], y0 + q[1], 0)], [[0, 1, 2], [0, 2, 3]], layer=SMOOTH, color=(.95, .10, .05)).glow(.42))
    mk = join(mk); mk.move((0, top - .20, fz + .040)); mk.a = np.zeros(len(mk.V)); parts.append(chain_w(mk, rig, [('veil', 0)], 'head'))
    for sx in (-1, 1): parts.append(ball((.013, .007, .006), 6, 4, layer=SMOOTH, color=TEAL).move((sx * .036, top - .115, fz + .034)).rigid('head').glow(1))
    m = join(parts); g = m.G > .8; m.C[g] = TEAL; finish(dirt(m, 0, .5, (.03, .05, .05), .6), rig, 'scribe', 1, 22, .35, .75, .25)

def inkling():
    b, rig = husk(.22, .0, 0, (.050, .062, .066), height=1.36, curl=18, ribs=.006); P = rig.pos; hi = b
    for s in 'LR': stretch(b, rig, 'farm' + s, 1.22, .85); h = b.W['hand' + s][:, None]; b.V += h * (b.V - P['hand' + s]) * .35
    b.L[:] = LEATHER; b.color((.085, .115, .120)); mottle(b, .5, 9, 6, (.15, .22, .21)); V = b.V; run = np.sin(V[:, 0] * 70 + V[:, 2] * 50) * .5 + .5; V[:, 1] -= .012 * run * (b.W['chest'] + b.W['spine']); hd = b.W['head'][:, None]; b.V += hd * (b.V - P['head']) * .10; parts = [decimate(b, 1250)]; rn = np.random.default_rng(3)
    top = b.V[:, 1].max(); fz = b.V[b.W['head'] > .5][:, 2].max()
    def drip(p, L, r, bone): p = np.asarray(p, float); return tube([p + [0, .02, 0], p, p + [0, -L * .5, 0], p + [0, -L * .82, 0], p + [0, -L, 0]], [r * .6, r, r * .38, r * .62, .001], 5, False, layer=SMOOTH, color=(.045, .07, .075)).rigid(bone)
    for s in 'LR':
        u, f, h, pm = (P[n + s] for n in ('uarm', 'farm', 'hand', 'palm'))
        for i, t in enumerate((.15, .4, .7, .95)): parts.append(drip(f + (h - f) * t + [0, -.02, 0], rn.uniform(.10, .24), .020, 'farm' + s))
        for t in (.35, .8): parts.append(drip(u + (f - u) * t + [0, -.03, 0], rn.uniform(.08, .16), .020, 'uarm' + s))
        parts.append(claws(rig, hi, s, .12, col=(.06, .09, .09), r=.011))
    # 墨往下流成一件衣襬
    rows = lerp_rows([(P['chest'][1] + .02, .115, .095, .085, .01, .3), (P['hips'][1], .125, .105, .10, .01, .8), (P['hips'][1] - .25, .165, .14, .15, .01, 1.5), (.10, .22, .18, .21, .0, 2.)], 9); r = wrap(rows, 26, .11, 8, 13, layer=SMOOTH, color=(.045, .062, .066), smooth=65); r = tatter(r, .45, 13, 6.5, .06); chain(rig, 'ragF', 'hips', [(0, .62, .10), (0, .34, .14)]); chain(rig, 'ragB', 'hips', [(0, .62, -.10), (0, .34, -.15)]); r.a = np.abs(wrapa(r.a)); chain_w(r, rig, [('ragF', .3), ('ragB', 2.8)], 'hips'); k = sm(P['hips'][1], P['chest'][1], r.V[:, 1]); r.W = {n: w * (1 - k) for n, w in r.W.items()}; r.W['spine'] = k; parts.append(r)
    # 貼在臉上的一頁：看得出是人頭，也看得出正面
    pg = slip([0, top - .02, fz + .004], .135, .235, 0, 5, 7, col=(.66, .62, .48), out=.02, curl=.05); inkhem(pg, .9, .5); parts.append(pg.rigid('head'))
    for sx in (-1, 1): parts.append(ball((.017, .012, .008), 6, 4, layer=SMOOTH, color=TEAL).move((sx * .031, top - .100, fz + .020)).rigid('head').glow(1)); parts.append(tube([(sx * .031, top - .105, fz + .020), (sx * .034, top - .16, fz + .024), (sx * .033, top - .225, fz + .026)], [.008, .006, .002], 4, False, layer=SMOOTH, color=INK).rigid('head'))
    for i, a in enumerate(np.linspace(-1.3, 1.3, 6)): parts.append(tube([(math.sin(a) * .07, top - .02, -.03), (math.sin(a) * .11, top - .06, -.10), (math.sin(a) * .12, top - .20 - .05 * (i % 2), -.12)], [.022, .018, .003], 4, False, layer=SMOOTH, color=(.05, .07, .075)).rigid('head'))
    for i in range(3): st = slip([(-.05, .04, .0)[i], (1.02, .92, .80)[i] * P['chest'][1] / .87 * .93, (-.10, .115, -.11)[i]], .10, .26, (math.pi, .2, math.pi)[i], 80 + i, 6, out=.02); inkhem(st, .8, .3); parts.append(skin_from(st, hi, 4, ['chest', 'spine', 'hips']))
    # 剪影：斜背一支比自己還高的大筆，筆尖朝上發青光
    br = pen(1.5, 2.1).rot('z', 34); br.move((-.10, P['chest'][1] + .16, -.20)); parts.append(br.rigid('chest'))
    m = join(parts); m.C[m.G > .6] = TEAL; finish(m, rig, 'inkling', 1, 20, .22, .55)

def binder():
    b, rig = husk(.35, .12, 0, (.36, .35, .29), height=1.86, curl=50, ribs=0); P = rig.pos; hi = b; hd = skull(b, rig, 380, (.50, .47, .38), eye=1.); parts = [hd]; RB = (.145, .175, .20); hands = drop(b.copy(), (b.W['handL'] + b.W['handR'])[b.F].max(1) > .4); parts.append(decimate(hands, 300))
    chain(rig, 'robeF', 'hips', [(0, .90, .16), (0, .50, .22)]); chain(rig, 'robeB', 'hips', [(0, .90, -.13), (0, .50, -.20)])
    r = wrap(lerp_rows([(1.60, .075, .085, .075, .01), (1.53, .19, .12, .12, .01, .2), (1.40, .235, .165, .15, .015, .4), (1.2, .205, .175, .14, .02, .5), (1.03, .20, .17, .14, .02, .6), (.8, .25, .21, .19, .02, 1.1), (.4, .30, .26, .26, .01, 1.4), (-.04, .34, .31, .33, 0, 1.6)], 15), 42, .06, 8, 31, layer=CLOTH, color=RB, smooth=65); r = tatter(r, .84, 31, 7, .03); inkhem(r, .7, .7); leg = r.copy(); r.a = np.abs(wrapa(r.a)); chain_w(r, rig, [('robeF', .4), ('robeB', 2.7)], 'hips'); k = sm(.98, 1.12, r.V[:, 1]); bw = skin_from(leg, hi, 5, ['chest', 'spine', 'clavL', 'clavR', 'hips']).W; r.W = {n: r.W.get(n, 0) * (1 - k) + bw.get(n, 0) * k for n in set(r.W) | set(bw)}; parts.append(r)
    # 皮圍裙，上面縫滿書脊的線
    ap = wrap(lerp_rows([(1.42, .13, .20, .1, .015), (1.2, .19, .20, .1, .02), (1.0, .21, .20, .1, .02), (.75, .25, .245, .1, .02), (.45, .27, .29, .1, .015)], 10), 13, arc=(-52, 52), layer=LEATHER, color=(.30, .19, .12), smooth=55); ap.a = ap.a * 0; edge(ap, ap.t, 1.3); low = ap.copy(); chain_w(ap, rig, [('robeF', 0)], 'hips'); k = sm(.98, 1.12, ap.V[:, 1]); ap.W = {n: w * (1 - k) for n, w in ap.W.items()}; ap.W['chest'] = k * .6; ap.W['spine'] = k * .4; parts.append(ap); parts.append(belt(1.04, .222, .205, .160, .02, .06, (.20, .12, .08), 22))
    for i, y in enumerate((1.32, 1.22, 1.12)): parts.append(tube([(x, y + .012 * (-1) ** j, float(np.interp(y, [1.0, 1.2, 1.42], [.228, .228, .222])) - .55 * x * x) for j, x in enumerate(np.linspace(-.11, .11, 7))], .0075, 4, False, layer=CLOTH, color=(.75, .10, .06)).weights({'chest': .6, 'spine': .4}))
    # 大斗笠：俯視時一眼認得，跟咒祭的高帽分開
    hat = lathe([(.012, .30), (.07, .255), (.17, .185), (.30, .105), (.405, .045), (.415, .030), (.40, .034), (.28, .085), (.10, .16)], 24, layer=WOOD, color=(.44, .35, .22), smooth=30); q = np.arctan2(hat.V[:, 0], hat.V[:, 2]); hat.C *= (.80 + .30 * (np.sin(q * 24) > 0))[:, None]; hat.V[:, 1] += .010 * np.sin(q * 3 + 1); hat.move(P['head'] + [0, .055, .02]); parts.append(hat.rigid('head'))
    for i in range(7): a = -1.9 + i * .62 + math.pi; st = slip(P['head'] + [math.sin(a) * .37, .10, .02 + math.cos(a) * .37], .085, .26 + .05 * (i % 3), a, 500 + i, 6, out=.0); inkhem(st, .7, .5); parts.append(st.rigid('head'))
    for sx in (-1, 1): parts.append(ball((.016, .009, .008), 6, 4, layer=SMOOTH, color=(1, .3, .2)).move((sx * .036, P['head'][1] + .075, hi.V[hi.W['head'] > .5][:, 2].max() - .012)).rigid('head').glow(1))
    for s, sx in (('L', 1), ('R', -1)):
        u, f, h = P['uarm' + s], P['farm' + s], P['hand' + s]; sl = plate(u - (f - u) * .1, f, (sx, .4, 0), [(0, .09), (.5, .088), (1, .09)], 180, 10, 0, layer=CLOTH, color=RB, rim=0).rigid('uarm' + s); s2 = plate(f - (h - f) * .1, f + (h - f) * .82, (sx, .4, 0), [(0, .082), (.35, .098), (.7, .115), (1, .135)], 180, 11, 0, layer=CLOTH, color=tuple(np.array(RB) * 1.15), rim=0); s2.V[:, 1] -= .07 * sm(0, 1, np.linalg.norm(s2.V - f, axis=1) / .3) * (s2.V[:, 1] < (f + (h - f) * .6)[1]); parts += [sl, s2.rigid('farm' + s), bands(f * .4 + h * .6, h, .045, .038, 2, (.60, .10, .07), 'farm' + s, 9 + sx)]
    # 背上的書夾板：兩塊木板夾著一疊書
    bk = [box(.46, .56, .035, .15, layer=WOOD, color=(.30, .20, .13)).move((0, 1.30, -.20)), box(.46, .56, .035, .15, layer=WOOD, color=(.30, .20, .13)).move((0, 1.30, -.44))]
    for i in range(5): bk.append(box(.36 + .04 * (i % 2), .085, .19, .12, layer=PAPER if i % 2 else LEATHER, color=WETP if i % 2 else (.30, .13, .10)).move((.02 * (-1) ** i, 1.10 + i * .092, -.32)))
    for x in (-.17, .17): bk.append(tube([(x, 1.03, -.32), (x, 1.03, -.47), (x, 1.58, -.47), (x, 1.58, -.18), (x, 1.03, -.18)], .012, 5, layer=METAL, color=GOLD))
    parts.append(join(bk).weights({'chest': .8, 'spine': .2}))
    # 右手長針（帶線）、左手線軸
    rig.add('wpn', 'handR', P['palmR']); nd = [tube([(0, y, 0) for y in (-.62, -.60, -.3, .3, .8, 1.12)], [.006, .020, .022, .018, .012, .001], 7, layer=METAL, color=(.78, .80, .82)), tube([(.03 * math.cos(a), -.68 + .075 * math.sin(a), 0) for a in np.linspace(-1.5, 4.7, 11)], .009, 5, False, layer=METAL, color=(.78, .80, .82))]
    nd.append(tube([(.035 * math.sin(t * 16), -.66 + .34 * t, .035 * math.cos(t * 16)) for t in np.linspace(0, 1, 26)], .007, 4, False, layer=SMOOTH, color=(1, .16, .08)).glow(.35)); parts.append(weapon(join(nd), rig))
    sp = [tube([(0, -.16, 0), (0, .16, 0)], .022, 7, layer=WOOD, color=(.24, .15, .10)), tube([(0, -.10, 0), (0, -.09, 0), (0, 0, 0), (0, .09, 0), (0, .10, 0)], [.06, .085, .095, .085, .06], 12, layer=CLOTH, color=(.72, .09, .05))] + [tube([(0, y - .014, 0), (0, y + .014, 0)], .125, 12, layer=WOOD, color=(.42, .28, .17)) for y in (-.12, .12)]; sp[1].glow(.10); parts.append(weapon(join(sp), rig, 'handL', 'L'))
    m = mottle(join(parts), .08, 8); g = m.G > .8; m.C[g] = (1, .35, .22); finish(m, rig, 'binder', 1, 22, .3)

# ================= 無面墓：無名王、無面像、拾名鬼 =================
VIO = (.80, .66, 1.); COLD = (.62, .86, 1.); VOID = (.150, .125, .180); ASH = (.44, .41, .47)
def glyph(w, h, seed, col, g, z=0., back=False):
    """一枚看得出是字、但不是任何現有字的筆畫：左偏旁加右半，或上下兩截。"""
    r = np.random.default_rng(seed); x, y = w * .36, h * .29; o = []; K = seed % 5
    L = [[[(-.62, 1.), (-.62, -1.)], [(-1, .45), (-.25, .55)], [(-1, -.15), (-.3, .05)]], [[(-.45, 1.), (-1, .35)], [(-.65, .6), (-.65, -1.)]], [[(-1, .8), (-.3, .8)], [(-.65, .8), (-.65, -.8)], [(-1, -.8), (-.3, -.65)]]][seed % 3]
    Q = [[[(0, .85), (1, .9)], [(.5, .9), (.5, -1.)], [(.05, .2), (.95, .25)], [(0, -.95), (1, -.95)]], [[(.05, .9), (.05, -.9)], [(.05, .9), (.95, .9)], [(.95, .9), (.95, -1.)], [(.3, .3), (.7, .3)], [(.3, -.2), (.7, -.2)]], [[(.5, 1.), (0, .3)], [(.45, .7), (1, .2)], [(.1, .0), (.9, .0)], [(.5, .0), (.5, -1.)], [(.2, -.45), (.05, -.8)]], [[(0, .7), (1, .75)], [(.7, 1.), (.0, -1.)], [(.35, -.1), (1, -1.)]], [[(.1, 1.), (.9, .9)], [(.1, .4), (.9, .45)], [(.1, .4), (.1, -.2)], [(.9, .45), (.9, -.2)], [(.1, -.2), (.9, -.2)], [(.35, -.2), (.0, -1.)], [(.65, -.2), (1, -.95)]]][K]
    for a, b in L + Q:
        a, b = (np.array(v) * [x, y] + r.uniform(-.03, .03, 2) * w for v in (a, b)); d = norm(b - a); q = np.array([-d[1], d[0]]) * w * .046; m = Mesh([(*(a - q), z), (*(b - q * .55), z), (*(b + q * .55), z), (*(a + q), z)], [[0, 1, 2], [0, 2, 3]], layer=SMOOTH, color=col).glow(g)
        if back: m.V[:, 2] *= -1; m.F = m.F[:, ::-1]
        o.append(m)
    return join(o)
def nameplate(kind, w, h, seed, lit=.9, both=False):
    """別人的名牌：origin＝上緣中心，往 -Y 垂，正面朝 +Z。kind 決定是從誰身上撕來的。"""
    r = np.random.default_rng(seed); K = dict(bone=(BONE, (.58, .54, .46), .012, COLD), bell=(METAL, (.44, .34, .19), .016, (.45, 1., .80)), paper=(PAPER, (.55, .51, .42), .005, (1., .22, .12)), wood=(WOOD, (.33, .22, .15), .015, (1., .80, .45)), iron=(METAL, (.25, .24, .28), .013, VIO)); lay, c, th, ink = K[kind]; c = tuple(np.array(c) * r.uniform(.8, 1.12)); o = []
    a = np.array([(-.5, -.10), (-.34, 0), (.34, 0), (.5, -.10), (.5, -.62), (.5 - r.uniform(0, .2), -.9 - r.uniform(0, .1)), (r.uniform(-.1, .2), -r.uniform(.84, 1.)), (-.5 + r.uniform(0, .15), -r.uniform(.85, 1.0)), (-.5, -.55)]) * [w, h]   # 下緣是撕斷的
    n = len(a); V = [(x, y, th / 2) for x, y in a] + [(x, y, -th / 2) for x, y in a] + [(0, -h * .45, th / 2), (0, -h * .45, -th / 2)]; F = [[i, (i + 1) % n, 2 * n] for i in range(n)] + [[(i + 1) % n + n, i + n, 2 * n + 1] for i in range(n)] + [f for i in range(n) for f in ([i, i + n, (i + 1) % n], [(i + 1) % n, i + n, (i + 1) % n + n])]
    p = fixout(Mesh(V, F, layer=lay, color=c, smooth=20)); p.C[:2 * n] *= .72; o.append(p)
    if kind in ('bell', 'iron'): o.append(tube([(-w * .52, -h * .11, 0), (w * .52, -h * .11, 0)], th * .75, 4, layer=METAL, color=tuple(np.array(c) * 1.25)))
    g = glyph(w, h, seed, ink, lit, th / 2 + .003); g.move((0, -h * .46, 0)); o.append(g)
    if both: g = glyph(w, h, seed, ink, lit, th / 2 + .003, True); g.move((0, -h * .46, 0)); o.append(g)
    return join(o)
def hang(m, at, out, tilt=0., roll_=0.):
    """把名牌掛到 at，正面朝 out，tilt 往外翹（度）。"""
    Z = norm(np.array([out[0], 0, out[2]], float)); X = np.cross((0, 1, 0), Z); m.rot('z', roll_).rot('x', -tilt); return m.basis(X, (0, 1, 0), Z, at)
def links(pts, r=.009, col=IRON):
    return join([tube([a, (a + b) / 2, b], [r * .55, r * 1.25, r * .55], 4, False, flat=.5 if i % 2 else 1.6, layer=METAL, color=col) for i, (a, b) in enumerate(zip(np.asarray(pts)[:-1], np.asarray(pts)[1:]))])

def nameless():
    """上一個奪名者：跟主角同一件斗篷、同一副比例，只是黑了、破了、瘦長了，兜帽裡什麼都沒有。"""
    b, rig = body(.62, .28, tris=0, curl=56); P = rig.pos
    for s in 'LR': stretch(b, rig, 'uarm' + s, 1.10, .95); stretch(b, rig, 'farm' + s, 1.14, .95)
    hi = b.copy(); parts = []; rn = np.random.default_rng(17); STL = (.235, .225, .27); STH = (.34, .33, .39)
    X = lambda k: k * .0
    chain(rig, 'capeA', 'chest', [(-.17, 1.40, -.13), (-.23, 1.02, -.22), (-.29, .64, -.31), (-.34, .28, -.39)]); chain(rig, 'capeB', 'chest', [(0, 1.40, -.17), (0, 1.02, -.28), (0, .64, -.38), (0, .28, -.48)]); chain(rig, 'capeC', 'chest', [(.17, 1.40, -.13), (.23, 1.02, -.22), (.29, .64, -.31), (.34, .28, -.39)])
    chain(rig, 'tabF', 'hips', [(0, .95, .17), (0, .68, .20), (0, .42, .23)]); chain(rig, 'tagL', 'hips', [(.235, .97, .05), (.26, .74, .06)]); chain(rig, 'tagR', 'hips', [(-.235, .97, .05), (-.26, .74, .06)])
    # 底層：黑鎖甲與皮革
    W_ = b.W; hw = W_['head'] + W_['neck'] * .5; arm = sum(W_[n + s] for n in ('uarm', 'farm') for s in 'LR'); tor = W_['chest'] + W_['spine'] + W_['clavL'] + W_['clavR']; vl = np.full(len(b.V), CLOTH); vl[(tor + arm) > .5] = MAIL; vl[sum(W_[n + s] for n in ('hand', 'foot', 'shin') for s in 'LR') > .5] = LEATHER
    b.C[:] = (.10, .085, .12); b.C[vl == MAIL] = (.20, .19, .23); b.C[vl == LEATHER] = (.13, .105, .13); b.L = vl[b.F[:, 0]]; inflate(b, np.where(vl == MAIL, .008, np.where(vl == CLOTH, .012, .006)) * (hw < .5))
    ft = sum(W_[n + s] for n in ('foot', 'toe') for s in 'LR'); b = drop(b, ~(hw[b.F].min(1) > .6) & (ft[b.F].min(1) < .6)); parts.append(mottle(decimate(b, 2300), .16, 12))
    # 破鎖甲裙、前擺兩層破布
    sk = wrap(lerp_rows([(1.02, .165, .155, .115, .01, 0), (.92, .205, .17, .145, .015, .4), (.76, .24, .195, .18, .02, 1), (.56, .27, .215, .215, .02, 1.4)], 9), 40, .04, 8, layer=MAIL, color=(.21, .20, .25)); sk = tatter(sk, .60, 3, 9, .08); s_ = sk.V[:, 0]; ty = np.clip((1.0 - sk.V[:, 1]) / .3, 0, 1) * .62; parts.append(sk.weights({'hips': 1 - ty, 'thighL': ty * sm(-.12, .12, s_), 'thighR': ty * (1 - sm(-.12, .12, s_))}))
    def flap(z0, z1, hw0, hw1, y0, y1, seed, col, st):
        Q = [[(x * (hw0 + (hw1 - hw0) * t), y0 + (y1 - y0) * t, z0 + (z1 - z0) * t - .24 * x * x * hw0 + .014 * math.sin(x * 7 + seed) * t) for x in np.linspace(-1, 1, 15)] for t in np.linspace(0, 1, 15)]; m = grid(Q, layer=CLOTH, color=col, smooth=60); m.t = np.repeat(np.linspace(0, 1, 15), 15); m.a = np.tile(np.linspace(-1, 1, 15), 15); m = tatter(m, st, seed, 6, .10); Mesh_flip_out(m, np.array([0, .7, 0])); fray(m, .5); m.a = m.a * 0; return chain_w(m, rig, [('tabF', 0)], 'hips')
    parts += [mottle(flap(.182, .245, .115, .15, 1.0, .20, 2, VOID, .55), .14, 12), flap(.170, .215, .16, .19, 1.0, .34, 5, (.115, .085, .13), .5)]
    parts += [belt(1.0, .168, .162, .12, .012, .065, (.13, .09, .11)), belt(.955, .188, .170, .132, .012, .035, (.17, .12, .13), tilt=-.25), box(.085, .075, .018, .25, layer=METAL, color=STH).move((0, 1.0, .186)).rigid('hips')]
    # 胸甲：自己的名被鑿掉，只剩一片亂痕
    cu = lerp_rows([(1.50, .085, .105, .10, .03), (1.44, .150, .130, .125, .035), (1.34, .172, .152, .140, .04), (1.22, .152, .152, .125, .04), (1.10, .142, .140, .112, .03), (1.03, .165, .150, .12, .02)], 15); cp = wrap(cu, 30, layer=METAL, color=STL, smooth=40); fr = np.cos(cp.a) > 0; cp.V[:, 2] += .020 * np.exp(-(cp.V[:, 0] / .03) ** 2) * fr * sm(0, .3, cp.t); g = np.abs(np.sin(cp.t * math.pi * 4)) ** 10; cp.C *= (1 - .4 * g)[:, None]; cp.C = np.clip(cp.C * (1 + .6 * np.exp(-(cp.V[:, 0] / .012) ** 2) * fr)[:, None], 0, 1); edge(cp, cp.t, 1.6); parts.append(cp.weights({'chest': 1 - .8 * (1 - sm(1.08, 1.24, cp.V[:, 1])), 'spine': .8 * (1 - sm(1.08, 1.24, cp.V[:, 1]))}))
    for i in range(9): q = np.array([rn.uniform(-.055, .055), rn.uniform(1.27, 1.40)]); a = rn.uniform(-.5, .5) + (1.57 if i % 3 == 0 else .4); d = np.array([math.cos(a), math.sin(a)]) * rn.uniform(.022, .045); n_ = np.array([-d[1], d[0]]) * .10; zz = lambda x: .204 - 1.3 * x * x; parts.append(Mesh([(q[0] + e[0], q[1] + e[1], zz(q[0] + e[0])) for e in (-d - n_, d, d + n_ * .2, -d + n_)], [[0, 1, 2], [0, 2, 3]], layer=SMOOTH, color=(.55, .53, .62)).rigid('chest'))
    for s, sx in (('L', 1), ('R', -1)):
        u, f, h, t, k, a = (P[n + s] for n in ('uarm', 'farm', 'hand', 'thigh', 'shin', 'foot')); out = np.array([sx * .75, .75, -.05]); d = f - u; pl = [(-.30, .10, .060, .118, 118), (.0, .30, .114, .104, 108), (.24, .50, .100, .088, 100), (.44, .70, .086, .072, 92)]
        if s == 'R': pl = pl[1:3]   # 右肩甲掉了大半，只剩裹布
        for q, (t0, t1, r0, r1, ar) in enumerate(pl):
            m = plate(u + d * t0, u + d * t1, out, [(0, r0), (.35, r0 * .4 + r1 * .6 + .008), (.8, r1 + .004), (1, r1 + .005)], ar, 13, .008, ridge=.014 if q == 0 else .005, color=STL); jag = sm(.5, 1.1, noise(m.V, 16, 30 + q)); m.V -= jag[:, None] * d * .10 * ((m.V - u) @ d / (d @ d) > t1 - .06)[:, None]; w = [.35, .6, .85, 1][q + (s == 'R')]; parts.append(m.weights({'uarm' + s: w, 'clav' + s: 1 - w}))
        if s == 'L':
            for z, L in ((-.12, .15), (.04, .11), (.20, .07)): q = u + d * z + norm(out) * .10; parts.append(tube([q, q + norm(out) * L * .6 + [0, .01, -.02], q + norm(out) * L + [0, .05, -.05]], [.020, .011, .001], 6, False, layer=METAL, color=STH).weights({'uarm' + s: .6, 'clav' + s: .4}))
        else: parts += [bands(u + d * .45, f, .058, .050, 3, (.19, .15, .22), 'uarm' + s, 4), bands(f, f + (h - f) * .35, .052, .048, 2, (.17, .13, .20), 'farm' + s, 6)]
        d = h - f; bo = norm(np.array([sx * .8, .5, -.35])); parts.append(plate(f + d * (.10 if s == 'L' else .36), f + d * .94, bo, [(0, .060), (.12, .058), (.5, .050), (.85, .041), (1, .050)], 160, 14, .006, ridge=.010, color=STL).rigid('farm' + s))
        for z in (.30, .74): parts.append(plate(f + d * z, f + d * (z + .07), bo, [(0, .057 - .012 * z), (.5, .062 - .012 * z), (1, .057 - .012 * z)], 180, 12, 0, layer=LEATHER, color=(.10, .075, .09)).rigid('farm' + s))
        el = f - (u + h) / 2; parts.append(tube([f + norm(el) * .01, f + norm(el) * .05, f + norm(el) * .12 + [0, .02, -.02]], [.048, .034, .002], 8, layer=METAL, color=STH).weights({'uarm' + s: .5, 'farm' + s: .5}))
        parts.append(plate(h - (P['palm' + s] - h) * .1, h + (P['palm' + s] - h) * 1.05, np.cross(P['palm' + s] - h, rig.grip[s]) * (1 if s == 'R' else -1), [(0, .034), (.3, .045), (.7, .046), (1, .038)], 78, 9, .005, color=STH).rigid('hand' + s)); parts.append(claws(rig, hi, s, .085, col=(.33, .31, .37), r=.008))
        d = k - t; parts.append(plate(t + d * .30, t + d * .92, (sx * .45, 0, 1), [(0, .098), (.5, .094), (1, .078)], 100, 11, .007, ridge=.008, color=STL).rigid('thigh' + s))
        d = a - k; parts.append(plate(k + d * .08, k + d * .88, (sx * .1, 0, 1), [(0, .070), (.1, .073), (.35, .069), (.75, .054), (1, .062)], 110, 13, .007, ridge=.016, color=STL).rigid('shin' + s)); parts.append(plate(k + d * -.10, k + d * .10, (sx * .1, 0, 1), [(0, .050), (.4, .080), (.7, .080), (1, .055)], 90, 9, .008, ridge=.030, color=STH).weights({'shin' + s: .55, 'thigh' + s: .45}))
        parts.append(boot(rig, s, .046, 1.10, METAL, (.20, .19, .23))); parts.append(plate(k, a + [0, -.01, 0], (0, 0, 1), [(0, .064), (.3, .062), (.7, .050), (1, .048)], 180, 14, 0, layer=LEATHER, color=(.12, .095, .12), rim=0).rigid('shin' + s))
        for z, r in ((.28, .070), (.70, .058)): parts.append(plate(k + d * z, k + d * (z + .06), (0, 0, -1), [(0, r), (.5, r + .004), (1, r)], 180, 12, 0, layer=LEATHER, color=(.16, .12, .14)).rigid('shin' + s))
    # 空面甲：一整片磨平的黑鋼，沒有縫、沒有眼睛；底下連頭都沒有
    H0 = P['head']; cy = H0[1] + .050; zf = hi.V[hi.W['head'] > .5][:, 2].max() + .010; R = []
    for i, v in enumerate(np.linspace(0, 1, 19)):
        yy = .112 - .240 * v; hx = .083 * math.sqrt(max(0, 1 - abs((yy - .012) / .137) ** 2.5)) * (1 - .46 * float(sm(.02, -.13, yy))); R.append([(hx * u_ + 1e-4 * u_, cy + yy, zf - .060 * abs(u_) ** 2.3 - .034 * ((yy - .0) / .10) ** 2 + .006 * math.exp(-(u_ / .22) ** 2)) for u_ in np.linspace(-1, 1, 23)])
    fm = grid(np.array(R), layer=SMOOTH, color=(.50, .47, .57), smooth=70); fm.L[:] = BONE; Mesh_flip_out(fm, np.array([0, cy, zf - .2])); y_ = fm.V[:, 1] - cy; fm.C *= (1 - .55 * sm(.045, .082, np.abs(fm.V[:, 0])) - .30 * sm(-.02, -.12, y_) - .30 * sm(.05, .11, y_))[:, None]; parts.append(solid(fm, .007).rigid('head'))
    # 兜帽：跟主角同一頂，尖端更長、邊緣撕爛
    H = H0 + [0, .045, 0]; rings = [(.176, .094, .134, .134, -.004), (.186, .112, .160, .152, .002), (.158, .122, .172, .166, .010), (.105, .126, .172, .184, .010), (.03, .134, .164, .196, .006), (-.04, .128, .146, .196, -.004), (-.11, .108, .118, .176, -.020), (-.170, .082, .088, .136, -.048), (-.230, .056, .062, .088, -.090), (-.290, .036, .040, .055, -.150), (-.335, .022, .026, .032, -.225), (-.365, .013, .014, .017, -.310), (-.380, .003, .003, .004, -.385)]; R = []; HC = []; hn = 36
    for i, (z, rx, ru_, rd, dy) in enumerate(rings):
        row = []
        for j, a in enumerate(np.linspace(0, 2 * math.pi, hn, endpoint=False)):
            c_, s2 = math.cos(a), math.sin(a); up = max(0, c_); seam = max(0, 1 - abs(((a + math.pi) % (2 * math.pi)) - math.pi) / .13); fd = math.sin(a * 6 + i * .55 + .8) * .55 + math.sin(a * 11 - i * .8) * .45; q = 1 + .034 * min(1, i / 3) * (1.2 - .5 * up) * fd; tear = .024 * (j % 3 == 1) * (i == 0) + .018 * math.sin(a * 9) * (i == 0)
            row.append((rx * s2 * (1 - .20 * max(0, -c_)) * (1 - .34 * up ** 2) * q, H[1] + dy + (ru_ if c_ > 0 else rd) * c_ * q + .040 * up ** 5 * (1.3 if i < 4 else .7) + .004 * seam, H[2] - .02 + z - tear + (.062 * up ** 4 - .012 * (1 - up) if i < 2 else 0))); HC.append((.82 + .36 * fd * min(1, i / 2)) * (1 - .30 * seam) * (1.35 if i < 1 else 1))
        R.append(row)
    ho = grid(np.array(R), True, layer=CLOTH, color=tuple(np.array(VOID) * 1.12), smooth=60); ho.C = np.clip(ho.C * np.array(HC)[:, None], 0, 1); Mesh_flip_out(ho, H); nr = len(ho.V); ho = solid(ho, .011); ho.C[nr:] = (.022, .016, .030)
    hoodw = lambda m: m.weights({'head': sm(1.50, 1.64, m.V[:, 1]), 'chest': 1 - sm(1.50, 1.64, m.V[:, 1])}); parts.append(mottle(hoodw(ho), .12, 14))
    sc = wrap([(1.625, .088, .098, .095, .045, .2), (1.645, .110, .128, .118, .045, .6), (1.615, .135, .156, .140, .042, 1), (1.575, .150, .166, .150, .038, 1), (1.535, .145, .155, .145, .035, .8), (1.505, .115, .120, .125, .03, .3)], 36, .055, 5, 15, twist=.7, layer=CLOTH, color=tuple(np.array(VOID) * .85), smooth=70); parts.append(mottle(skin_from(sc, hi, 6, ['chest', 'neck', 'clavL', 'clavR']), .16, 15))
    # 肩披、兩層撕爛的長斗篷、拖在後面的長布條
    ma = wrap(lerp_rows([(1.605, .085, .11, .085, .03), (1.57, .130, .128, .115, .025, .3), (1.53, .195, .145, .140, .022, .6), (1.47, .245, .165, .165, .02, 1), (1.37, .295, .195, .205, .02, 1.4), (1.16, .325, .215, .245, .01, 1.8)], 15), 66, .045, 8, 4, layer=CLOTH, color=VOID, smooth=65); ma = tatter(ma, .50, 8, 7, .04); fray(ma, .35); parts.append(mottle(skin_from(ma, hi, 6, ['chest', 'clavL', 'clavR', 'uarmL', 'uarmR', 'neck']), .14, 10, 3, (.23, .20, .26)))
    cols = [('capeC', math.pi - .85), ('capeB', math.pi), ('capeA', math.pi + .85)]
    def cloak(seed, y1, k, col, a, st, n, r, w=0.):
        rows = lerp_rows([(1.545, .15, .1, .110, .01), (1.47, .22, .1, .160, .01, .3), (1.30, .255, .1, .200, 0, .8), (1.0, .30, .1, .255, -.01, 1.3), (.60, .36, .1, .335, -.03, 1.8), (y1, .42 + w, .1, .43 + w, -.06, 2.3)], r); rows[:, 1] += k; rows[:, 3] += k; m = wrap(rows, n, .036, 9, seed, arc=(180 - a, 180 + a), layer=CLOTH, color=col, smooth=65); m.C *= (1 - .3 * (np.sin(m.a * 9 + seed) < -.3))[:, None]; m = tatter(m, st, seed, 6.5, .12, .8); fray(m, .35); ash = sm(.62, 1.05, m.t + .16 * noise(m.V, 5, seed))[:, None] * .5; m.C = m.C * (1 - ash) + np.array((.30, .27, .33)) * ash; chain_w(m, rig, cols, 'chest'); return mottle(m, .16, 11)
    parts += [cloak(11, .02, .014, VOID, 104, .58, 56, 22), cloak(12, -.02, -.016, (.105, .075, .125), 92, .66, 38, 16, .03)]
    for i, a in enumerate((-1.25, -.62, .1, .70, 1.32)):   # 長布條
        Q = []; ph = rn.uniform(0, 6); L = 16
        for t in np.linspace(0, 1, L): yy = 1.36 - 1.50 * t; rr = float(np.interp(yy, [-.2, .3, .8, 1.36], [.60, .47, .33, .225])); an = math.pi + a + .10 * math.sin(t * 5 + ph); c = np.array([math.sin(an) * rr * .95, yy, math.cos(an) * rr]); s3 = np.array([math.cos(an), 0, -math.sin(an)]); hw_ = .045 * (1 - t ** 3 * .92) * (1 + .3 * math.sin(t * 17 + ph)); Q.append([c - s3 * hw_, c + norm(c * [1, 0, 1]) * .008, c + s3 * hw_])
        m = grid(np.array(Q), layer=CLOTH, color=tuple(np.array(VOID) * (.75 + .5 * (i % 2)))); m.t = np.repeat(np.linspace(0, 1, L), 3); m.a = np.full(len(m.V), math.pi + a); Mesh_flip_out(m, np.array([0, .6, 0])); fray(m, .3); parts.append(chain_w(m, rig, cols, 'chest'))
    # 撕來的名：套在肩上的鐵圈，一圈都是別人的名牌
    A = np.linspace(0, 2 * math.pi, 41)[:-1]; ring = lambda a: np.array([math.sin(a) * .335, 1.475 - .075 * math.cos(a) - .018 * math.cos(2 * a), .02 + math.cos(a) * (.262 if math.cos(a) > 0 else .268)]); hoop = links([ring(a) for a in np.append(A, A[0])], .013, (.36, .33, .37)); parts.append(hoop.weights({'chest': 1.})); KD_ = ('bone', 'bell', 'paper', 'iron', 'wood', 'bone', 'paper', 'bell', 'iron', 'bone', 'wood', 'paper', 'bell', 'iron', 'bone', 'paper', 'wood')
    for i, kd in enumerate(KD_):
        a = (i + .5 + rn.uniform(-.12, .12)) / len(KD_) * 2 * math.pi; sd = abs(math.sin(a)) ** 3; w, h = rn.uniform(.072, .094), rn.uniform(.17, .25) * (1 - .22 * sd); lit = .95 if i % 2 == 0 else .35; c = ring(a); o_ = np.array([math.sin(a), 0, math.cos(a)]); pl = hang(nameplate(kd, w, h, 200 + i, lit), c + [0, -.030, 0] + o_ * .012, o_, 16 + 22 * sd + rn.uniform(-4, 6), rn.uniform(-10, 10)); cd = tube([c, c + [0, -.035, 0] + o_ * .012], .006, 4, False, layer=LEATHER, color=(.12, .08, .08)); sL = max(0, math.sin(a)) ** 3 * .4; sR = max(0, -math.sin(a)) ** 3 * .4; parts.append(join([pl, cd]).weights({'chest': 1 - sL - sR, 'clavL': sL, 'clavR': sR}))
    # 腰側兩串、背後一長串
    for s, sx in (('L', 1), ('R', -1)):
        for i, (kd, dx, y0) in enumerate((('bell', .0, .90), ('paper', .03, .78), ('bone', -.01, .64)) if sx > 0 else (('iron', .0, .92), ('wood', .02, .78))):
            c = np.array([sx * (.245 + dx), y0, .06 - .045 * i]); m = join([hang(nameplate(kd, .078, .17, 260 + i + sx, .8 if i % 2 == 0 else .3), c, (sx, 0, .35), 8, rn.uniform(-9, 9)), links(np.linspace([sx * .215, .99, .055], c, 5), .007)]); m.a = np.zeros(len(m.V)); parts.append(chain_w(m, rig, [('tag' + s, 0)], 'hips'))
    for i, kd in enumerate(('bell', 'bone', 'iron', 'paper', 'wood')):
        yy = 1.18 - i * .155; zz = -float(np.interp(yy, [.3, .6, 1.0, 1.3], [.50, .425, .335, .275])); c = np.array([.035 * (-1) ** i, yy, zz]); m = join([hang(nameplate(kd, .085, .15, 300 + i, .8 if i % 2 else .3), c, (.12 * (-1) ** i, 0, -1), 10, rn.uniform(-12, 12)), links(np.linspace(c + [0, .155, .03], c, 4), .007)]); m.a = np.full(len(m.V), math.pi); parts.append(chain_w(m, rig, cols, 'chest'))
    # 拉長：腿多、身體少；肩寬不變
    m = join(parts); f_ = lambda y: np.where(y < .98, y * 1.17, .98 * 1.17 + (y - .98) * 1.06); nb = m.V[:, 1] > -9
    m.V[:, 1] = f_(m.V[:, 1]); m.V[:, 0] *= .97
    for n in list(P): P[n] = P[n] * [.97, 1, 1]; P[n][1] = f_(P[n][1])
    # 長刀：比主角的劍長一半，單刃微彎；刀身上的名被一筆一筆刮掉
    rig.add('wpn', 'handR', P['palmR']); L = 1.62; ys = np.linspace(0, 1, 17); rows = []
    for t in ys:
        w = (.036 - .008 * t) * (1 if t < .90 else max(.02, (1 - t) / .10) ** .7); cx = -.105 * t ** 2; th = .0085 * (1 - .4 * t); rows.append([(cx - w, L * t, th * .6), (cx - w * .1, L * t, th), (cx + w * .45, L * t + .0, th * .55), (cx + w, L * t + w * .3, 0), (cx + w * .45, L * t, -th * .55), (cx - w * .1, L * t, -th), (cx - w, L * t, -th * .6)])
    bl = fixout(grid(np.array(rows), True, layer=SMOOTH, color=(.30, .28, .36), smooth=22)); bl.C = np.tile(np.array([(.20, .18, .25), (.27, .25, .33), (.62, .58, .72), (.95, .90, 1.), (.62, .58, .72), (.27, .25, .33), (.20, .18, .25)]), (17, 1)); bl.move((0, .13, 0)); wp = [bl]
    for i in range(15):
        y = .24 + i * .062; cx = -.105 * (y / L) ** 2
        for z in (1, -1): a = rn.uniform(.5, 1.1) * (1 if i % 3 else -1); d = np.array([math.cos(a), math.sin(a)]) * .017; n_ = np.array([-d[1], d[0]]) * .13; q = np.array([cx - .010, y]); v = [(*(q + e), z * .0098) for e in (-d - n_, d - n_ * .3, d + n_ * .3, -d + n_)]; wp.append(Mesh(v, [[0, 1, 2], [0, 2, 3]] if z > 0 else [[0, 2, 1], [0, 3, 2]], layer=SMOOTH, color=VIO).glow(.75))
    gd = lathe([(.012, .012), (.060, .010), (.066, 0), (.060, -.010), (.012, -.012)], 14, layer=METAL, color=(.34, .30, .34)); gd.V[:, 2] *= .75; gd.move((0, .115, 0)); wp += [gd, tube([(0, y, 0) for y in np.linspace(-.34, .10, 12)], [.015 + .002 * (i % 2) for i in range(12)], 8, layer=LEATHER, color=(.15, .10, .16)), tube([(0, -.365, 0), (0, -.335, 0)], [.018, .021], 8, layer=METAL, color=STH)]
    for i in range(2): c = np.array([.012, -.36, 0]); wp.append(hang(nameplate(('bone', 'paper')[i], .05, .12, 330 + i, .6), c + [.03 * i, -.05 - .06 * i, 0], (0, 0, 1), 0, 12 * (1 if i else -1)))
    # 左手舉著的名（shd 骨：沒有搶到時縮成 0）
    rig.add('shd', 'handL', P['palmL']); hp = nameplate('bone', .20, .42, 777, 1., True); hp.C[hp.G > .5] = COLD; hp.C[hp.G <= .5] *= 1.25; hp.move((0, .02, 0)); hp = join([hp] + [tube([(x, 0, 0), (x * 1.3, .10, .01), (x * .9, .17, -.01)], [.006, .005, .002], 4, False, layer=LEATHER, color=(.20, .10, .09)) for x in (-.06, .06)])
    m = join([m, weapon(join(wp), rig), weapon(hp.rot('z', 90), rig, 'shd', 'L')]); finish(mottle(m, .05, 8), rig, 'nameless', 1, 24, .35, .72, .45)

def crackle(m, starts, seed, L=.45, w=.010, col=(.42, .34, .52), body_n=.004):
    """沿表面走的裂縫：黑底細帶、帶發光值，平常是暗縫，裂開時整條亮起來。"""
    bvh = BVHTree.FromPolygons(m.V.tolist(), m.F.tolist()); r = np.random.default_rng(seed); kd = KDTree(len(m.V)); [kd.insert(v, i) for i, v in enumerate(m.V)]; kd.balance(); out = []
    def walk(p, d, L, w, depth):
        pts = []; n_ = int(L / .035)
        for i in range(n_ + 1):
            q, n, _, _ = bvh.find_nearest(p.tolist()); q, n = np.array(q), np.array(n); 
            if n @ (q - m.V.mean(0)) < 0: n = -n
            d = norm(d - n * (d @ n)); pts.append((q + n * body_n, norm(np.cross(n, d)), w * (1 - i / n_ * .9)))
            if depth and i in (n_ // 3, 2 * n_ // 3): walk(q, norm(d + np.cross(n, d) * r.choice([-1, 1]) * 1.1), L * .45, w * .7, depth - 1)
            d = norm(d + np.cross(n, d) * r.uniform(-.75, .75)); p = q + d * .035
        g = grid(np.array([[q - s * ww * .5, q + s * ww * .5] for q, s, ww in pts]), layer=SMOOTH, color=col, smooth=80).glow(1.); idx = np.array([kd.find(v)[1] for v in g.V]); g.W = {k: v[idx] for k, v in m.W.items()}; out.append(g)
    for p, d in starts: walk(np.asarray(p, float), norm(d), L, w, 1)
    return out

def statue():
    """無面像：墓主照自己刻的像，臉後來被鑿平。左臂斷了，右手的石劍還在。"""
    b, rig = body(.80, .55, tris=0, height=1.88, curl=56, extra={'torso/torso-vshape-incr': .6}); P = rig.pos; rn = np.random.default_rng(8); ST = (.52, .505, .55); FR = (.70, .68, .73)
    b.L[:] = SKIN; b.color(ST); V = b.V; top = V[b.W['head'] > .5][:, 1].max(); fz = V[b.W['head'] > .5][:, 2].max(); hw = b.W['head']
    # 頭髮：一束束刻出來的捲髮
    c = np.array([0, top - .10, .03]); hair = hw * np.clip(sm(top - .13, top - .06, V[:, 1]) * (V[:, 2] < fz - .035) + sm(.035, -.01, V[:, 2]) * sm(top - .23, top - .19, V[:, 1]), 0, 1); an = np.arctan2(V[:, 0], V[:, 2]); wv = np.sin(an * 9 + V[:, 1] * 60) * np.sin(V[:, 1] * 95 + an * 3); vn = norm(V - c); b.V = V = V + vn * (hair * (.020 + .008 * wv))[:, None]; b.C *= (1 - .32 * hair * (wv < -.1))[:, None]; anatomy(b, 1.2, dark=6)
    # 鑿平的臉：一刀斜削下去，留一排排鑿痕
    V = b.V; n0 = norm(np.array([.10, .14, 1.])); p0 = np.array([0, top - .135, fz - .034]); e = (V - p0) @ n0; m_ = hw * (e > -.004) * (V[:, 1] > top - .27); gr = -.010 + .0015 * np.sin((V[:, 0] * .8 + V[:, 1]) * 260) + .004 * noise(V, 34, 5); V = V - (m_ * (e - gr))[:, None] * n0; b.V = V; b.C = b.C * (1 - m_[:, None]) + np.array(FR) * (m_ * (.84 + .16 * np.sign(gr)))[:, None]
    # 左臂從上臂中段斷掉
    ax = P['farmL'] - P['uarmL']; ta = ((b.V[b.F].mean(1)) - P['uarmL']) @ ax / (ax @ ax); la = (b.W['uarmL'] + b.W['farmL'] + b.W['handL'])[b.F].max(1) > .4; ch = b.V[b.F].mean(1); b = drop(b, ~(la & (ta > .62 + .10 * noise(ch, 22, 3))))
    I = np.concatenate([b.F[:, [0, 1]], b.F[:, [1, 2]], b.F[:, [2, 0]]]); I = np.vstack([I, I[:, ::-1]]); ct_ = np.bincount(I[:, 0], minlength=len(b.V)); sho = np.clip(sum(b.W[n + q_] for n in ('clav', 'uarm') for q_ in 'LR') + b.W['chest'], 0, 1)
    for n in ('chest', 'clavL', 'clavR', 'uarmL', 'uarmR'):   # 肩膀的權重抹勻，手臂放下時不折出稜角
        w = b.W[n]
        for _ in range(45): a_ = np.zeros(len(w)); np.add.at(a_, I[:, 0], w[I[:, 1]]); w = w * (1 - .8 * sho) + .8 * sho * a_ / ct_
        b.W[n] = w
    hi = b
    hd = drop(b.copy(), b.W['head'][b.F].min(1) > .5); bd = headless(b.copy(), 1150); parts = [bd, decimate(hd, 700)]; q = P['uarmL'] + ax * .56; sp = ball((.055, .050, .055), 9, 6, layer=SKIN, color=FR).move(q); sp.V += .012 * noise(sp.V, 38, 2)[:, None]; parts.append(sp.rigid('uarmL'))
    # 石布：腰間繞一圈的厚袍，從右腿側撩起；一大片斜過左肩
    def stone_w(m):
        x = m.V[:, 0]; y = m.V[:, 1]; k = np.clip((.98 - y) / .30, 0, 1) * .85; kn = sm(.56, .40, y) * .5; sL = sm(-.13, .13, x); return m.weights({'hips': 1 - k, 'thighL': k * sL * (1 - kn), 'thighR': k * (1 - sL) * (1 - kn), 'shinL': k * sL * kn, 'shinR': k * (1 - sL) * kn})
    sk = wrap(lerp_rows([(1.13, .165, .150, .125, .015, .3), (1.05, .200, .180, .150, .015, .7), (.92, .235, .205, .185, .015, 1.), (.65, .275, .245, .235, .02, 1.3), (.30, .310, .275, .275, .02, 1.6)], 8), 46, .085, 8, 3, layer=SKIN, color=ST, smooth=48); lift = np.exp(-((wrapa(sk.a + .55)) / .55) ** 2); sk.V[:, 1] += (sk.t ** 1.6) * lift * .34; fold = sk.C.mean(1); sk.C = np.clip(sk.C * (.86 + .25 * noise(sk.V, 4, 9))[:, None], 0, 1); parts.append(stone_w(sk))
    for k_, (y, r_) in enumerate(((1.12, .172), (1.075, .196), (1.03, .212))):   # 腰上捲起的布邊
        A = np.linspace(0, 2 * math.pi, 17); parts.append(tube([(math.sin(a) * r_, y + .040 * math.sin(a + .6) + .006 * math.sin(a * 7 + k_), .015 + math.cos(a) * r_ * (.90 if math.cos(a) > 0 else .76)) for a in A], [.024 + .005 * math.sin(i * 1.7 + k_) for i in range(17)], 5, False, layer=SKIN, color=tuple(np.array(ST) * (1.08 - .07 * k_)), smooth=60).weights({'hips': .7, 'spine': .3}))
    C0 = np.array([(-.17, 1.02, .13), (-.09, 1.16, .16), (.02, 1.32, .17), (.115, 1.45, .13), (.155, 1.53, .02), (.115, 1.43, -.12), (.04, 1.26, -.15), (-.06, 1.10, -.14), (-.15, 1.0, -.12)]); T = np.linspace(0, 1, 17); C1 = np.stack([np.interp(T, np.linspace(0, 1, 9), C0[:, i]) for i in range(3)], 1); tg = norm(np.gradient(C1, axis=0)); Q = []   # 斜披：貼著身體繞過左肩
    bvh = BVHTree.FromPolygons(hi.V.tolist(), hi.F.tolist())
    for i, t in enumerate(T):
        o = norm(C1[i] - [0, 1.28 if i not in (7, 8, 9) else 1.1, .01]); sd = norm(np.cross(tg[i], o)); row = []
        for u in np.linspace(-1, 1, 11):
            p = C1[i] + sd * u * .105 + o * .10; p[0] = max(p[0], .10) if p[1] > 1.42 else p[0]; q, _, _, _ = bvh.find_nearest(p.tolist()); q = np.array(q); row.append(q + norm(p - q) * (.026 + .014 * math.sin(u * 9.5 + t * 3)))
        Q.append(row)
    sh = grid(np.array(Q), layer=SKIN, color=ST, smooth=60); Mesh_flip_out(sh, np.array([0, 1.25, 0])); u_ = np.tile(np.linspace(-1, 1, 11), 17); sh.C *= (.84 + .24 * np.sin(u_ * 9.5 + np.repeat(T, 11) * 3))[:, None]; parts.append(skin_from(sh, hi, 5, ['chest', 'spine', 'hips', 'clavL', 'clavR', 'uarmL']))
    # 被鑿平的臉：獨立一塊斷面，斜斜的鑿痕一道壓一道
    fx = norm(np.cross((0, 1, 0), n0)); fy = np.cross(n0, fx); fc = p0 + [0, -.012, 0]; Q = []
    for v in np.linspace(-1, 1, 15):
        hw_ = .076 * math.sqrt(max(0, 1 - abs(v) ** 2.6)) * (1 - .30 * float(sm(.0, -1, v))) + .001; Q.append([fc + fx * hw_ * u + fy * v * .112 + n0 * ((-.030 if abs(u) > .99 or abs(v) > .99 else 0) + .0075 * (((v * 3.1 + u * 1.3) % 1) - .5) + .002 * math.sin(u * 9 + v * 13)) for u in np.linspace(-1, 1, 11)])
    fa = grid(np.array(Q), layer=SKIN, color=FR, smooth=24); Mesh_flip_out(fa, fc - n0); ph_ = np.array([(v * 3.1 + u * 1.3) % 1 for v in np.linspace(-1, 1, 15) for u in np.linspace(-1, 1, 11)]); fa.C *= (.62 + .46 * ph_)[:, None]; parts.append(fa.rigid('head'))
    bkp = wrap(lerp_rows([(1.52, .17, .1, .150, .0, .6), (1.30, .215, .1, .205, -.01, 1), (.95, .245, .1, .255, -.01, 1.4), (.50, .28, .1, .315, -.01, 1.8)], 8), 22, .085, 7, 6, arc=(128, 212), layer=SKIN, color=tuple(np.array(ST) * .95), smooth=50); bkp = tatter(bkp, .80, 5, 3.); kb = 1 - sm(.95, 1.30, bkp.V[:, 1]); parts.append(bkp.weights({'chest': 1 - kb, 'hips': kb}))
    u, f = P['uarmR'], P['farmR']; d = f - u; sl = plate(u - d * .34, u + d * .50, (-1, .7, 0), [(0, .050), (.18, .092), (.45, .097), (.75, .088), (1, .100)], 180, 16, 0, layer=SKIN, color=ST, rim=0); q = np.sin(np.tile(np.arange(16), 5) * 2.4); sl.V += norm(sl.V - (u + d * np.clip((sl.V - u) @ d / (d @ d), -.4, .6)[:, None])) * (q * .008)[:, None]; sl.C *= (.88 + .14 * q)[:, None]; w = sm(-.35, .15, (sl.V - u) @ d / (d @ d)) * .8 + .1; parts.append(sl.weights({'uarmR': w, 'clavR': 1 - w}))   # 刻在肩上的短袖
    # 腳下還連著一塊底座
    a = P['footL']; pb = box(.27, .10, .40, .10, layer=SKIN, color=tuple(np.array(ST) * .9)); pb.V += .016 * noise(pb.V, 18, 7)[:, None] * [1, .4, 1]; pb.move((a[0] + .02, .035, a[2] + .05)); parts.append(pb.weights({'footL': 1})); parts.append(tube([(a[0] + .10, .06, a[2] + .20), (a[0] + .15, .05, a[2] + .27)], [.07, .03], 6, layer=SKIN, color=FR).rigid('footL'))
    # 石劍：厚、缺口、尖端斷了
    rig.add('wpn', 'handR', P['palmR']); ys = np.linspace(0, 1, 13); rows = []
    for i, t in enumerate(ys): w = .062 - .010 * t; nk = .018 * (i in (4, 8, 9)); rows.append([(-w, .12 + 1.02 * t, .006), (0, .12 + 1.02 * t, .022), (w - nk, .12 + 1.02 * t, .006), (w - nk, .12 + 1.02 * t, -.006), (0, .12 + 1.02 * t, -.022), (-w, .12 + 1.02 * t, -.006)])
    bl = grid(np.array(rows), True, layer=SKIN, color=ST, smooth=25); bl.V[-6:, 1] += np.array([.09, .05, -.02, -.02, .05, .09]); cap(bl, np.arange(6), True); cap(bl, np.arange(6) + 72); fixout(bl); bl.C[72:78] = FR; bl.C[np.abs(bl.V[:, 0]) > .045] *= 1.25; wp = [bl, box(.26, .052, .062, .25, layer=SKIN, color=tuple(np.array(ST) * .92)).move((0, .105, 0)), tube([(0, y, 0) for y in np.linspace(-.12, .08, 6)], [.020, .023, .020, .023, .020, .022], 8, layer=SKIN, color=tuple(np.array(ST) * .85)), ball((.036, .036, .030), 8, 6, layer=SKIN, color=ST).move((0, -.15, 0))]; parts.append(weapon(join(wp), rig))
    m = join(parts); st = noise(m.V * [3.2, .35, 3.2], 3.2, 14); m.C *= (1 - .42 * sm(.15, 1.1, st))[:, None]; m = mottle(m, .10, 13, 6); lich = sm(.75, 1.25, noise(m.V, 5, 31))[:, None] * .45; m.C = np.clip(m.C * (1 - lich) + np.array((.35, .355, .35)) * lich, 0, 1); dirt(m, 0, .5, (.17, .15, .18), .7); m.C *= .86   # 不搶主角的亮
    # 裂縫
    base = join([bd.copy(), sk.copy() if False else drop(m.copy(), np.ones(len(m.F), bool))]) if False else m
    cr = crackle(base, [((.06, 1.42, .3), (-.6, -1, 0)), ((.02, top - .05, .3), (.35, -1, 0)), ((-.12, 1.30, -.4), (.7, -1, 0)), ((-.16, .80, .5), (.4, -1, 0)), ((.14, .95, -.5), (-.3, -1, 0)), ((-.30, 1.42, .1), (-.6, -1, 0)), ((.25, .85, .2), (.1, -1, .3))], 5, .55, .013)
    finish(join([m] + cr), rig, 'statue', 1, 24, .30, .8)

def thief():
    """拾名鬼：瘦得像曬乾的竹竿，彎著背，背架上掛滿撿來偷來的木牌。"""
    b, rig = husk(.16, .0, 0, (.36, .315, .33), height=1.80, curl=12, extra={'neck/neck-scale-vert-incr': .9}, ribs=.009); b.C *= .72; P = rig.pos; rn = np.random.default_rng(23); CL = (.30, .235, .235)
    for s in 'LR': stretch(b, rig, 'uarm' + s, 1.20, .88); stretch(b, rig, 'farm' + s, 1.42, .84); stretch(b, rig, 'thigh' + s, 1.04, .86); stretch(b, rig, 'shin' + s, 1.10, .84); h = b.W['hand' + s][:, None]; b.V += h * (b.V - P['hand' + s]) * .30
    lift = -b.V[:, 1].min(); b.V[:, 1] += lift; [P.__setitem__(n, P[n] + [0, lift, 0]) for n in list(P)]; lg = sum(b.W[n + s] for n in ('thigh', 'shin') for s in 'LR') + b.W['hips']; k = lg * (1 - sm(.15, .30, noise(b.V, 5, 8) * .06 + P['shinL'][1] - .10 - b.V[:, 1] + .12)); inflate(b, .007 * k + .005 * k * np.sin(b.V[:, 1] * 70 + b.V[:, 0] * 20)); b.C = b.C * (1 - k[:, None]) + np.array((.20, .155, .165)) * k[:, None] * (.85 + .2 * np.sin(b.V[:, 1] * 70 + b.V[:, 0] * 20))[:, None]; b.L[k[b.F].min(1) > .5] = CLOTH; hi = b; Y0 = P['chest'][1] - 1.22; top = b.V[:, 1].max(); fz = b.V[b.W['head'] > .5][:, 2].max()
    for s in 'LR': d = P['hand' + s] - P['farm' + s]; t = ((b.V - P['farm' + s]) @ d) / (d @ d); k = (sm(.45, 1.1, t) * (b.W['farm' + s] + b.W['hand' + s]))[:, None] * .75; b.C = b.C * (1 - k) + np.array((.09, .07, .09)) * k
    parts = [headless(b.copy(), 1050)] + ribs(hi, 1.42 + Y0, .050, 5, 1, col=(.52, .47, .44), x1=.115, r=.0075)
    # 頭：套著麻布袋，用繩子勒住脖子；一隻眼洞撕得比較大
    hd = drop(hi.copy(), hi.W['head'][hi.F].min(1) > .3); I = np.concatenate([hd.F[:, [0, 1]], hd.F[:, [1, 2]], hd.F[:, [2, 0]]]); I = np.vstack([I, I[:, ::-1]]); ct_ = np.bincount(I[:, 0], minlength=len(hd.V))[:, None]
    for _ in range(40): A_ = np.zeros_like(hd.V); np.add.at(A_, I[:, 0], hd.V[I[:, 1]]); hd.V = .4 * hd.V + .6 * A_ / ct_   # 五官抹平，只剩布袋下的頭形
    hd = decimate(hd, 620); V = hd.V; c0 = np.array([0, top - .11, .03]); V += norm(V - c0) * .022; V[:, 1] += .035 * sm(top - .08, top, V[:, 1]); an = np.arctan2(V[:, 0], V[:, 2]); fl_ = sm(top - .12, top - .24, V[:, 1]); V += norm((V - c0) * [1, 0, 1]) * (np.sin(an * 11 + V[:, 1] * 9) * (.003 + .007 * fl_))[:, None]; hd.L[:] = CLOTH; hd.color((.47, .40, .345)); hd.C *= (.86 + .22 * np.sin(an * 11 + V[:, 1] * 9))[:, None]; hd.weights({'head': 1}); stain(hd, .6, 5, (.17, .11, .11), 7); parts.append(hd); sb = BVHTree.FromPolygons(hd.V.tolist(), hd.F.tolist())
    def face(x, y, o=.003): h_ = sb.ray_cast((x, y, .8), (0, 0, -1), 1.); return np.array([x, y, (h_[0][2] if h_[0] is not None else fz) + o])
    for sx, r_ in ((-1, .019), (1, .027)):
        q = [face(sx * .034 + math.cos(a) * r_ * (1 + .35 * math.sin(a * 3 + sx)), top - .108 + math.sin(a) * r_ * (.62 if sx < 0 else .8) + sx * math.cos(a) * .006, .004) for a in np.linspace(0, 2 * math.pi, 11)[:-1]]; m = Mesh(q + [np.mean(q, 0)], [[i, (i + 1) % 10, 10] for i in range(10)], layer=SMOOTH, color=(.02, .015, .02)); parts.append(m.rigid('head')); parts.append(ball((.0055, .0045, .004), 6, 4, layer=SMOOTH, color=(1, .80, .45)).move(face(sx * .032, top - .108, .007)).rigid('head').glow(1.))
    mo = [face(x, top - .190 + .012 * math.sin(x * 40), .003) for x in np.linspace(-.05, .05, 9)]; parts.append(tube(mo, .0045, 3, False, layer=SMOOTH, color=(.03, .02, .02)).rigid('head')); parts += [tube([p + [0, .016, 0], p + [.004, 0, .004], p + [0, -.016, 0]], .003, 3, False, layer=LEATHER, color=(.16, .10, .09)).rigid('head') for p in mo[1:-1:2]]
    for i in range(3): parts.append(belt(P['neck'][1] + .050 - .016 * i, .070, .074, .078, .012, .016, (.27, .19, .13), 14, {'neck': .7, 'head': .3}))
    hy_ = hd.V[:, 1].max(); hr_ = np.abs(hd.V[:, 0]).max(); zc_ = (hd.V[:, 2].max() + hd.V[:, 2].min()) / 2; zd = (hd.V[:, 2].max() - hd.V[:, 2].min()) / 2
    hk = wrap(lerp_rows([(hy_ + .032, .001, .001, .001, zc_ - .03), (hy_ + .022, hr_ * .72, zd * .8, zd * .85, zc_ - .01, .4), (hy_ - .05, hr_ * 1.22, zd * 1.18, zd * 1.22, zc_, 1), (hy_ - .14, hr_ * 1.32, zd * 1.12, zd * 1.32, zc_ - .01, 1.2), (hy_ - .25, hr_ * 1.30, zd * .95, zd * 1.35, zc_ - .02, 1.4)], 11), 30, .045, 6, 33, layer=CLOTH, color=CL, smooth=65); q = np.cos(hk.a); lo = hk.V[:, 1] < hy_ - .055; ho_ = hk.a.reshape(hk.shape); Ck = hk.V[hk.F].mean(1); aF_ = np.arctan2(Ck[:, 0], Ck[:, 2] - zc_); keep = ~((np.abs(aF_) < .95 + .12 * np.sin(Ck[:, 1] * 60)) & (Ck[:, 1] < hy_ - .035)); hk = drop(hk, keep); hk.C *= (.85 + .2 * noise(hk.V, 14, 3))[:, None]; parts.append(hk.weights({'head': sm(hy_ - .27, hy_ - .16, hk.V[:, 1]), 'neck': 1 - sm(hy_ - .27, hy_ - .16, hk.V[:, 1])}))
    # 披在身上的破布：兩層，邊緣拖得很長
    chain(rig, 'ragF', 'hips', [(0, P['hips'][1] - .02, .11), (0, P['hips'][1] - .32, .15)]); chain(rig, 'ragB', 'hips', [(0, P['hips'][1] - .02, -.11), (0, P['hips'][1] - .34, -.17), (0, P['hips'][1] - .62, -.22)]); chain(rig, 'shwA', 'chest', [(.17, 1.36 + Y0, -.12), (.23, 1.02 + Y0, -.20), (.26, .74 + Y0, -.10)]); chain(rig, 'shwB', 'chest', [(-.17, 1.36 + Y0, -.12), (-.23, 1.02 + Y0, -.20), (-.26, .74 + Y0, -.10)])
    sh = wrap(lerp_rows([(1.63, .075, .085, .09, .02, .2), (1.57, .140, .115, .125, .015, .7), (1.48, .215, .140, .165, .01, 1), (1.32, .25, .155, .20, .01, 1.4), (1.10, .275, .175, .23, .0, 1.9)], 10), 34, .065, 8, 7, layer=CLOTH, color=CL, smooth=65); sh.V[:, 1] += Y0; sh = tatter(sh, .60, 7, 6.5, .10); fray(sh, .45); parts.append(mottle(stain(skin_from(sh, hi, 6, ['chest', 'clavL', 'clavR', 'uarmL', 'uarmR', 'neck']), .45, 7, (.20, .12, .13)), .16, 9))
    cp = wrap(lerp_rows([(1.50, .17, .1, .15, .0, .4), (1.2, .23, .1, .215, -.01, 1), (.8, .28, .1, .28, -.02, 1.6), (.42, .31, .1, .33, -.03, 2)], 11), 28, .055, 9, 19, arc=(100, 260), layer=CLOTH, color=(.225, .175, .195), smooth=65); cp.V[:, 1] += Y0; dn_ = np.clip(1.12 + Y0 - cp.V[:, 1], 0, 1); cp.V[:, 2] += dn_ * .55; cp.V[:, 1] += dn_ * .12; cp = tatter(cp, .62, 19, 5, .12); fray(cp, .45); parts.append(mottle(chain_w(cp, rig, [('shwA', math.pi - .8), ('shwB', math.pi + .8)], 'chest'), .15, 9))
    yh = P['hips'][1]; r = wrap(lerp_rows([(yh + .10, .125, .10, .095, .01, .2), (yh - .02, .160, .125, .120, .01, .8), (yh - .30, .19, .16, .165, .01, 1.6), (yh - .62, .22, .18, .20, .0, 2)], 11), 34, .07, 7, 11, layer=CLOTH, color=(.26, .205, .20), smooth=65); r = tatter(r, .55, 11, 5.5, .10); fray(r); r.a = np.abs(wrapa(r.a)); parts.append(mottle(chain_w(r, rig, [('ragF', .3), ('ragB', 2.8)], 'hips'), .15, 9)); parts += [belt(yh + .07, .142, .118, .108, .01, .03, (.25, .17, .12), 18), belt(yh + .035, .150, .126, .114, .01, .022, (.30, .21, .14), 18, tilt=.12)]
    for s, sx in (('L', 1), ('R', -1)):
        parts.append(claws(rig, hi, s, .20, col=(.13, .10, .11), r=.010)); u, f, h, k, a = (P[n + s] for n in ('uarm', 'farm', 'hand', 'shin', 'foot')); parts += [bands(f + (h - f) * .15, f + (h - f) * .85, .042, .034, 5, (.36, .30, .27), 'farm' + s, 40 + sx), bands(k + (a - k) * .15, k + (a - k) * .9, .050, .038, 4, (.31, .255, .24), 'shin' + s, 50 + sx)]
    # 背架與一整排木牌
    yb = 1.47 + Y0; zb = surf(hi, 0, yb)[2] - .02; yr, zr = yb + .07, zb - .23; [chain(rig, n, 'chest', [(x, yr - .03, zr), (x * 1.1, yr - .21, zr + .15)]) for n, x in (('strA', .25), ('strB', -.25), ('strC', 0))]
    fr = [tube([(x, yr - .05 * (x / .4) ** 2 + .008 * math.sin(x * 20), zr) for x in np.linspace(-.44, .44, 9)], [.012, .017, .015, .018, .016, .018, .015, .017, .011], 6, layer=WOOD, color=(.30, .205, .14))] + [tube([(x, yr + .05, zr - .02), (x * .95, yb - .02, zb - .05), (x * .8, yb - .42, zb + .0)], [.012, .015, .015], 6, layer=WOOD, color=(.27, .185, .13)) for x in (-.13, .13)] + [tube([(-.17, yb - .2, zb - .02), (.17, yb - .22, zb - .02)], .012, 5, layer=WOOD, color=(.27, .185, .13))]
    for x in (-.13, .13): fr.append(tube([(x - .02, yr - .02, zr - .02), (x + .02, yr + .02, zr - .02), (x + .02, yr - .02, zr + .02), (x - .02, yr + .02, zr + .02)], .008, 4, False, layer=CLOTH, color=(.42, .33, .24)))
    for sx in (-1, 1): fr.append(tube([(sx * .12, yb + .08, zb - .02), (sx * .115, yb + .125, .02), (sx * .11, yb + .02, .125), (sx * .125, yb - .16, .10), (sx * .13, yb - .25, zb)], .011, 5, False, layer=LEATHER, color=(.24, .16, .12)))
    parts.append(join(fr).weights({'chest': .85, 'spine': .15}))
    i = 0
    for row, (n_, z0, y1) in enumerate(((9, -.02, .03), (7, -.085, -.02))):
        for x in np.linspace(-.40, .40, n_) * (1 if row == 0 else .92):
            i += 1; w, h = rn.uniform(.072, .098), rn.uniform(.20, .32); yy = yr - .05 * (x / .4) ** 2 - .030; c = np.array([x + rn.uniform(-.012, .012), yy, zr - .01 + .055 * (row - .5)]); kd = ('wood', 'wood', 'bone', 'wood', 'wood', 'paper')[i % 6]; lit = .85 if i % 4 == 1 else 0.; m = join([hang(nameplate(kd, w, h, 500 + i, lit), c, (x * .5, 0, -1), -38 - 12 * row + rn.uniform(-6, 6), rn.uniform(-11, 11)), tube([c + [0, .045, 0], c + [0, -.004, 0]], .005, 4, False, layer=CLOTH, color=(.44, .34, .25))]); g = m.L == SMOOTH
            if not lit: ids = np.unique(m.F[g]); m.C[ids] = (.10, .065, .05)
            m.a = m.V[:, 0]; parts.append(chain_w(m, rig, [('strB', -.27), ('strC', 0), ('strA', .27)], 'chest'))
    for j, (x, kd) in enumerate(((.14, 'wood'), (-.12, 'bone'), (.05, 'wood'))): c = np.array([x, yh + .04, .115 - .3 * x * x]); parts.append(hang(nameplate(kd, .065, .15, 560 + j, 0), c, (x * 3, 0, 1), 6, rn.uniform(-10, 10)).weights({'hips': .7, 'thigh' + ('L' if x > 0 else 'R'): .3})); q = parts[-1]; ids = np.unique(q.F[q.L == SMOOTH]); q.C[ids] = (.10, .065, .05)
    # 偷到手的名（shd 骨）：抱在左手裡發亮
    rig.add('shd', 'handL', P['palmL']); hp = nameplate('bone', .15, .30, 778, 1., True); hp.C[hp.G > .5] = COLD; hp.C[hp.G <= .5] *= 1.3; hp.move((0, .05, 0)); parts.append(weapon(hp.rot('z', 90), rig, 'shd', 'L'))
    finish(dirt(mottle(join(parts), .07, 8), 0, .45, (.12, .10, .11), .6), rig, 'thief', 1, 22, .28, .75)

if __name__ == '__main__':
    A = dict(hero=hero, thrall=thrall, crawler=crawler, ghoul=ghoul, shield=shield, caster=caster, bellking=bellking, scribe=scribe, inkling=inkling, binder=binder, nameless=nameless, statue=statue, thief=thief)
    # 現在的主角由 tools/hero.py 產生；喪鐘王由 tools/bellking.py 產生；這裡的 hero、bellking 是舊版，要指名才會跑，免得蓋掉
    for n in sys.argv[1:] or [k for k in A if k not in ('hero', 'bellking')]: A[n]()
