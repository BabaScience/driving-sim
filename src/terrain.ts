import * as THREE from 'three'
import type { City } from './city.ts'
/** Where the middle of the loaded area lies, in metres from the first street of the game */
export const O = { x: 0, z: 0 }
const N = 89, STEP = 20, HALF = 880
let G = new Float32Array(N * N), FAR: City['far'] = { x0: 0, z0: 0, step: 1, nx: 2, nz: 2, h: [0, 0, 0, 0] }
export const setFar = (f: City['far']) => { FAR = f }
/** Ground of 16 squares, 23 by 23 heights each. Squares that don't exist use the rough map of the whole city. */
export function gridOf(H: Float32Array[], x: number, z: number) { const g = new Float32Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let v = NaN; for (const [a, b] of [[Math.min(3, i / 22 | 0), Math.min(3, j / 22 | 0)], [Math.max(0, Math.ceil(i / 22) - 1), Math.max(0, Math.ceil(j / 22) - 1)]]) if (isNaN(v)) v = H[b * 4 + a][(j - b * 22) * 23 + i - a * 22]; g[j * N + i] = isNaN(v) ? rough(x - HALF + i * STEP, z - HALF + j * STEP) : v } return g }
export function setTerrain(g: Float32Array, x: number, z: number) { G = g as never; O.x = x; O.z = z }
/** Height from the rough map of the whole city, by place in the city */
export function rough(X: number, Z: number) { const u = Math.max(0, Math.min(FAR.nx - 1.001, (X - FAR.x0) / FAR.step)), v = Math.max(0, Math.min(FAR.nz - 1.001, (Z - FAR.z0) / FAR.step)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, h = FAR.h, k = j * FAR.nx + i; return (h[k] * (1 - a) + h[k + 1] * a) * (1 - b) + (h[k + FAR.nx] * (1 - a) + h[k + FAR.nx + 1] * a) * b }
const B = (t: number) => { const s = 1 - t; return [s * s * s / 6, (3 * t * t * t - 6 * t * t + 4) / 6, (3 * s * s * s - 6 * s * s + 4) / 6, t * t * t / 6] }
/** Real ground height in metres (smooth curve through the elevation grid). The training yard far to the east is flat. */
export function terrain(x: number, z: number): number {
  if (x > 1000) return 0
  const step = STEP, half = HALF, n = N, h = G, e = Math.max(Math.abs(x), Math.abs(z)), fade = Math.max(0, Math.min(1, (HALF - 2 - e) / 80)); if (!fade) return rough(x + O.x, z + O.z); const u = Math.max(0, Math.min(n - 1.001, (x + half) / step)), v = Math.max(0, Math.min(n - 1.001, (z + half) / step)), i = Math.floor(u), j = Math.floor(v), a = B(u - i), b = B(v - j); let s = 0
  for (let q = 0; q < 4; q++) { const jj = Math.max(0, Math.min(n - 1, j + q - 1)) * n; for (let p = 0; p < 4; p++) s += h[jj + Math.max(0, Math.min(n - 1, i + p - 1))] * a[p] * b[q] }
  return fade === 1 ? s : s * fade + rough(x + O.x, z + O.z) * (1 - fade)
}
/** Split long edges at their middle. Shared edges split the same way, so no cracks appear. */
export function subdivide(g: THREE.BufferGeometry, max: number) {
  const s = (g.index ? g.toNonIndexed() : g).attributes.position.array, out: number[] = [], st: number[][] = [], M = max * max
  for (let i = 0; i < s.length; i += 9) { st.push([s[i], s[i + 1], s[i + 2], s[i + 3], s[i + 4], s[i + 5], s[i + 6], s[i + 7], s[i + 8]])
    while (st.length) { const t = st.pop()!, d = (a: number, b: number) => (t[a] - t[b]) ** 2 + (t[a + 2] - t[b + 2]) ** 2, e = [d(0, 3), d(3, 6), d(6, 0)], k = e.indexOf(Math.max(...e)); if (e[k] <= M) { out.push(...t); continue }
      const a = k * 3, b = (k * 3 + 3) % 9, c = (k * 3 + 6) % 9, m = [(t[a] + t[b]) / 2, (t[a + 1] + t[b + 1]) / 2, (t[a + 2] + t[b + 2]) / 2], P = (q: number) => t.slice(q, q + 3); st.push([...P(a), ...m, ...P(c)], [...m, ...P(b), ...P(c)]) } }
  const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); return r
}
const hash = (i: number, j: number) => { let n = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296 }
export function noise(x: number, z: number) { const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b }
/** Lay finished scenery on the ground. Anything marked level (buildings, cars) already has its height. */
export function drape(root: THREE.Object3D) {
  const m = new THREE.Matrix4(), done = new Set<unknown>() // near and far versions share one list of places: lift it once
  for (const o of root.children) { if (o.userData.level) continue
    if (o instanceof THREE.InstancedMesh) { if (done.has(o.instanceMatrix)) { o.computeBoundingSphere(); continue } done.add(o.instanceMatrix); for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); m.elements[13] += terrain(m.elements[12], m.elements[14]); o.setMatrixAt(i, m) } o.computeBoundingSphere() }
    else if (o instanceof THREE.Mesh && o.position.lengthSq() === 0) { const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + terrain(p.getX(i), p.getZ(i))); p.needsUpdate = true; o.geometry.computeBoundingSphere() }
    else o.position.y += terrain(o.position.x, o.position.z) }
}
