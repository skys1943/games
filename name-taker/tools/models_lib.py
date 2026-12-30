# 人物建模共用工具：讀 MakeHuman 衍生的 CC0 人體、參數曲面、綁骨、環境遮蔽、寫 GLB。
# 需要 Python 3.13 + bpy（減面與光線查詢用）。人體資料第一次會從 npm registry 下載 ara3d-data（CC0）到快取。
import gzip, json, math, os, struct, tarfile, tempfile, urllib.request
import numpy as np
import bpy, bmesh
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.environ.get('NT_MODEL_OUT') or os.path.join(HERE, '..', 'assets')
CACHE = os.environ.get('NT_MODEL_CACHE') or os.path.join(tempfile.gettempdir(), 'nt-model-cache')
TY = dict(Float32Array='f4', Uint32Array='u4', Uint16Array='u2', Int16Array='i2', Uint8Array='u1')
# 貼圖層編號，要跟 actor-material.js 一致
CLOTH, LEATHER, METAL, BONE, MAIL, WOOD, SKIN, SMOOTH, PAPER = range(9)
DM = 0.1

def data_dir():
    d = os.path.join(CACHE, 'package', 'assets')
    if not os.path.exists(os.path.join(d, 'targets.pack')):
        os.makedirs(CACHE, exist_ok=True)
        meta = json.load(urllib.request.urlopen('https://registry.npmjs.org/ara3d-data/latest'))
        tgz, _ = urllib.request.urlretrieve(meta['dist']['tarball'])
        with tarfile.open(tgz) as t:
            t.extractall(CACHE, members=[m for m in t.getmembers() if m.name.endswith('.pack')], filter='data')
    return d

def pack(f):
    b = gzip.decompress(open(os.path.join(data_dir(), f), 'rb').read())
    n = struct.unpack('<I', b[4:8])[0]
    j = json.loads(b[8:8 + n]); o = b[8 + n:]
    return j['meta'], {a['name']: np.frombuffer(o, TY[a['type']], a['length'], a['offset']) for a in j['arrays']}

_T = None
def target(name):
    global _T
    if _T is None: _T = pack('targets.pack')
    m, a = _T
    s, n, k = m['targets'][name]
    d = [np.cumsum((a[c + 'lo'][s:s + n].astype('i4') | (a[c + 'hi'][s:s + n].astype('i4') << 8))).astype('u2').astype('i2') * k for c in 'xyz']
    idx = a['idx'][s:s + n]
    return idx, np.stack(d, 1)

BASE = [('hips', None), ('spine', 'hips'), ('chest', 'spine'), ('neck', 'chest'), ('head', 'neck')]
for s in 'LR':
    BASE += [('clav' + s, 'chest'), ('uarm' + s, 'clav' + s), ('farm' + s, 'uarm' + s), ('hand' + s, 'farm' + s)]
for s in 'LR':
    BASE += [('thigh' + s, 'hips'), ('shin' + s, 'thigh' + s), ('foot' + s, 'shin' + s), ('toe' + s, 'foot' + s)]
JPOS = {'hips': 'spine05____head', 'spine': 'spine03____head', 'chest': 'spine02____head', 'neck': 'neck01____head', 'head': 'head____head',
        'clav': 'clavicle.%s____head', 'uarm': 'upperarm01.%s____head', 'farm': 'lowerarm01.%s____head', 'hand': 'wrist.%s____head',
        'thigh': 'upperleg01.%s____head', 'shin': 'lowerleg01.%s____head', 'foot': 'foot.%s____head', 'toe': 'toe2-1.%s____head'}
GROUP = [('spine05', 'hips'), ('root', 'hips'), ('pelvis', 'hips'), ('spine04', 'spine'), ('spine03', 'spine'), ('spine', 'chest'), ('breast', 'chest'), ('neck', 'neck'),
         ('clavicle', 'clav'), ('shoulder', 'clav'), ('upperarm', 'uarm'), ('lowerarm', 'farm'), ('wrist', 'hand'), ('metacarpal', 'hand'), ('finger', 'hand'),
         ('upperleg', 'thigh'), ('lowerleg', 'shin'), ('foot', 'foot'), ('toe', 'toe')]

