import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Seg } from './physics.ts'
import { leaves, sign, busSign, plate, stopWord, canvas, rng } from './textures.ts'
import { merge, box, PAINTS } from './carmodel.ts'
import { Priority } from './priority.ts'
import { loadCars, CAR_PARTS, KINDS, type CarShape, type Kind } from './cars.ts'
import { terrain, loadTerrain, subdivide, drape, noise } from './terrain.ts'
import { buildHouses, type Shop } from './buildings.ts'
import { blend, landcover, facade, chunk, dress, woodland, Grass, leafy, worn } from './scenery.ts'

type P2 = [number, number]
interface Road { id: number; name: string; kind: string; one: boolean; lanes: number; w: number; nodes: number[]; pts: P2[] }
interface Poly { o: P2[]; h: P2[][] }
interface MapData { woods?: unknown[]; half: number; road: Poly[]; land: Poly[]; walk: Poly[]; green: Poly[]; roads: Road[]; buildings: { pts: P2[]; levels: number; kind: string }[]; signals: Pt[]; stops: Pt[]; yields: Pt[]; crossings: Pt[]; trees: Pt[]; lamps: Pt[]; stopsBus: Pt[] }
interface Pt { id: number; p: P2; dir: string }
export interface Signal { id: number; p: P2; dir: P2; w: number; group: number; mats: THREE.MeshStandardMaterial[]; state: 'red' | 'yellow' | 'green' }
export interface Rule { kind: 'stop' | 'yield' | 'noentry'; p: P2; dir: P2; w: number }
export interface Target { name: string; x: number; z: number; yaw: number; len: number; w: number }
interface Edge { to: number; road: Road; dir: P2; len: number }
const KERB = 0.12, RES = 4
export const YARD = { x: 1500, z: 0 }
export const TARGETS: Record<string, Target> = {
  bay: { name: 'bay', x: YARD.x - 8.75, z: -25, yaw: 0, len: 5, w: 2.5 },
  parallel: { name: 'parallel', x: YARD.x - 14.5, z: 26.9, yaw: Math.PI / 2, len: 7.2, w: 2.2 },
}
/** Yard ramp: 12% up, flat top, then down */
function rampHeight(lx: number, lz: number) { if (Math.abs(lx - 40) > 4) return 0; const d = 24 - lz; if (d < 0) return 0; if (d < 22) return d * 0.12; if (d < 30) return 2.64; if (d < 52) return 2.64 - (d - 30) * 0.12; return 0 }

const canvasM = () => sign('metro')
export class World {
  group = new THREE.Group(); signals: Signal[] = []; rules: Rule[] = []; priority!: Priority; segs = new Map<number, Seg[]>(); dyn: Seg[] = []
  map!: MapData; adj = new Map<number, Edge[]>(); pos = new Map<number, P2>(); wet = 0; night = 0
  private grid!: Uint8Array; private N = 0; private lights: THREE.Object3D[] = []; private emissive: { m: THREE.MeshStandardMaterial; k: number }[] = []
  private asphaltMats: THREE.MeshStandardMaterial[] = []; clock = 0; shapes!: Record<Kind, CarShape>; places!: { shops: Shop[]; bus: { n: string; p: P2 }[]; bays: [number, number, number, number, number][]; metro: P2 }
  start = { x: 26, z: -71, yaw: 0.8 }

