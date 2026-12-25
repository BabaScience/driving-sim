import * as THREE from 'three'
import type { World } from './world.ts'
import type { Car } from './physics.ts'
import { SPEC } from './garage.ts'
import { loadCrowd, type Kind } from './crowd.ts'
import type { Zebra, Walk } from './plan.ts'
import type { Shown } from './recorder.ts'
type P2 = [number, number]
interface Walker { x: number; z: number; yaw: number; v: number; ph: number; road: number; s: number; way: 1 | -1; side: 1 | -1; off: number; mode: 'walk' | 'wait' | 'cross' | 'off'; z0: Zebra | null; t: number; rest: number; h: number; hit: number; kind: number; tint: number[]; mix: number; idle: number }
const N = 34, NEAR = 26, TINT = [[1, 1, 1], [.62, .66, .78], [1.12, .95, .82], [.8, .9, .74], [.55, .53, .55], [1.1, 1.02, .98], [.95, .72, .68], [.72, .84, 1.02]]
/** People on the pavements. They use the zebra crossings, and on those you must let them pass. */
export class People {
  list: Walker[] = []; group = new THREE.Group(); get zebras() { return this.w.zebras } count = N; private w: World; private crowd: Kind[] = []; private roads: Walk[] = []
  constructor(w: World) { this.w = w; this.roads = w.walks }
  /** The loaded area moved: everybody walks on along the same pavement */
  moved(dx: number, dz: number) { const old = this.roads; this.roads = this.w.walks; const at = new Map(this.roads.map((r, i) => [r.id, i])); for (const q of this.list) { if (q.mode === 'off') continue; q.x += dx; q.z += dz; const i = at.get(old[q.road].id), z = q.z0; if (z) q.z0 = this.zebras.find(k => Math.hypot(k.p[0] - z.p[0] - dx, k.p[1] - z.p[1] - dz) < .5) || null; if (i === undefined || z && !q.z0) q.mode = 'off'; else q.road = i } }
  /** Brings the people in. Without them the pavements stay empty: nobody invisible to run over. */
  async load(ready: (t: THREE.Texture) => void) { try { this.crowd = await loadCrowd(N); for (const k of this.crowd) { k.maps.forEach(ready); this.group.add(...k.lods) } } catch (e) { console.error('people not loaded', e) } }
  private at(r: number, s: number): { p: P2; d: P2 } { const R = this.roads[r]; for (let i = 1; i < R.pts.length; i++) { const a = R.pts[i - 1], b = R.pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6; if (s <= L || i === R.pts.length - 1) { const d: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; return { p: [a[0] + d[0] * s, a[1] + d[1] * s], d } } s -= L } return { p: R.pts[0], d: [0, 1] } }
  /** How far from the road centre this pavement is walkable, or 0 */
  private pave(r: number, s: number, side: number, want: number) { const { p, d } = this.at(r, s), w = this.w, free = (o: number) => { const x = p[0] - d[1] * o * side, z = p[1] + d[0] * o * side; return !w.isRoad(x, z) && !w.isBuilding(x, z) && Math.abs(x) < 865 && Math.abs(z) < 865 }; if (free(want) && free(want - .3) && free(want + .3)) return want; const h = this.roads[r].w / 2; for (let o = h + .5; o < h + 5; o += .3) if (free(o) && free(o + .35) && free(o - .3)) return o + .05; return 0 }
  private spawn(q: Walker, px: number, pz: number, min: number) { const by = this.roads.map((_, i) => i).filter(i => this.roads[i].pts.some(p => Math.hypot(p[0] - px, p[1] - pz) < 210)); if (!by.length) { q.mode = 'off'; return } for (let k = 0; k < 30; k++) { const r = by[Math.random() * by.length | 0], R = this.roads[r], s = R.z.length && Math.random() < .7 ? R.z[Math.random() * R.z.length | 0].s + (Math.random() - .5) * 30 : Math.random() * R.len; if (s < 2 || s > R.len - 2) continue; const { p, d } = this.at(r, s), dd = Math.hypot(p[0] - px, p[1] - pz); if (dd < min || dd > 170) continue; const side = Math.random() < .5 ? 1 : -1, o = this.pave(r, s, side, R.w / 2 + 1.3); if (!o) continue; Object.assign(q, { road: r, s, side, off: o, way: Math.random() < .5 ? 1 : -1, mode: 'walk', x: p[0] - d[1] * o * side, z: p[1] + d[0] * o * side, rest: 3 }); return } q.mode = 'off' }
  /** Who is near a place now, for the replay */
  seen(x: number, z: number, dx: number, dz: number): Shown[] { return this.list.filter(q => q.mode !== 'off' && Math.hypot(q.x - x, q.z - z) < 45).map(q => ({ k: q.kind, x: q.x + dx, z: q.z + dz, yaw: q.yaw, r: q.ph, s: q.idle, c: 0, b: 0, m: q.mix, tint: q.tint, h: q.h })) }
  /** Draws remembered people in place of the ones walking now */
  pose(l: Shown[], at: number[]) { const C = this.crowd, B = new THREE.Matrix4(), V = new THREE.Vector3(); for (const k of C) for (const m of k.lods) m.count = 0
    for (const q of l) { const K = C[q.k as number]; if (!K) continue; const im = K.lods[Math.hypot(q.x - at[0], q.z - at[1]) < NEAR ? 0 : 1], i = im.count++, t = q.tint!; B.makeRotationY(-q.yaw).scale(V.setScalar(q.h!)).setPosition(q.x, this.w.height(q.x, q.z), q.z); im.setMatrixAt(i, B); (im.geometry.attributes.aPose as THREE.InstancedBufferAttribute).setXYZW(i, q.r, q.s, q.m!, 0); (im.geometry.attributes.aTint as THREE.InstancedBufferAttribute).setXYZ(i, t[0], t[1], t[2]) }
    for (const k of C) for (const m of k.lods) if (m.visible = m.count > 0) { m.instanceMatrix.needsUpdate = true; m.geometry.attributes.aPose.needsUpdate = true; m.geometry.attributes.aTint.needsUpdate = true } }
  /** Is somebody walking on the road near this point? */
  inWay(x: number, z: number, r: number) { return this.list.some(q => q.mode === 'cross' && Math.abs(q.x - x) < r && Math.abs(q.z - z) < r && this.w.isRoad(q.x, q.z)) }
  update(dt: number, me: Car, cars: { x: number; z: number; v: number; yaw: number; on: boolean }[]) {
    const w = this.w, far = me.x > 1000, C = this.crowd, want = C.length ? this.count : 0
    if (this.list.length > want) this.list.length = want; while (this.list.length < want) { const kind = (this.list.length * 5 + (this.list.length / 12 | 0)) % C.length, m = C[kind].meta, h = .95 + Math.random() * .08; this.list.push({ x: 0, z: 0, yaw: 0, v: m.stride / m.secs * h * (.9 + Math.random() * .2), ph: Math.random() * 20, road: 0, s: 0, way: 1, side: 1, off: 0, mode: 'off', z0: null, t: 0, rest: 0, h, hit: 0, kind, tint: TINT[this.list.length < C.length ? 0 : Math.random() * TINT.length | 0], mix: 1, idle: Math.random() * 12 }); this.spawn(this.list[this.list.length - 1], me.x, me.z, 12) } this.list.length = want
    const B = new THREE.Matrix4(), V = new THREE.Vector3(); for (const k of C) for (const m of k.lods) m.count = 0
    for (const q of this.list) {
      if (far) continue; if (q.mode === 'off' || Math.hypot(q.x - me.x, q.z - me.z) > 190) { this.spawn(q, me.x, me.z, 60); if (q.mode === 'off') continue }
      let tx = 0, tz = 0, go = true; q.rest -= dt
      if (q.mode === 'walk') { const R = this.roads[q.road]; q.s += q.way * q.v * dt; if (q.s < 1.5 || q.s > R.len - 1.5) { q.way = -q.way as 1; q.s = Math.max(1.6, Math.min(R.len - 1.6, q.s)) } const o = this.pave(q.road, q.s + q.way * .6, q.side, q.off); if (!o) { q.way = -q.way as 1; q.s += q.way * .8 } else q.off += Math.max(-dt * 1.4, Math.min(dt * 1.4, o - q.off)); const { p, d } = this.at(q.road, q.s); tx = p[0] - d[1] * q.off * q.side; tz = p[1] + d[0] * q.off * q.side
        if (q.rest < 0) for (const z of R.z) if (Math.abs(z.s - q.s) < .5) { q.rest = 14; if (Math.random() < .6) { q.mode = 'wait'; q.z0 = z.q; q.t = 0 } } }
      else if (q.mode === 'wait') { const z = q.z0!, o = z.w / 2 + .45, sd = Math.sign(-(q.x - z.p[0]) * z.dir[1] + (q.z - z.p[1]) * z.dir[0]) || 1; tx = z.p[0] - z.dir[1] * o * sd; tz = z.p[1] + z.dir[0] * o * sd; q.t += dt; const there = Math.hypot(tx - q.x, tz - q.z) < .25; go = !there
        if (there && q.t > 1.4) { const danger = (x: number, zz: number, v: number, yaw: number) => { const dx = z.p[0] - x, dz = z.p[1] - zz, f = dx * Math.sin(yaw) - dz * Math.cos(yaw); return v > .8 && f > -1 && Math.hypot(dx, dz) < 5 + v * v / 6 + v * 1.1 }, clear = !danger(me.x, me.z, me.speed, me.yaw) && !cars.some(c => c.on && danger(c.x, c.z, c.v, c.yaw)); if (z.sig ? z.sig.state === 'red' && clear : clear || q.t > 9 && !danger(me.x, me.z, me.speed * .8, me.yaw)) { q.mode = 'cross'; q.side = sd as 1; q.t = 0 } } }
      else { const z = q.z0!, o = z.w / 2 + 1.2; tx = z.p[0] + z.dir[1] * o * q.side; tz = z.p[1] - z.dir[0] * o * q.side; if (Math.hypot(tx - q.x, tz - q.z) < .3) { q.mode = 'walk'; q.side = -q.side as 1; q.rest = 14; const R = this.roads[q.road], h = R.z.find(k => k.q === z); if (h) q.s = h.s; const { p, d } = this.at(q.road, q.s); q.side = Math.sign(-(q.x - p[0]) * d[1] + (q.z - p[1]) * d[0]) as 1 || 1; q.off = Math.abs(-(q.x - p[0]) * d[1] + (q.z - p[1]) * d[0]) } }
      if (q.hit > 0) { q.hit -= dt; go = false }
      const dx = tx - q.x, dz = tz - q.z, d = Math.hypot(dx, dz), sp = go ? Math.min(d / dt, q.v * (q.mode === 'cross' ? 1.15 : 1.02)) : 0; if (d > .02 && sp) { q.x += dx / d * sp * dt; q.z += dz / d * sp * dt; let a = Math.atan2(dx, -dz) - q.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); q.yaw += a * Math.min(1, dt * 7) } else if (q.mode === 'wait' && q.z0) { let a = Math.atan2(q.z0.p[0] - q.x, -(q.z0.p[1] - q.z)) + Math.sin(q.t * 1.7) * .7 - q.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); q.yaw += a * Math.min(1, dt * 4) }
      // the step follows the metres really walked, so feet stay where they land
      const K = C[q.kind], near = Math.hypot(q.x - me.x, q.z - me.z) < NEAR, im = K.lods[near ? 0 : 1], i = im.count++; q.ph = (q.ph + sp * dt / (K.meta.stride * q.h) * 20) % 20; q.idle = (q.idle + dt * .8) % 12; q.mix += (Math.min(1, sp / .5) - q.mix) * Math.min(1, dt * 6)
      B.makeRotationY(-q.yaw).scale(V.setScalar(q.h)).setPosition(q.x, w.height(q.x, q.z), q.z); im.setMatrixAt(i, B); (im.geometry.attributes.aPose as THREE.InstancedBufferAttribute).setXYZW(i, q.ph, q.idle, q.mix, 0); (im.geometry.attributes.aTint as THREE.InstancedBufferAttribute).setXYZ(i, q.tint[0], q.tint[1], q.tint[2])
    }
    for (const k of C) for (const m of k.lods) if (m.visible = m.count > 0) { m.instanceMatrix.needsUpdate = true; m.geometry.attributes.aPose.needsUpdate = true; m.geometry.attributes.aTint.needsUpdate = true }
  }
  /** Distance from a person to the car body, negative when touching */
  touch(car: Car) { let best = 99, who: Walker | null = null; for (const q of this.list) { if (q.mode === 'off') continue; const dx = q.x - car.x, dz = q.z - car.z, f = dx * Math.sin(car.yaw) - dz * Math.cos(car.yaw), r = dx * Math.cos(car.yaw) + dz * Math.sin(car.yaw), d = Math.hypot(Math.max(0, Math.abs(f - (SPEC.front - SPEC.rear) / 2) - (SPEC.front + SPEC.rear) / 2), Math.max(0, Math.abs(r) - SPEC.halfW)); if (d < best) { best = d; who = q } } return { d: best - .2, who } }
}