class Rig:
    def __init__(self, joints): self.names = [j[0] for j in joints]; self.parent = {j[0]: j[1] for j in joints}; self.pos = {}
    def add(self, name, parent, pos): self.names.append(name); self.parent[name] = parent; self.pos[name] = np.array(pos, float)
    def i(self, n): return self.names.index(n)

class Mesh:
    """V 頂點, F 三角形, UV 每角, C 頂點色(sRGB), L 每面材質層, G 頂點發光, W {骨名: 每點權重}"""
    def __init__(self, V, F, UV=None, layer=CLOTH, color=(.5, .5, .5), smooth=50):
        self.V = np.asarray(V, float).reshape(-1, 3); self.F = np.asarray(F, int).reshape(-1, 3)
        self.UV = None if UV is None else np.asarray(UV, float).reshape(-1, 3, 2)
        n = len(self.V); self.C = np.tile(np.asarray(color, float), (n, 1)); self.L = np.full(len(self.F), layer); self.G = np.zeros(n)
        self.W = {}; self.S = np.full(len(self.F), math.cos(math.radians(smooth))); self.AO = np.ones(n)
    def copy(self):
        m = Mesh(self.V.copy(), self.F.copy(), None if self.UV is None else self.UV.copy())
        m.C, m.L, m.G, m.S, m.AO = self.C.copy(), self.L.copy(), self.G.copy(), self.S.copy(), self.AO.copy(); m.W = {k: v.copy() for k, v in self.W.items()}
        return m
    def move(self, d): self.V = self.V + np.asarray(d, float); return self
    def scale(self, s): self.V = self.V * np.asarray(s, float); return self
    def rot(self, axis, deg, at=(0, 0, 0)):
        at = np.asarray(at, float); self.V = (self.V - at) @ rotm(axis, deg).T + at; return self
    def basis(self, X, Y, Z, at): self.V = self.V @ np.array([X, Y, Z], float) + np.asarray(at, float); return self
    def rigid(self, b): self.W = {b: np.ones(len(self.V))}; return self
    def weights(self, d): self.W = {k: np.broadcast_to(np.asarray(v, float), (len(self.V),)).copy() for k, v in d.items()}; return self
    def color(self, c): self.C[:] = c; return self
    def tint(self, fn): self.C = np.clip(self.C * np.asarray(fn(self.V)).reshape(len(self.V), -1), 0, 1); return self
    def glow(self, g): self.G[:] = g; return self
    def mirror(self):
        m = self.copy(); m.V[:, 0] *= -1; m.F = m.F[:, ::-1]
        if m.UV is not None: m.UV = m.UV[:, ::-1]
        m.W = {(k[:-1] + {'L': 'R', 'R': 'L'}[k[-1]] if k[-1] in 'LR' else k): v for k, v in m.W.items()}
        return m
    def tris(self): return len(self.F)
    def fnormals(self):
        a, b, c = (self.V[self.F[:, i]] for i in range(3)); return np.cross(b - a, c - a)

def rotm(axis, deg):
    a = {'x': (1, 0, 0), 'y': (0, 1, 0), 'z': (0, 0, 1)}.get(axis, axis) if isinstance(axis, str) else axis
    a = np.asarray(a, float); a = a / np.linalg.norm(a); t = math.radians(deg); c, s = math.cos(t), math.sin(t)
    K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]]); return np.eye(3) + s * K + (1 - c) * K @ K
def norm(v): v = np.asarray(v, float); return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)
def sm(a, b, x): t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def noise(p, f=1., seed=0):
    p = np.asarray(p, float) * f + seed * 7.13; o = 0
    r = np.random.default_rng(seed)
    for k in range(5):
        d = r.normal(size=(3, 3)) * (1.6 ** k); o = o + np.sin(p @ d[0] + 1.7 * np.sin(p @ d[1])) * np.cos(p @ d[2] + k) / (1.35 ** k)
    return o / 2.2