  // ---- ground queries
  private cell(x: number, z: number, c: number) { const i = Math.floor((x + this.map.half) * RES), j = Math.floor((z + this.map.half) * RES); if (i < 0 || j < 0 || i >= this.N || j >= this.N) return 0; return this.grid[(j * this.N + i) * 2 + c] }
  isRoad(x: number, z: number) { return x > 1000 || this.cell(x, z, 0) > 127 }
  isBuilding(x: number, z: number) { return this.cell(x, z, 1) > 100 }
  height = (x: number, z: number) => {
    if (x > 1000) return rampHeight(x - YARD.x, z - YARD.z)
    const fx = (x + this.map.half) * RES - .5, fz = (z + this.map.half) * RES - .5, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, N = this.N
    const base = terrain(x, z); if (i < 0 || j < 0 || i >= N - 1 || j >= N - 1) return base
    const g = this.grid, a = (j * N + i) * 2, b = a + N * 2
    const r = (g[a] * (1 - u) + g[a + 2] * u) * (1 - v) + (g[b] * (1 - u) + g[b + 2] * u) * v
    let hole = 0; for (const [cx, cz, q, d] of this.dips.get(Math.floor(x / 4) * 1000 + Math.floor(z / 4)) || []) { const e = Math.hypot(x - cx, z - cz) / q; if (e < 1) hole += d * (1 - e * e) * (1 - e * e) }
    return base - hole + KERB * (1 - r / 255) + (noise(x * 1.1, z * 1.1) + noise(x * .37, z * .37) * 2 - 1.5) * .0055 // slightly uneven tarmac
  }
  /** Manhole covers, drains and repairs you can feel through the wheels */
  private dips = new Map<number, [number, number, number, number][]>()
  dip(x: number, z: number, r: number, depth: number) { for (let i = Math.floor((x - r) / 4); i <= Math.floor((x + r) / 4); i++) for (let j = Math.floor((z - r) / 4); j <= Math.floor((z + r) / 4); j++) { const k = i * 1000 + j, l = this.dips.get(k); l ? l.push([x, z, r, depth]) : this.dips.set(k, [[x, z, r, depth]]) } }
  grip = (x: number, z: number) => (x > 1000 || this.cell(x, z, 0) > 60 ? 1 : 0.8) * (1 - .28 * this.wet)
  private key(x: number, z: number) { return (Math.floor(x / 8) + 1000) * 4096 + Math.floor(z / 8) + 1000 }
  addSeg(ax: number, az: number, bx: number, bz: number) { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 4), s = { ax, az, bx, bz }; let last = -1; for (let i = 0; i <= n; i++) { const k = this.key(ax + (bx - ax) * i / n, az + (bz - az) * i / n); if (k !== last) { const l = this.segs.get(k); l ? l.push(s) : this.segs.set(k, [s]); last = k } } }
  addBox(x: number, z: number, yaw: number, w: number, l: number, to?: Seg[]) { const s = Math.sin(yaw), c = Math.cos(yaw), q = [[-w / 2, l / 2], [w / 2, l / 2], [w / 2, -l / 2], [-w / 2, -l / 2]].map(([r, f]) => [x + s * f + c * r, z - c * f + s * r]); for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; to ? to.push({ ax: a[0], az: a[1], bx: b[0], bz: b[1] }) : this.addSeg(a[0], a[1], b[0], b[1]) } }
  contacts = (x: number, z: number) => { const o: Seg[] = []; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const l = this.segs.get(this.key(x + i * 8, z + j * 8)); if (l) for (const s of l) if (!o.includes(s)) o.push(s) } for (const s of this.dyn) if (Math.hypot(s.ax - x, s.az - z) < 8) o.push(s); return o }
  private air!: { trees: number[][]; n: number }; private coverB!: Uint8Array
  /** What the aerial photo shows here: 1 green, 2 bare earth, 3 paved */
  cover(x: number, z: number) { const n = this.air.n, i = Math.floor((x + this.map.half) / 2), j = Math.floor((z + this.map.half) / 2); return i < 0 || j < 0 || i >= n || j >= n ? 1 : this.coverB[j * n + i] }
  private cells = new Map<number, [Road, number][]>()
  private index() { for (const r of this.map.roads) for (let i = 1; i < r.pts.length; i++) { const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 12) || 1; let last = 1e9; for (let k = 0; k <= n; k++) { const c = this.cellOf(ax + (bx - ax) * k / n, az + (bz - az) * k / n); if (c === last) continue; last = c; const l = this.cells.get(c); l ? l.push([r, i]) : this.cells.set(c, [[r, i]]) } } }
  private cellOf(x: number, z: number) { return (Math.floor(x / 40) + 200) * 1000 + Math.floor(z / 40) + 200 }
  nearest(x: number, z: number) { let best = 1e9, road: Road | null = null, dir: P2 = [0, -1], side = 0; for (let ring = 0; ring < 30 && best > (ring - 1.3) * 40; ring++) for (let u = -ring; u <= ring; u++) for (let v = -ring; v <= ring; v += Math.abs(u) === ring ? 1 : 2 * ring || 1) for (const [r, i] of this.cells.get(this.cellOf(x + u * 40, z + v * 40)) || []) { const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i], dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L)), ex = x - ax - dx * t, ez = z - az - dz * t, d = Math.hypot(ex, ez); if (d < best) { best = d; road = r; const l = Math.sqrt(L); dir = [dx / l, dz / l]; side = (-ex * dir[1] + ez * dir[0]) } } return { road, dist: best, dir, side } }

  async load() {
    const cars = loadCars(), [map, places, air] = await Promise.all(['./map.json', './places.json', './aerial.json'].map(async u => (await fetch(u)).json())); this.shapes = await cars; await loadTerrain(); this.map = map; this.places = places; const M = this.map; this.air = air; this.coverB = Uint8Array.from(atob(air.cover), c => c.charCodeAt(0)); for (const b of M.buildings as (MapData['buildings'][0] & { id: number; roof?: number[] })[]) { const q = air.levels[b.id + ':' + Math.round(b.pts[0][0])]; if (q) { b.levels = q[0]; b.roof = q.slice(1) } }
    // touching houses share a wall line: draw each a few centimetres apart so the walls do not flicker
    M.buildings.forEach((b, i) => { const n = b.pts.length, x = b.pts.reduce((v, p) => v + p[0], 0) / n, z = b.pts.reduce((v, p) => v + p[1], 0) / n, k = .02 + i % 7 * .012; b.pts = b.pts.map(p => { const d = Math.hypot(p[0] - x, p[1] - z) || 1; return [p[0] - (p[0] - x) / d * k, p[1] - (p[1] - z) / d * k] as P2 }) }); this.index()
    this.N = M.half * 2 * RES
    { const N = this.N, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d', { willReadFrequently: true })!
      const path = (l: P2[][]) => { g.beginPath(); for (const p of l) { p.forEach(([x, z], i) => g[i ? 'lineTo' : 'moveTo']((x + M.half) * RES, (z + M.half) * RES)); g.closePath() } g.fill('evenodd') }
      g.fillStyle = '#000'; g.fillRect(0, 0, N, N); g.globalCompositeOperation = 'lighter'; g.fillStyle = '#f00'; for (const p of M.road) path([p.o, ...p.h]); g.fillStyle = '#0f0'; for (const b of M.buildings) path([b.pts])
      this.grid = new Uint8Array(N * N * 2); for (let y = 0, o = 0; y < N; y += 512) { const h = Math.min(512, N - y), d = g.getImageData(0, y, N, h).data; for (let i = 0; i < d.length; i += 4) { this.grid[o++] = d[i]; this.grid[o++] = d[i + 1] } } c.width = c.height = 1 }
    for (const r of M.roads) r.nodes.forEach((n, i) => { this.pos.set(n, r.pts[i]) })
    for (const r of M.roads) for (let i = 1; i < r.nodes.length; i++) { this.link(r.nodes[i - 1], r.nodes[i], r); if (!r.one) this.link(r.nodes[i], r.nodes[i - 1], r) }
    this.ground(); buildHouses(M.buildings, this.places.shops, { group: this.group, many: (g, m, l, c, k, low) => this.many(g, m, l, c, k, true, low), addSeg: (a, b, c, d) => this.addSeg(a, b, c, d), photo: this.photo, roadNear: (x, z) => this.nearest(x, z).dist, night: this.emissive }); this.paint(); this.furniture(); this.parked(); this.plants()
    const w = this; dress({ group: this.group, map: M, isRoad: (x, z) => w.isRoad(x, z), isBuilding: (x, z) => w.isBuilding(x, z), addSeg: (a, b, c, d) => w.addSeg(a, b, c, d), addBox: (x, z, y, a, b) => w.addBox(x, z, y, a, b), many: (g, m, l, c = true, k) => w.many(g, m, l, c, k), photo: this.photo, flat: (p, y, m, a, b) => w.flat(p, y, m, a, b), near: (x, z, d) => w.near(x, z, d), dip: (x, z, r, d) => w.dip(x, z, r, d) }, this.bins, this.bikes); this.horizon(); this.yard()
    drape(this.group)
    for (const o of [...this.group.children]) if (o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh) && o.position.lengthSq() === 0 && o.geometry.attributes.position.count > 6000 && !this.lights.includes(o)) { this.group.remove(o); for (const m of chunk(o, o.userData.from ? 90 : 160)) this.group.add(m) }
    this.join(); for (const o of this.group.children) if (o.userData.cell) this.blocks.push(o)
    this.grass = new Grass({ group: this.group, isBuilding: (x: number, z: number) => w.isBuilding(x, z), near: (x: number, z: number, d: number) => w.near(x, z, d) || w.cover(x, z) !== 1 } as never); this.group.add(this.grass.mesh)
    const H = M.half - 1; for (const [a, b, c, d] of [[-H, -H, H, -H], [H, -H, H, H], [H, H, -H, H], [-H, H, -H, -H]]) this.addSeg(a, b, c, d)
    this.group.traverse(o => { if (o instanceof THREE.Mesh) o.matrixAutoUpdate = false; o.updateMatrix() })
  }
  /** Fixed single objects of one material become one mesh per map block: far fewer things to draw */
  private join() {
    this.group.updateMatrixWorld(true); const keep = new Set<THREE.Object3D>(Object.values(this.markers)), B = new Map<string, THREE.Mesh[]>(), C = 120
    this.group.traverse(o => { if (!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh || keep.has(o) || !o.visible || o.userData.cell || Array.isArray(o.material) || o.children.length) return; const g = o.geometry as THREE.BufferGeometry; if (!g.boundingSphere) g.computeBoundingSphere(); const s = g.boundingSphere!.clone().applyMatrix4(o.matrixWorld); if (s.radius > 60 || s.center.x > this.map.half + 100) return; const k = [o.material.uuid, o.castShadow, o.receiveShadow, Object.keys(g.attributes).sort().join(), Math.floor(s.center.x / C), Math.floor(s.center.z / C), s.radius < 3].join(); const l = B.get(k); l ? l.push(o) : B.set(k, [o]) })
    for (const l of B.values()) { const s = new THREE.Box3(), parts = l.map(o => { const q = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); q.applyMatrix4(o.matrixWorld); q.morphAttributes = {}; return q }), g = l.length > 1 ? mergeGeometries(parts) : parts[0]; if (!g) continue; const small = l.every(o => o.geometry.boundingSphere!.radius * o.matrixWorld.getMaxScaleOnAxis() < 3), m = new THREE.Mesh(g, l[0].material); m.castShadow = l[0].castShadow; m.receiveShadow = l[0].receiveShadow; m.renderOrder = l[0].renderOrder; g.computeBoundingBox(); s.copy(g.boundingBox!); const c = s.getCenter(new THREE.Vector3()); m.userData = small ? { cell: [c.x, c.z], near: 230 + s.getSize(new THREE.Vector3()).length() / 2 } : { cell: [c.x, c.z] }; for (const o of l) o.removeFromParent(); this.group.add(m) }
  }
  private grass?: Grass; private blocks: THREE.Object3D[] = []; private bins: { x: number; z: number; yaw: number }[] = []; private bikes: { x: number; z: number; yaw: number }[] = []
  /** Road or pavement within d metres? */
  near(x: number, z: number, d: number) { for (let i = 0; i < 8; i++) if (this.isRoad(x + Math.cos(i * .785) * d, z + Math.sin(i * .785) * d)) return true; return this.isRoad(x, z) }
  private link(a: number, b: number, road: Road) { const p = this.pos.get(a)!, q = this.pos.get(b)!, len = Math.hypot(q[0] - p[0], q[1] - p[1]); if (len < .05) return; const e = { to: b, road, len, dir: [(q[0] - p[0]) / len, (q[1] - p[1]) / len] as P2 }; const l = this.adj.get(a); l ? l.push(e) : this.adj.set(a, [e]) }
  private junction(id: number) { return new Set([...(this.adj.get(id) || []).map(e => e.to), ...[...this.adjIn(id)]]).size > 2 }
  private inn?: Map<number, number[]>
  private adjIn(id: number) { if (!this.inn) { this.inn = new Map(); for (const [a, l] of this.adj) for (const e of l) { const q = this.inn.get(e.to); q ? q.push(a) : this.inn.set(e.to, [a]) } } return this.inn.get(id) || [] }

  private tl = new THREE.TextureLoader()
  /** Material from photographed surfaces (Poly Haven, CC0). size = metres per repeat. */
  photo = (name: string, size: number, o: THREE.MeshStandardMaterialParameters = {}) => { const t = (k: string, srgb = false) => { const x = this.tl.load(`./tex/${name}_${k}.jpg`); x.wrapS = x.wrapT = THREE.RepeatWrapping; x.repeat.setScalar(1 / size); x.anisotropy = 8; if (srgb) x.colorSpace = THREE.SRGBColorSpace; return x }; return new THREE.MeshStandardMaterial({ map: t('d', true), normalMap: t('n'), roughnessMap: t('r'), roughness: 1, ...o }) }
  private flat(polys: Poly[], y: number, m: THREE.Material, max = 6, vary = .3) {
    const gs = polys.map(p => { const v = (l: P2[]) => l.map(([x, z]) => new THREE.Vector2(x, -z)); const s = new THREE.Shape(v(p.o)); s.holes.push(...p.h.map(h => new THREE.Path(v(h)))); const g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2); g.translate(0, y, 0); return subdivide(g, max) }); if (!gs.length) return
    const n = gs.reduce((a, g) => a + g.attributes.position.count, 0), P = new Float32Array(n * 3), U = new Float32Array(n * 2), K = new Float32Array(n * 3), N = new Float32Array(n * 3); let k = 0
    for (const g of gs) { const q = g.attributes.position.array; for (let i = 0; i < q.length; i += 3, k++) { const x = q[i], z = q[i + 2], c = 1 - vary / 2 + vary * (noise(x * .06 + 40, z * .06) * .6 + noise(x * .23, z * .23 + 9) * .4) - vary * .1, sx = terrain(x + 2, z) - terrain(x - 2, z), sz = terrain(x, z + 2) - terrain(x, z - 2), l = Math.hypot(sx, 4, sz); P.set([x, q[i + 1], z], k * 3); U.set([x, -z], k * 2); K.set([c, c, c], k * 3); N.set([-sx / l, 4 / l, -sz / l], k * 3) } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setAttribute('color', new THREE.BufferAttribute(K, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); m.vertexColors = true; const o = new THREE.Mesh(g, m); o.receiveShadow = true; this.group.add(o); return o
  }
  private ground() {
    const M = this.map, tar = blend(this.photo('asphalt', 3.1, { normalScale: new THREE.Vector2(.6, .6) }), .3, [.6, .605, .625], undefined, .85); this.asphaltMats.push(tar)
    const grs = this.photo('grass', 3.6, { color: new THREE.Color(.95, 1.3, 1.02) }); { const n = this.air.n, d = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) { d[i * 4 + this.coverB[i] - 1] = 255; d[i * 4 + 3] = 255 } const t = new THREE.DataTexture(d, n, n); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; landcover(grs, t, tar.map!, M.half) }
    const pav = blend(this.photo('paver', 2.4, { color: new THREE.Color(1.3, 1.27, 1.22) }), .7), kerb = new THREE.MeshStandardMaterial({ color: 0xb9b5aa, roughness: .9, side: THREE.DoubleSide })
    this.flat(M.road, 0, tar, 5, .34); this.flat(M.land, KERB, grs, 10, .5); this.flat((M as unknown as { water: P2[][] }).water.map(o => ({ o, h: [] })), KERB + .02, new THREE.MeshStandardMaterial({ color: 0x3d4a3a, roughness: .08, metalness: .1, envMapIntensity: 1.2 }), 12, .15); this.flat(M.walk, KERB + .03, pav, 5, .24)
    const v: number[] = [] // kerb stones: a face and a flat top
    for (const p of M.road) for (const ring of [p.o, ...p.h]) for (const [[ax, az], [bx, bz]] of ring.flatMap((p0, i) => { const p1 = ring[(i + 1) % ring.length], n = Math.ceil(Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) / 5) || 1; return Array.from({ length: n }, (_, k) => [0, 1].map(e => [p0[0] + (p1[0] - p0[0]) * (k + e) / n, p0[1] + (p1[1] - p0[1]) * (k + e) / n] as P2)) })) { if (Math.hypot(ax - bx, az - bz) < .01 || Math.abs(ax) > M.half - 1 && Math.abs(bx) > M.half - 1 || Math.abs(az) > M.half - 1 && Math.abs(bz) > M.half - 1) continue
      const L = Math.hypot(bx - ax, bz - az), s = this.isRoad((ax + bx) / 2 - (bz - az) / L * .5, (az + bz) / 2 + (bx - ax) / L * .5) ? -1 : 1, nx = -(bz - az) / L * .16 * s, nz = (bx - ax) / L * .16 * s, h = KERB + .036
      v.push(ax, -.01, az, bx, -.01, bz, bx, h, bz, ax, -.01, az, bx, h, bz, ax, h, az, ax, h, az, bx, h, bz, bx + nx, h, bz + nz, ax, h, az, bx + nx, h, bz + nz, ax + nx, h, az + nz) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); const nn = g.attributes.normal; for (let i = 0; i < nn.count; i++) if (nn.getY(i) < -.5) nn.setXYZ(i, 0, 1, 0)
    const k = new THREE.Mesh(g, kerb); k.receiveShadow = true; this.group.add(k)
