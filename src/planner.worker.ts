import { Planner, type Shape, type Obst } from './planner.ts'
import type { Layout } from './exercises.ts'
let P: Planner | null = null, id = 0
self.onmessage = (e: MessageEvent<{ t: 'solve'; id: number; y: Layout; S: Shape; O: Obst[] } | { t: 'path'; id: number; p: [number, number, number, number, number] }>) => { const m = e.data; if (m.t === 'solve') { id = m.id; const [x, z, a] = m.y.start; for (const k of [.13, .05]) { P = new Planner(m.y, m.S, m.O, k); P.solve(); if (P.path(x - Math.sin(a) * m.S.b, z + Math.cos(a) * m.S.b, a)) break } /* first with room to spare, then as tight as it must be */ self.postMessage({ t: 'ok', id }) } else if (P && m.id === id) self.postMessage({ t: 'path', id, path: P.path(...m.p) }) }