def join(ms):
    ms = [m for m in ms if m is not None and len(m.F)]
    off = 0; V, F, UV, C, L, G, S, AO = [], [], [], [], [], [], [], []; W = {}; N = sum(len(m.V) for m in ms)
    for m in ms:
        if m.UV is None: cube_uv(m)
        V.append(m.V); F.append(m.F + off); UV.append(m.UV); C.append(m.C); L.append(m.L); G.append(m.G); S.append(m.S); AO.append(m.AO)
        for k, w in m.W.items(): W.setdefault(k, np.zeros(N))[off:off + len(m.V)] = w
        off += len(m.V)
    o = Mesh(np.concatenate(V), np.concatenate(F), np.concatenate(UV)); o.C, o.L, o.G, o.S, o.AO, o.W = np.concatenate(C), np.concatenate(L), np.concatenate(G), np.concatenate(S), np.concatenate(AO), W
    return o

def cube_uv(m):
    n = np.abs(m.fnormals()); k = n.argmax(1); P = m.V[m.F]; uv = np.zeros((len(m.F), 3, 2))
    for a, (u, v) in enumerate([(2, 1), (0, 2), (0, 1)]):
        s = k == a; uv[s] = P[s][:, :, [u, v]]
    m.UV = uv; return m

# ---------- 曲面 ----------
def grid(P, close=False, **k):
    """P[i][j]：i 沿長度、j 沿寬度；close 時 j 首尾相接。UV 用公尺。"""
    P = np.asarray(P, float); a, b = P.shape[:2]; Q = np.concatenate([P, P[:, :1]], 1) if close else P; bb = Q.shape[1]
    du = np.linalg.norm(np.diff(Q, axis=1), axis=2).mean(0); u = np.concatenate([[0], np.cumsum(du)])
    dv = np.linalg.norm(np.diff(Q, axis=0), axis=2).mean(1); v = np.concatenate([[0], np.cumsum(dv)])
    F, UV = [], []
    for i in range(a - 1):
        for j in range(bb - 1):
            q = [(i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)]
            ids = [x * b + (y % b) for x, y in q]; uv = [(u[y], v[x]) for x, y in q]
            for t in ((0, 1, 2), (0, 2, 3)): F.append([ids[x] for x in t]); UV.append([uv[x] for x in t])
    m = Mesh(P.reshape(-1, 3), F, UV, **k); m.shape = (a, b); return m

def drop(m, keep):
    """keep：每面布林。清掉沒用到的點。"""
    keep = np.asarray(keep, bool); m.F = m.F[keep]; m.L = m.L[keep]; m.S = m.S[keep]
    if m.UV is not None: m.UV = m.UV[keep]
    u, inv = np.unique(m.F, return_inverse=True); m.F = inv.reshape(-1, 3); m.V, m.C, m.G, m.AO = m.V[u], m.C[u], m.G[u], m.AO[u]; m.W = {k: w[u] for k, w in m.W.items()}
    return m

def cap(m, ring, flip=False):
    """用扇形補上一圈頂點 ring（索引）。"""
    c = len(m.V); m.V = np.vstack([m.V, m.V[ring].mean(0)]); m.C = np.vstack([m.C, m.C[ring[:1]]]); m.G = np.append(m.G, m.G[ring[0]]); m.AO = np.append(m.AO, 1.)
    for k in m.W: m.W[k] = np.append(m.W[k], m.W[k][ring].mean())
    r = list(ring); f = [[r[i], r[(i + 1) % len(r)], c] for i in range(len(r))]
    if flip: f = [x[::-1] for x in f]
    f = np.array(f); m.F = np.vstack([m.F, f]); m.L = np.append(m.L, np.full(len(f), m.L[0])); m.S = np.append(m.S, np.full(len(f), .85))
    d = m.V[ring] - m.V[c]; ax = np.argsort(np.ptp(m.V[ring], axis=0))[1:]; m.UV = np.concatenate([m.UV, m.V[f][:, :, ax]]); return m

