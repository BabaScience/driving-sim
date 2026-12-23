// Who goes first at a junction (art. 145 C.d.S.). One answer for everybody: other drivers, the fines, the instructor.
type P2 = [number, number]
export interface Leg { to: number; road: { kind: string; w: number; one: boolean; ring?: boolean }; dir: P2; len: number }
export type Turn = -1 | 0 | 1
export type Side = 'right' | 'left' | 'front'
/** Someone on the way to a junction: f metres to its middle, arriving in direction dir, then turning */
export interface Way { who: unknown; f: number; v: number; dir: P2; turn: Turn; hold: number; id: number; red: boolean }
export interface Approach { from: number; dir: P2; road: Leg['road']; sign: boolean; /** has its own traffic light */ lamp: boolean; /** the street leading here, back to the junction before: pieces with their distance to the middle */ street: { a: P2; dir: P2; len: number; left: number }[] }
export interface Junction { id: number; p: P2; in: Approach[]; lit: boolean }
const RANK: Record<string, number> = { motorway: 5, trunk: 4, primary: 3, secondary: 3, primary_link: 2, secondary_link: 2, tertiary: 2, tertiary_link: 1.5 }
const rank = (k: string) => RANK[k] ?? 1
/** Where the other one comes from, seen by a driver arriving in direction a; null when both arrive the same way */
export const side = (a: P2, b: P2): Side | null => { const dot = a[0] * b[0] + a[1] * b[1]; return dot > .75 ? null : dot < -.75 ? 'front' : -b[0] * a[1] + b[1] * a[0] < 0 ? 'right' : 'left' }
/** Do the two paths meet? */
export const meet = (s: Side, me: Turn, q: Turn) => s === 'right' ? me !== 1 && !(me === -1 && q === 1) : s === 'left' ? q !== 1 && !(me === 1 && q === -1) : (me === -1) !== (q === -1)
/** Does the other one go first? A sign decides; without signs (or with signs on both) the right goes first, and a left turn waits for oncoming traffic */
export const first = (s: Side, me: { turn: Turn; sign: boolean }, q: { turn: Turn; sign: boolean }, lit = false) => meet(s, me.turn, q.turn) && (lit ? s === 'front' && me.turn === -1 : me.sign !== q.sign ? me.sign : s === 'right' || s === 'front' && me.turn === -1)

