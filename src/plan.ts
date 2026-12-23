import type { Road, P2, Signal } from './streets.ts'
import type { Builder } from './build.ts'
import { Route } from './route.ts'
// Slow questions about the street plan, answered once per area in the background worker.
export interface Zebra { p: P2; dir: P2; w: number; sig: Signal | null }
export interface Walk { id: number; pts: P2[]; w: number; len: number; z: { s: number; q: Zebra }[] }
/** Zebra crossings, and the streets people walk along with the crossings on each */
export function walks(w: Builder): { zebras: Zebra[]; walks: Walk[] } {
  const zebras: Zebra[] = [], out: Walk[] = [], G = new Map<string, Zebra[]>()
  for (const c of w.map.crossings) { const n = w.nearest(...c.p); if (!n.road || n.road.kind === 'service' || n.dist > 3) continue; const sig = w.signals.find(s => Math.hypot(s.p[0] - c.p[0], s.p[1] - c.p[1]) < 14 && Math.abs(s.dir[0] * n.dir[0] + s.dir[1] * n.dir[1]) > .7) || null, q = { p: c.p, dir: n.dir, w: n.road.w, sig }, k = Math.floor(c.p[0] / 50) + ',' + Math.floor(c.p[1] / 50); zebras.push(q); const l = G.get(k); l ? l.push(q) : G.set(k, [q]) }
  const about = (r: Road) => { const s = new Set<Zebra>(), xs = r.pts.map(p => p[0]), zs = r.pts.map(p => p[1]); for (let i = Math.floor((Math.min(...xs) - 2) / 50); i <= Math.floor((Math.max(...xs) + 2) / 50); i++) for (let j = Math.floor((Math.min(...zs) - 2) / 50); j <= Math.floor((Math.max(...zs) + 2) / 50); j++) for (const q of G.get(i + ',' + j) || []) s.add(q); return s }
  for (const r of w.map.roads) { if (r.kind === 'service') continue; let len = 0; const z: Walk['z'] = [], Z = about(r); for (let i = 1; i < r.pts.length; i++) { const a = r.pts[i - 1], b = r.pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (const q of Z) { const t = ((q.p[0] - a[0]) * (b[0] - a[0]) + (q.p[1] - a[1]) * (b[1] - a[1])) / L; if (t >= 0 && t <= L && Math.hypot(a[0] + (b[0] - a[0]) * t / L - q.p[0], a[1] + (b[1] - a[1]) * t / L - q.p[1]) < 1.5) z.push({ s: len + t, q }) } len += L } if (len > 16) out.push({ id: r.id, pts: r.pts, w: r.w, len, z }) }
  return { zebras, walks: out }
}
/** Places where a driver really chooses a direction */
export function corners(w: Builder): P2[] { const into = new Map<number, number>(); for (const [, es] of w.adj) for (const e of es) if (e.road.kind !== 'service') into.set(e.to, (into.get(e.to) || 0) + 1); const out: P2[] = []; for (const [id, p] of w.pos) { const l = (w.adj.get(id) || []).filter(e => e.road.kind !== 'service'), n = l.length + (into.get(id) || 0); if (n >= 5 || l.length >= 2 && n >= 3 && l.some((a, i) => l.some((b, j) => i < j && a.dir[0] * b.dir[0] + a.dir[1] * b.dir[1] > -.85))) out.push(p) } return out }
/** Streets you can keep driving on for ever without turning round */
export const circuit = (w: Builder) => new Route(w.adj as never, w.pos).loop()
