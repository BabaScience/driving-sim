# Turns Microsoft Rocketbox people (MIT) into light files for the game: one picture and one set of baked poses each.
# blender -b --python tools/build-people.py -- <name> <walk> <out index>      (needs data/rocketbox, see README)
import bpy, sys, os, json, glob
import numpy as np
from mathutils import Matrix
name, walk, idx = sys.argv[sys.argv.index('--') + 1:]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); R = ROOT + '/data/rocketbox/'; OUT = ROOT + '/public/people/'; os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
def imp(p):
    b = set(bpy.data.objects); bpy.ops.import_scene.fbx(filepath=p); return [o for o in bpy.data.objects if o not in b]
objs = imp(R + f'Avatars/Adults/{name}/Export/{name}.fbx'); arm = next(o for o in objs if o.type == 'ARMATURE'); mesh = max((o for o in objs if o.type == 'MESH'), key=lambda o: len(o.data.polygons)); g = name[0].lower()
def rig(p): return next(o for o in imp(p) if o.type == 'ARMATURE')
W = rig(R + f'Animations/all_animations_max_motextr_xy/{g}_{walk}.max.fbx'); I = rig(R + f'Animations/all_animations_max_motextr_static/{g}_idle_neutral_01.max.fbx')
sc = bpy.context.scene; FACE = ('Eye', 'Jaw', 'Lip', 'lip', 'Tongue', 'Mouth', 'Masseter', 'Caninus', 'Cheek', 'brow', 'Nose')
def follow(src):
    for b in arm.pose.bones:
        for c in list(b.constraints): b.constraints.remove(c)
        if any(k in b.name for k in FACE) or b.name not in src.pose.bones: continue
        c = b.constraints.new('COPY_ROTATION'); c.target = src; c.subtarget = b.name
        if b.name == 'Bip01 Pelvis' or b.parent is None: c = b.constraints.new('COPY_LOCATION'); c.target = src; c.subtarget = b.name
# the far version keeps the same person with far fewer faces
far = mesh.copy(); far.data = mesh.data.copy(); sc.collection.objects.link(far); d = far.modifiers.new('few', 'DECIMATE'); d.ratio = 1300 / max(1300, len(far.data.polygons)); bpy.context.view_layer.objects.active = far
with bpy.context.temp_override(object=far, active_object=far): bpy.ops.object.modifier_move_to_index(modifier='few', index=0); bpy.ops.object.modifier_apply(modifier='few')
rect = {'body': (0, 0, 1024, 1024), 'head': (1024, 0, 640, 640), 'opacity': (1024, 640, 384, 384)}; AW, AH = 1664, 1024
def layout(o):
    me = o.data; me.calc_loop_triangles(); L = np.array([t.loops[:] for t in me.loop_triangles]).reshape(-1); mi = np.repeat([t.material_index for t in me.loop_triangles], 3); vi = np.array([l.vertex_index for l in me.loops]); uv = np.zeros(len(me.loops) * 2); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); mats = [next(k for k in rect if k in m.name) for m in me.materials]
    P = np.zeros((len(L), 2)); T = uv[L] - np.floor(uv[L] - 1e-6 * 0) if uv.min() < -.01 or uv.max() > 1.01 else uv[L]
    for i, k in enumerate(mats): x, y, w, h = rect[k]; s = mi == i; P[s, 0] = (x + 1 + T[s, 0] * (w - 2)) / AW; P[s, 1] = (y + 1 + (1 - T[s, 1]) * (h - 2)) / AH # v counts from the top
    key = np.column_stack([vi[L], np.round(P * 65535).astype(int)]); u, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.reshape(-1); return u[:, 0], u[:, 1:3].astype(np.uint16), inv.astype(np.uint16), L
def pose(o, V, IX, L):
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); m = e.to_mesh(); n = len(m.vertices); a = np.zeros(n * 3); m.vertices.foreach_get('co', a); b = np.zeros(len(m.loops) * 3); m.corner_normals.foreach_get('vector', b); M = np.array(e.matrix_world); e.to_mesh_clear(); p = a.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]; b = b.reshape(-1, 3)[L]; q = np.column_stack([np.bincount(IX, b[:, c], len(V)) for c in range(3)]) @ M[:3, :3].T; q /= np.linalg.norm(q, axis=1, keepdims=True) + 1e-9
    flip = lambda v: np.column_stack([-v[:, 0], v[:, 2], v[:, 1]]) # Blender faces -y, the game faces -z
    return flip(p)[V], flip(q)
LOD = [(o, *layout(o)) for o in (mesh, far)]
# hair locks take their light from the head below them: their own directions are random and look like black stripes
def lit(p, UV): U = UV / 65535 * [AW, AH]; h = np.where((U[:, 0] > 1024) & (U[:, 1] > 640))[0]; s = np.where((U[:, 0] > 1024) & (U[:, 1] < 340))[0]; return h, s[np.array([np.argmin(((p[s] - v) ** 2).sum(1)) for v in p[h]], int)] if len(h) else h
frames = [[], []]; root = []
for src, n in ((W, 20), (I, 12)):
    follow(src); f0, f1 = src.animation_data.action.frame_range
    for i in range(n):
        f = f0 + (f1 - f0) * i / n; sc.frame_set(int(f), subframe=f - int(f)); bpy.context.view_layer.update(); root.append(np.array(arm.matrix_world @ arm.pose.bones['Bip01 Pelvis'].head))
        for k, (o, V, _, IX, L) in enumerate(LOD): frames[k].append(pose(o, V, IX, L))
    sc.frame_set(int(f1)); bpy.context.view_layer.update(); root.append(np.array(arm.matrix_world @ arm.pose.bones['Bip01 Pelvis'].head)); secs = (f1 - f0) / sc.render.fps
    if src is W: wsec = secs