def lathe(profile, n=24, caps=(False, False), shape=None, **k):
    """profile [(r,y)...]，繞 y 軸。由上往下寫時法線朝外。"""
    a = np.linspace(0, 2 * math.pi, n, endpoint=False)
    P = np.array([[(r * math.sin(t), y, r * math.cos(t)) for t in a] for r, y in profile])
    if shape: P = shape(P)
    if profile[0][1] < profile[-1][1]: P = P[:, ::-1]
    m = grid(P, True, **k); c = m.V[m.F].mean(1) * [1, 0, 1]
    if np.einsum('ij,ij->', c, m.fnormals()) < 0: m.F = m.F[:, ::-1]; m.UV = m.UV[:, ::-1]
    if caps[0]: cap(m, np.arange(n), True)
    if caps[1]: cap(m, np.arange(n) + (len(profile) - 1) * n)
    return m

def tube(path, radii, n=8, caps=True, flat=1., up=(0, 0, 1), **k):
    path = np.asarray(path, float); radii = np.broadcast_to(np.asarray(radii, float), (len(path),)); t = norm(np.gradient(path, axis=0)); rows = []
    ref = np.asarray(up, float)
    for p, d, r in zip(path, t, radii):
        x = np.cross(d, ref); x = np.cross(d, (1, 0, .3)) if np.linalg.norm(x) < .15 else x; x = norm(x); y = np.cross(d, x); ref = norm(-np.cross(d, x)) if False else ref
        rows.append([p + r * (math.cos(a) * x + flat * math.sin(a) * y) for a in np.linspace(0, 2 * math.pi, n, endpoint=False)])
    m = grid(np.array(rows), True, **k)
    if caps: cap(m, np.arange(n), True); cap(m, np.arange(n) + (len(path) - 1) * n)
    return fixout(m)

def fixout(m):
    """封閉形狀：體積為負就翻面。"""
    a, b, c = (m.V[m.F[:, i]] - m.V.mean(0) for i in range(3))
    if np.einsum('ij,ij->', a, np.cross(b, c)) < 0:
        m.F = m.F[:, ::-1]
        if m.UV is not None: m.UV = m.UV[:, ::-1]
    return m

def box(w, h, d, bevel=.15, **k):
    """倒角盒：八角截面的柱體，兩端縮小。"""
    b = min(w, h, d) * bevel; x, z = w / 2, d / 2
    o = lambda s: [(-x + b * s + (0), -z), (x - b * s, -z), (x, -z + b * s), (x, z - b * s), (x - b * s, z), (-x + b * s, z), (-x, z - b * s), (-x, -z + b * s)]
    def ring(y, ins): return [((px / x) * (x - ins), y, (pz / z) * (z - ins)) for px, pz in o(1)]
    P = np.array([ring(-h / 2, b), ring(-h / 2 + b, 0), ring(h / 2 - b, 0), ring(h / 2, b)])
    m = grid(P, True, smooth=30, **k); cap(m, np.arange(8), True); cap(m, np.arange(8) + 24); return fixout(m)

def ball(r, n=12, rows=8, **k):
    p = [(max(1e-4, math.sin(t)), math.cos(t)) for t in np.linspace(0.12, math.pi - .12, rows)]
    m = lathe(p, n, (True, True), **k); m.V = m.V * np.asarray(r, float); return fixout(m)

def solid(m, th, rim=True):
    """把開放曲面加厚（往內長 th），有邊牆。"""
    fn = m.fnormals(); vn = np.zeros_like(m.V)
    for i in range(3): np.add.at(vn, m.F[:, i], fn)
    vn = norm(vn); n = len(m.V); th = np.broadcast_to(np.asarray(th, float), (n,))[:, None]
    e = {}
    for f_i, f in enumerate(m.F):
        for x in range(3): e.setdefault((f[x], f[(x + 1) % 3]), f_i)
    bd = [(a, b, f) for (a, b), f in e.items() if (b, a) not in e]
    F2 = [[a, a + n, b] for a, b, _ in bd] + [[b, a + n, b + n] for a, b, _ in bd]
    V = np.vstack([m.V, m.V - vn * th]); o = Mesh(V, np.vstack([m.F, m.F[:, ::-1] + n] + ([np.array(F2)] if bd and rim else [])))
    if m.UV is None: cube_uv(m)
    P = o.V[o.F]; k = len(m.F); o.UV = np.zeros((len(o.F), 3, 2)); o.UV[:k] = m.UV; o.UV[k:2 * k] = m.UV[:, ::-1]
    for z in range(2 * k, len(o.F)): o.UV[z] = m.UV[:1, 0] + (P[z] - P[z][0])[:, :2]
    o.C = np.vstack([m.C, m.C * .75]); o.G = np.append(m.G, m.G * 0); o.AO = np.append(m.AO, m.AO); o.L = np.full(len(o.F), m.L[0]); o.L[:k] = m.L; o.L[k:2 * k] = m.L
    o.S = np.full(len(o.F), m.S[0]); o.W = {b: np.append(w, w) for b, w in m.W.items()}; return o

