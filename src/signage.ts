import * as THREE from 'three'
import type { Builder } from './build.ts'
import { KERB, type P2, type Pt, type Road, type Edge } from './streets.ts'
import { cell, paintCell } from './signs.ts'
import { mat } from './materials.ts'
import { terrain, O } from './terrain.ts'
import type { Approach, Junction } from './priority.ts'
import { WAY } from './streets.ts'
// Where the road signs and the paint on the road go, after the Italian rules (D.P.R. 495/1992, art. 79-152; the number in brackets is the article).
export const BIG = /^(primary|secondary)/, MID = /^(primary|secondary|tertiary)/, SMALL = /^(service|living_street)$/
/** Piazza Venezia and the ring road, measured from the first street of the game */
const CENTRE: P2 = [-7526, 2973]
type Dir = 'S' | 'R' | 'L'
const turnOf = (a: P2, b: P2): Dir | 'U' => { const c = a[0] * b[0] + a[1] * b[1], s = a[0] * b[1] - a[1] * b[0]; return c > .72 ? 'S' : c < -.85 ? 'U' : s > 0 ? 'R' : 'L' }
/** Which ways a driver may go at the junction, and which arms are there but closed */
export function choices(w: Pick<Builder, 'adj' | 'pos'>, j: { id: number; in: { from: number; dir: P2 }[] }, a: { from: number; dir: P2 }): { ok: Set<Dir>; shut: Set<Dir>; banned: Set<Dir> } {
  const into = (w.adj.get(a.from) || []).find(e => e.to === j.id), ok = new Set<Dir>(), shut = new Set<Dir>(), banned = new Set<Dir>(), out = (w.adj.get(j.id) || []).filter(e => e.road.kind !== 'service' && e.to !== a.from)
  for (const e of out) { const t = turnOf(a.dir, e.dir); if (t === 'U') continue; if (into?.no?.includes(e.road.id)) banned.add(t); else ok.add(t) }
  for (const q of j.in) { if (q.from === a.from || out.some(e => e.to === q.from)) continue; const t = turnOf(a.dir, [-q.dir[0], -q.dir[1]]); if (t !== 'U') shut.add(t) } // a one-way street that comes towards us
  for (const t of ok) { shut.delete(t); banned.delete(t) } return { ok, shut, banned } }
