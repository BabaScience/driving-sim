# Turns the two CC BY car models in data/cars into light files for the game: public/cars/<kind>.bin/.json and pictures.
# blender -b --python tools/build-cars.py        Game axes: front -z, up y, metres, origin on the ground in the middle.
import bpy, math, os, json
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); R = ROOT + '/data/cars/'; OUT = ROOT + '/public/cars/'; os.makedirs(OUT, exist_ok=True)
S = .001 # the pack is drawn in millimetres
PACK = {'compact': ('Compact Body', 1.0), 'hatch': ('Hatchback Body', .96), 'wagon': ('Wagon Body', .93), 'sedan': ('Sedan Body', .93), 'minivan': ('minivan body', .93), 'suv': ('SUV Body', .9), 'offroad': ('Offroad Body', .95)}
AW, AH = 2048, 1024
def pixels(im, w, h): c = im.copy(); c.scale(w, h); p = np.zeros(w * h * 4, np.float32); c.pixels.foreach_get(p); bpy.data.images.remove(c); return p.reshape(h, w, 4)[::-1].copy()
def tex(m, sock): # the picture behind a socket, through whatever nodes stand between
    todo = [l.from_node for l in next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs[sock].links]
    while todo:
        n = todo.pop()
        if n.type == 'TEX_IMAGE': return n.image
        todo += [l.from_node for i in n.inputs for l in i.links]
def save(a, path, q=88):
    h, w = a.shape[:2]; o = bpy.data.images.new('o', w, h, alpha=False); o.colorspace_settings.name = 'Non-Color'; o.pixels.foreach_set(a[::-1].astype(np.float32).reshape(-1)); o.file_format = 'WEBP'; o.filepath_raw = path; o.save(quality=q); bpy.data.images.remove(o)
