export type P2 = [number, number]
export interface Leg { to: number; dir: P2; len: number; /** streets you may not turn into at the end */ no?: number[]; road: { id?: number; name: string; kind: string; one: boolean; w: number; lanes: number; ring?: boolean } }
export interface Node { at: number; e: Leg }
export interface Turn { s: number; kind: 'left' | 'right' | 'straight' | 'slightleft' | 'slightright' | /** onto a roundabout */ 'ring' | /** off it again */ 'ringout'; name: string; node: number; angle: number; exit?: number }
/** No sign forbids this turn */
const may = (a: Leg, b: Leg) => !a.no?.includes(b.road.id!)
/** Plans a legal drive on the street graph and gives turn-by-turn directions. */
export class Route {
  steps: Node[] = []; turns: Turn[] = []; cum: number[] = []; length = 0; private adj: Map<number, Leg[]>; private pos: Map<number, P2>; private ok: Set<Leg>
  constructor(adj: Map<number, Leg[]>, pos: Map<number, P2>, half = 850, known?: Iterable<[number, number]>) {
    this.adj = adj; this.pos = pos; if (known) { this.ok = new Set(); for (const [a, b] of known) for (const e of adj.get(a) || []) if (e.to === b) this.ok.add(e); return } const inside = (n: number) => { const p = pos.get(n); return !!p && Math.abs(p[0]) < half && Math.abs(p[1]) < half }
    // Work on directed streets, not junctions: keep the largest group you can circulate in for ever without a U-turn.
    const E: { a: number; e: Leg; out: number[]; in: number[] }[] = [], from = new Map<number, number[]>(); for (const [a, l] of adj) if (inside(a)) for (const e of l) if (e.road.kind !== 'service' && inside(e.to)) { from.set(a, [...from.get(a) || [], E.length]); E.push({ a, e, out: [], in: [] }) }
    E.forEach((q, i) => { for (const j of from.get(q.e.to) || []) if (may(q.e, E[j].e) && E[j].e.dir[0] * q.e.dir[0] + E[j].e.dir[1] * q.e.dir[1] > -.6) { q.out.push(j); E[j].in.push(i) } })
    const left = new Set(E.keys()); let best: number[] = []; const reach = (s: number, k: 'out' | 'in') => { const v = new Set([s]), q = [s]; while (q.length) for (const n of E[q.pop()!][k]) if (left.has(n) && !v.has(n)) { v.add(n); q.push(n) } return v }
    for (let more = true; more;) { more = false; for (const i of [...left]) if (!E[i].out.some(k => left.has(k)) || !E[i].in.some(k => left.has(k))) { left.delete(i); more = true } }
    for (const n of [...left]) { if (!left.has(n)) continue; const f = reach(n, 'out'), b = reach(n, 'in'), c = [...f].filter(k => b.has(k)); for (const k of c) left.delete(k); if (c.length > best.length) best = c } this.ok = new Set(best.map(i => E[i].e))
  }
  /** The streets of the circuit, as pairs of points */
  loop() { const o: [number, number][] = []; for (const [a, l] of this.adj) for (const e of l) if (this.ok.has(e)) o.push([a, e.to]); return o }
  /** Carries on with this plan after the loaded area has moved by (dx, dz) */
  moved(adj: Map<number, Leg[]>, pos: Map<number, P2>, known: Iterable<[number, number]>, dx: number, dz: number) { const r = new Route(adj, new Map(pos), 850, known); for (const s of this.steps) for (const n of [s.at, s.e.to]) if (!r.pos.has(n)) { const p = this.pos.get(n)!; r.pos.set(n, [p[0] + dx, p[1] + dz]) } r.steps = this.steps.map(s => ({ at: s.at, e: (adj.get(s.at) || []).find(e => e.to === s.e.to) || s.e })); r.turns = this.turns; r.cum = this.cum; r.length = this.length; return r }
  get size() { return [...this.ok].reduce((a, e) => a + e.len, 0) }
  private exits(n: number, a?: Leg) { return (this.adj.get(n) || []).filter(e => e.road.kind !== 'service' && this.ok.has(e) && (!a || may(a, e) && e.dir[0] * a.dir[0] + e.dir[1] * a.dir[1] > -.6)) }
  /** Plan from a position and heading. Prefers streets not used yet, and real turns. */
  plan(x: number, z: number, yaw: number, metres: number, rnd = Math.random) {
    const h: P2 = [Math.sin(yaw), -Math.cos(yaw)]; let best = 1e9, start: Node | null = null
    for (const strict of [true, false]) if (strict || best > 14) for (const [a, l] of this.adj) { const p = this.pos.get(a)!; for (const e of l) { if (e.road.kind === 'service' || strict && !this.ok.has(e)) continue; const t = Math.max(0, Math.min(e.len, (x - p[0]) * e.dir[0] + (z - p[1]) * e.dir[1])), d = Math.hypot(p[0] + e.dir[0] * t - x, p[1] + e.dir[1] * t - z), c = d + (e.dir[0] * h[0] + e.dir[1] * h[1] < .3 ? 60 : 0) + (t >= e.len - 1 ? 4 : 0); if (c < best) { best = c; start = { at: a, e } } } }
    this.steps = []; if (!start) return false; const used = new Map<string, number>(), key = (a: number, b: number) => a + '>' + b; let cur = start, len = 0; this.steps.push(cur); used.set(key(cur.at, cur.e.to), 1)
    // the start may lie on a street that only leads into the circuit: take the shortest way in
    if (!this.ok.has(cur.e)) { const q: Node[][] = [[cur]], seen = new Set<Leg>([cur.e]); while (q.length) { const path = q.shift()!, l = path[path.length - 1].e; if (this.ok.has(l)) { for (const n of path.slice(1)) { this.steps.push(n); len += n.e.len } cur = path[path.length - 1]; break } for (const e of this.adj.get(l.to) || []) if (e.road.kind !== 'service' && !seen.has(e) && may(l, e) && e.dir[0] * l.dir[0] + e.dir[1] * l.dir[1] > -.6) { seen.add(e); q.push([...path, { at: l.to, e }]) } } }
    while (len < metres && this.steps.length < 900) { const l = this.exits(cur.e.to, cur.e); let ex = l; if (!ex.length) ex = (this.adj.get(cur.e.to) || []).filter(e => e.road.kind !== 'service' && may(cur.e, e) && e.dir[0] * cur.e.dir[0] + e.dir[1] * cur.e.dir[1] > -.6); if (!ex.length) break; let pick = ex[0], bs = 1e9; for (const e of ex) { let near = 0, n = e.to, d = e; for (let k = 0; k < 5; k++) { near += (used.get(key(n, 0)) || 0); const f = this.exits(n, d); if (f.length !== 1) break; n = f[0].to; d = f[0] } const c = (used.get(key(cur.e.to, e.to)) || 0) * 6 + near * .5 + rnd() * 2.4 + (e.road.name === cur.e.road.name && e.dir[0] * cur.e.dir[0] + e.dir[1] * cur.e.dir[1] > .8 ? .5 : 0); if (c < bs) { bs = c; pick = e } } cur = { at: cur.e.to, e: pick }; used.set(key(cur.at, pick.to), (used.get(key(cur.at, pick.to)) || 0) + 1); this.steps.push(cur); len += pick.len }
    this.index(); return len >= metres * .9
  }
  /** Follows a way worked out for the whole city (src/atlas.ts); (ox, oz) is where the middle of the loaded area lies */
  follow(w: { steps: Node[]; pos: Map<number, P2>; adj: Map<number, Leg[]> }, ox: number, oz: number) { for (const [n, p] of w.pos) this.pos.set(n, [p[0] - ox, p[1] - oz]); this.steps = w.steps; const own = this.adj; this.adj = w.adj; this.index(); this.adj = own; return this }
  private index() {
    this.cum = [0]; this.turns = []; for (const s of this.steps) this.cum.push(this.cum[this.cum.length - 1] + s.e.len); this.length = this.cum[this.cum.length - 1]
    for (let i = 1; i < this.steps.length; i++) { const a = this.steps[i - 1].e, b = this.steps[i].e
      if (b.road.ring || a.road.ring) { let k = i, exit = 0; while (k < this.steps.length && this.steps[k].e.road.ring) { k++; if (k < this.steps.length && (this.adj.get(this.steps[k].at) || []).some(e => !e.road.ring && e.road.kind !== 'service')) exit++ } const o = this.steps[k]?.e, p = this.heading(i - 1, -1), q = o ? this.heading(k, 1) : p, angle = Math.atan2(p[0] * q[1] - p[1] * q[0], p[0] * q[0] + p[1] * q[1]), name = o?.road.name || ''; while (this.turns.length && this.cum[i] - this.turns[this.turns.length - 1].s < 14 && !a.road.ring) this.turns.pop(); if (!a.road.ring) this.turns.push({ s: this.cum[i], kind: 'ring', name, node: a.to, angle, exit: Math.max(1, exit) }); if (o) this.turns.push({ s: this.cum[k], kind: 'ringout', name, node: this.steps[k].at, angle }); i = Math.max(i, k); continue }
      if ((this.adj.get(a.to) || []).filter(e => e.road.kind !== 'service' && e.dir[0] * a.dir[0] + e.dir[1] * a.dir[1] > -.6).length < 2) continue
      // curves are drawn as short pieces: compare the heading well before and after the junction
      const din = this.heading(i - 1, -1), out = this.heading(i, 1), ang = Math.atan2(din[0] * out[1] - din[1] * out[0], din[0] * out[0] + din[1] * out[1]), k = Math.abs(ang) < .42 ? 'straight' : Math.abs(ang) < .8 ? ang > 0 ? 'slightright' : 'slightleft' : ang > 0 ? 'right' : 'left'
      const prev = this.turns[this.turns.length - 1]; if (prev && this.cum[i] - prev.s < 12 && prev.kind !== 'straight' && prev.kind !== 'ringout') continue; if (prev && prev.kind !== 'ringout' && this.cum[i] - prev.s < 12 && k !== 'straight') this.turns.pop(); this.turns.push({ s: this.cum[i], kind: k, name: b.road.name, node: a.to, angle: ang }) }
  }
  private heading(i: number, way: 1 | -1): P2 { let x = 0, z = 0, l = 0; for (; i >= 0 && i < this.steps.length && l < 12; i += way) { const e = this.steps[i].e; x += e.dir[0] * e.len; z += e.dir[1] * e.len; l += e.len } const n = Math.hypot(x, z) || 1; return [x / n, z / n] }
  /** Where the car is along the route, searching near the last known place */
  locate(x: number, z: number, from: number) { let d = 1e9, s = from; for (let i = 0; i < this.steps.length; i++) { if (this.cum[i + 1] < from - 25 || this.cum[i] > from + 60) continue; const { at, e } = this.steps[i], p = this.pos.get(at)!, t = Math.max(0, Math.min(e.len, (x - p[0]) * e.dir[0] + (z - p[1]) * e.dir[1])), q = Math.hypot(p[0] + e.dir[0] * t - x, p[1] + e.dir[1] * t - z) + Math.abs(this.cum[i] + t - from) * .02; if (q < d) { d = q; s = this.cum[i] + t } } return { s, d } }
  pointAt(s: number): { p: P2; dir: P2 } { for (let i = 0; i < this.steps.length; i++) if (s <= this.cum[i + 1] || i === this.steps.length - 1) { const { at, e } = this.steps[i], p = this.pos.get(at)!, t = s - this.cum[i]; return { p: [p[0] + e.dir[0] * t, p[1] + e.dir[1] * t], dir: e.dir } } return { p: [0, 0], dir: [0, -1] } }
  next(s: number) { return this.turns.find(t => t.s > s) || null }
}