# ---------- Blender 減面／融合 ----------
def to_bpy(m):
    me = bpy.data.meshes.new('m'); me.from_pydata(m.V.tolist(), [], m.F.tolist()); me.update(); ob = bpy.data.objects.new('m', me); bpy.context.collection.objects.link(ob); return ob
def from_bpy(ob):
    dg = bpy.context.evaluated_depsgraph_get(); me = ob.evaluated_get(dg).to_mesh(); me.calc_loop_triangles()
    V = np.array([v.co[:] for v in me.vertices]); F = np.array([t.vertices[:] for t in me.loop_triangles]); bpy.data.objects.remove(ob, do_unlink=True); return V, F
def decimate(m, tris):
    if len(m.F) <= tris: return m
    ob = to_bpy(m); md = ob.modifiers.new('d', 'DECIMATE'); md.ratio = tris / len(m.F); md.use_collapse_triangulate = True; V, F = from_bpy(ob); return resample(m, V, F)
def fuse(m, voxel, tris=None, smooth=2, layer=None):
    ob = to_bpy(m); md = ob.modifiers.new('r', 'REMESH'); md.mode = 'VOXEL'; md.voxel_size = voxel
    if smooth: s = ob.modifiers.new('s', 'SMOOTH'); s.iterations = smooth; s.factor = .5
    if tris: V, F = from_bpy(ob); r = Mesh(V, F); r = resample(m, V, F); return decimate(r, tris)
    V, F = from_bpy(ob); return resample(m, V, F)
def resample(src, V, F):
    """新網格的權重、顏色、層取自最近的舊頂點。"""
    kd = KDTree(len(src.V)); [kd.insert(v, i) for i, v in enumerate(src.V)]; kd.balance(); idx = np.array([kd.find(v)[1] for v in V])
    o = Mesh(V, F); o.C = src.C[idx]; o.G = src.G[idx]; o.W = {k: w[idx] for k, w in src.W.items()}
    vl = np.zeros(len(src.V), int); vl[src.F.reshape(-1)] = np.repeat(src.L, 3); o.L = np.median(vl[idx][F], axis=1).astype(int); o.S[:] = src.S[0]; return o
def skin_from(m, body, k=4, only=None):
    """衣物權重取自身體最近幾點的平均。"""
    kd = KDTree(len(body.V)); [kd.insert(v, i) for i, v in enumerate(body.V)]; kd.balance(); names = [n for n in body.W if only is None or n in only]; B = np.stack([body.W[n] for n in names], 1); R = np.zeros((len(m.V), len(names)))
    for i, v in enumerate(m.V):
        for _, j, d in kd.find_n(v, k): R[i] += B[j] / (d + .01)
    R /= R.sum(1, keepdims=True) + 1e-9; m.W = {n: R[:, i] for i, n in enumerate(names)}; return m
def inflate(m, d):
    fn = m.fnormals(); vn = np.zeros_like(m.V)
    for i in range(3): np.add.at(vn, m.F[:, i], fn)
    m.V = m.V + norm(vn) * np.asarray(d, float).reshape(-1, 1); return m

