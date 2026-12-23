import * as THREE from 'three'
import { mat } from './materials.ts'
export interface Spot { p: number; u: number; v: number; w: number; h: number; shop: boolean }
const S = 2048
/** Street plates, bus stops and shop signs of one area, painted together on a few large pictures */
export class Sheet {
  static count = 0; id = Sheet.count++; private pages: { c: OffscreenCanvas; g: OffscreenCanvasRenderingContext2D; x: number; y: number; row: number; shop: boolean; quads: THREE.BufferGeometry[] }[] = []; private made = new Map<string, Spot>()
  /** Paints a sign once and remembers where */
  get(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, shop = false): Spot {
    const k = (shop ? 's' : 'p') + key, old = this.made.get(k); if (old) return old; let p = this.pages.findIndex(q => q.shop === shop && (q.x + w + 4 <= S && q.y + Math.max(q.row, h) + 4 <= S || q.y + q.row + h + 8 <= S)); if (p < 0) { const c = new OffscreenCanvas(S, S), g = c.getContext('2d')!; p = this.pages.push({ c, g, x: 2, y: 2, row: 0, shop, quads: [] }) - 1 }
    const q = this.pages[p]; if (q.x + w + 4 > S || q.y + h + 4 > S) { q.x = 2; q.y += q.row + 4; q.row = 0 } q.g.save(); q.g.translate(q.x, q.y); q.g.beginPath(); q.g.rect(0, 0, w, h); q.g.clip(); draw(q.g as unknown as CanvasRenderingContext2D); q.g.restore(); const s = { p, u: (q.x + .5) / S, v: (q.y + .5) / S, w: (w - 1) / S, h: (h - 1) / S, shop }; q.x += w + 4; q.row = Math.max(q.row, h); this.made.set(k, s); return s }
  /** Hangs a sign: w by h metres, facing ry, readable from both sides */
  quad(s: Spot, w: number, h: number, x: number, y: number, z: number, ry: number, out = .03, both = true) { for (const b of both ? [0, 1] : [0]) { const g = new THREE.PlaneGeometry(w, h), u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setXY(i, s.u + u.getX(i) * s.w, s.v + (1 - u.getY(i)) * s.h); if (b) g.rotateY(Math.PI); g.translate(0, 0, b ? -out : out); this.pages[s.p].quads.push(g.rotateY(ry).translate(x, y, z)) } }
  key(i: number) { return `${this.pages[i].shop ? 'shops' : 'plates'}:${this.id}:${i}` }
  meshes(merge: (l: THREE.BufferGeometry[]) => THREE.BufferGeometry): THREE.Mesh[] { return this.pages.flatMap((p, i) => { if (!p.quads.length) return []; const m = new THREE.Mesh(merge(p.quads), mat(this.key(i))); if (p.shop) m.userData.level = true; return [m] }) }
  pictures() { return this.pages.map((p, i) => ({ key: this.key(i), bmp: p.c.transferToImageBitmap() })) }
}
