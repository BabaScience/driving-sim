import * as THREE from 'three'
import { mat } from './materials.ts'
import { PAINTS } from './carmodel.ts'
import { CAR_PARTS, type CarShape, type Kind } from './cars.ts'
import { addBox, ARENA, KERB } from './streets.ts'
import type { Layout } from './exercises.ts'
import type { Seg } from './physics.ts'
/** The exercise yard: built in a moment from a plan in exercises.ts, without the streets of Rome. The whole yard leans when the exercise is on a slope. */
export class Arena {
  group = new THREE.Group(); y: Layout | null = null; segs: Seg[] = []; private made: THREE.BufferGeometry[] = []; private line: THREE.Mesh | null = null; private goal: THREE.Mesh | null = null
  shapes: Record<Kind, CarShape>
  constructor(shapes: Record<Kind, CarShape>) { this.shapes = shapes; this.group.matrixAutoUpdate = false; this.group.visible = false }
  height(lx: number, lz: number) { const y = this.y; if (!y) return 0; let k = 0; for (const [a, b, c, d] of y.kerbs) { const e = Math.min(lx - a, c - lx, lz - b, d - lz); if (e > -.05) k = Math.max(k, Math.min(1, (e + .05) / .1)) } return -y.slope * lz + KERB * k }
  private geo(g: THREE.BufferGeometry) { if (!g.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); this.made.push(g); return g }
  private add(g: THREE.BufferGeometry, m: string | THREE.Material, x = 0, y = 0, z = 0, yaw = 0, cast = false) { const o = new THREE.Mesh(this.geo(g), typeof m === 'string' ? mat(m) : m); o.position.set(x, y, z); o.rotation.y = -yaw; o.castShadow = cast; o.receiveShadow = true; this.group.add(o); return o }
  private flat(m: string | THREE.Material, x0: number, z0: number, x1: number, z1: number, y: number) { const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2), u = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < 4; i++) u.setXY(i, p.getX(i), p.getZ(i)); return this.add(g, m, (x0 + x1) / 2, y, (z0 + z1) / 2) }
  private solid(m: string, x: number, z: number, yaw: number, w: number, h: number, l: number, up = 0) { const g = new THREE.BoxGeometry(w, h, l), u = g.attributes.uv; for (let i = 0; i < 24; i++) { const f = i >> 2; u.setXY(i, u.getX(i) * (f < 2 ? l : w), u.getY(i) * (f === 2 || f === 3 ? l : h)) } return this.add(g, m, x, up + h / 2, z, yaw, true) }
  clear() { this.group.clear(); for (const g of this.made) g.dispose(); this.made = []; this.line = this.goal = null }
  build(y: Layout) {
    this.clear(); this.y = y; this.segs = []; const [x0, z0, x1, z1] = y.road; this.group.matrix.makeTranslation(ARENA, 0, 0).multiply(new THREE.Matrix4().set(1, 0, 0, 0, 0, 1, -y.slope, 0, 0, 0, 1, 0, 0, 0, 0, 1)); this.group.matrixWorldNeedsUpdate = true
    this.flat('yard', x0 - 3, z0 - 3, x1 + 3, z1 + 3, 0); this.flat('path', x0 - 60, z0 - 60, x1 + 60, z1 + 60, -.03)
    for (const [a, b, c, d] of y.kerbs) { this.solid('kerb', (a + c) / 2, (b + d) / 2, 0, c - a, KERB, d - b); this.flat('pav', a + .14, b + .14, c - .14, d - .14, KERB + .004) }
    for (const [c, x, z, a, b, l, w] of y.lines) this.add(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2), 'paint:' + c, x, .012, z, Math.atan2(a, -b))
    for (const q of y.boxes) {
      if (q.k === 'cone') { this.add(new THREE.ConeGeometry(.14, .62, 14).translate(0, .33, 0), 'cone', q.x, 0, q.z, 0, true); this.solid('cone', q.x, q.z, 0, .34, .04, .34); this.add(new THREE.CylinderGeometry(.075, .098, .13, 14).translate(0, .36, 0), 'white', q.x, 0, q.z) }
      else if (q.k === 'barrier') { const along = q.l > q.w, L = Math.max(q.l, q.w), n = Math.max(1, Math.round(L / 1.2)); for (let i = 0; i < n; i++) { const o = (i + .5) / n * L - L / 2; this.solid(i & 1 ? 'white' : 'cone', q.x + (along ? 0 : o), q.z + (along ? o : 0), 0, along ? q.w : L / n, .95, along ? L / n : q.l) } }
      else { const h = y.indoor ? 2.7 : q.k === 'pillar' ? 2.7 : 2.3; this.solid('stucco', q.x, q.z, q.yaw, q.w, h, q.l); if (q.k === 'pillar') this.solid('cone', q.x, q.z, q.yaw, q.w + .02, .5, q.l + .02, .35) }
      addBox(q.x + ARENA, q.z, q.yaw, q.w, q.l, this.segs) }
    for (const c of y.cars) { const s = this.shapes[c.kind], M = new THREE.Matrix4().makeRotationY(-c.yaw).setPosition(c.x, 0, c.z), kerb = this.height(c.x, c.z) + y.slope * c.z; if (kerb) M.setPosition(c.x, kerb, c.z); for (const p of CAR_PARTS) { const im = new THREE.InstancedMesh(s.near[p], mat(`car:${c.kind}:${p}`), 1); im.setMatrixAt(0, M); if (p === 'body') { im.setColorAt(0, new THREE.Color(PAINTS[c.c % PAINTS.length])); im.castShadow = true } im.receiveShadow = true; im.frustumCulled = false; this.group.add(im) } addBox(c.x + ARENA, c.z, c.yaw, s.w, s.len, this.segs) }
    // what stands around: houses along the sides, or the ceiling of a garage
    if (y.indoor) { this.solid('path', (x0 + x1) / 2, (z0 + z1) / 2, 0, x1 - x0 + 8, .3, z1 - z0 + 8, 2.72).userData.lid = true; for (let x = x0 + 4; x < x1; x += 7) { const lamp = new THREE.MeshBasicMaterial({ color: 0xfff3d6 }); this.add(new THREE.BoxGeometry(2.4, .06, .16), lamp, x, 2.68, z1 * .5).userData.lid = true } for (const [a, b, c, d] of [[x0 - 4, z0 - 4, x1 + 4, z0 - 3.7], [x0 - 4, z1 + 3.7, x1 + 4, z1 + 4], [x0 - 4, z0 - 4, x0 - 3.7, z1 + 4], [x1 + 3.7, z0 - 4, x1 + 4, z1 + 4]]) this.solid('wall', (a + c) / 2, (b + d) / 2, 0, c - a, 2.8, d - b) }
    else { let i = 0; const H = [13, 17, 11, 19, 15], T = [0xe9c9a2, 0xe3b58c, 0xf0dcc0, 0xd99f7c, 0xeadfcd], house = (x: number, z: number, w: number, l: number) => { const h = H[i % 5], g = new THREE.BoxGeometry(w, h, l), m = this.tints[i % 5] ||= (() => { const k = (mat('sky') as THREE.MeshStandardMaterial).clone(); k.color.set(T[i % 5]); return k })(); i++; this.add(g, m, x, h / 2 - .5, z, 0, true) }
      for (let z = z1 + 5; z > z0 - 14; z -= 16.5) { house(x0 - 10, z, 12, 16); house(x1 + 10, z, 12, 16) } for (let x = x0 + 4; x < x1 + 8; x += 16.5) { house(x, z0 - 13, 16, 12); house(x, z1 + 13, 16, 12) } }
    for (const [a, b, c, d] of [[x0 - 2, z0 - 2, x1 + 2, z0 - 2], [x1 + 2, z0 - 2, x1 + 2, z1 + 2], [x1 + 2, z1 + 2, x0 - 2, z1 + 2], [x0 - 2, z1 + 2, x0 - 2, z0 - 2]]) this.segs.push({ ax: a + ARENA, az: b, bx: c + ARENA, bz: d })
    if (y.goal) { const g = y.goal, w = g.w / 2, l = g.len / 2, t = .1, p: number[] = [], q = (a: number, b: number, c: number, d: number) => p.push(a, 0, b, a, 0, d, c, 0, d, a, 0, b, c, 0, d, c, 0, b); q(-w, -l, -w + t, l); q(w - t, -l, w, l); q(-w, -l, w, -l + t); q(-w, l - t, w, l); p.push(0, 0, -.8, -.5, 0, .1, .5, 0, .1); const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); this.goal = this.add(G, this.blue, g.x, .03, g.z, g.yaw); this.goal.receiveShadow = false }
  }
  private tints: THREE.Material[] = []; private blue = new THREE.MeshBasicMaterial({ color: 0x2f9bff, side: THREE.DoubleSide, transparent: true, opacity: .95, depthWrite: false }); private green = new THREE.MeshBasicMaterial({ color: 0x35d07a, side: THREE.DoubleSide, transparent: true, opacity: .95, depthWrite: false }); private trace = new THREE.MeshBasicMaterial({ color: 0xffb3d6, side: THREE.DoubleSide, transparent: true, opacity: .75, depthWrite: false })
  /** Off for a camera that looks from above */
  lid(on: boolean) { for (const o of this.group.children) if (o.userData.lid) o.visible = on }
  ok(v: boolean) { if (this.goal) this.goal.material = v ? this.green : this.blue }
  /** The way to follow, painted on the ground where the car's middle goes */
  show(pts: [number, number, number, number][] | null) { if (this.line) { this.group.remove(this.line); this.line.geometry.dispose(); this.line = null } if (!pts || pts.length < 2) return; const p: number[] = [], d = pts[1][3]; for (let i = 1; i < pts.length && pts[i][3] === d; i++) { const [ax, az, a] = pts[i - 1], [bx, bz, b] = pts[i], w = .07; p.push(ax - Math.cos(a) * w, 0, az - Math.sin(a) * w, ax + Math.cos(a) * w, 0, az + Math.sin(a) * w, bx + Math.cos(b) * w, 0, bz + Math.sin(b) * w, ax - Math.cos(a) * w, 0, az - Math.sin(a) * w, bx + Math.cos(b) * w, 0, bz + Math.sin(b) * w, bx - Math.cos(b) * w, 0, bz - Math.sin(b) * w) } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); this.line = new THREE.Mesh(g, this.trace); this.line.position.y = .025; this.line.frustumCulled = false; this.group.add(this.line) }
}