# ---------- 人體 ----------
def body(muscle=.6, weight=.5, tall=0., extra=None, tris=5000, height=1.85, curl=58, bones=False):
    """回傳 (Mesh, Rig)。單位公尺，腳底 y=0，面向 +z，左手在 +x。muscle、weight 0..1。"""
    m, a = pack('base.pack'); P = a['positions'].reshape(-1, 3).astype(float).copy()
    def add(n, k):
        if k: i, d = target(n); P[i] += d * k
    mu = [('min', max(0, 1 - 2 * muscle)), ('average', 1 - abs(2 * muscle - 1)), ('max', max(0, 2 * muscle - 1))]; we = [('min', max(0, 1 - 2 * weight)), ('average', 1 - abs(2 * weight - 1)), ('max', max(0, 2 * weight - 1))]
    add('macrodetails/caucasian-male-young', 1)
    for a1, x in mu:
        for b1, y in we:
            add(f'macrodetails/universal-male-young-{a1}muscle-{b1}weight', x * y)
            add(f'macrodetails/proportions/male-young-{a1}muscle-{b1}weight-idealproportions', x * y)
            if tall: add(f'macrodetails/height/male-young-{a1}muscle-{b1}weight-{"max" if tall > 0 else "min"}height', x * y * abs(tall))
    for n, k in (extra or {}).items(): add(n, k)
    J = {k: P[v].mean(0) for k, v in m['joints'].items()}
    bn = [b['name'] for b in m['bones']]; N = len(P); full = {}
    row = np.repeat(np.arange(N), np.diff(a['wOff'])[:N]); D = np.zeros((N, len(bn))); np.add.at(D, (row, a['wBone'][:len(row)]), a['wVal'][:len(row)])
    # 手指先彎成握拳
    for s in 'LR':
        palm = J[f'finger3-1.{s}____head'] - J[f'wrist.{s}____head']; side = J[f'finger5-1.{s}____head'] - J[f'finger2-1.{s}____head']; ax = norm(side) * (1 if s == 'L' else -1)
        nrm = np.cross(palm, side); inward = -1 if s == 'L' else 1
        for f in range(1, 6):
            for q in range(1, 4):
                b = f'finger{f}-{q}.{s}'; ids = [bn.index(f'finger{f}-{r}.{s}') for r in range(q, 4)]; w = D[:, ids].sum(1)
                ang = curl * (1 if f > 1 else .55) * (-1); A = ax if s == 'L' else -ax
                R = rotm(norm(side), ang * (1 if s == 'L' else -1)); o = J[b + '____head']; P[:] = P + w[:, None] * ((P - o) @ R.T + o - P)
                for r in range(q, 4):
                    for e in ('head', 'tail'):
                        kk = f'finger{f}-{r}.{s}____{e}'
                        if not (r == q and e == 'head'): J[kk] = R @ (J[kk] - o) + o
    W = {}
    for i, n in enumerate(bn):
        g = 'head'
        for p, q in GROUP:
            if n.startswith(p): g = q; break
        if g in JPOS and '%s' in JPOS[g]: g += n[-1]
        W[g] = W.get(g, 0) + D[:, i]
    fv = a['faceVerts'].reshape(-1, 4); F = np.vstack([fv[:, [0, 1, 2]], fv[:, [0, 2, 3]]])
    ymin = P[np.unique(F), 1].min(); ymax = P[np.unique(F), 1].max(); k = height / (ymax - ymin)
    T = lambda p: (p - [0, ymin, 0]) * k
    o = Mesh(T(P), F, layer=SKIN); o.W = W; u = np.unique(F); o = drop(o, np.ones(len(F), bool)); full = o
    rig = Rig(BASE); rig.grip = {s: norm(J[f'finger2-1.{s}____head'] - J[f'finger5-1.{s}____head']) for s in 'LR'}
    for n, _ in BASE:
        q = JPOS.get(n) or JPOS[n[:-1]] % n[-1]; rig.pos[n] = T(J[q])
    for s in 'LR': rig.pos['palm' + s] = T((J[f'finger3-1.{s}____head'] + J[f'wrist.{s}____head']) / 2 + 0) * .6 + T(J[f'finger3-2.{s}____tail']) * .4
    z = (rig.pos['footL'][2] + rig.pos['footR'][2]) / 2
    full.V[:, 2] -= z
    for n in rig.pos: rig.pos[n] = rig.pos[n] - [0, 0, z]
    rig.hi = full
    return (decimate(full, tris) if tris else full), rig