def tris(o, T, ratio=1.0):
    """positions, normals, uv, material name per triangle corner, in game axes"""
    me = o.data
    if ratio < 1:
        c = o.copy(); c.data = me.copy(); bpy.context.scene.collection.objects.link(c); d = c.modifiers.new('d', 'DECIMATE'); d.ratio = ratio; bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(c.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(c)
    me.calc_loop_triangles(); L = np.array([t.loops[:] for t in me.loop_triangles], int).reshape(-1, 3); M = np.array(T @ o.matrix_world); n = len(me.vertices)
    if np.linalg.det(M[:3, :3]) < 0: L = L[:, ::-1]
    L = L.reshape(-1); v = np.zeros(n * 3); me.vertices.foreach_get('co', v); vi = np.zeros(len(me.loops), int); me.loops.foreach_get('vertex_index', vi); p = (v.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3])[vi[L]]
    c = np.zeros(len(me.loops) * 3); me.corner_normals.foreach_get('vector', c); q = c.reshape(-1, 3)[L] @ np.linalg.inv(M[:3, :3]); q /= np.linalg.norm(q, axis=1, keepdims=True) + 1e-9
    u = np.zeros(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', u); u = u.reshape(-1, 2)[L]; u -= np.floor(u.reshape(-1, 3, 2).mean(1)).repeat(3, 0); u[:, 1] = 1 - u[:, 1]
    return p, q, np.clip(u, 0, 1)
def pack(kind, parts, lens, glass, img, orm, opt, plate, far):
    """parts: [(triangles, atlas box, wheel)]"""
    def weld(cols): # one row per different corner
        A = np.column_stack([np.round(c / s).astype(np.int64) for c, s in cols]); u, i, inv = np.unique(A, axis=0, return_index=True, return_inverse=True); return i, inv.reshape(-1)
    blob = b''; meta = {'lods': []}
    def put(a):
        nonlocal blob; at = len(blob); blob += a.tobytes(); blob += b'\0' * (-len(blob) % 8); return at
    def part(p, q, u, extra=None): 
        i, ix = weld([(p, .0004), (q, .04), (u, 1 / 4096)] + ([(extra, .001)] if extra is not None else [])); d = {'v': len(i), 'n': len(ix), 'p': put(p[i].astype(np.float32)), 'q': put(np.round(np.column_stack([q[i], np.zeros(len(i))]) * 127).astype(np.int8)), 'u': put(np.round(u[i] * 65535).astype(np.uint16)), 'i': put(ix.astype(np.uint32 if len(i) > 65535 else np.uint16))}
        if extra is not None: d['e'] = put(extra[i].astype(np.float32))
        return d
    for lod in (0, 1):
        P, Q, U, E = [], [], [], []
        for (o, T, box, wheel, ratio) in parts:
            if lod and ratio == 0: continue
            p, q, u = tris(o, T, ratio if lod else 1); x, y, w, h = box; P.append(p); Q.append(q); U.append(np.column_stack([(x + 1 + u[:, 0] * (w - 2)) / AW, (y + 1 + u[:, 1] * (h - 2)) / AH])); E.append(np.tile(np.array(wheel if wheel is not None else (0, 0, 0, 0), float), (len(p), 1)))
        for p, q, u in plate: P.append(p); Q.append(q); U.append(u); E.append(np.zeros((6, 4)))
        g = [tris(o, T) for o, T in glass]; G = [np.concatenate(k) for k in zip(*g)]; lp, lq, lu, le = [], [], [], []
        for o, T, side in lens: p, q, u = tris(o, T); lp.append(p); lq.append(q); lu.append(np.column_stack([(u[:, 0] + side) / 2, u[:, 1]]))
        lp, lq, lu = map(np.concatenate, (lp, lq, lu)); c = lp.reshape(-1, 3, 3).mean(1); uv = lu.reshape(-1, 3, 2).mean(1); col = opt[np.clip((uv[:, 1] * 1024).astype(int), 0, 1023), np.clip((uv[:, 0] * 2048).astype(int), 0, 2047)][:, :3] + .001
        # average over the triangle, because lamp glass has dark lines
        for k in range(3): v = (lu.reshape(-1, 3, 2)[:, k] + uv) / 2; col += opt[np.clip((v[:, 1] * 1024).astype(int), 0, 1023), np.clip((v[:, 0] * 2048).astype(int), 0, 2047)][:, :3]
        red = (col[:, 0] > 2.6 * col[:, 1]) & (col[:, 0] > 2 * col[:, 2]); amb = ~red & (col[:, 0] > 2 * col[:, 2]) & (col[:, 0] > 1.25 * col[:, 1]); white = ~red & ~amb; front = c[:, 2] < 0; right = c[:, 0] > 0; F = np.zeros((len(c), 4)); F[white & front, 0] = 1; F[red & ~front, 1] = 1
        for s in (0, 1):
            for f in (True, False):
                a = (front == f) & (right == bool(s)); hit = a & amb
                if not hit.any(): hit = a & ((red if not f else white)); x = np.abs(c[:, 0]); hit &= x > (np.quantile(x[hit], .6) if hit.any() else 0) # no orange glass here: the outer part blinks
                F[hit, 2 + s] = 1
        if lod == 0: print('LAMPS', kind, 'head', int(F[:, 0].sum()), 'tail', int(F[:, 1].sum()), 'left', int(F[:, 2].sum()), 'right', int(F[:, 3].sum()), 'amber', int(amb.sum()))
        P, Q, U, E = map(np.concatenate, (P, Q, U, E)); meta['lods'].append({'body': part(P, Q, U, E), 'glass': part(*G), 'lens': part(lp, lq, lu, F.repeat(3, 0))})
        if lod == 0: low = P[:, 1] < .62 * P[:, 1].max(); meta['len'] = float(np.ptp(P[:, 2])); meta['w'] = float(2 * np.quantile(np.abs(P[low, 0]), .999)); print('SIZE', kind, P.min(0).round(2), P.max(0).round(2), 'w', round(meta['w'], 2), 'tris', len(P) // 3)
        else: print('FAR', kind, len(P) // 3)
    open(OUT + kind + '.bin', 'wb').write(blob); json.dump(meta, open(OUT + kind + '.json', 'w')); save(img, OUT + kind + '.webp'); save(orm[::2, ::2], OUT + kind + '_m.webp', 90)
PW, PH = .52, .11
def plates(objs, T, box, fixed=None): # where a plate sits flat, front and back
    V, F = [], []
    for o in objs: p, _, _ = tris(o, T); F += [(len(V) + i, len(V) + i + 1, len(V) + i + 2) for i in range(0, len(p), 3)]; V += [Vector(q) for q in p]
    t = BVHTree.FromPolygons(V, F); out = []; x, y, w, h = box; U = np.array([[x + 2, y + h - 2], [x + w - 2, y + h - 2], [x + w - 2, y + 2], [x + 2, y + 2]]) / [AW, AH]
    for s, want, lo, hi in ((-1, .42, .3, .62), (1, .8, .42, 1.05)):
        best = None
        for hh in np.arange(lo, hi, .02):
            z = [(t.ray_cast(Vector((dx, hh + dy, s * 5)), Vector((0, 0, -s)))[0]) for dx in np.linspace(-PW / 2, PW / 2, 9) for dy in (-PH / 2, -PH / 4, 0, PH / 4, PH / 2)]
            if None in z: continue
            d = np.array([k.z * s for k in z]); far = max(v.z * s for v in V); cost = np.ptp(d) * 4 + abs(hh - want) * .35 + max(0, far - d.max() - .45) * 2
            if best is None or cost < best[0]: best = (cost, hh, d)
        _, hh, d = best; d = d.reshape(9, 5).max(0); lean = np.polyfit(np.linspace(-1, 1, 5), d, 1)[0]; up = (d - lean * np.linspace(-1, 1, 5)).max() + .012; zt, zb = up + lean, up - lean
        if fixed: hh, zt = fixed[0 if s < 0 else 1]; zb = zt
        q = [(-PW / 2 * s, hh - PH / 2, zb * s), (PW / 2 * s, hh - PH / 2, zb * s), (PW / 2 * s, hh + PH / 2, zt * s), (-PW / 2 * s, hh + PH / 2, zt * s)]; ix = [0, 1, 2, 0, 2, 3]
        out.append((np.array(q)[ix], np.tile([0., 0., s], (6, 1)), U[ix])); print('PLATE', 'front' if s < 0 else 'rear', round(hh, 2), 'depth spread', round(float(np.ptp(d)), 3))
    return out
def wheelAt(o, T): p, _, _ = tris(o, T); c = (p.min(0) + p.max(0)) / 2; return (*c, 2 if c[2] < 0 else 1)
def open_(f): bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=R + f); bpy.context.view_layer.update()
def paintmask(a, m): return (m[..., 1] < .2) & (m[..., 2] < .1) & (m[..., 0] > .5)
blank = lambda: (np.concatenate([np.full((AH, AW, 3), .06, np.float32), np.ones((AH, AW, 1), np.float32)], 2), np.concatenate([np.zeros((AH, AW, 1), np.float32), np.full((AH, AW, 1), .7, np.float32), np.zeros((AH, AW, 1), np.float32), np.ones((AH, AW, 1), np.float32)], 2))
PLATE = (1536, 912, 512, 112)
open_('milano95.glb'); lampsB = pixels(tex(bpy.data.materials['UCB_Lights_and_Glass'], 'Base Color'), 1024, 1024)
open_('generic_passenger_car_pack.glb'); D = bpy.data.objects; lamps = np.concatenate([pixels(tex(bpy.data.materials['Optics'], 'Base Color'), 1024, 1024), lampsB], 1); lamps[..., 3] = 1; save(lamps, OUT + 'lamps.webp')
wheels = [o for o in D if o.type == 'MESH' and o.name.startswith('Wheel')]
for kind, (name, k) in PACK.items():
    b = D[name]; kids = {n: next(c for c in b.children if n in c.name) for n in ('_Body_', '_Glass_', '_Optics_')}; m = b.matrix_world; a = Vector((m[0][2], m[1][2], 0)).normalized(); A = np.array([kids['_Body_'].matrix_world @ v.co for v in kids['_Body_'].data.vertices]); scale = m.to_scale()[0] ; k2 = k * S / scale
    turn = Matrix.Rotation(math.pi / 2 - math.atan2(a.y, a.x), 4, 'Z'); q = np.array([(turn @ Vector(p))[:] for p in A]); mid = (q.min(0) + q.max(0)) / 2; Zup = Matrix(((-1, 0, 0, 0), (0, 0, 1, 0), (0, 1, 0, 0), (0, 0, 0, 1))) # Blender front -y to game front -z
    T = Zup @ Matrix.Scale(k2, 4) @ Matrix.Translation((-mid[0], -mid[1], 0)) @ turn; hx, hy = (q.max(0) - q.min(0))[:2] / 2
    mine = [o for o in wheels if (lambda c: abs(c[0]) < hx * k2 and abs(c[2]) < hy * k2)(np.array(T @ (sum((o.matrix_world @ Vector(v) for v in o.bound_box), Vector()) / 8)))]
    img, orm = blank(); bm = kids['_Body_'].data.materials[0]; base, mr = pixels(tex(bm, 'Base Color'), 1024, 1024), pixels(tex(bm, 'Roughness'), 1024, 1024); pm = paintmask(base, mr); v = base[..., :3].max(2); ref = np.quantile(v[pm], .97); g = np.clip(v / ref, 0, 1) ** .5
    base[pm] = np.column_stack([g[pm]] * 3 + [np.ones(pm.sum())]); mr[..., 0] = pm; mr[pm, 1] = .34; mr[pm, 2] = .3; mr[~pm, 1] = np.maximum(mr[~pm, 1], .3); mr[..., 3] = 1; base[..., 3] = 1; img[:1024, :1024] = base; orm[:1024, :1024] = mr
    wm = next(o for o in mine if '_Wh' in o.name).data.materials[0]; w, r = pixels(tex(wm, 'Base Color'), 512, 512), pixels(tex(wm, 'Roughness'), 512, 512); w[..., 3] = 1; r[..., 0] = 0; r[..., 3] = 1; r[..., 2] *= .8; img[:512, 1024:1536] = w; orm[:512, 1024:1536] = r; px, py, pw, ph = PLATE; orm[py:py + ph, px:px + pw] = (0, .45, 0, 1)
    parts = [(kids['_Body_'], T, (0, 0, 1024, 1024), None, .24)] + [(o, T, (1024, 0, 512, 512) if '_Wh' in o.name else (0, 0, 1024, 1024), None, .22) for o in mine]; hubs = [wheelAt(o, T) for o in mine if '_Wh' in o.name]; parts = [(o, t, bx, (min(hubs, key=lambda c: np.hypot(c[0] - wheelAt(o, T)[0], c[2] - wheelAt(o, T)[2])) if i else None), rr) for i, (o, t, bx, _, rr) in enumerate(parts)]
    print('WHEELS', kind, len(hubs), [tuple(round(float(x), 2) for x in h) for h in hubs]); pack(kind, parts, [(kids['_Optics_'], T, 0)], [(kids['_Glass_'], T)], img, orm, lamps, plates([kids['_Body_']], T, PLATE), None)
open_('milano95.glb'); D = bpy.data.objects; O = [o for o in D if o.type == 'MESH']; T = Matrix(((0, -1, 0, 0), (0, 0, 1, 0), (-1, 0, 0, -.02), (0, 0, 0, 1))); has = lambda o, *n: any(k in o.name for k in n) # its front is +x
img, orm = blank(); M = bpy.data.materials
for mat, (x, y, s) in {'UCB_Interiors_2': (0, 0, 1024), 'RB1c_Tire_1k': (1024, 0, 512), 'UCB_BOTTOM': (1024, 512, 512)}.items():
    a, r = pixels(tex(M[mat], 'Base Color'), s, s), pixels(tex(M[mat], 'Roughness'), s, s); a[..., 3] = 1; r[..., 0] = 0; r[..., 3] = 1; img[y:y + s, x:x + s] = a; orm[y:y + s, x:x + s] = r
r = pixels(tex(M['Milano95_Bodymat'], 'Roughness'), 512, 512); trim = r[..., 0] < .5; img[:512, 1536:] = 1; orm[:512, 1536:] = (1, .34, .3, 1); img[:512, 1536:][trim] = (.09, .09, .095, 1); orm[:512, 1536:][trim] = (0, .6, 0, 1); px, py, pw, ph = PLATE; orm[py:py + ph, px:px + pw] = (0, .45, 0, 1)
boxes = {'Milano95_Bodymat': ((1536, 0, 512, 512), .3), 'UCB_Interiors_2': ((0, 0, 1024, 1024), .12), 'UCB_BOTTOM': ((1024, 512, 512, 512), .12), 'RB1c_Tire_1k': ((1024, 0, 512, 512), .16)}; parts = []
for o in O:
    m = o.data.materials[0].name
    if m not in boxes or has(o, 'Suspension'): continue
    parts.append((o, T, boxes[m][0], wheelAt(o, T) if 'WheelStock' in o.name else None, boxes[m][1]))
pack('milano', parts, [(o, T, 1) for o in O if has(o, 'Blinkers', 'Headlights_UCB', 'Taillights_Glass')], [(o, T) for o in O if has(o, 'Glass_Driver', 'Glass_Passanger', 'Glass_Rear', 'Glass_UCB_Lights', 'Windshield') and not has(o, 'Headlights', 'Taillights')], img, orm, lamps, plates([o for o in O if has(o, 'Body_Milano', 'Bumper_front_Mil', 'Bumper_rear_Mil', 'StockKit')], T, PLATE, ((.395, 1.945), (.755, 1.89))), None) # where the model had its own plates
