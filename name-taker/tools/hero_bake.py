"""圖生 3D 的高模 → 低模＋烘焙貼圖。用法：python hero_bake.py <高模 glb> <輸出資料夾> [三角形數] [貼圖邊長]"""
import sys, time, bpy, numpy as np
src, out = sys.argv[1:3]; TRIS = int(sys.argv[3]) if len(sys.argv) > 3 else 24000; RES = int(sys.argv[4]) if len(sys.argv) > 4 else 2048
HEIGHT = 1.90; t0 = time.time(); log = lambda *a: print(f'[{time.time() - t0:.0f}s]', *a, flush=True)
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src)
hi = [o for o in bpy.data.objects if o.type == 'MESH'][0]; bpy.context.view_layer.objects.active = hi; hi.select_set(True)
if hi.parent: hi.matrix_world = hi.matrix_world.copy(); mw = hi.matrix_world.copy(); hi.parent = None; hi.matrix_world = mw
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
P = np.empty(len(hi.data.vertices) * 3); hi.data.vertices.foreach_get('co', P); P = P.reshape(-1, 3); k = HEIGHT / np.ptp(P[:, 2]); P = (P - [0, 0, P[:, 2].min()]) * k
hi.data.vertices.foreach_set('co', P.ravel()); hi.data.update()
lo = hi.copy(); lo.data = hi.data.copy(); lo.name = 'low'; bpy.context.collection.objects.link(lo)
bpy.ops.object.select_all(action='DESELECT'); lo.select_set(True); bpy.context.view_layer.objects.active = lo
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=1e-5); bpy.ops.object.mode_set(mode='OBJECT')
while lo.data.uv_layers: lo.data.uv_layers.remove(lo.data.uv_layers[0])
if lo.data.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
import bmesh
def parts(me):
    """每個頂點屬於哪一塊相連的殼"""
    E = np.empty(len(me.edges) * 2, int); me.edges.foreach_get('vertices', E); E = E.reshape(-1, 2); L = np.arange(len(me.vertices))
    while True:
        m = np.minimum(L[E[:, 0]], L[E[:, 1]]); N = L.copy(); np.minimum.at(N, E[:, 0], m); np.minimum.at(N, E[:, 1], m); N = N[N]
        if (N == L).all(): return L
        L = N
md = lo.modifiers.new('r', 'REMESH'); md.mode = 'VOXEL'; md.voxel_size = .005; bpy.ops.object.modifier_apply(modifier='r'); log('重建', len(lo.data.polygons))
sm_ = lo.modifiers.new('s', 'SMOOTH'); sm_.iterations = 2; sm_.factor = .5; bpy.ops.object.modifier_apply(modifier='s')
for _ in range(3):
    n = len(lo.data.polygons)
    if n <= TRIS * 1.03: break
    md = lo.modifiers.new('d', 'DECIMATE'); md.ratio = TRIS / n; md.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d'); log('低模', n, '→', len(lo.data.polygons))
L = parts(lo.data); u, c = np.unique(L, return_counts=True); bad = np.isin(L, u[c < 40]); bm = bmesh.new(); bm.from_mesh(lo.data); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[bm.verts[i] for i in np.where(bad)[0]], context='VERTS'); bmesh.ops.triangulate(bm, faces=bm.faces[:]); bm.to_mesh(lo.data); bm.free(); log('殼', len(u), '刪小碎片點', bad.sum())
lo.data.polygons.foreach_set('use_smooth', np.ones(len(lo.data.polygons), bool))
import xatlas
me = lo.data; me.calc_loop_triangles(); V = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3); T = np.array([t.vertices[:] for t in me.loop_triangles]); TL = np.array([t.loops[:] for t in me.loop_triangles])
at = xatlas.Atlas(); at.add_mesh(V.astype('f4'), T.astype('u4')); co = xatlas.ChartOptions(); co.max_cost = 6.0; co.normal_deviation_weight = 1.0; co.max_iterations = 2; po = xatlas.PackOptions(); po.resolution = RES; po.padding = 4; po.bruteForce = False; at.generate(co, po); vm, ti, tuv = at[0]
ul = me.uv_layers.new(name='uv'); fl = np.zeros((len(me.loops), 2)); fl[TL.reshape(-1)] = tuv[ti.reshape(-1)]; ul.data.foreach_set('uv', fl.ravel()); log('UV 片數', at.chart_count, '使用率', round(float(at.utilization), 2))
me = lo.data; V = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3); me.calc_loop_triangles(); F = np.array([t.vertices[:] for t in me.loop_triangles]); LP = np.array([t.loops[:] for t in me.loop_triangles])
uv = np.empty(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', uv); UV = uv.reshape(-1, 2)[LP]
fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); vn = np.zeros_like(V); [np.add.at(vn, F[:, i], fn) for i in range(3)]; vn /= np.linalg.norm(vn, axis=1, keepdims=True) + 1e-12
me.normals_split_custom_set_from_vertices(vn.tolist())   # 跟匯出時的法線一致，凹凸貼圖才對得上
g = lambda q: np.stack([q[:, 0], q[:, 2], -q[:, 1]], 1)   # Blender → 遊戲座標（y 上、z 前）
np.savez(f'{out}/low.npz', V=g(V), F=F, UV=UV, N=g(vn)); np.save(f'{out}/hi.npy', g(P))
mat = hi.data.materials[0]; nt = mat.node_tree; bs = [x for x in nt.nodes if x.type == 'BSDF_PRINCIPLED'][0]; outn = [x for x in nt.nodes if x.type == 'OUTPUT_MATERIAL'][0]; imgs = [x for x in nt.nodes if x.type == 'TEX_IMAGE']; col = [x for x in imgs if x.image.colorspace_settings.name == 'sRGB'][0]; mr = [x for x in imgs if x is not col][0]
em = nt.nodes.new('ShaderNodeEmission'); s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = 1; s.render.threads_mode = 'AUTO'; s.render.bake.use_selected_to_active = True; s.render.bake.cage_extrusion = .012; s.render.bake.max_ray_distance = .03; s.render.bake.margin = 6
lm = bpy.data.materials.new('low'); lm.use_nodes = True; lo.data.materials.clear(); lo.data.materials.append(lm); tn = lm.node_tree.nodes.new('ShaderNodeTexImage'); lm.node_tree.nodes.active = tn
hi.select_set(True)
for name, node, kind in (('color', col, 'EMIT'), ('mr', mr, 'EMIT'), ('normal', None, 'NORMAL')):
    im = bpy.data.images.new(name, RES, RES, alpha=False); im.colorspace_settings.name = 'sRGB' if name == 'color' else 'Non-Color'; tn.image = im
    if node: nt.links.new(node.outputs['Color'], em.inputs['Color']); nt.links.new(em.outputs[0], outn.inputs['Surface'])
    else: nt.links.new(bs.outputs[0], outn.inputs['Surface'])
    bpy.ops.object.bake(type=kind); im.filepath_raw = f'{out}/{name}.png'; im.file_format = 'PNG'; im.save(); log('烤', name)
