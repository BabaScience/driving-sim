import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
const plain = (g: THREE.BufferGeometry) => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k); if (!n.attributes.uv) n.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2)); if (!n.attributes.normal) n.computeVertexNormals(); return n }
export const merge = (l: THREE.BufferGeometry[]) => mergeGeometries(l.map(plain))
export const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const g = new THREE.BoxGeometry(w, h, d); if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz); g.translate(x, y, z); return g }
/** Convex block from 8 corners: bottom ring then top ring, each [x,y,z] clockwise seen from above */
export function hexa(p: number[][]) {
  const v: number[] = [], q = (a: number, b: number, c: number, d: number) => v.push(...p[a], ...p[c], ...p[b], ...p[a], ...p[d], ...p[c])
  q(3, 2, 1, 0); q(4, 5, 6, 7); q(0, 1, 5, 4); q(1, 2, 6, 5); q(2, 3, 7, 6); q(3, 0, 4, 7)
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(v.length / 3 * 2).fill(0), 2)); g.computeVertexNormals(); return g
}
// how often each colour is really seen: mostly whites, greys and black
export const PAINTS = [0xf0f0ee, 0xe9e9e6, 0xf2f1ec, 0x9a9ea2, 0x84888c, 0x5b5f63, 0x2e3134, 0x141517, 0x191b20, 0xb8bbbd, 0x8c1519, 0x1c3a66, 0x4e7ea3, 0xd8d0bb, 0x3c5a50, 0xc9ccce]
