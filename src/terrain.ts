import * as THREE from 'three'
interface Grid { step: number; half: number; n: number; h: number[] }
let G: Grid = { step: 20, half: 500, n: 2, h: [0, 0, 0, 0] }
export async function loadTerrain() { G = await (await fetch('./terrain.json')).json() }
const B = (t: number) => { const s = 1 - t; return [s * s * s / 6, (3 * t * t * t - 6 * t * t + 4) / 6, (3 * s * s * s - 6 * s * s + 4) / 6, t * t * t / 6] }
/** Real ground height in metres (smooth curve through the elevation grid). The training yard far to the east is flat. */
export function terrain(x: number, z: number): number {
  if (x > 1000) return 0
  const { step, half, n, h } = G, fade = Math.max(0, Math.min(1, 1 - (Math.max(Math.abs(x), Math.abs(z)) - half + 60) / 90)), u = Math.max(0, Math.min(n - 1.001, (x + half) / step)), v = Math.max(0, Math.min(n - 1.001, (z + half) / step)), i = Math.floor(u), j = Math.floor(v), a = B(u - i), b = B(v - j); let s = 0
  for (let q = 0; q < 4; q++) { const jj = Math.max(0, Math.min(n - 1, j + q - 1)) * n; for (let p = 0; p < 4; p++) s += h[jj + Math.max(0, Math.min(n - 1, i + p - 1))] * a[p] * b[q] }
  return s * fade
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