travel = root[20] - root[0]; print('ROOT', name, 'travel', travel.round(3), 'secs', round(wsec, 2), 'pelvis', root[0].round(3))
step = np.array([-travel[0], 0, travel[1]]); blob = b''; meta = {'name': name, 'walk': 20, 'idle': 12, 'stride': float(np.linalg.norm(step)), 'secs': wsec, 'lods': []}
ip = np.array([-root[21][0], 0, root[21][1]]); w0 = np.array([-root[0][0], 0, root[0][1]]); floor = [min(p[:, 1].min() for p, _ in frames[0][:20]), min(p[:, 1].min() for p, _ in frames[0][20:])]
for k, (o, V, UV, IX, _) in enumerate(LOD):
    A = []
    h, s = lit(frames[k][0][0], UV)
    for i, (p, q) in enumerate(frames[k]):
        q[h] = q[s]
        p = p - (w0 + step * i / 20 if i < 20 else ip) - [0, floor[i >= 20], 0]; q = np.where(np.linalg.norm(q, axis=1, keepdims=True) < .5, [0, 1, 0], q); o1 = q / np.abs(q).sum(1, keepdims=True); xy = np.where(o1[:, 1:2] < 0, (1 - np.abs(o1[:, [2, 0]])) * np.where(o1[:, [0, 2]] >= 0, 1, -1), o1[:, [0, 2]]); c = np.clip(np.round(xy * 127 + 128), 0, 255).astype(np.int32); A.append(np.column_stack([np.clip(np.round(p * 12000), -32767, 32767).astype(np.int16), (c[:, 0] + c[:, 1] * 256 - 32768).astype(np.int16)]))
    A = np.array(A, np.int16); meta['lods'].append({'verts': len(V), 'tris': len(IX) // 3, 'at': len(blob)}); blob += A.tobytes() + UV.tobytes() + IX.tobytes(); blob += b'\0' * (-len(blob) % 8)
    if k == 0: print('SIZE', name, A[..., :3].min((0, 1)) / 12000, A[..., :3].max((0, 1)) / 12000)
open(f'{OUT}{idx}.bin', 'wb').write(blob); json.dump(meta, open(f'{OUT}{idx}.json', 'w'))
for kind, scale in (('color', 1), ('normal', .5)):
    w, h = int(AW * scale), int(AH * scale); at = np.zeros((h, w, 4), np.float32); at[:] = (.5, .5, 1, 1)
    for k, (x, y, rw, rh) in rect.items():
        fs = [p for p in glob.glob(R + f'Avatars/Adults/{name}/Textures/*_{k}_{kind}.tga')]
        if not fs: continue
        im = bpy.data.images.load(fs[0]); im.colorspace_settings.name = 'Non-Color'; im.alpha_mode = 'CHANNEL_PACKED'; x, y, rw, rh = (int(v * scale) for v in (x, y, rw, rh)); im.scale(rw, rh); px = np.zeros(rw * rh * 4, np.float32); im.pixels.foreach_get(px); at[y:y + rh, x:x + rw] = px.reshape(rh, rw, 4)[::-1]
        if k == 'opacity' and kind == 'color': # hair colour spreads under the see-through part, or its edges turn black
            B = at[y:y + rh, x:x + rw]; al = B[..., 3:4].copy(); w0 = (al > .8).astype(np.float32); lv = [(B[..., :3] * w0, w0)]
            while lv[-1][0].shape[0] > 3: c, q = lv[-1]; lv.append(tuple(v.reshape(v.shape[0] // 2, 2, v.shape[1] // 2, 2, -1).sum((1, 3)) for v in (c, q)))
            col = lv[-1][0] / np.maximum(lv[-1][1], 1e-6)
            for c, q in lv[-2::-1]: up = col.repeat(2, 0).repeat(2, 1); col = np.where(q > 0, c / np.maximum(q, 1e-6), up)
            B[..., :3] = B[..., :3] * w0 + col * (1 - w0); B[..., 3:4] = np.maximum(al, .03) # never fully clear: the file format drops colour there
        if k != 'opacity': at[y:y + rh, x:x + rw, 3] = 1
    o = bpy.data.images.new(kind, w, h, alpha=True); o.colorspace_settings.name = 'Non-Color'; o.alpha_mode = 'CHANNEL_PACKED'; o.pixels.foreach_set(at[::-1].reshape(-1)); o.file_format = 'WEBP'; o.filepath_raw = f'{OUT}{idx}_{kind}.webp'; o.save(quality=86)
print('DONE', name)