export class Priority {
  at = new Map<number, Junction>(); ways = new Map<number, Way[]>(); me: { j: Junction; way: Way } | null = null; signal = 0; private still = 0
  constructor(adj: Map<number, Leg[]>, pos: Map<number, P2>, rules: { kind: string; p: P2; dir: P2 }[], signals: { p: P2; dir: P2 }[]) {
    const into = new Map<number, Approach[]>(), touch = new Map<number, Set<number>>(), top = new Map<number, number>()
    for (const [a, l] of adj) for (const e of l) { if (e.road.kind === 'service') continue; const i = into.get(e.to) || []; i.push({ from: a, dir: e.dir, road: e.road, sign: false, lamp: false, street: [] }); into.set(e.to, i); for (const [n, m] of [[a, e.to], [e.to, a]]) { const t = touch.get(n) || new Set(); t.add(m); touch.set(n, t); top.set(n, Math.max(top.get(n) || 0, rank(e.road.kind))) } }
    for (const [id, l] of into) { if (touch.get(id)!.size < 3) continue; const p = pos.get(id)!; for (const a of l) a.lamp = signals.some(s => { const x = p[0] - s.p[0], z = p[1] - s.p[1], f = x * s.dir[0] + z * s.dir[1]; return f > -4 && f < 26 && Math.abs(-x * s.dir[1] + z * s.dir[0]) < 6 && a.dir[0] * s.dir[0] + a.dir[1] * s.dir[1] > .7 }); this.at.set(id, { id, p, in: l, lit: l.some(a => a.lamp) }) }
    for (const j of this.at.values()) for (const a of j.in) { let n = a.from, to = j.id, d = a.dir, left = 0; for (let k = 0; k < 40; k++) { const p = pos.get(n)!, q = pos.get(to)!, len = Math.hypot(q[0] - p[0], q[1] - p[1]); a.street.push({ a: p, dir: d, len, left }); left += len; if (left > 46 || this.at.has(n)) break; const b = into.get(n)?.find(e => e.from !== to); if (!b) break; to = n; n = b.from; d = b.dir } }
    // a smaller road always gives way to a bigger one
    for (const j of this.at.values()) for (const a of j.in) a.sign = j.lit ? !a.lamp : j.in.some(q => q.road.ring) ? !a.road.ring /* whoever is on a roundabout goes first */ : rank(a.road.kind) < top.get(j.id)! // whoever has no light waits for the ones who have green
    // each sign on the map belongs to the first junction after it
    for (const r of rules) { if (r.kind === 'noentry') continue; let best: Approach | null = null, d = 26; for (const j of this.at.values()) { const x = j.p[0] - r.p[0], z = j.p[1] - r.p[1], f = x * r.dir[0] + z * r.dir[1]; if (f < -4 || f > d || Math.abs(-x * r.dir[1] + z * r.dir[0]) > 5) continue; const a = j.in.find(q => q.dir[0] * r.dir[0] + q.dir[1] * r.dir[1] > .7); if (a) { best = a; d = f } } if (best && !best.lamp) best.sign = true }
  }
  /** The junctions as worked out by the background worker */
  static from(at: Map<number, Junction>) { const p = Object.create(Priority.prototype) as Priority; return Object.assign(p, { at, ways: new Map(), me: null, signal: 0, still: 0 }) }
  begin() { this.ways.clear(); this.me = null }
  add(node: number, w: Way) { const l = this.ways.get(node); if (l) l.push(w); else this.ways.set(node, [w]) }
  /** Finds the junction the player is driving towards */
  player(who: unknown, x: number, z: number, yaw: number, v: number, dt: number) {
    const s = Math.sin(yaw), c = -Math.cos(yaw); this.still = Math.abs(v) < .4 ? this.still + dt : 0; let best: Junction | null = null, F = 42, A: Approach | null = null
    for (const j of this.at.values()) { if (Math.abs(j.p[0] - x) > 48 || Math.abs(j.p[1] - z) > 48) continue; for (const a of j.in) for (const g of a.street) { const dx = x - g.a[0], dz = z - g.a[1], s0 = dx * g.dir[0] + dz * g.dir[1], f = g.left + g.len - s0; if (s0 < -1 || s0 > g.len + 1 || f > F || g.dir[0] * s + g.dir[1] * c < .8 || Math.abs(-dx * g.dir[1] + dz * g.dir[0]) > a.road.w / 2 + 1) continue; best = j; F = f; A = a } }
    if (best && v > -.5) { const way: Way = { who, f: F, v: Math.max(0, v), dir: A!.dir, turn: Math.sign(this.signal) as Turn, hold: this.still, id: -1, red: false }; this.me = { j: best, way }; this.add(best.id, way) }
  }
  approach(j: Junction, dir: P2) { let b = j.in[0], k = -2; for (const a of j.in) { const d = a.dir[0] * dir[0] + a.dir[1] * dir[1]; if (d > k) { k = d; b = a } } return b }
  /** True when a road without signs comes in from the right */
  blind(j: Junction, dir: P2) { return !j.lit && !this.approach(j, dir).sign && j.in.some(a => !a.sign && side(dir, a.dir) === 'right') }
  /** The one this driver has to wait for, if any */
  blocker(node: number, me: Way): { way: Way; side: Side } | null {
    const j = this.at.get(node); if (!j) return null; const mine = this.approach(j, me.dir)
    for (const q of this.ways.get(node) || []) { if (q.who === me.who || q.red || q.f < 0) continue; const s = side(me.dir, q.dir), his = this.approach(j, q.dir), lit = mine.lamp && his.lamp; if (!s || !first(s, { turn: me.turn, sign: mine.sign }, { turn: q.turn, sign: his.sign }, lit)) continue
      const t = q.f / Math.max(q.v, 1.5); if (t > 3.6 || q.f > 9 && (me.f + 7) / Math.max(me.v, 3) < t - 1.2) continue // still far, or this driver is through long before
      if (q.v < .5 && (lit || me.hold > (q.id < 0 ? 3.5 : 2) && (q.id < 0 || me.hold > q.hold + .3 || me.id < q.id))) continue // everybody waits for everybody: the one who waited longest goes
      return { way: q, side: s } }
    return null
  }
}