/** Flat coloured shapes on the road */
export class Floor {
  v: number[] = []; u: number[] = []; lists: Record<string, number[]> = { white: [], yellow: [], sky: [], black: [], steel: [], blue: [] }
  /** A painted rectangle: `along` metres in direction d, `across` metres wide */
  box(c: string, x: number, z: number, d: P2, along: number, across: number, y = .012) { const [dx, dz] = d, a = along / 2, b = across / 2, q = [[-a, -b], [a, -b], [a, b], [-a, b]].map(([f, s]) => [x + dx * f - dz * s, y, z + dz * f + dx * s]); this.lists[c].push(...q[0], ...q[2], ...q[1], ...q[0], ...q[3], ...q[2]) }
  /** A triangle that points at the driver who has to give way (144) */
  tooth(x: number, z: number, d: P2, base: number, high: number) { const [dx, dz] = d, q = [[high / 2, -base / 2], [high / 2, base / 2], [-high / 2, 0]].map(([f, s]) => [x + dx * f - dz * s, .013, z + dz * f + dx * s]); this.lists.white.push(...q[0], ...q[2], ...q[1]) }
  /** A drawn symbol, readable by whoever drives in direction d */
  sign(k: string, x: number, z: number, d: P2, across: number, along: number, y = .018) { const [u0, v0, u1, v1] = paintCell(k), n = Math.max(1, Math.ceil(along / 1.4)), p = (f: number, s: number) => [x + d[0] * f - d[1] * s, y, z + d[1] * f + d[0] * s]; for (let i = 0; i < n; i++) { const a = -along / 2 + along * i / n, b = -along / 2 + along * (i + 1) / n, va = v1 + (v0 - v1) * i / n, vb = v1 + (v0 - v1) * (i + 1) / n, h = across / 2; for (const [f, s, uu, vv] of [[a, -h, u0, va], [b, h, u1, vb], [b, -h, u0, vb], [a, -h, u0, va], [a, h, u1, va], [b, h, u1, vb]]) { this.v.push(...p(f, s)); this.u.push(uu, vv) } } }
}
interface Stand { x: number; z: number }
export function signage(w: Builder) {
  const M = w.map, H = M.half - 5, floor = new Floor(), gone = new Set(M.marks.filter(p => p.k === 'nomark').map(p => p.id)), R = (p: P2, d: P2, o: number): P2 => [p[0] - d[1] * o, p[1] + d[0] * o], go = (p: P2, d: P2, f: number): P2 => [p[0] + d[0] * f, p[1] + d[1] * f]
  const inMap = (x: number, z: number) => Math.abs(x) < H && Math.abs(z) < H, far = (p: P2) => Math.hypot(p[0] + O.x - CENTRE[0], p[1] + O.z - CENTRE[1])
  // --- upright signs. Plates of one block become one shape
  const blocks = new Map<string, { p: number[]; n: number[]; u: number[]; b: number[]; bn: number[]; bu: number[] }>(), grid = new Map<string, P2[]>(), key = (x: number, z: number) => Math.floor(x / 10) + ',' + Math.floor(z / 10)
  const taken = (x: number, z: number, g: number) => { const n = Math.ceil(g / 10); for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (const q of grid.get(key(x + i * 10, z + j * 10)) || []) if (Math.hypot(q[0] - x, q[1] - z) < g) return true; return false }, take = (x: number, z: number) => { const k = key(x, z), l = grid.get(k); l ? l.push([x, z]) : grid.set(k, [[x, z]]) }
  const plate = (k: string, x: number, z: number, d: P2, y: number, s: number) => { const c = cell(k); if (!c) { const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s), mat('sign:' + k)); m.position.set(x - d[0] * .06, y, z - d[1] * .06); m.rotation.y = Math.atan2(-d[0], -d[1]); w.group.add(m); return }
    const q = `${Math.floor(x / 110)},${Math.floor(z / 110)}`; let B = blocks.get(q); if (!B) blocks.set(q, B = { p: [], n: [], u: [], b: [], bn: [], bu: [] }); const h = s / 2, r: P2 = [-d[1], d[0]] /* the driver's right */, g = terrain(x, z), at = (a: number, b: number, o: number) => [x + r[0] * a * h - d[0] * o, g + y + b * h, z + r[1] * a * h - d[1] * o]
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { B.p.push(...at(a, b, .062)); B.n.push(-d[0], 0, -d[1]); B.u.push(a < 0 ? c[0] : c[2], b < 0 ? c[3] : c[1]) } for (const [a, b] of [[-1, -1], [1, 1], [1, -1], [-1, -1], [-1, 1], [1, 1]]) { B.b.push(...at(a, b, .05)); B.bn.push(d[0], 0, d[1]); B.bu.push(a < 0 ? c[0] : c[2], b < 0 ? c[3] : c[1]) } }
  /** How tall a plate is on the picture, so that plates on one post touch without overlapping */
  const tall = (k: string) => /^(school|tow|all24|residents|d50)$/.test(k) ? .46 : /^(centro|gra|see)/.test(k) ? .5 : /^oneway[RL]/.test(k) ? .36 : k === 'ztlOff' ? .56 : 1
  const hang = (l: string[], s: Stand, d: P2, size: number, low = 2.2) => { if (import.meta.env?.DEV) for (const k of l) w.time['+' + k] = (w.time['+' + k] || 0) + 1 /* for the tests */; let y = low + KERB; for (const k of [...l].reverse()) { const z = /^(school|tow|all24|residents|d50)$/.test(k) ? Math.min(size, .62) : /^(centro|gra|see)/.test(k) ? 1.35 : k === 'camera' || k === 'ztl' ? .95 : size, h = tall(k) * z; plate(k, s.x, s.z, d, y + h / 2, z); y += h + .03 } w.post(s.x, s.z, y - KERB); take(s.x, s.z) }
  /** A free place on the kerb, half a metre from the edge (81), on the driver's right (s = 1) or left */
  const kerb = (p: P2, d: P2, wide: number, s = 1, gap = 3.5): Stand | null => { for (let o = wide / 2 + .3; o < wide / 2 + 7; o += .3) { const [x, z] = R(p, d, o * s); if (w.isRoad(x, z)) continue; const [X, Z] = R(p, d, (o + .3) * s); if (w.isRoad(X, Z) || w.isBuilding(X, Z) || !inMap(X, Z) || taken(X, Z, gap)) return null; return { x: X, z: Z } } return null }
  /** Puts signs beside the road; if the place is taken, a little earlier */
  const put = (l: string[], p: P2, d: P2, wide: number, size = .6, s = 1, back = [0, -2.5, -5, 2.5]) => { for (const b of back) { const k = kerb(go(p, d, b), d, wide, s); if (k) { hang(l, k, d, size); return true } } return false }
  const len = (r: Road) => { let L = 0; for (let i = 1; i < r.pts.length; i++) L += Math.hypot(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1]); return L }
  const along = (r: Road, dist: number, back = false): { p: P2; d: P2 } | null => { const l = back ? [...r.pts].reverse() : r.pts; for (let i = 1; i < l.length; i++) { const L = Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); if (L < .01) continue; const d: P2 = [(l[i][0] - l[i - 1][0]) / L, (l[i][1] - l[i - 1][1]) / L]; if (dist <= L) return { p: go(l[i - 1], d, dist), d }; dist -= L } return null }
  /** Some metres before the middle of a junction, on the street that leads there */
  const before = (a: Approach, back: number): { p: P2; d: P2 } | null => { const g = a.street.find(q => back >= q.left && back <= q.left + q.len); return g ? { p: go(g.a, g.dir, g.len + g.left - back), d: g.dir } : null }
  const reach = (a: Approach) => { const e = a.street[a.street.length - 1]; return e ? e.left + e.len : 0 }
  const big = (r: Pick<Road, 'kind'>) => BIG.test(r.kind) ? .75 : .6
  /** Lanes in one direction, and the middle of each, from left to right */
  const lanes = (r: Pick<Road, 'one' | 'lanes'>, n = r.one ? Math.max(1, r.lanes) : Math.max(1, r.lanes >> 1)) => r.one ? Array.from({ length: n }, (_, k) => (k - (n - 1) / 2) * 3.3) : Array.from({ length: n }, (_, k) => 1.65 + k * 3.3)

  // --- lines across the road, and the signs that go with them (106, 107, 144)
  const cross = (p: P2, a: { dir: P2; w: number; road: Pick<Road, 'one' | 'kind'> }, kind: 'stop' | 'yield' | 'lights') => { const from = a.road.one ? -a.w / 2 + .3 : .12, to = a.w / 2 - .3; if (kind === 'yield') { const [b, h] = BIG.test(a.road.kind) ? [.6, .7] : MID.test(a.road.kind) ? [.5, .6] : [.4, .5]; for (let o = from + b / 2; o < to; o += b * 1.5) { const q = R(p, a.dir, o); if (w.isRoad(...q)) floor.tooth(...q, a.dir, b, h) } } else for (let o = from; o < to - .05; o += .5) { const q = R(p, a.dir, o + .25); if (w.isRoad(...q)) floor.box('white', ...q, a.dir, .5, .51) } }
  w.lineAt = cross
  const spot = (n: Pt) => { const a = w.approach(n); if (!a) return null; const s = kerb(n.p, a.dir, a.w, 1, 0) || kerb(n.p, a.dir, a.w, -1, 0); return { ...a, s } }
  const walks = M.crossings.filter(c => !gone.has(c.id)).flatMap(c => { const a = w.approach(c); return !a || a.road.kind === 'service' ? [] : [{ p: c.p, half: BIG.test(a.road.kind) ? 2 : 1.25 }] })
  const rings = M.roads.filter(r => r.ring).flatMap(r => r.nodes.map(n => w.pos.get(n)!).filter(Boolean))
  const ringAhead = (p: P2, d: P2) => rings.some(q => { const x = q[0] - p[0], z = q[1] - p[1], f = x * d[0] + z * d[1]; return f > -3 && f < 22 && Math.abs(-x * d[1] + z * d[0]) < 9 })
  /** Painted crossings near a point: metres ahead of it (negative: behind) and half their length */
  const stripes = (p: P2, d: P2, wide: number) => { const l: [number, number][] = []; for (const c of walks) { const x = c.p[0] - p[0], z = c.p[1] - p[1]; if (Math.abs(x) > 60 || Math.abs(z) > 60) continue; if (Math.abs(-x * d[1] + z * d[0]) < wide / 2 + 1) l.push([x * d[0] + z * d[1], c.half]) } return l }
  const RULE = (kind: 'stop' | 'yield', p: P2, a: { dir: P2; w: number; road: Pick<Road, 'one' | 'kind' | 'lanes'> }, s: Stand | null) => { for (const [f, h] of stripes(p, a.dir, a.w)) if (Math.abs(f) < h + .8) { p = go(p, a.dir, f - h - 1); s = kerb(p, a.dir, a.w, 1, 0) || s; break } /* the line goes before the crossing */ cross(p, a, kind); if (s) hang(kind === 'yield' && ringAhead(p, a.dir) ? ['yield', 'ring'] : [kind], s, a.dir, .75); for (const o of a.road.kind === 'service' ? [] : lanes(a.road)) { const at = (b: number) => stripes(p, a.dir, a.w).some(([f, h]) => Math.abs(f + b) < h + 1.4), b = [3, 4.5, 6, 7.5, 9].find(b => !at(b)) || 3, q = go(R(p, a.dir, o), a.dir, -b); if (w.isRoad(...q)) kind === 'stop' ? floor.sign('stop', ...q, a.dir, 2.3, 1.6) : BIG.test(a.road.kind) || MID.test(a.road.kind) ? floor.sign('tri', ...q, a.dir, 1.2, 2.2) : 0 } w.rules.push({ kind, p, dir: a.dir, w: a.w }) }
  for (const [l, k] of [[M.stops, 'stop'], [M.yields, 'yield']] as const) for (const n of l) { const s = spot(n); if (s) RULE(k, n.p, s, s.s) }
  w.sortOut(); const J = w.priority // who goes first, now that the signs on the map are known
  for (const j of J.at.values()) for (const a of j.in) {
    if (!a.sign || j.lit && (BIG.test(a.road.kind) || Math.hypot(j.p[0] - w.pos.get(a.from)![0], j.p[1] - w.pos.get(a.from)![1]) < 25 && J.at.has(a.from)) /* inside a junction with lights */) continue
    const free = j.in.filter(q => !q.sign), main = Math.max(...free.map(q => q.road.w), 6), sharp = Math.max(...free.map(q => Math.abs(q.dir[0] * a.dir[1] - q.dir[1] * a.dir[0])), .3), back = (main / 2 + a.road.w / 2 * Math.sqrt(1 - Math.min(1, sharp) ** 2)) / sharp + 1.2 /* a street that joins at a narrow angle meets the bigger road earlier */, g = before(a, back); if (!g || w.rules.some(r => r.kind !== 'noentry' && r.dir[0] * a.dir[0] + r.dir[1] * a.dir[1] > .7 && Math.hypot(r.p[0] - j.p[0], r.p[1] - j.p[1]) < 26)) continue
    if (reach(a) > 14 /* not on the short gaps through the middle of a wide road */) RULE('yield', g.p, { dir: g.d, w: a.road.w, road: a.road as Road }, kerb(g.p, g.d, a.road.w, 1, 0)); else w.rules.push({ kind: 'yield', p: g.p, dir: g.d, w: a.road.w }) }
  // --- the wrong end of one-way streets (116)
  for (const r of M.roads) if (r.one && r.kind !== 'service' && !BIG.test(r.kind)) { const e = r.nodes.length - 1, n = r.nodes[e], out = (w.adj.get(n) || []).map(q => q.road); if (!w.junction(n) || out.some(q => q.one && q.name === r.name && q !== r)) continue; const L = len(r), q = along(r, Math.min(L * .6, 8), true); if (!q || L < 1) continue; const both = [1, -1].map(s => kerb(q.p, q.d, r.w, s, 1.5)).filter(Boolean) as Stand[]; if (!both.length) continue; for (const s of both) hang(['noentry'], s, q.d, .6); w.rules.push({ kind: 'noentry', p: q.p, dir: q.d, w: r.w }) }

  // --- junctions: where you may go, lane arrows, warnings (95, 101-110, 122, 147)
  const roadAhead = new Map<number, Set<string>>(); let boards: P2[] = []
  for (const j of J.at.values()) for (const a of j.in) { const L = reach(a), c = choices(w, j, a), n = c.ok.size, half = Math.max(...j.in.filter(q => Math.abs(q.dir[0] * a.dir[0] + q.dir[1] * a.dir[1]) < .7).map(q => q.road.w), 6) / 2, near = half + 2
    if (a.road.ring) continue; const closed = c.shut.size + c.banned.size, order = 'SRL'
    // closed ways: the arrows that are left, or a banned turn
    if (closed && n && n < 3 && L > 12) { const k = [...c.ok].sort((x, y) => order.indexOf(x) - order.indexOf(y)).join(''), one = 'go' + (k === 'RL' ? 'LR' : k), at = before(a, near + 3); if (at) { if (c.banned.size && !c.shut.size && n > 1) put([c.banned.has('L') ? 'noleft' : c.banned.has('R') ? 'noright' : one], at.p, at.d, a.road.w, big(a.road)); else put([one], at.p, at.d, a.road.w, big(a.road)) } }
    // across a one-way street: which way it runs
    if (a.sign && L > 14) for (const e of w.adj.get(j.id) || []) if (e.road.one && !e.road.ring && e.road.kind !== 'service') { const t = turnOf(a.dir, e.dir); if ((t === 'R' || t === 'L') && !c.ok.has('S')) { const p = go(j.p, a.dir, half), s = kerb(p, a.dir, .2, 1, 2); if (s && Math.hypot(s.x - j.p[0], s.z - j.p[1]) < half + 6) hang(['oneway' + t], s, a.dir, 1, 1.7); break } }
    if (MID.test(a.road.kind) && !a.sign && !j.lit && L > 45) { const minor = j.in.filter(q => q.sign && q.road.kind !== 'service').map(q => turnOf(a.dir, [-q.dir[0], -q.dir[1]])), at = before(a, 40); if (minor.length && at) put([minor.includes('R') && minor.includes('L') ? 'crossP' : minor.includes('R') ? 'crossPR' : 'crossPL'], at.p, at.d, a.road.w, big(a.road)) }
    if (J.blind(j, a.dir) && L > 34) { const at = before(a, 28); if (at) put(['crossX'], at.p, at.d, a.road.w, .6) }
    if (j.in.some(q => q.road.ring) && L > 45 && MID.test(a.road.kind)) { const at = before(a, 44); if (at) put(['ringD'], at.p, at.d, a.road.w, big(a.road)) }
    // to the centre, to the ring road
    if (BIG.test(a.road.kind) && L > 40 && n > 1) { const at = before(a, 34); if (at && !boards.some(q => Math.hypot(q[0] - at.p[0], q[1] - at.p[1]) < 170)) { const X = j.p[0] + O.x - CENTRE[0], Z = j.p[1] + O.z - CENTRE[1], D = Math.hypot(X, Z), arms = (w.adj.get(j.id) || []).filter(e => e.road.kind !== 'service' && MID.test(e.road.kind) && turnOf(a.dir, e.dir) !== 'U' && !(w.adj.get(a.from) || []).find(q => q.to === j.id)?.no?.includes(e.road.id)), best = (s: number) => arms.map(e => [s * (e.dir[0] * X + e.dir[1] * Z) / D, turnOf(a.dir, e.dir)] as const).sort((p, q) => q[0] - p[0])[0], l: string[] = []; const inn = best(-1), out = best(1); if (D > 1500 && inn && inn[0] > .55) l.push('centro' + inn[1]); if (D <= 1500 && inn) l.push('see' + inn[1]); if (D > 2500 && out && out[0] > .55 && out !== inn) l.push('gra' + out[1]); if (l.length && put(l, at.p, at.d, a.road.w, .75)) boards.push(at.p) } }
    // arrows in the lanes, the first with its point 5 m before the line
    const e0 = (w.adj.get(a.from) || []).find(q => q.to === j.id), r0 = e0?.road; if (!r0 || SMALL.test(r0.kind) || L < 24) continue
    const mid = lanes(r0), K = mid.length, bus = r0.bits & WAY.bus && !r0.one === false ? 1 : 0, tag = r0.nodes.indexOf(a.from) <= r0.nodes.indexOf(j.id) ? r0.arrows[0] : r0.arrows[1], real = tag ? tag.split('|').map(t => ['through', 'right', 'left'].map((q, i) => t.includes(q) ? order[i] : '').join('')) : []
    if (K < 2 && !(closed && n === 1) && !BIG.test(r0.kind)) continue; const S = c.ok.has('S'), kinds = mid.map((_, k) => real.length === K ? real[k] : K === 1 ? [...order].filter(q => c.ok.has(q as Dir)).join('') : k === K - 1 - bus ? (S ? 'S' : c.ok.has('R') ? '' : 'L') + (c.ok.has('R') ? 'R' : '') : k === 0 ? (S && (K - bus < 3 || !c.ok.has('L')) ? 'S' : c.ok.has('L') ? '' : 'R') + (c.ok.has('L') ? 'L' : '') : k > K - 1 - bus ? '' : S ? 'S' : c.ok.has('L') && k < K / 2 ? 'L' : 'R')
    const lines = [...w.lamps, ...w.rules.filter(q => q.kind !== 'noentry' && q.dir[0] * a.dir[0] + q.dir[1] * a.dir[1] > .7).map(q => q.p)].map(p => { const x = j.p[0] - p[0], z = j.p[1] - p[1], f = x * a.dir[0] + z * a.dir[1]; return Math.abs(-x * a.dir[1] + z * a.dir[0]) < 6 && f > 0 && f < 40 ? f : 0 }), stop = Math.max(near, ...lines, ...stripes(j.p, [-a.dir[0], -a.dir[1]], a.road.w).filter(([f]) => f > 0 && f < 32).map(([f, h]) => f + h - 4.5))
    for (const b of [stop + 8, stop + 23]) { const at = b < L - 4 && before(a, b); if (at) mid.forEach((o, k) => { const q = R(at.p, at.d, o), t = kinds[k] === 'SRL' ? 'S' : kinds[k] === 'RL' ? 'LR' : kinds[k]; if (t && w.isRoad(...q)) floor.sign('a' + t, ...q, at.d, 1.25, 5) }) } }

  // --- crossings (135, 145): white stripes 50 cm wide, 2.5 m long, 4 m on main roads
  const lit = (p: P2) => w.lamps.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 24)
  for (const c of M.crossings) { if (gone.has(c.id)) continue; const a = w.approach(c); if (!a || a.road.kind === 'service') continue; const long = BIG.test(a.road.kind) ? 4 : 2.5, W = a.w + 1; for (let o = -W / 2 + .25; o < W / 2; o += 1) { const q = R(c.p, a.dir, o); if (w.isRoad(...q)) floor.box('white', ...q, a.dir, long, .5, .014) }
    if (lit(c.p)) continue; put(['zebra'], go(c.p, a.dir, -long / 2 - .5), a.dir, a.w, .6, 1, [0, -1, 1]); const b: P2 = [-a.dir[0], -a.dir[1]]; if (!a.road.one) put(['zebra'], go(c.p, b, -long / 2 - .5), b, a.w, .6, 1, [0, -1, 1]); if (MID.test(a.road.kind)) put(['zebraD', 'd50'], go(c.p, a.dir, -50), a.dir, a.w, .75) }
  for (const p of w.lampAt) put(['lights'], go(p.p, p.dir, -45), p.dir, p.w, big(p.road))

  // --- one street after the other: limits, bans, zones (116-120, 122, 131, 135)
  const byNode = new Map<number, Road[]>(); for (const r of M.roads) if (r.kind !== 'service') for (const n of [r.nodes[0], r.nodes[r.nodes.length - 1]]) { const l = byNode.get(n); l ? l.push(r) : byNode.set(n, [r]) }
  /** The street this one continues from: same name, or the only other one */
  const prev = (r: Road, back: boolean) => { const n = back ? r.nodes[r.nodes.length - 1] : r.nodes[0], l = (byNode.get(n) || []).filter(q => q !== r); return l.find(q => q.name && q.name === r.name) || (l.length === 1 ? l[0] : null) }
  for (const r of M.roads) { if (r.kind === 'service') { if (r.bits & WAY.priv && !r.name) { const e = [false, true].find(b => (w.roadsAt.get(b ? r.nodes[r.nodes.length - 1] : r.nodes[0]) || []).some(q => q.kind !== 'service')); const at = e === undefined ? null : along(r, 6.5, e); if (at) put(['drive'], at.p, at.d, r.w, .5, 1, [0, 2]) } continue }
    const L = len(r), lim = w.limitAt(r)
    for (const back of r.one ? [false] : [false, true]) { const q = prev(r, back), at = (d: number) => along(r, d, back), start = !q || w.junction(back ? r.nodes[r.nodes.length - 1] : r.nodes[0]), l: string[] = [], bus = r.bits & (back ? WAY.busBack : WAY.bus), cyc = r.bits & (back ? WAY.bikeL : WAY.bikeR); if (L < 14) continue
      const mine = r.kind === 'living_street', was = q?.kind === 'living_street', z = lim === 30 && !MID.test(r.kind)
      if (mine && !was) l.push('living'); else if (!mine && was) l.push('livingEnd'); else if (z && (!q || w.limitAt(q) !== 30)) l.push('zone30'); else if (!z && !MID.test(r.kind) && q && w.limitAt(q) === 30 && !MID.test(q.kind)) l.push('zone30End'); else if (lim !== 50 && (!q || w.limitAt(q) !== lim || start && MID.test(r.kind)) || lim === 50 && q && w.limitAt(q) !== 50 || BIG.test(r.kind) && start && L > 60) l.push('limit' + lim)
      if (r.bits & WAY.deadEnd && !!(r.bits & WAY.shutAtStart) === back) put(['deadend'], at(8)?.p || r.pts[0], at(8)?.d || [0, 1], r.w, .6)
      if (r.one && !r.ring && start && !BIG.test(r.kind)) { const p = at(9); if (p) put(['oneway'], p.p, p.d, r.w, .8) }
      if (l.length) { const p = at(Math.min(18, L * .6)); if (p) put(l, p.p, p.d, r.w, /zone|living/.test(l[0]) ? .75 : big(r)) }
      if (!q || !(q.bits & (back ? WAY.busBack : WAY.bus))) if (bus) { const p = at(12); if (p) put(['buslane'], p.p, p.d, r.w, .8) } if (cyc && (!q || !(q.bits & (WAY.bikeL | WAY.bikeR)))) { const p = at(14); if (p) put(['bikeway'], p.p, p.d, r.w, .6) }
      const two = (k: string, b: number) => { if (r.bits & b && !(q && q.bits & b)) { const p = at(22); if (p) put([k], p.p, p.d, r.w, .6) } }; two('nopass', WAY.noPass); two('notruck', WAY.noTruck)
      if (r.maxh && q?.maxh !== r.maxh) { const p = at(10); if (p) put(['maxh' + r.maxh], p.p, p.d, r.w, .75) } if (r.maxm && q?.maxm !== r.maxm) { const p = at(12); if (p) put(['maxm' + r.maxm], p.p, p.d, r.w, .75) }
      if (MID.test(r.kind) || r.bits & (WAY.noStop | WAY.noPark)) for (let s = 34; s < L - 12; s += 130) { const p = at(s); if (p) put([r.bits & WAY.noStop ? 'nostop' : 'noparking', 'tow'], p.p, p.d, r.w, .5) }
      if (BIG.test(r.kind) && !r.one && q?.one && q.name === r.name) { const p = at(8); if (p) put(['twoway'], p.p, p.d, r.w, .75) } else if (!r.one && q?.one && !q.ring && (byNode.get(back ? r.nodes[r.nodes.length - 1] : r.nodes[0]) || []).length === 2) { const p = at(6); if (p) put(['twoway'], p.p, p.d, r.w, .6) }
      if (q && q.name === r.name && r.one === q.one && q.w - r.w > 2.4 && !w.junction(back ? r.nodes[r.nodes.length - 1] : r.nodes[0])) { const p = along(q, 25, q.nodes[0] === (back ? r.nodes[r.nodes.length - 1] : r.nodes[0])); if (p) put(['narrow'], p.p, [-p.d[0], -p.d[1]], q.w, .6) }
      // bends and slopes (86, 87)
      for (let s = 40, last = -99; s < L - 14; s += 6) { if (s - last < 90) continue; const a = at(s - 6), b = at(s + 14), c = at(Math.min(L - 1, s + 36)); if (!a || !b || !c) break; const t = Math.atan2(a.d[0] * b.d[1] - a.d[1] * b.d[0], a.d[0] * b.d[0] + a.d[1] * b.d[1]), u = Math.atan2(b.d[0] * c.d[1] - b.d[1] * c.d[0], b.d[0] * c.d[0] + b.d[1] * c.d[1]); if (Math.abs(t) > .8 && !w.corner(...b.p, 16)) { const p = at(s - 32); if (p) put([(Math.abs(u) > .6 && t * u < 0 ? 'curves' : 'curve') + (t > 0 ? 'R' : 'L')], p.p, p.d, r.w, .6); const e = at(s + 6); if (e && Math.abs(t) > 1.1) put([t > 0 ? 'chevR' : 'chevL'], e.p, a.d, r.w, .6, t > 0 ? -1 : 1, [0]); last = s } }
      if (start && L > 70) { const a = at(12), b = at(62); if (a && b) { const g = (terrain(...b.p) - terrain(...a.p)) / 50; if (Math.abs(g) > .085) put([g > 0 ? 'up' : 'down'], a.p, a.d, r.w, .6) } } } }
  // where a wide road splits round an island: keep to the right of it (122)
  for (const [n, l] of byNode) { const two = l.find(r => !r.one && MID.test(r.kind)), out = l.find(r => r.one && !r.ring && r.nodes[0] === n && r.name === two?.name), inn = l.find(r => r.one && !r.ring && r.nodes[r.nodes.length - 1] === n && r.name === two?.name); if (!two || !out || !inn) continue; const a = along(out, 14), b = along(inn, 14, true); if (!a || !b) continue; const m: P2 = [(a.p[0] + b.p[0]) / 2, (a.p[1] + b.p[1]) / 2]; if (!w.isRoad(...m) && inMap(...m) && !w.isBuilding(...m)) hang(['keepR'], { x: m[0], z: m[1] }, a.d, .6, 1) }

  // --- single places
  const nearRoad = (p: P2, most: number) => { const n = w.nearest(...p); return n.road && n.road.kind !== 'service' && n.dist < most ? { ...n, road: n.road, q: R(p, n.dir, -n.side) as P2 } : null }, both = (r: Road, d: P2): P2[] => r.one ? [d] : [d, [-d[0], -d[1]]]
  for (const m of M.marks) { if (!inMap(...m.p)) continue; const n = nearRoad(m.p, m.k === 'school' ? 110 : m.k === 'hospital' ? 160 : m.k === 'ztl' ? 25 : m.k === 'fuel' || m.k === 'taxi' ? 30 : 8); if (!n) continue; const r = n.road
    if (m.k === 'bump') { for (let o = -r.w / 2 + .25, i = 0; o < r.w / 2; o += .5, i++) { const q = R(n.q, n.dir, o); if (w.isRoad(...q)) floor.box(i % 2 ? 'black' : 'yellow', ...q, n.dir, .9, .5, .02) } for (let o = -r.w / 2 + .5; o < r.w / 2; o += .55) { const q = R(n.q, n.dir, o); w.dip(q[0], q[1], .75, -.035) } for (const d of both(r, n.dir)) put(['bump', 'limit30'], go(n.q, d, -22), d, r.w, .6) }
    else if (m.k === 'rail') for (const d of both(r, n.dir)) { put(['gate'], go(n.q, d, -50), d, r.w, .75); put(['andreas', 'stop'], go(n.q, d, -7), d, r.w, .9) }
    else if (m.k === 'tram') for (const d of both(r, n.dir)) { if (MID.test(r.kind)) put(['tramD'], go(n.q, d, -35), d, r.w, .6) }
    else if (m.k === 'camera') for (const d of both(r, n.dir)) put(['limit' + w.limitAt(r), 'camera'], go(n.q, d, -60), d, r.w, .75)
    else if (m.k === 'ztl') { const d: P2 = r.one || (n.dir[0] * (CENTRE[0] - O.x - m.p[0]) + n.dir[1] * (CENTRE[1] - O.z - m.p[1])) > 0 ? n.dir : [-n.dir[0], -n.dir[1]]; put(['ztlOff', 'ztl', 'residents'], n.q, d, r.w, .8) }
    else if (m.k === 'school') for (const d of both(r, n.dir)) { const p = go(n.q, d, -32); put(['children', 'school'], p, d, r.w, .6); const o = r.one ? 0 : r.w / 4, q = R(go(n.q, d, -20), d, o); if (w.isRoad(...q) && !w.corner(...q, 9)) floor.sign('scuola', ...q, d, 2.6, 1.7) }
    else if (m.k === 'hospital' || m.k === 'fuel') put([m.k], go(n.q, n.dir, -14), n.dir, r.w, .6)
    else if (m.k === 'taxi') { put(['taxi'], n.q, n.dir, r.w, .6); const s = n.side > 0 || r.one ? 1 : -1; for (const f of [-6, 0, 6]) { const q = R(go(n.q, n.dir, f), n.dir, (r.w / 2 - 1.2) * s); if (w.isRoad(...q)) floor.sign('tax', ...q, s > 0 ? n.dir : [-n.dir[0], -n.dir[1]], 1.7, 1.6) } }
    else if (m.k === 'bikecross') { for (const e of [-1, 1]) for (let o = -r.w / 2 + .25; o < r.w / 2; o += 1) { const q = R(go(n.q, n.dir, 3.4 + e * 1.1), n.dir, o); if (w.isRoad(...q)) floor.box('white', ...q, n.dir, .5, .5, .013) } for (const d of both(r, n.dir)) put(['bikecross'], go(n.q, d, -4), d, r.w, .6) } }
  // tram tracks
  for (const [a, b] of M.tram) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < .3 || !inMap(...a) || !inMap(...b)) continue; const d: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; for (const o of [-.72, .72]) { const q = R([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], d, o), on = w.isRoad(...q); floor.box('steel', ...q, d, L + .04, .07, on ? .015 : KERB + .05) } }
  // bays: a sign for the row, yellow ones for disabled drivers (149)
  w.places.bays.forEach(([x, z, yaw, l, wd], i) => { const d: P2 = [Math.sin(yaw), -Math.cos(yaw)], c = i % 50 === 9 ? 'yellow' : far([x, z]) < 4600 ? 'sky' : 'white'; if (!inMap(x, z) || w.isBuilding(x, z)) return; for (const s of [-1, 1]) { const q = R([x, z], d, s * wd / 2); if (w.isRoad(...q)) floor.box(c, ...q, d, l, .12, .016) } if (c === 'yellow' && w.isRoad(x, z)) floor.sign('dis', x, z, d, 1.5, 1.5); if (i % 30 === 0 || c === 'yellow') { const p = go([x, z], d, l / 2 + .8); if (!w.isRoad(...p) && !w.isBuilding(...p) && !taken(...p, 3)) hang([c === 'yellow' ? 'parkdis' : c === 'sky' ? 'parkpay' : 'parking'], { x: p[0], z: p[1] }, [-d[0], -d[1]], .55) } })
  stops(w, floor, inMap)
  lengthways(w, floor, gone)
  // --- hand everything over
  for (const [k, B] of blocks) { const [i, j] = k.split(',').map(v => (+v + .5) * 110); for (const [p, n, u, m] of [[B.p, B.n, B.u, 'signs'], [B.b, B.bn, B.bu, 'signback']] as const) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); const o = new THREE.Mesh(g, mat(m)); o.userData = { cell: [i, j], near: 330, level: true }; o.castShadow = m === 'signback'; w.group.add(o) } }
  return { floor, taken, take, count: grid }
}
/** Bus stops (151): 26 m of yellow at the kerb, zigzag at both ends */
function stops(w: Builder, f: Floor, inMap: (x: number, z: number) => boolean) {
  for (const b of w.places.bus) { if (!inMap(...b.p)) continue; const n = w.nearest(...b.p), r = n.road; if (!r || r.kind === 'service' || n.dist > 12) continue; const s = n.side >= 0 ? 1 : -1, d: P2 = s > 0 ? n.dir : [-n.dir[0], -n.dir[1]], o = r.w / 2, base: P2 = [b.p[0] - n.dir[1] * -n.side, b.p[1] + n.dir[0] * -n.side]; if (o < 2.6) continue
    const at = (t: number, q: number): P2 => [base[0] + d[0] * t - d[1] * q, base[1] + d[1] * t + d[0] * q], ok = (t: number) => { const p = at(t, o - 1.3); return w.isRoad(...p) && !w.corner(...p, 10) && !w.isRoad(...at(t, o + 1.6)) }; let a = 4, e = -18; while (a > -2 && !ok(a)) a--; while (e < -8 && !ok(e)) e++; if (a - e < 11 || !ok((a + e) / 2)) continue
    for (let t = e; t < a - .5; t += 2) f.box('yellow', ...at(t + .5, o - 2.7), d, 1, .12, .015); for (const t of [e, a]) f.box('yellow', ...at(t, o - 1.4), d, .12, 2.6, .015)
    const zig = (t0: number) => { for (let k = 0; k < 4; k++) { const p = at(t0 + k * 1.1, k % 2 ? o - .3 : o - 2.5), q = at(t0 + (k + 1) * 1.1, k % 2 ? o - 2.5 : o - .3), L = Math.hypot(q[0] - p[0], q[1] - p[1]); f.box('yellow', (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, [(q[0] - p[0]) / L, (q[1] - p[1]) / L], L, .12, .015) } }; zig(e + .3); zig(a - 4.7); f.sign('bus', ...at((a + e) / 2, o - 1.45), d, 2.1, 1.5); w.stopZones.push([...at((a + e) / 2, o - 1.3), (a - e) / 2]) } }
/** Lines along the road (138-141): dashes of 3 m, longer ones as a warning, unbroken for the last 30 m before a junction */
function lengthways(w: Builder, f: Floor, gone: Set<number | undefined>) {
  const U = 1.5, zebra = new Map<string, P2[]>(); for (const c of w.map.crossings) if (!gone.has(c.id)) { const k = Math.floor(c.p[0] / 20) + ',' + Math.floor(c.p[1] / 20), l = zebra.get(k); l ? l.push(c.p) : zebra.set(k, [c.p]) }
  const striped = (x: number, z: number, g = 6) => { for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const p of zebra.get((Math.floor(x / 20) + i) + ',' + (Math.floor(z / 20) + j)) || []) if (Math.hypot(p[0] - x, p[1] - z) < g + (g < 4 ? 3 : 0)) return true; return false }
  for (const r of w.map.roads) {
    if (SMALL.test(r.kind) || r.bits & WAY.bare || r.ring && r.lanes < 2) continue
    const home = !MID.test(r.kind), L: { o: number; c: 'mid' | 'lane' | 'bus' | 'bike'; s: number }[] = []
    if (!r.one) { if (r.w > 5) { if (r.lanes > 3) L.push({ o: -.13, c: 'mid', s: 2 }, { o: .13, c: 'mid', s: 2 }); else L.push({ o: 0, c: 'mid', s: r.bits & WAY.noPass ? 2 : 0 }) } for (let k = 1; k < r.lanes >> 1; k++) L.push({ o: k * 3.3 + .1, c: 'lane', s: 0 }, { o: -k * 3.3 - .1, c: 'lane', s: 0 }) } else for (let k = 1; k < r.lanes && r.w > k * 2.6; k++) L.push({ o: (k - r.lanes / 2) * 3.3, c: r.bits & WAY.bus && k === r.lanes - 1 ? 'bus' : 'lane', s: 0 })
    if (!r.one && r.bits & WAY.bus && r.lanes > 3) L.push({ o: r.w / 2 - 3.6, c: 'bus', s: 2 }); if (!r.one && r.bits & WAY.busBack && r.lanes > 3) L.push({ o: 3.6 - r.w / 2, c: 'bus', s: 2 }); if (r.bits & WAY.bikeR) L.push({ o: r.w / 2 - 1.55, c: 'bike', s: 2 }); if (r.bits & WAY.bikeL) L.push({ o: 1.55 - r.w / 2, c: 'bike', s: 2 })
    let acc = 0; for (let i = 1; i < r.pts.length; i++) { const a = r.pts[i - 1], b = r.pts[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < .05) continue; const d: P2 = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], p = (s: number, o: number): P2 => [a[0] + d[0] * s - d[1] * o, a[1] + d[1] * s + d[0] * o]
      const e = r.pts[i + 1], bend = e ? Math.abs(Math.atan2(d[0] * (e[1] - b[1]) - d[1] * (e[0] - b[0]), d[0] * (e[0] - b[0]) + d[1] * (e[1] - b[1]))) > .5 : false
      const ahead = (s: number, o: number, sg: number, most: number) => { for (let q = 8; q <= most; q += 7) { const t = p(s + q * sg, o); if (w.corner(t[0], t[1], 8)) return true } return false }
      for (const l of L) { let run = -1; const flush = (to: number) => { if (run < 0) return; const m = (run + to) / 2, n = to - run + .02, q = p(m, l.o); if (l.c === 'bus' || l.c === 'bike') { const sg = Math.sign(l.o) || 1; f.box('white', ...p(m, l.o - .21 * sg), d, n, .12); f.box('yellow', ...p(m, l.o + .12 * sg), d, n, .3) } else f.box('white', ...q, d, n, home ? .1 : .12); run = -1 }
        for (let s = -(acc % U); s < len; s += U) { const s0 = Math.max(0, s), s1 = Math.min(len, s + U), k = Math.round((acc + s) / U), m = p((s0 + s1) / 2, l.o); let on = w.isRoad(...m) && !w.corner(m[0], m[1], home ? 7.5 : 9) && !striped(m[0], m[1])
          if (on && l.s < 2) { const lane = l.c !== 'mid', near = lane && r.one ? ahead(s0, l.o, 1, home ? 15 : 33) : lane ? ahead(s0, l.o, Math.sign(l.o), 33) : ahead(s0, l.o, 1, home ? 13 : 33) || ahead(s0, l.o, -1, home ? 13 : 33); if (!near && !(bend && len - s < 14)) { const warn = !home && (r.one || lane ? ahead(s0, l.o, r.one ? 1 : Math.sign(l.o), 55) : ahead(s0, l.o, 1, 55) || ahead(s0, l.o, -1, 55)); on = (k % 4 + 4) % 4 < (warn ? 3 : 2) } }
          if (on && run < 0) run = s0; if (!on) flush(s0); if (on && s1 - run > 5.9) flush(s1) } flush(len)
        if ((l.c === 'bus' || l.c === 'bike') && r.pts.length) for (let s = 18 - acc % 45; s < len; s += 45) if (s > 0) { const sg = Math.sign(l.o) || 1, q = p(s, l.c === 'bus' ? l.o + 1.8 * sg : l.o + .85 * sg), dir: P2 = r.one || sg > 0 ? d : [-d[0], -d[1]]; if (w.isRoad(...q) && !w.corner(q[0], q[1], 14)) l.c === 'bus' ? f.sign('bus', ...q, dir, 2.2, 1.6) : f.sign('bici', ...q, dir, 1, 2) } }
      // the edge of the carriageway
      if (!home) for (let s = 1; s < len; s += 2) for (const e of [-1, 1]) { const o = e * (r.w / 2 - .35), q = p(s, o); if (w.isRoad(...q) && !w.isRoad(...p(s, o + e * 1.1)) && !w.corner(q[0], q[1], 6) && !(zebra.size && striped(q[0], q[1], 3))) f.box('white', ...q, d, 2.02, .12) }
      acc += len } } }
