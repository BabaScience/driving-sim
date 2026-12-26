import * as THREE from 'three'
import { Beacons } from './beacons.ts'
import { Priority } from './priority.ts'
import { loadCars, type CarShape, type CarPart, type Kind } from './cars.ts'
import { setTerrain, setFar, terrain, O } from './terrain.ts'
import { Grass } from './scenery.ts'
import { START } from './quality.ts'
import { materials, setCover, paintCover, own, drop } from './materials.ts'
import { unpack, adopt } from './wire.ts'
import { Streets, HALF, TILE, inArena, YARD, anyCar, type P2 } from './streets.ts'
import type { Area, Ask, Part, YardMsg } from './build.worker.ts'
import { Arena } from './arena.ts'
import type { City } from './city.ts'
import type { Seg } from './physics.ts'
import type { Zebra, Walk } from './plan.ts'
export { YARD, TARGETS } from './streets.ts'
export type { Rule, Signal, Target } from './streets.ts'
interface Scene { group: THREE.Group; blocks: THREE.Object3D[]; pairs: [THREE.InstancedMesh, THREE.InstancedMesh][]; paired: Set<THREE.Object3D>; small: THREE.InstancedMesh[]; all: THREE.Object3D[]; /** seen only with a long view */ sky: THREE.Object3D[]; own: THREE.BufferGeometry[]; pics: string[] }
type Lists = { segs: Float32Array; segKeys: Int32Array; segAt: Uint32Array }
/** The city around the car. A background worker builds the next area; here it is put in place in small steps while you drive, then the old one goes. */
export class World extends Streets {
  group = new THREE.Group(); clock = 0; shapes!: Record<Kind, CarShape>; markers: Record<string, THREE.Mesh> = {}; ground!: Arena; zebras: Zebra[] = []; walks: Walk[] = []; corners: P2[] = []; circuit: [number, number][] = []; city!: City; night = 0; time: Record<string, number> = {}
  /** Middle of the loaded area, in squares */ i = 0; j = 0
  /** The area moved: everything that has a place must move by (dx, dz) */ onMove: (dx: number, dz: number) => void = () => {}
  private worker!: Worker; private n = 0; private here: Scene | null = null; private yard!: Scene; private yardSegs!: Map<number, Seg[]>; private old: Scene[] = []; private roads = new Map<string, Uint8Array>(); private grass?: Grass
  private job: { n: number; i: number; j: number; area?: Area; steps?: Generator<number, { pairs: Scene['pairs']; small: Scene['small']; own: THREE.BufferGeometry[] }>; scene?: Scene; warm: number; /** first piece, until the last one is in */ got?: Area; lines?: Generator<number, Map<number, Seg[]>>; segs?: Map<number, Seg[]>; paint?: Generator<number, THREE.Texture>; cover?: THREE.Texture; done?: () => void; fail?: (e: Error) => void } | null = null
  anyCar = anyCar
  /** Brings in the cars, the plan of the city and the yard, then the first area */
  async load(i = 0, j = 0): Promise<{ first: Promise<void> }> {
    const cars = loadCars(), city = await (await fetch('./roma/index.json')).json() as City; this.city = city; setFar(city.far); this.shapes = await cars; for (const [k, s] of Object.entries(this.shapes)) for (const [p, m] of Object.entries(s.mats)) own(`car:${k}:${p}`, m as THREE.Material)
    this.worker = new Worker(new URL('./build.worker.ts', import.meta.url), { type: 'module' }); const yard = new Promise<YardMsg>((ok, no) => { this.worker.onerror = e => no(new Error(e.message)); this.worker.onmessage = (e: MessageEvent<YardMsg | Area | Part | { t: 'fail'; n: number; why: string }>) => { const m = e.data; if (m.t === 'yard') ok(m); else if (m.t === 'area') { adopt(m.pack); if (this.job?.n === m.n) { this.job.got = m; this.more() } else for (const p of m.pics) p.bmp.close() } else if (m.t === 'part') { const J = this.job; if (J?.n !== m.n || !J.got) return; const P = J.got.pack; if (m.geos) m.geos[1].forEach((g, k) => { if (g) P.geos[m.geos![0] + k] = g }); if (m.mats) m.mats[1].forEach((a, k) => { if (a) P.mats[m.mats![0] + k] = a }); if (m.objs) for (const o of m.objs) P.objs.push(o); if (m.logic) Object.assign(J.got.logic, m.logic); if (m.last) J.area = J.got; else this.more() } else if (this.job?.n === m.n) { const f = this.job.fail; this.job = null; console.error(m.why); this.wait = 4; f?.(new Error(m.why)) } } })
    const ball = (g: THREE.BufferGeometry) => { if (!g.boundingSphere) g.computeBoundingSphere(); const s = g.boundingSphere!; return [s.center.x, s.center.y, s.center.z, s.radius] }, set = (s: Record<CarPart, THREE.BufferGeometry>) => Object.fromEntries(Object.entries(s).map(([p, g]) => [p, ball(g)])) as Record<CarPart, number[]>
    this.ask({ t: 'init', base: new URL('./', location.href).href, city, shapes: Object.fromEntries(Object.entries(this.shapes).map(([k, s]) => [k, { len: s.len, w: s.w, r: [set(s.near), set(s.far)] }])) as never }); const first = this.go(i, j); first.catch(() => {}); const y = await yard; adopt(y.pack); this.yard = this.scene(); this.finish(this.yard, unpack(y.pack, this.yard.group, this.markers, this.shape)); this.yardSegs = this.lines(y); for (const m of Object.values(this.markers)) { this.yard.all.splice(this.yard.all.indexOf(m), 1); this.group.add(m) } this.yard.group.children = [...this.yard.all]; this.group.add(this.yard.group)
    this.grass = new Grass({ group: this.group, isBuilding: (x: number, z: number) => this.isBuilding(x, z), near: (x: number, z: number, d: number) => this.near(x, z, d) || this.cover(x, z) !== 1 } as never); this.group.add(this.grass.mesh); this.arena = this.ground = new Arena(this.shapes); this.group.add(this.ground.group, this.ground.fleet); return { first }
  }
  private wait = 0; /** you are driving: one piece per picture */ private gentle = false; private due = false
  private more() { if (this.gentle) this.due = true; else this.ask({ t: 'more', n: this.job!.n }) }
  private ask(m: Ask) { this.worker.postMessage(m) }
  private shape = (key: string) => { const [t, k, l, p] = key.split(':'); return t === 'car' ? this.shapes[k as Kind][l === '0' ? 'near' : 'far'][p as CarPart] : null }
  private scene(): Scene { return { group: new THREE.Group(), blocks: [], pairs: [], paired: new Set(), small: [], all: [], sky: [], own: [], pics: [] } }
  private lines(m: Lists) { const g = this.line(m); for (;;) { const r = g.next(); if (r.done) return r.value } }
  private *line(m: Lists): Generator<number, Map<number, Seg[]>> { const S: Seg[] = [], out = new Map<number, Seg[]>(); for (let k = 0; k < m.segs.length; k += 4) S.push({ ax: m.segs[k], az: m.segs[k + 1], bx: m.segs[k + 2], bz: m.segs[k + 3] }); yield 1; for (let k = 0; k + 1 < m.segKeys.length; k += 2) { const l: Seg[] = [], end = m.segKeys[k + 3] ?? m.segAt.length; for (let e = m.segKeys[k + 1]; e < end; e++) l.push(S[m.segAt[e]]); out.set(m.segKeys[k], l); if (k % 256 === 0) yield 1 } return out }
  private finish(s: Scene, g: Generator<number, { pairs: Scene['pairs']; small: Scene['small']; own: THREE.BufferGeometry[] }>, ms = 1e9) { const end = performance.now() + ms; for (;;) { const r = g.next(); if (r.done) { Object.assign(s, r.value); s.paired = new Set(s.pairs.flat()); s.all = [...s.group.children]; s.blocks = s.all.filter(o => o.userData.cell); s.sky = s.all.filter(o => o instanceof THREE.Mesh && /^(sky|far)$/.test((o.material as THREE.Material).name)); if (START.tier === 'min') this.thin(s); return true } if (performance.now() > end) return false } }
  /** Asks for the area whose middle is square (i, j). Resolves once you can drive there. */
  go(i: number, j: number): Promise<void> { if (this.job && this.job.i === i && this.job.j === j && this.coming) return this.coming; return this.coming = this.fetch(i, j) }
  private coming: Promise<void> | null = null
  private fetch(i: number, j: number) { if (this.job?.scene) this.old.push(this.job.scene); return new Promise<void>((done, fail) => { this.job = { n: ++this.n, i, j, warm: 0, done, fail }; this.ask({ t: 'area', n: this.n, i, j, have: [...this.roads.keys()] }) }) }
  get busy() { return !!this.job }
  /** Keeps the streets coming while you drive. Call it every picture. */
  follow(x: number, z: number, dt: number) { if (x < 1000 && !this.job && (this.wait -= dt) < 0) { const R = 250, di = x > R ? 1 : x < -R ? -1 : 0, dj = z > R ? 1 : z < -R ? -1 : 0; if (di || dj) this.go(this.i + di, this.j + dj).catch(() => {}) } /* the closer to the edge, the more of each picture goes into the next streets */ const k = Math.max(0, Math.min(1, (Math.max(Math.abs(x), Math.abs(z)) - 420) / 250)); this.work(x < 1000 ? 2.5 + k * 6 : 2.5, true) }
  /** Middle square of the best area to load around a place in the city, and whether it is the one loaded now */
  static around(X: number, Z: number): P2 { return [Math.round(X / TILE), Math.round(Z / TILE)] }
  holds(X: number, Z: number) { return !!this.here && !this.job && Math.max(Math.abs(X - O.x), Math.abs(Z - O.z)) < 300 }
  get ready() { return !!this.here }
  /** So close to the edge that the next streets have to be there first */
  edge(x: number, z: number) { return x < 1000 && Math.max(Math.abs(x), Math.abs(z)) > HALF - 150 && this.busy }
  /** One small step of putting the next area in place */
  work(ms: number, gentle = false) {
    this.gentle = gentle; if (this.due) { this.due = false; if (this.job?.got) this.ask({ t: 'more', n: this.job.n }) }
    const s = this.old[0]; if (s) { const end = performance.now() + Math.min(ms, 4) * .6; do { for (let k = 0; k < 12; k++) { const g = s.own.pop(); if (g) g.dispose(); else { const m = s.all.pop(); if (m instanceof THREE.InstancedMesh) m.dispose() } } } while ((s.own.length || s.all.length) && performance.now() < end); if (!s.own.length && !s.all.length) { for (const k of s.pics) drop(k); this.old.shift() } }
    const J = this.job; if (!J?.area) return; const till = performance.now() + ms, run = <T>(g: Generator<number, T>) => { for (;;) { const r = g.next(); if (r.done) return r.value; if (performance.now() > till) return undefined } }; const A = J.area
    if (!J.scene) { J.scene = this.scene(); for (const p of A.pics) { const t = new THREE.Texture(p.bmp); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.flipY = false; t.needsUpdate = true; const shop = p.key.startsWith('shops'); own(p.key, new THREE.MeshStandardMaterial({ map: t, roughness: shop ? .5 : .6, ...(shop ? { emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0 } : {}) })); J.scene.pics.push(p.key) } J.steps = unpack(A.pack, J.scene.group, {}, this.shape); return }
    if (J.steps) { if (this.finish(J.scene, J.steps, ms)) J.steps = undefined; return }
    if (!J.segs) { J.segs = run(J.lines ||= this.line(A)); return }
    if (!J.cover) { J.cover = run(J.paint ||= paintCover(A.cover, A.i * TILE, A.j * TILE, A.logic.map.roads.filter(r => r.sett))); if (J.cover) this.ready_(J.cover); return }
    if (this.warmer && J.warm < J.scene.all.length) { const end = performance.now() + ms; const seen = this.sentGeo, most = ms > 5 ? 60000 : 12000; let sum = 0; /* the time measured here is not the time the graphics card needs, so there is a limit on the amount as well */ while (J.warm < J.scene.all.length && performance.now() < end && sum < most) { const l: THREE.Object3D[] = []; let load = 0; while (l.length < 24 && load < 9000 && J.warm < J.scene.all.length) { const o = J.scene.all[J.warm++] as THREE.InstancedMesh, g = o.geometry; if (g && !seen.has(g)) { seen.add(g); load += g.attributes.position.count + (g.index?.count || 0) * .3 } if (o.instanceMatrix && !seen.has(o.instanceMatrix)) { seen.add(o.instanceMatrix); load += o.instanceMatrix.count * 4 } if (/^(shops|plates)/.test((o.material as THREE.Material)?.name)) load += 30000; l.push(o) } this.warmer(l); sum += load } return }
    this.swap(J.area, J.scene, J.segs, J.cover); this.job = null; J.done?.()
  }
  /** What the graphics card already has: a big new shape or a page of signs gets a picture of its own */ private sentGeo = new WeakSet<object>()
  /** Sends shapes to the graphics card ahead of time (set by the game) */
  warmer: ((l: THREE.Object3D[]) => void) | null = null
  /** Sends a picture to the graphics card ahead of time (set by the game) */ ready_: (t: THREE.Texture) => void = () => {}
  private swap(A: Area, s: Scene, segs: Map<number, Seg[]>, cover: THREE.Texture) {
    const L = A.logic, dx = (this.i - A.i) * TILE, dz = (this.j - A.j) * TILE, first = !this.here; for (const [k, r] of A.roads) this.roads.set(k, r); const keys = Array.from({ length: 16 }, (_, k) => `${A.i - 2 + k % 4}_${A.j - 2 + (k >> 2)}`); this.roadT = keys.map(k => this.roads.get(k)!); for (const k of this.roads.keys()) if (!keys.includes(k)) this.roads.delete(k)
    Object.assign(this, { i: A.i, j: A.j, at: [A.i * TILE, A.j * TILE], houseT: A.houses, coverT: A.cover, map: L.map, places: L.places, adj: L.adj, pos: L.pos, cells: L.cells, dips: L.dips, rules: L.rules, signals: L.signals, parkedAt: L.parkedAt, parkedCars: L.parkedCars, zebras: L.zebras, walks: L.walks, corners: L.corners, circuit: L.circuit, time: A.time }); this.priority = Priority.from(L.at); for (const [k, l] of this.yardSegs) segs.set(k, l); this.segs = segs
    setTerrain(A.ground, O.x = A.i * TILE, O.z = A.j * TILE); setCover(cover, O.x, O.z); if (this.here) { this.group.remove(this.here.group); this.here.group.children = []; this.old.push(this.here) } this.here = s; this.group.add(s.group); this.lodT = 0; this.grass?.reset(); this.update(0); this.onMove(first ? 0 : dx, first ? 0 : dz)
  }
  readonly beacons = new Beacons()
  private lodT = 0; /** far detail and how far the view goes: quality.ts */ k = 1; view = 1000
  detail(k: number, view: number) { this.k = k; this.view = view; this.lodT = 0 }
  /** Far blocks use simple shapes, small things disappear in the distance, and hidden blocks leave the scene */
  lod(dt: number, x: number, z: number) { const pit = inArena(x); if (this.ground) this.ground.group.visible = pit; this.beacons.points.visible = !pit; if (pit) { this.yard.group.visible = false; if (this.here) this.here.group.visible = false; if (this.grass) this.grass.mesh.visible = false; this.lodT = 0; this.sweep = null; return } if (!this.here) return
    // right after a change everything at once, otherwise a little in every picture
    const now = this.lodT === 0; if (now || !this.sweep && (this.lodT -= dt) <= 0) { this.lodT = .5; this.grass!.mesh.visible = true; this.grass!.update(x, z); this.sweep = this.look(x, z); if (!now) return } if (!this.sweep) return; const end = now ? 1e15 : performance.now() + 1.2; while (!this.sweep.next().done) if (performance.now() > end) return; this.sweep = null }
  private sweep: Generator<number, void> | null = null
  /** Decides what is seen from (x, z), then shows it all in one go: nothing is ever missing for a moment */
  private *look(x: number, z: number): Generator<number, void> { const put: THREE.Object3D[] = [], val: boolean[] = [], set = (o: THREE.Object3D, v: boolean) => { put.push(o); val.push(v) }; let n = 0; const here = this.here!; const K = this.k, N = Math.max(.45, K), E = Math.max(START.tier === 'min' ? .26 : .33, K) /* real windows end where painted ones begin */, V = Math.min(1000, this.view + (START.tier === 'min' ? 55 : 90))
    this.yard.group.visible = x > 1000; here.group.visible = x < 1000
    for (const S of [here, this.yard]) { if (!S.group.visible) continue; for (const [a, c] of S.pairs) { const s = a.boundingSphere!, d = Math.hypot(s.center.x - x, s.center.z - z) - s.radius; const v = d < 45 * Math.max(.4, K); set(a, v); set(c, !v); if (!(++n & 255)) yield 1 } for (const m of S.small) { const s = m.boundingSphere!; set(m, Math.hypot(s.center.x - x, s.center.z - z) < 260 * K); if (!(++n & 255)) yield 1 } const small = this.smalls.get(S) || new Set<THREE.Object3D>(S.small); this.smalls.set(S, small)
      for (const o of S.blocks) { if (!(++n & 255)) yield 1; const u = o.userData, d = Math.hypot(u.cell[0] - x, u.cell[1] - z); if (u.from) set(o, d >= (START.tier === 'min' ? 0 : u.from * E) && d < Math.min(900, V)); else if (u.near) { if (d > u.near * (u.near === 190 ? E : u.near > 330 ? K : u.near < 300 ? Math.max(.33, K) : N)) set(o, false); else if (!S.paired.has(o) && !small.has(o)) set(o, true) } else set(o, d < V) }; for (const o of S.sky) set(o, V > 600) /* beyond a short view */; for (let i = 0; i < put.length; i++) put[i].visible = val[i]; put.length = val.length = 0; S.group.children = S.all.filter(o => o.visible || !o.userData.cell) } }
  /** Without a graphics card: windows above the ground floor are painted on the wall, and mirrors leave out the small parts of houses (layer 1) */
  private thin(s: Scene) { const done = new WeakMap<object, number>(), gone = /^(balR|balS|awning|veranda|laundry|plant|ac)$/
    for (const o of s.all) if (o instanceof THREE.Mesh) { const n = (o.material as THREE.Material).name; if (o.userData.near === 190 || /^(hedge|iron|bin|scoot)/.test(n)) o.layers.set(1)
      if (!(o instanceof THREE.InstancedMesh) || !/^(frame|glass|lit|shut|balR|balS|awning|veranda|laundry|plant|ac)$/.test(n)) continue
      const a = o.instanceMatrix, m = a.array; let k = done.get(a); if (k === undefined) { k = 0; for (let i = 0; i < o.count; i++) if (!gone.test(n) && m[i * 16 + 13] < terrain(m[i * 16 + 12], m[i * 16 + 14]) + 3.2) { if (k !== i) { m.copyWithin(k * 16, i * 16, i * 16 + 16); const c = o.instanceColor?.array; c?.copyWithin(k * 3, i * 3, i * 3 + 3) } k++ } done.set(a, k); a.needsUpdate = true; if (o.instanceColor) o.instanceColor.needsUpdate = true } o.count = k } }
  private smalls = new WeakMap<Scene, Set<THREE.Object3D>>()
  setNight(n: number) { this.night = n; materials.night(n) }
  /** look: the street can shine after the rain while the tyres already hold well */
  setWet(w: number, look = w) { this.wet = w; materials.wet(look) }
  /** Place in the whole city of a point in the loaded area, and back */
  global(x: number, z: number): P2 { return [x + O.x, z + O.z] }
  update(dt: number) { this.clock += dt; const t = this.clock % 46, L: Record<string, string> = {}; for (const g of [0, 1]) { const u = (t + g * 23) % 46; L[g] = u < 17 ? 'green' : u < 21 ? 'yellow' : 'red' } for (const s of this.signals) s.state = L[s.group] as 'red'; materials.lights(L); this.beacons.update(this.signals) }
}