def stretch(m, rig, b, k, thick=1.):
    """把一段骨頭拉長 k 倍，後面的跟著移動。"""
    kids = {'uarm': 'farm', 'farm': 'hand', 'thigh': 'shin', 'shin': 'foot', 'hand': None, 'spine': 'chest', 'neck': 'head'}[b.rstrip('LR')]
    p = rig.pos[b].copy(); q = rig.pos[kids + b[-1] if b[-1] in 'LR' else kids] if kids else rig.pos['palm' + b[-1]]; d = norm(q - p); L = np.linalg.norm(q - p); sub = [b]
    for n in rig.names:
        if rig.parent[n] in sub: sub.append(n)
    wd = sum((m.W[n] for n in sub[1:] if n in m.W), np.zeros(len(m.V))); w = m.W[b]; t = (m.V - p) @ d; side = m.V - p - t[:, None] * d
    m.V = m.V + (w * np.clip(t, 0, L) * (k - 1))[:, None] * d + (wd * L * (k - 1))[:, None] * d + (w * (thick - 1))[:, None] * side
    sh = d * L * (k - 1)
    for n in sub[1:]: rig.pos[n] = rig.pos[n] + sh
    if b[-1] in 'LR' and b.rstrip('LR') in ('uarm', 'farm', 'hand'): rig.pos['palm' + b[-1]] = rig.pos['palm' + b[-1]] + sh
    return m

# ---------- 收尾與輸出 ----------
def ao(m, rays=28, dist=.45, strength=.75, ground=True):
    bvh = BVHTree.FromPolygons(m.V.tolist(), m.F.tolist()); fn = m.fnormals(); vn = np.zeros_like(m.V)
    for i in range(3): np.add.at(vn, m.F[:, i], fn)
    vn = norm(vn); r = np.random.default_rng(3); D = norm(r.normal(size=(rays, 3))); o = np.zeros(len(m.V))
    for i, (v, n) in enumerate(zip(m.V, vn)):
        d = norm(D + n * 1.02); p = v + n * .004; h = 0
        for q in d:
            t = bvh.ray_cast(p.tolist(), q.tolist(), dist)
            if t[0] is not None: h += 1 - .6 * t[3] / dist
        o[i] = h / rays
    m.AO = m.AO * (1 - strength * np.clip(o * 1.25, 0, 1)); return m