const far = new THREE.PlaneGeometry(6000, 6000, 100, 100).rotateX(-Math.PI / 2); far.translate(0, -1.6, 0); const fm = new THREE.Mesh(far, new THREE.MeshStandardMaterial({ color: 0x7b7a58, roughness: 1 })); this.group.add(fm)
  }
  /** Direction of travel where a sign or light stands */
  private approach(n: Pt): { dir: P2; w: number; road: Road } | null {
    const roads = this.map.roads.filter(r => r.nodes.includes(n.id)); const r = roads.find(q => q.kind !== 'service') || roads[0]; if (!r) return null
    const i = r.nodes.indexOf(n.id), a = r.pts[Math.max(0, i - 1)], b = r.pts[Math.min(r.pts.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; let d: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]
    if (n.dir === 'backward') d = [-d[0], -d[1]]
    else if (!r.one && n.dir !== 'forward') { const dist = (s: number) => { let l = 0; for (let k = i; k >= 0 && k < r.nodes.length; k += s) { if (k !== i) l += Math.hypot(r.pts[k][0] - r.pts[k - s][0], r.pts[k][1] - r.pts[k - s][1]); if (k !== i && this.junction(r.nodes[k])) return l } return 1e9 }; if (dist(-1) < dist(1)) d = [-d[0], -d[1]] }
    return { dir: d, w: r.w, road: r }
  }
  private decal(list: number[], x: number, z: number, d: P2, along: number, across: number, y = .012) { const [dx, dz] = d, rx = -dz, rz = dx, a = along / 2, c = across / 2, q = [[-a, -c], [a, -c], [a, c], [-a, c]].map(([f, s]) => [x + dx * f + rx * s, y, z + dz * f + rz * s]); list.push(...q[0], ...q[2], ...q[1], ...q[0], ...q[3], ...q[2]) }
  private paintMesh(v: number[], color = 0xdfddd3) { const raw = new THREE.BufferGeometry(); raw.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); const g = subdivide(raw, 2.5), n = new Float32Array(g.attributes.position.count * 3); for (let i = 1; i < n.length; i += 3) n[i] = 1; g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); const u = new Float32Array(n.length / 3 * 2); for (let i = 0; i < u.length; i += 2) { u[i] = g.attributes.position.getX(i / 2) / 5; u[i + 1] = g.attributes.position.getZ(i / 2) / 5 } g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, map: color === 0xdfddd3 ? this.wear ||= worn() : null, transparent: true, depthWrite: false, roughness: .8, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.receiveShadow = true; this.group.add(m) }
  private wear?: THREE.Texture
  private paint() {
    const v: number[] = [], M = this.map, junc = [...this.pos].filter(([id]) => this.junction(id)).map(([, p]) => p)
    const clear = (x: number, z: number, d: number) => junc.every(j => Math.hypot(j[0] - x, j[1] - z) > d)
    for (const r of M.roads) {
      if (r.kind === 'service') continue
      const off: number[] = []; if (!r.one) { if (r.w > 5 && r.kind !== 'residential') off.push(0) } else for (let k = 1; k < r.lanes; k++) off.push(r.kind === 'residential' ? 99 : -r.lanes * 3.3 / 2 + k * 3.3)
      let acc = 0; for (let i = 1; i < r.pts.length; i++) { const a = r.pts[i - 1], b = r.pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), d: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]
        for (let s = (6 - acc % 6) % 6; s < L; s += 6) for (const o of off) { if (o > 50) continue; const x = a[0] + d[0] * s - d[1] * o, z = a[1] + d[1] * s + d[0] * o; if (clear(x, z, 9) && this.isRoad(x, z)) this.decal(v, x, z, d, 3, .12) }
        if (r.kind !== 'residential') for (let s = 1; s < L; s += 2) for (const e of [-1, 1]) { const o = e * (r.w / 2 - .35), x = a[0] + d[0] * s - d[1] * o, z = a[1] + d[1] * s + d[0] * o; if (this.isRoad(x, z) && !this.isRoad(x - d[1] * e * 1.1, z + d[0] * e * 1.1)) this.decal(v, x, z, d, 2.02, .12) } acc += L }
    }
    for (const c of M.crossings) { const a = this.approach(c); if (!a || a.road.kind === 'service') continue; const w = a.w + 1; for (let o = -w / 2 + .3; o < w / 2; o += 1) { const x = c.p[0] - a.dir[1] * o, z = c.p[1] + a.dir[0] * o; if (this.isRoad(x, z)) this.decal(v, x, z, a.dir, 3.4, .5, .014) } }
    this.paintMesh(v)
  }
  private furniture() {
    const M = this.map, pole = new THREE.MeshStandardMaterial({ color: 0x8b9094, metalness: .6, roughness: .5 }), poles: THREE.BufferGeometry[] = [], v: number[] = []
    const spot = (n: Pt) => { const a = this.approach(n); if (!a) return null; const [dx, dz] = a.dir; const roadW = a.road.kind === 'service' && a.w < 5 ? a.w : a.w; let o = roadW / 2 + .5; for (let k = 0; k < 14 && this.isRoad(n.p[0] - dz * o, n.p[1] + dx * o); k++) o += .4; return { ...a, x: n.p[0] - dz * o, z: n.p[1] + dx * o } }
    const line = (n: Pt, a: { dir: P2; w: number; road: Road }, teeth: boolean) => { const from = a.road.one ? -a.w / 2 + .3 : .1; if (teeth) { for (let o = from; o < a.w / 2 - .3; o += .9) this.decal(v, n.p[0] - a.dir[1] * (o + .3), n.p[1] + a.dir[0] * (o + .3), a.dir, .6, .5) } else { const c = (from + a.w / 2 - .3) / 2; this.decal(v, n.p[0] - a.dir[1] * c, n.p[1] + a.dir[0] * c, a.dir, .45, a.w / 2 - .3 - from) } }
    const plateS = (kind: string, x: number, z: number, d: P2, y: number, s = .62) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s), this.signMat(kind)); m.position.set(x - d[0] * .06, y, z - d[1] * .06); m.rotation.y = Math.atan2(-d[0], -d[1]); this.group.add(m); const b = new THREE.Mesh(new THREE.CircleGeometry(s * .4, 8), pole); b.position.set(x - d[0] * .05, y, z - d[1] * .05); b.rotation.y = m.rotation.y + Math.PI; this.group.add(b) }
    const post = (x: number, z: number, h: number, r = .035) => { const g = new THREE.CylinderGeometry(r, r, h, 8); g.translate(x, h / 2 + KERB, z); poles.push(g); this.addBox(x, z, 0, r * 2 + .06, r * 2 + .06) }
    for (const [l, k] of [[M.stops, 'stop'], [M.yields, 'yield']] as const) for (const n of l) { const s = spot(n); if (!s) continue; line(n, s, k === 'yield'); if (k === 'stop') this.word(n.p, s); if (!this.isRoad(s.x, s.z)) { post(s.x, s.z, 2.5); plateS(k, s.x, s.z, s.dir, 2.3, .7) } this.rules.push({ kind: k, p: n.p, dir: s.dir, w: s.w }) }
    // side streets that meet a bigger road without a sign on the map: a give-way sign, as on the real streets
    this.priority = new Priority(this.adj, this.pos, this.rules, M.signals.flatMap(n => { const a = this.approach(n); return a ? [{ p: n.p, dir: a.dir }] : [] })); for (const j of this.priority.at.values()) for (const a of j.in) { if (!a.sign || j.lit && (a.road.kind.startsWith('primary') || Math.hypot(j.p[0] - this.pos.get(a.from)![0], j.p[1] - this.pos.get(a.from)![1]) < 25 && this.priority.at.has(a.from)) /* inside a junction with lights */) continue; const main = Math.max(...j.in.filter(q => !q.sign).map(q => q.road.w), 6), sharp = Math.max(...j.in.filter(q => !q.sign).map(q => Math.abs(q.dir[0] * a.dir[1] - q.dir[1] * a.dir[0])), .3), back = (main / 2 + a.road.w / 2 * Math.sqrt(1 - Math.min(1, sharp) ** 2)) / sharp + 1.2, g = a.street.find(q => back >= q.left && back <= q.left + q.len) /* a street that joins at a narrow angle meets the bigger road earlier */; if (!g || this.rules.some(r => r.kind !== 'noentry' && r.dir[0] * a.dir[0] + r.dir[1] * a.dir[1] > .7 && Math.hypot(r.p[0] - j.p[0], r.p[1] - j.p[1]) < 26)) continue
      const at = g.len + g.left - back, p: P2 = [g.a[0] + g.dir[0] * at, g.a[1] + g.dir[1] * at], [dx, dz] = g.dir; let o = a.road.w / 2 + .5; for (let k = 0; k < 14 && this.isRoad(p[0] - dz * o, p[1] + dx * o); k++) o += .4; const x = p[0] - dz * o, z = p[1] + dx * o; const end = a.street[a.street.length - 1]; if (end.left + end.len > 14) /* not on the short gaps through the middle of a wide road */ line({ id: j.id, p } as Pt, { dir: g.dir, w: a.road.w, road: a.road as Road }, true); if (!this.isRoad(x, z) && !this.isBuilding(x, z)) { post(x, z, 2.5); plateS('yield', x, z, g.dir, 2.3, .7) } this.rules.push({ kind: 'yield', p, dir: g.dir, w: a.road.w }) }
    // no-entry signs at the exit end of one-way streets
    for (const r of M.roads) if (r.one && r.kind !== 'service' && !r.kind.startsWith('primary')) { const e = r.nodes.length - 1, n = r.nodes[e]; const out = (this.adj.get(n) || []).map(q => q.road); if (!this.junction(n) || out.some(q => q.one && q.name === r.name && q !== r)) continue; const a = r.pts[e - 1], b = r.pts[e], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1) continue; const d: P2 = [(a[0] - b[0]) / L, (a[1] - b[1]) / L], q: P2 = [b[0] + d[0] * Math.min(L, 8), b[1] + d[1] * Math.min(L, 8)]; let o = r.w / 2 + .4; for (let k = 0; k < 12 && this.isRoad(q[0] - d[1] * o, q[1] + d[0] * o); k++) o += .4; const x = q[0] - d[1] * o, z = q[1] + d[0] * o; if (this.isBuilding(x, z) || this.isRoad(x, z) || Math.abs(x) > M.half - 2 || Math.abs(z) > M.half - 2) continue; post(x, z, 2.5); plateS('noentry', x, z, d, 2.3); this.rules.push({ kind: 'noentry', p: q, dir: d, w: r.w }) }
    for (const n of M.stopsBus) { const nr = this.nearest(...n.p); let [x, z] = n.p; if (nr.road && this.isRoad(x, z)) { let o = nr.road.w / 2 + .5; x -= nr.dir[1] * o; z += nr.dir[0] * o } void nr }
    this.moreSigns(post, plateS)
    // traffic lights
    for (const n of M.signals) { const s = spot(n); if (!s) continue; line(n, s, false)
      const lamps = [0xff2418, 0xffa414, 0x18ff70].map(c => new THREE.MeshStandardMaterial({ color: new THREE.Color(c).multiplyScalar(.12), emissive: c, emissiveIntensity: 0 }))
      const g = new THREE.Group(); g.add(new THREE.Mesh(box(.32, .95, .22), new THREE.MeshStandardMaterial({ color: 0x1d2a22, roughness: .6 }))); lamps.forEach((m, i) => { const l = new THREE.Mesh(new THREE.CircleGeometry(.115, 20), m); l.position.set(0, .3 - i * .3, .115); g.add(l); const h = new THREE.Mesh(new THREE.CylinderGeometry(.13, .13, .16, 14, 1, true, Math.PI / 2, Math.PI).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x10140f, side: THREE.DoubleSide })); h.position.set(0, .3 - i * .3, .19); g.add(h) })
      g.position.set(s.x, 2.95, s.z); g.rotation.y = Math.atan2(-s.dir[0], -s.dir[1]); this.group.add(g)
      if (s.w > 7) { const h = g.clone(); h.position.set(n.p[0] + s.dir[0] * .1, 5.6, n.p[1] + s.dir[1] * .1); this.group.add(h); const L = Math.hypot(n.p[0] - s.x, n.p[1] - s.z) + .3; poles.push(box(L, .09, .09, (n.p[0] + s.x) / 2, 6.15, (n.p[1] + s.z) / 2, 0, -Math.atan2(n.p[1] - s.z, n.p[0] - s.x))); post(s.x, s.z, 6.1, .07) } else post(s.x, s.z, 3.4, .05)
      const near = this.signals.filter(q => Math.hypot(q.p[0] - n.p[0], q.p[1] - n.p[1]) < 60), like = near.find(q => Math.abs(q.dir[0] * s.dir[0] + q.dir[1] * s.dir[1]) > .72)
      this.signals.push({ id: n.id, p: n.p, dir: s.dir, w: s.w, group: like ? like.group : near.length ? 1 - near[0].group : 0, mats: lamps, state: 'red' }) }
    // street lamps, with a pool of light at night
    const pool = canvas(128, 128, g => { const d = g.createRadialGradient(64, 64, 0, 64, 64, 64); d.addColorStop(0, 'rgba(255,190,110,.85)'); d.addColorStop(.5, 'rgba(255,170,90,.28)'); d.addColorStop(1, 'rgba(255,160,80,0)'); g.fillStyle = d; g.fillRect(0, 0, 128, 128) })
    const spots: [number, number, P2][] = []
    for (const r of M.roads) { if (r.kind === 'service') continue; let acc = 12; for (let i = 1; i < r.pts.length; i++) { const a = r.pts[i - 1], b = r.pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), d: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; while (acc < L) { const o = -(r.w / 2 + .7), x = a[0] + d[0] * acc - d[1] * o, z = a[1] + d[1] * acc + d[0] * o; if (!this.isRoad(x, z) && !this.isBuilding(x, z) && Math.abs(x) < M.half - 10 && Math.abs(z) < M.half - 10 && spots.every(q => Math.hypot(q[0] - x, q[1] - z) > 17)) spots.push([x, z, [-d[1], d[0]]]); acc += 27 } acc -= L } }
    const heads: THREE.BufferGeometry[] = [], pools: THREE.BufferGeometry[] = []
    for (const [x, z, n] of spots) { post(x, z, 7.2, .06); const ry = -Math.atan2(n[1], n[0]); poles.push(box(1.7, .07, .07, x + n[0] * .8, 7.3, z + n[1] * .8, 0, ry)); heads.push(box(.6, .1, .24, x + n[0] * 1.6, 7.26, z + n[1] * 1.6, 0, ry)); pools.push(new THREE.PlaneGeometry(17, 17).rotateX(-Math.PI / 2).translate(x + n[0] * 2.2, .16, z + n[1] * 2.2)) }
    const hm = new THREE.MeshStandardMaterial({ color: 0xc8c8c0, emissive: 0xffc27a, emissiveIntensity: 0 }); this.emissive.push({ m: hm, k: 6 }); this.group.add(new THREE.Mesh(merge(heads), hm))
    const pm = new THREE.Mesh(merge(pools), new THREE.MeshBasicMaterial({ map: pool, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: .3, fog: false })); pm.visible = false; this.lights.push(pm); this.group.add(pm)
    const ps = new THREE.Mesh(merge(poles), pole); ps.castShadow = true; this.group.add(ps); this.paintMesh(v)
  }
  private word(p: P2, a: { dir: P2; w: number; road: Road }) { const o = a.road.one ? 0 : a.w / 4, g = new THREE.PlaneGeometry(2.3, 2.6).rotateX(-Math.PI / 2).rotateY(Math.atan2(-a.dir[0], -a.dir[1])).translate(p[0] - a.dir[0] * 2.6 - a.dir[1] * o, .02, p[1] - a.dir[1] * 2.6 + a.dir[0] * o), m = new THREE.Mesh(g, this.wordM ||= new THREE.MeshStandardMaterial({ map: stopWord(), transparent: true, roughness: .8, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); m.receiveShadow = true; this.group.add(m) }
  private wordM?: THREE.Material
  limitAt(r: Road | null) { return r?.kind === 'service' ? 30 : 50 }
  /** Signs that belong to the street layout: one-way, crossings, limits, parking, street names, bus stops, metro */
  private moreSigns(post: (x: number, z: number, h: number, r?: number) => void, plateS: (k: string, x: number, z: number, d: P2, y: number, s?: number) => void) {
    const M = this.map, used: P2[] = [], free = (x: number, z: number, g = 5) => !this.isRoad(x, z) && !this.isBuilding(x, z) && Math.abs(x) < M.half - 5 && Math.abs(z) < M.half - 5 && used.every(q => Math.hypot(q[0] - x, q[1] - z) > g)
    const side = (p: P2, d: P2, w: number, s = 1): P2 | null => { for (let o = w / 2 + .45; o < w / 2 + 6; o += .4) { const x = p[0] - d[1] * o * s, z = p[1] + d[0] * o * s; if (!this.isRoad(x, z)) return free(x, z) ? [x, z] : null } return null }
    const put = (k: string, p: P2, d: P2, w: number, s = .62) => { const q = side(p, d, w); if (!q) return false; used.push(q); post(q[0], q[1], 2.55); plateS(k, q[0], q[1], d, 2.3, s); return true }
    const along = (r: Road, dist: number, back = false): { p: P2; d: P2 } | null => { const l = back ? [...r.pts].reverse() : r.pts; for (let i = 1; i < l.length; i++) { const L = Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]), d: P2 = [(l[i][0] - l[i - 1][0]) / L, (l[i][1] - l[i - 1][1]) / L]; if (dist <= L) return { p: [l[i - 1][0] + d[0] * dist, l[i - 1][1] + d[1] * dist], d }; dist -= L } return null }
    for (const c of M.crossings) { const a = this.approach(c); if (!a || a.road.kind === 'service') continue; put('zebra', [c.p[0] - a.dir[0] * 2.4, c.p[1] - a.dir[1] * 2.4], a.dir, a.w); if (!a.road.one) put('zebra', [c.p[0] + a.dir[0] * 2.4, c.p[1] + a.dir[1] * 2.4], [-a.dir[0], -a.dir[1]], a.w) }
    for (const r of M.roads) { if (r.kind === 'service') continue; const q = along(r, 9); if (r.one && r.kind === 'residential' && q) put('oneway', q.p, q.d, r.w, .8)
      if (r.kind.startsWith('primary')) { const a = along(r, 26), b = along(r, 48); if (a) put('limit50', a.p, a.d, r.w, .66); if (b) put('noparking', b.p, b.d, r.w, .55) } }
    for (const s of this.signals) put('lights', [s.p[0] - s.dir[0] * 42, s.p[1] - s.dir[1] * 42], s.dir, s.w)
    for (const [i, b] of this.places.bays.entries()) if (i % 30 === 0) { const d: P2 = [Math.sin(b[2]), -Math.cos(b[2])], x = b[0] + d[0] * (b[3] / 2 + .8), z = b[1] + d[1] * (b[3] / 2 + .8); if (free(x, z)) { used.push([x, z]); post(x, z, 2.4); plateS('parking', x, z, [-d[0], -d[1]], 2.15) } }
    { const v: number[] = []; for (const [x, z, yaw, l, w] of this.places.bays) { const d: P2 = [Math.sin(yaw), -Math.cos(yaw)]; for (const s of [-1, 1]) if (this.isRoad(x - d[1] * s * w / 2, z + d[0] * s * w / 2)) this.decal(v, x - d[1] * s * w / 2, z + d[0] * s * w / 2, d, l, .1, .016) } if (v.length) this.paintMesh(v) }
    const board = (t: THREE.Texture, w: number, h: number, x: number, y: number, z: number, ry: number, back = true) => { const m = new THREE.MeshStandardMaterial({ map: t, roughness: .6 }), g = new THREE.Group(), f = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); f.position.z = .03; g.add(f); if (back) { const k = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateY(Math.PI), m); k.position.z = -.03; g.add(k) } g.add(new THREE.Mesh(new THREE.BoxGeometry(w + .02, h + .02, .05), new THREE.MeshStandardMaterial({ color: 0x9a958a }))); g.position.set(x, y, z); g.rotation.y = ry; this.group.add(g) }
    for (const b of this.places.bus) { const n = this.nearest(...b.p); let q: P2 | null = this.isRoad(...b.p) || this.isBuilding(...b.p) ? n.road && side(b.p, n.dir, n.road.w) : b.p; if (!q) continue; used.push(q); post(q[0], q[1], 2.9); board(busSign(b.n), .5, .83, q[0], 2.5, q[1], Math.atan2(-n.dir[0], -n.dir[1])) }
    // street plates on both arms of named junctions
    const tex: Record<string, THREE.Texture> = {}; for (const [id, p] of this.pos) { const e = (this.adj.get(id) || []).filter(q => q.road.name && q.road.kind !== 'service'), names = new Set(e.map(q => q.road.name)); if (names.size < 2) continue; for (const n of names) { const q = e.find(k => k.road.name === n)!, c: P2 = [p[0] + q.dir[0] * 9, p[1] + q.dir[1] * 9], s = side(c, q.dir, q.road.w); if (!s || used.some(u => Math.hypot(u[0] - s[0], u[1] - s[1]) < 3)) continue; used.push(s); post(s[0], s[1], 2.75, .04); board(tex[n] ||= plate(n), 1.05, .4, s[0], 2.62, s[1], Math.atan2(-q.dir[1], q.dir[0]) + Math.PI / 2) } }
    if (this.places.metro) { const [x, z] = this.places.metro; post(x, z, 5, .08); board(canvasM(), 1.1, 1.1, x, 4.9, z, .6) }
  }
  private sm: Record<string, THREE.Material> = {}
  private signMat(k: string) { return this.sm[k] ||= new THREE.MeshStandardMaterial({ map: sign(k), alphaTest: .5, roughness: .5 }) }

  /** Many copies of one shape, split into map blocks so off-screen blocks cost nothing */
  private many(g: THREE.BufferGeometry, m: THREE.Material, list: THREE.Matrix4[], cast = true, colors?: THREE.Color[], level = false, low?: THREE.BufferGeometry, reach = 0) {
    const cells = new Map<string, number[]>(); list.forEach((q, i) => { const k = `${Math.floor(q.elements[12] / 90)},${Math.floor(q.elements[14] / 90)}`; const l = cells.get(k); l ? l.push(i) : cells.set(k, [i]) })
    for (const ids of cells.values()) { const at = list[ids[0]].elements, cell = [(Math.floor(at[12] / 90) + .5) * 90, (Math.floor(at[14] / 90) + .5) * 90]; if (!g.boundingSphere) g.computeBoundingSphere(); const near = reach || (level ? 190 : g.boundingSphere!.radius < 1 ? 150 : g.boundingSphere!.radius < 3.4 ? 230 : 520); const im = new THREE.InstancedMesh(g, m, ids.length); im.userData = { cell, near }; ids.forEach((id, i) => { im.setMatrixAt(i, list[id]); if (colors) im.setColorAt(i, colors[id]) }); im.castShadow = cast; im.receiveShadow = !m.userData.leaf; im.userData.level = level; im.computeBoundingSphere(); this.group.add(im)
      if (low) { const far = new THREE.InstancedMesh(low, m, ids.length); far.instanceMatrix = im.instanceMatrix; far.instanceColor = im.instanceColor; far.boundingSphere = im.boundingSphere; far.castShadow = cast; far.receiveShadow = !m.userData.leaf; far.userData = { cell, near, level }; far.visible = false; this.group.add(far); this.pairs.push([im, far]) }
      if (level && g.boundingSphere === null) g.computeBoundingSphere(); if (level && !low && g.boundingSphere!.radius < 1.7) this.small.push(im) }
  }
  /** Stand a car on the slope under its wheels */
  stand(x: number, z: number, yaw: number, m = new THREE.Matrix4()) { const s = Math.sin(yaw), c = Math.cos(yaw), H = (f: number, r: number) => x > 1000 ? 0 : terrain(x + s * f + c * r, z - c * f + s * r), p = Math.atan((H(1.3, 0) - H(-1.3, 0)) / 2.6), q = Math.atan((H(0, -.7) - H(0, .7)) / 1.4); m.makeRotationFromEuler(new THREE.Euler(p, -yaw, -q, 'YXZ')); m.setPosition(x, H(0, 0), z); return m }
  private place(list: { x: number; z: number; yaw: number; kind: Kind; c: number }[]) {
    list = list.filter(q => q.x > 1000 || !this.inLane(q.x, q.z, q.yaw, this.shapes[q.kind].len, this.shapes[q.kind].w))
    this.parkedAt.push(...list.map(q => [q.x, q.z] as P2))
    for (const k of KINDS) { const l = list.filter(q => q.kind === k); if (!l.length) continue; const s = this.shapes[k], ms = l.map(q => this.stand(q.x, q.z, q.yaw)), cs = l.map(q => new THREE.Color(PAINTS[q.c]))
      for (const p of CAR_PARTS) this.many(s.near[p], s.mats[p], ms, p === 'body', p === 'body' ? cs : undefined, true, s.far[p], p === 'lens' ? 150 : 260)
      for (const q of l) this.addBox(q.x, q.z, q.yaw, s.w, s.len) }
  }
  private parked() {
    const r = rng(5), M = this.map, list: { x: number; z: number; yaw: number; kind: Kind; c: number }[] = [], junc = [...this.pos].filter(([id]) => this.junction(id)).map(([, p]) => p)
    // the start place: a free kerb space on Via Rivisondoli
    { const a: P2 = [41.56, -86.48], b: P2 = [11.75, -56.87], L = Math.hypot(a[0] - b[0], a[1] - b[1]), d: P2 = [(a[0] - b[0]) / L, (a[1] - b[1]) / L], o = 9.6 / 2 - 1.05; this.start = { x: b[0] + d[0] * 17 - d[1] * o, z: b[1] + d[1] * 17 + d[0] * o, yaw: Math.atan2(d[0], -d[1]) } }
    for (const rd of M.roads) { if (rd.kind !== 'residential') continue
      for (const side of [1, -1]) { let acc = 3 + r() * 3; for (let i = 1; i < rd.pts.length; i++) { const a = rd.pts[i - 1], b = rd.pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), d: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]
        while (acc < L - 2) { const o = (rd.w / 2 - 1.05) * side, x = a[0] + d[0] * acc - d[1] * o, z = a[1] + d[1] * acc + d[0] * o; acc += 5.2 + r() * 1.1; const lot = r(); if (lot > (side < 0 ? rd.one ? .18 : .4 : .76)) continue // the aerial photo shows most cars along one side
          const bend = (j: number) => { const p = rd.pts[j - 1], q = rd.pts[j], e = rd.pts[j + 1]; if (!p || !e) return false; const u = Math.atan2(q[1] - p[1], q[0] - p[0]), v = Math.atan2(e[1] - q[1], e[0] - q[0]); return Math.abs(Math.atan2(Math.sin(v - u), Math.cos(v - u))) > .16 && Math.hypot(q[0] - x, q[1] - z) < 10 }; if (bend(i) || bend(i - 1)) continue
          const yaw = Math.atan2(d[0], -d[1]) + (side < 0 && !rd.one ? Math.PI : 0) + (r() - .5) * .04
          const s = Math.sin(yaw), c = Math.cos(yaw), ok = [[2.4, .95], [2.4, -.95], [-2.4, .95], [-2.4, -.95], [0, 0]].every(([f, q]) => this.isRoad(x + s * f + c * q, z - c * f + s * q))
          if (!ok || Math.abs(x) > M.half - 15 || Math.abs(z) > M.half - 15 || junc.some(j => Math.hypot(j[0] - x, j[1] - z) < 13.5) || M.crossings.some(j => Math.hypot(j.p[0] - x, j.p[1] - z) < 7) || list.some(q => Math.hypot(q.x - x, q.z - z) < 4.9) || Math.hypot(x - this.start.x - Math.sin(this.start.yaw) * 3, z - this.start.z + Math.cos(this.start.yaw) * 3) < 11 || Math.hypot(x - this.start.x - Math.sin(this.start.yaw) * 14, z - this.start.z + Math.cos(this.start.yaw) * 14) < 12 || Math.hypot(x - 46.6, z + 89.4) < 14) continue
          const u = r(); if (u < .035) { for (let k = 0; k < 2 + (r() * 2 | 0); k++) { const f = k * 1.85 - 1.8, e = side * .25; this.bins.push({ x: x + s * f - d[1] * e, z: z - c * f + d[0] * e, yaw }) } list.push({ x, z, yaw, kind: 'compact', c: -1 }); continue }
          if (u < .08) { for (let k = 0; k < 4; k++) this.bikes.push({ x: x + s * (k * 1.05 - 1.6) - d[1] * side * .1, z: z - c * (k * 1.05 - 1.6) + d[0] * side * .1, yaw: yaw + Math.PI / 2 * side + (r() - .5) * .25 }); list.push({ x, z, yaw, kind: 'compact', c: -1 }); continue }
          list.push({ x, z, yaw, kind: this.anyCar(r()), c: r() * PAINTS.length | 0 }) } acc -= L } } }
    const Y = YARD.x; for (const i of [-3, -2, 0, 2, 3, 4]) list.push({ x: Y - 8.75 + (i === 0 ? 1 : i) * 2.5, z: -25.2, yaw: i % 2 ? Math.PI : 0, kind: i % 2 ? 'hatch' : 'milano', c: (i + 5) % PAINTS.length })
    list.push({ x: Y - 14 - 6.9, z: 26.9, yaw: Math.PI / 2, kind: 'hatch', c: 11 }, { x: Y - 14 + 5.8, z: 26.9, yaw: Math.PI / 2, kind: 'milano', c: 1 })
    for (const [x, z, yaw, l] of this.places.bays) if (l > 4.2 && r() < .62 && !this.isBuilding(x, z) && !list.some(q => Math.hypot(q.x - x, q.z - z) < 2.1)) list.push({ x, z, yaw: yaw + (r() < .5 ? Math.PI : 0), kind: this.anyCar(r() * .9), c: r() * PAINTS.length | 0 })
    const cars = list.filter(q => q.c >= 0), free = (l: { x: number; z: number; yaw: number }[], n: number, w: number) => l.filter(q => !this.inLane(q.x, q.z, q.yaw, n, w)); this.bins = free(this.bins, 1.75, 1.1); this.bikes = free(this.bikes, 1.7, .6); this.parkedCars = cars; this.place(cars)
  }
  anyCar(k: number): Kind { return k < .27 ? 'milano' : k < .53 ? 'compact' : k < .74 ? 'hatch' : k < .81 ? 'wagon' : k < .87 ? 'sedan' : k < .91 ? 'offroad' : k < .96 ? 'minivan' : 'suv' }
  parkedAt: P2[] = []
  /** Would a car standing here stick into a driving lane? */
  private inLane(x: number, z: number, yaw: number, len: number, w: number) {
    const sn = Math.sin(yaw), cs = Math.cos(yaw), pts = [[1, 1], [1, -1], [-1, 1], [-1, -1], [0, 1], [0, -1]].map(([f, r]) => [x + sn * f * len / 2 + cs * r * w / 2, z - cs * f * len / 2 + sn * r * w / 2] as P2)
    for (const rd of new Set(this.around(x, z))) { const need = rd.kind === 'service' ? 1.45 : !rd.one ? rd.kind === 'residential' ? 2.62 : 3.1 : rd.kind === 'residential' || rd.lanes < 2 ? 1.6 : (rd.lanes - 1) * 1.65 + 1.3; for (let i = 1; i < rd.pts.length; i++) { const [ax, az] = rd.pts[i - 1], [bx, bz] = rd.pts[i]; if (Math.min(ax, bx) - 9 > x || Math.max(ax, bx) + 9 < x || Math.min(az, bz) - 9 > z || Math.max(az, bz) + 9 < z) continue; const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1; for (const [px, pz] of pts) { const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / L)); if (Math.hypot(px - ax - dx * t, pz - az - dz * t) < need) return true } } } return false }
  private *around(x: number, z: number) { for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) for (const [r] of this.cells.get(this.cellOf(x + u * 40, z + v * 40)) || []) yield r }
  parkedCars: { x: number; z: number; yaw: number }[] = []
  private plants() {
    const r = rng(8), broad: THREE.Matrix4[] = [], pines: THREE.Matrix4[] = [], M = this.map
    const put = (x: number, z: number, pine: boolean, s = .8 + r() * .5, sink = 0) => { if (this.isRoad(x, z) || [0, 1, 2, 3].some(k => this.isBuilding(x + [2, -2, 0, 0][k], z + [0, 0, 2, -2][k])) || Math.abs(x) > M.half - 2 || Math.abs(z) > M.half - 2) return; const m = new THREE.Matrix4().makeRotationY(r() * 6.28).scale(new THREE.Vector3(s, Math.max(.55, Math.min(1.7, s)) * (pine ? .85 : .95 + r() * .3), s)); m.setPosition(x, KERB - sink, z); (pine ? pines : broad).push(m); this.addBox(x, z, 0, .3, .3) }
    // every tree stands where the aerial photo shows a crown, with the size of that crown
    for (const [x, z, R] of this.air.trees) { const low = R < 1.75 && r() < .7, s = Math.max(.62, R / 2.15) * (.9 + r() * .2); put(x, z, !low && (R > 3 && r() < .4 || r() < .06), s, low ? 2.1 * s : 0) } // small crowns are mostly shrubs
    for (const t of M.trees) if (this.air.trees.every(q => Math.abs(q[0] - t.p[0]) > 3.5 || Math.abs(q[1] - t.p[1]) > 3.5)) put(...t.p, false)
    /* Grown, not placed: the trunk forks into limbs, limbs into twigs, and leaf sprays sit on the twigs, so the sky shows through and the outline is uneven */
    const make = (pine: boolean, list: THREE.Matrix4[], seed: number) => {
      const q = rng(seed), cards: THREE.BufferGeometry[] = [], wood: THREE.BufferGeometry[] = [], few: THREE.BufferGeometry[] = [], big: THREE.BufferGeometry[] = [], tips: THREE.Vector3[] = [], up = new THREE.Vector3(0, 1, 0), mid = new THREE.Vector3(0, pine ? 8 : 4.2, 0)
      const rod = (a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, n: number) => { const d = b.clone().sub(a), L = d.length(); wood.push(new THREE.CylinderGeometry(r1, r0, L, n, 1, true).translate(0, L / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.normalize())).translate(a.x, a.y, a.z)) }
      const grow = (p: THREE.Vector3, d: THREE.Vector3, L: number, r: number, k: number) => { const e = p.clone().addScaledVector(d, L); rod(p, e, r, r * .68, k > 1 ? 3 : k ? 5 : 8); if (k < 2) few.push(wood[wood.length - 1]); if (k >= 1) tips.push(p.clone().lerp(e, .6)); if (k === 3 || k === 2 && q() < .25) { tips.push(e); return } const n = k ? 2 + (q() < .5 ? 1 : 0) : pine ? 6 : 4, a0 = q() * 6.28; for (let i = 0; i < n; i++) { const a = a0 + i * 6.283 / n + (q() - .5) * .7, sp = pine ? k ? .75 : 1.05 : k ? .7 : .62, v = d.clone().multiplyScalar(Math.cos(sp)).add(new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(Math.sin(sp))); if (pine) v.y = Math.max(.12, v.y * (k ? .55 : .9)); else v.y += .12; grow(e, v.normalize(), L * (k ? .68 : pine ? .3 : .52) * (.8 + q() * .4), r * .58, k + 1) } }
      const lean = new THREE.Vector3((q() - .5) * .12, 1, (q() - .5) * .12).normalize(); wood.push(new THREE.CylinderGeometry(pine ? .2 : .15, pine ? .34 : .27, .35, 8, 1, true).translate(0, .17, 0)); grow(new THREE.Vector3(), lean, pine ? 6.6 : 2.5, pine ? .22 : .16, 0)
      const n = pine ? 74 : 92; for (let i = 0; i < n; i++) { const t = tips[(i * 7 + (q() * 3 | 0)) % tips.length], z = pine ? .95 + q() * .75 : .75 + q() * .65, c = t.clone().add(new THREE.Vector3((q() - .5) * .7, pine ? q() * .35 : (q() - .4) * .6, (q() - .5) * .7)), g = new THREE.PlaneGeometry(z * 1.25, z); g.rotateX((q() - .5) * (pine ? 2.6 : 2)); g.rotateY(q() * 6.28); g.translate(c.x, c.y, c.z); const o = c.clone().sub(mid).multiply(new THREE.Vector3(1, pine ? 2 : 1, 1)).normalize(), nn = g.attributes.normal; for (let k = 0; k < 4; k++) { const v = o.clone().add(new THREE.Vector3((q() - .5) * .7, .25 + (q() - .5) * .5, (q() - .5) * .7)).normalize(); nn.setXYZ(k, v.x, v.y, v.z) } cards.push(g); if (i % 2) { const h = g.clone().translate(-c.x, -c.y, -c.z).scale(1.38, 1.38, 1.38).translate(c.x, c.y, c.z); h.attributes.normal = g.attributes.normal; big.push(h) } }
      this.many(merge(cards), leaf[+pine], list, true, undefined, false, merge(big)); this.many(merge(wood), bark[+pine], list, true, undefined, false, merge([few[0], ...few]))
    }
    const leaf = [false, true].map(pine => leafy(new THREE.MeshStandardMaterial({ map: leaves(pine), color: pine ? 0x8a8a6c : 0x9c9170, alphaTest: .42, side: THREE.DoubleSide, roughness: 1 }))), bark = [0xffffff, 0xd9c4b2].map(color => this.photo('bark', .5, { color }))
    const third = (l: THREE.Matrix4[], k: number, n: number) => l.filter((_, i) => i % n === k); for (let k = 0; k < 3; k++) make(false, third(broad, k, 3), 32 + k * 5); for (let k = 0; k < 2; k++) make(true, third(pines, k, 2), 31 + k * 7)
  }
  private horizon() { // a soft skyline so the city doesn't end at the last mapped street
    const sky = facade(true); sky.repeat.set(1.6, 1.4); const r = rng(99), g = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), n = 640, im = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: 1, map: sky }), n), c = new THREE.Color()
    for (let i = 0; i < n; i++) { const a = r() * 6.283, d = 1010 + r() * 700, m = new THREE.Matrix4().makeRotationY(r() * 3).scale(new THREE.Vector3(14 + r() * 30, 9 + r() * 17, 12 + r() * 14)); const X = Math.cos(a) * d, Z = Math.sin(a) * d; m.setPosition(X, Math.max(Math.abs(X), Math.abs(Z)) < 920 || Math.hypot(X - 1500, Z) < 170 ? -90 : -.3, Z); im.setMatrixAt(i, m); im.setColorAt(i, c.setHSL(.08 + r() * .03, .3, .55 + r() * .2)) } im.computeBoundingSphere(); this.group.add(im)
  }
  private yard() {
    const Y = YARD.x, tar = this.photo('asphalt', 4.2), white = new THREE.MeshStandardMaterial({ color: 0xd8d5cc, roughness: .9 }), v: number[] = [], b: number[] = []; this.asphaltMats.push(tar)
    const fl = new THREE.PlaneGeometry(130, 72).rotateX(-Math.PI / 2).translate(Y, 0, 0); const uv = fl.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 130, uv.getY(i) * 72); const f = new THREE.Mesh(fl, tar); f.receiveShadow = true; this.group.add(f)
    const gr = new THREE.Mesh(new THREE.PlaneGeometry(700, 700).rotateX(-Math.PI / 2).translate(Y, -.05, 0), new THREE.MeshStandardMaterial({ color: 0x7f8458, roughness: 1 })); this.group.add(gr)
    for (const [x, z, w, d] of [[0, -36, 130, .3], [0, 36, 130, .3], [-65, 0, .3, 72], [65, 0, .3, 72]]) { const m = new THREE.Mesh(box(w, 1.1, d, Y + x, .55, z), white); m.castShadow = true; this.group.add(m); this.addBox(Y + x, z, 0, w, d) }
    for (let i = -4; i <= 5; i++) this.decal(v, Y - 10 + i * 2.5, -25, [0, 1], 5, .12)
    this.decal(v, Y - 14, 25.75, [1, 0], 24, .1); const kb = new THREE.Mesh(box(40, .13, 1.6, Y - 14, .065, 28.9), white); this.group.add(kb); this.addBox(Y - 14, 29.4, 0, 40, .8)
    for (const t of Object.values(TARGETS)) { const d: P2 = [Math.sin(t.yaw), -Math.cos(t.yaw)], s: P2 = [-d[1], d[0]]; for (const q of [-1, 1]) { this.decal(b, t.x + s[0] * q * t.w / 2, t.z + s[1] * q * t.w / 2, d, t.len, .1, .02); this.decal(b, t.x + d[0] * q * t.len / 2, t.z + d[1] * q * t.len / 2, d, .1, t.w, .02) } }
    for (const [k, t] of [...Object.entries(TARGETS), ['spot', { x: 0, z: 0 }] as const]) { const m = new THREE.Mesh(new THREE.ConeGeometry(.45, 1.1, 4).rotateX(Math.PI).translate(t.x, 3, t.z), new THREE.MeshStandardMaterial({ color: 0x38a3ff, emissive: 0x1470d0, emissiveIntensity: .8 })); m.visible = false; this.markers[k] = m; this.group.add(m) }
    // ramp built from the same height function the tyres use
    const n = 60, w: number[] = [], u: number[] = []; for (let i = 0; i < n; i++) { const z0 = 24.5 - i * 53 / n, z1 = 24.5 - (i + 1) * 53 / n, h0 = rampHeight(40, z0) + .01, h1 = rampHeight(40, z1) + .01, L = Y + 36, R = Y + 44; w.push(L, h0, z0, R, h0, z0, R, h1, z1, L, h0, z0, R, h1, z1, L, h1, z1); u.push(0, z0, 8, z0, 8, z1, 0, z0, 8, z1, 0, z1); for (const X of [L, R]) { w.push(X, 0, z0, X, 0, z1, X, h1, z1, X, 0, z0, X, h1, z1, X, h0, z0); u.push(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0) } }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(w, 3)); rg.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); rg.computeVertexNormals(); const rm = new THREE.Mesh(rg, tar.clone()); (rm.material as THREE.Material).side = THREE.DoubleSide; rm.castShadow = rm.receiveShadow = true; this.group.add(rm)
    for (const x of [36.1, 43.9]) { this.addSeg(Y + x, 21, Y + x, -26); for (let z = 20; z > -26; z -= 3) this.group.add(new THREE.Mesh(box(.08, .8, .08, Y + x, rampHeight(40, z) + .4, z), white)); for (const [z0, z1] of [[21, 2], [2, -6], [-6, -26]]) { const h0 = rampHeight(40, z0) + .8, h1 = rampHeight(40, z1) + .8, L = Math.hypot(z1 - z0, h1 - h0); this.group.add(new THREE.Mesh(box(.07, .1, L, Y + x, (h0 + h1) / 2, (z0 + z1) / 2, Math.atan2(h1 - h0, z0 - z1)), white)) } }
    this.decal(v, Y + 40, 12, [0, 1], .4, 6, rampHeight(40, 12) + .03)
    const cone = merge([new THREE.ConeGeometry(.17, .6, 14).translate(0, .32, 0), box(.42, .04, .42, 0, .02, 0)]), cm = new THREE.MeshStandardMaterial({ color: 0xff5a14, roughness: .6 }); for (let i = 0; i < 7; i++) { const c = new THREE.Mesh(cone, cm); c.position.set(Y - 38 + i * 9, 0, 2); c.castShadow = true; this.group.add(c); this.addBox(Y - 38 + i * 9, 2, 0, .3, .3) }
    this.paintMesh(v); this.paintMesh(b, 0x38a3ff)
  }
  markers: Record<string, THREE.Mesh> = {}
  private small: THREE.InstancedMesh[] = []; private lodT = 0
  /** Skip details too small to see from here */
  private pairs: [THREE.InstancedMesh, THREE.InstancedMesh][] = []
  /** Far cells use simple shapes, and the smallest parts disappear */
  lod(dt: number, x: number, z: number) { if ((this.lodT -= dt) > 0) return; this.lodT = .5; for (const [a, c] of this.pairs) { const s = a.boundingSphere!, d = Math.hypot(s.center.x - x, s.center.z - z) - s.radius; a.visible = d < 45; c.visible = !a.visible } for (const m of this.small) { const s = m.boundingSphere!; m.visible = Math.hypot(s.center.x - x, s.center.z - z) < 260 }
    this.grass?.update(x, z); const paired = this.paired ||= new Set(this.pairs.flat()); for (const o of this.blocks) { const u = o.userData, d = Math.hypot(u.cell[0] - x, u.cell[1] - z); if (u.from) o.visible = d >= u.from && d < 900; else if (u.near) { if (d > u.near) o.visible = false; else if (!paired.has(o as THREE.InstancedMesh) && !this.small.includes(o as THREE.InstancedMesh)) o.visible = true } else o.visible = d < 1000 }
    if (!this.all.length) { this.group.updateMatrixWorld(true); this.all = [...this.group.children] } this.group.children = this.all.filter(o => o.visible || !o.userData.cell) } // hidden blocks leave the scene, so the renderer never walks over them
  private all: THREE.Object3D[] = []
  private paired?: Set<THREE.InstancedMesh>
  setNight(n: number) { this.night = n; for (const e of this.emissive) e.m.emissiveIntensity = n * e.k; for (const l of this.lights) l.visible = n > .1; }
  setWet(w: number) { this.wet = w; for (const m of this.asphaltMats) { m.roughness = w ? .38 : 1; m.color.setScalar(w ? .55 : 1.05) } }
  update(dt: number) {
    this.clock += dt; const t = this.clock % 46
    for (const s of this.signals) { const u = (t + s.group * 23) % 46; s.state = u < 17 ? 'green' : u < 21 ? 'yellow' : 'red'; const k = ['red', 'yellow', 'green'].indexOf(s.state); s.mats.forEach((m, i) => m.emissiveIntensity = i === k ? 4 : 0) }
  }
}