def export(m, rig, name, extras=None, clean=0., uvd=3):
    if m.UV is None: cube_uv(m)
    J = rig.names; W = np.stack([np.broadcast_to(m.W.get(n, 0.), (len(m.V),)) for n in J], 1).astype(float); W[W.sum(1) < 1e-6, J.index('hips')] = 1; W /= W.sum(1, keepdims=True)
    top = np.argsort(-W, 1)[:, :4]; tw = np.take_along_axis(W, top, 1); tw /= tw.sum(1, keepdims=True); qw = np.round(tw * 255).astype(int); qw[:, 0] += 255 - qw.sum(1)
    fn = m.fnormals(); un = norm(fn); inc = [[] for _ in m.V]
    for i, f in enumerate(m.F):
        for v in f: inc[v].append(i)
    key = {}; vert = []; idx = []
    col = np.clip(m.C * m.AO[:, None], 0, 1)
    for i, f in enumerate(m.F):
        for c, v in enumerate(f):
            near = inc[v]; s = fn[[j for j in near if un[j] @ un[i] > m.S[i] or j == i]].sum(0); n = s / (np.linalg.norm(s) + 1e-12); q = tuple(np.round(n * 127).astype(int)); uv = m.UV[i, c]
            k = (v, q, int(m.L[i]), round(uv[0], uvd), round(uv[1], uvd))
            if k not in key: key[k] = len(vert); vert.append((v, q, m.L[i], uv[0], uv[1]))
            idx.append(key[k])
    vi = np.array([x[0] for x in vert]); n = len(vi); buf = b''; views = []; acc = []
    def put(arr, ct, ty, target=None, norm_=False, stride=None, mm=None):
        nonlocal buf
        buf += b'\0' * (-len(buf) % 4); v = {'buffer': 0, 'byteOffset': len(buf), 'byteLength': arr.nbytes}
        if target: v['target'] = target
        if stride: v['byteStride'] = stride
        buf += arr.tobytes(); views.append(v); c = len(arr) if ty != 'MAT4' else len(arr); a = {'bufferView': len(views) - 1, 'componentType': ct, 'count': c, 'type': ty}
        if norm_: a['normalized'] = True
        if mm: a['min'], a['max'] = mm
        acc.append(a); return len(acc) - 1
    pos = m.V[vi].astype('<f4'); pad = lambda A, d, dt: np.concatenate([A, np.full((len(A), d), 0)], 1).astype(dt)
    at = {'POSITION': put(pos, 5126, 'VEC3', 34962, mm=(pos.min(0).tolist(), pos.max(0).tolist())),
          'NORMAL': put(pad(np.array([x[1] for x in vert]), 1, 'i1'), 5120, 'VEC3', 34962, True, 4),
          'TEXCOORD_0': put(np.array([[x[3], x[4]] for x in vert], '<f4'), 5126, 'VEC2', 34962),
          'COLOR_0': put(np.concatenate([np.round(col[vi] * 255), np.full((n, 1), 255)], 1).astype('u1'), 5121, 'VEC4', 34962, True),
          '_MISC': put(np.stack([[x[2] for x in vert], np.round(np.clip(m.G[vi], 0, 1) * 255), np.round((m.CL[vi] if hasattr(m, 'CL') else np.full(n, clean)) * 255), np.zeros(n)], 1).astype('u1'), 5121, 'VEC4', 34962),
          'JOINTS_0': put(top[vi].astype('u1'), 5121, 'VEC4', 34962), 'WEIGHTS_0': put(qw[vi].astype('u1'), 5121, 'VEC4', 34962, True)}
    ii = put(np.array(idx, '<u2' if n < 65536 else '<u4'), 5123 if n < 65536 else 5125, 'SCALAR', 34963)
    ib = np.tile(np.eye(4), (len(J), 1, 1)); 
    for i, q in enumerate(J): ib[i, 3, :3] = -rig.pos[q]
    ibm = put(ib.astype('<f4'), 5126, 'MAT4')
    nodes = [{'name': 'mesh', 'mesh': 0, 'skin': 0}]
    for q in J:
        p = rig.parent[q]; nodes.append({'name': q, 'translation': (rig.pos[q] - (rig.pos[p] if p else 0)).round(5).tolist(), 'children': [1 + i for i, c in enumerate(J) if rig.parent[c] == q]})
        if not nodes[-1]['children']: del nodes[-1]['children']
    nodes.append({'name': name, 'children': [0, 1], 'extras': dict(extras or {}, palmL=rig.pos['palmL'].tolist(), palmR=rig.pos['palmR'].tolist(), gripL=rig.grip['L'].tolist(), gripR=rig.grip['R'].tolist(), tris=len(m.F))})
    g = {'asset': {'version': '2.0', 'generator': 'name-taker'}, 'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization'], 'scene': 0, 'scenes': [{'nodes': [len(nodes) - 1]}],
         'nodes': nodes, 'meshes': [{'primitives': [{'attributes': at, 'indices': ii}]}], 'skins': [{'joints': list(range(1, len(J) + 1)), 'inverseBindMatrices': ibm, 'skeleton': 1}], 'accessors': acc, 'bufferViews': views, 'buffers': [{'byteLength': len(buf)}]}
    j = json.dumps(g, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); buf += b'\0' * (-len(buf) % 4)
    out = struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(buf)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(buf), 0x004E4942) + buf
    os.makedirs(OUT, exist_ok=True); open(os.path.join(OUT, name + '.glb'), 'wb').write(out); print(f'{name}: {len(m.F)} 三角形, {n} 頂點, {len(J)} 骨, {len(out) // 1024} KB')
