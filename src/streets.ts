import * as THREE from 'three'
import type { Seg } from './physics.ts'
import type { Priority } from './priority.ts'
import type { Kind } from './cars.ts'
import { terrain, noise, O } from './terrain.ts'
export type P2 = [number, number]
export interface Road { id: number; name: string; kind: string; one: boolean; lanes: number; w: number; nodes: number[]; pts: P2[]; /** paved with small basalt blocks */ sett: boolean; /** part of a roundabout */ ring: boolean; bridge: boolean; lim: number; /** see WAY */ bits: number; /** height limit in cm, weight limit in 100 kg, 0: none */ maxh: number; maxm: number; /** lane arrows from the map, forwards and backwards */ arrows: [string, string] }
/** What the map knows about a street, one bit each (tools/rome/signs.mjs) */
export const WAY = { bus: 1, busBack: 2, bikeR: 4, bikeL: 8, noPass: 16, noTruck: 32, noStop: 64, noPark: 128, paid: 256, bare: 512, deadEnd: 1024, priv: 2048, shutAtStart: 4096 }
export interface Mark { k: string; p: P2; id?: number }
export interface Poly { o: P2[]; h: P2[][] }
export interface Pt { id: number; p: P2; dir: string }
export interface Building { id: number; pts: P2[]; levels: number; /** 0 flats, 1 old town, 2 shed or shop hall, 3 ruins, 4 church, 5 garage */ c: number; roof?: number[] }
export interface MapData { half: number; road: Poly[]; land: Poly[]; walk: Poly[]; green: Poly[]; plaza: Poly[]; water: Poly[]; river: Poly[]; woods: Poly[]; roads: Road[]; buildings: Building[]; pitches: { pts: P2[]; k: string }[]; pools: P2[][]; walls: { pts: P2[]; k: string }[]; paths: { pts: P2[]; k: string }[]; signals: Pt[]; stops: Pt[]; yields: Pt[]; crossings: Pt[]; trees: number[][]; marks: Mark[]; tram: [P2, P2][]; /** from street, over point, into street: not allowed */ bans: [number, number, number][] }
export interface Signal { id: number; p: P2; dir: P2; w: number; group: number; state: 'red' | 'yellow' | 'green'; /** where its lamp boxes hang */ heads?: [number, number, number][] }
export interface Rule { kind: 'stop' | 'yield' | 'noentry'; p: P2; dir: P2; w: number }
export interface Target { name: string; x: number; z: number; yaw: number; len: number; w: number }
export interface Edge { to: number; road: Road; dir: P2; len: number; /** against the direction the street is drawn in */ back?: boolean; /** streets you may not turn into at the end */ no?: number[] }
export interface Places { shops: { n: string; k: string; p: P2 }[]; bus: { n: string; p: P2 }[]; bays: [number, number, number, number, number][]; metros: P2[] }
export const KERB = 0.12, RES = 4, TILE = 440, HALF = 880, TN = TILE * RES
export const YARD = { x: 6000, z: 0 }
/** The exercise yard (arena.ts) lies here, far from the streets and from the old yard */
export const ARENA = 3000
export const inArena = (x: number) => x > 2000 && x < 4500
/** The four sides of a turned rectangle */
export function addBox(x: number, z: number, yaw: number, w: number, l: number, to: Seg[]) { const s = Math.sin(yaw), c = Math.cos(yaw), q = [[-w / 2, l / 2], [w / 2, l / 2], [w / 2, -l / 2], [-w / 2, -l / 2]].map(([r, f]) => [x + s * f + c * r, z - c * f + s * r]); for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; to.push({ ax: a[0], az: a[1], bx: b[0], bz: b[1] }) } }
export const TARGETS: Record<string, Target> = {
  bay: { name: 'bay', x: YARD.x - 8.75, z: -25, yaw: 0, len: 5, w: 2.5 },
  parallel: { name: 'parallel', x: YARD.x - 14.5, z: 26.9, yaw: Math.PI / 2, len: 7.2, w: 2.2 },
}
/** Yard ramp: 12% up, flat top, then down */
export function rampHeight(lx: number, lz: number) { if (Math.abs(lx - 40) > 4) return 0; const d = 24 - lz; if (d < 0) return 0; if (d < 22) return d * 0.12; if (d < 30) return 2.64; if (d < 52) return 2.64 - (d - 30) * 0.12; return 0 }
/** Which cars stand and drive in Rome, and how often */
export const anyCar = (k: number): Kind => k < .27 ? 'milano' : k < .53 ? 'compact' : k < .74 ? 'hatch' : k < .81 ? 'wagon' : k < .87 ? 'sedan' : k < .91 ? 'offroad' : k < .96 ? 'minivan' : 'suv'
/** Everything the driving needs to know about the streets around the car. Positions are metres from the middle of the loaded area; the middle itself lies at `at`. */
export class Streets {
  at: P2 = [0, 0]; map!: MapData; places!: Places; adj = new Map<number, Edge[]>(); pos = new Map<number, P2>(); rules: Rule[] = []; signals: Signal[] = []; priority!: Priority; wet = 0; dyn: Seg[] = []
  arena: { height(x: number, z: number): number; segs: Seg[]; dyn: Seg[] } | null = null; parkedAt: P2[] = []; parkedCars: { x: number; z: number; yaw: number }[] = []
  /** 16 squares, row by row: how much of every quarter metre is carriageway, and every half metre building */
  roadT: Uint8Array[] = []; houseT: Uint8Array[] = []; coverT: Uint8Array[] = []
  get lookup() { return this.cells } get bumps() { return this.dips }
  segs = new Map<number, Seg[]>(); protected cells = new Map<number, [Road, number][]>(); protected dips = new Map<number, [number, number, number, number][]>()
  protected road(i: number, j: number) { if (i < 0 || j < 0 || i >= TN * 4 || j >= TN * 4) return 0; const a = i / TN | 0, b = j / TN | 0; return this.roadT[b * 4 + a][(j - b * TN) * TN + i - a * TN] }
  isRoad(x: number, z: number) { return x > 1000 || this.road(Math.floor((x + HALF) * RES), Math.floor((z + HALF) * RES)) > 127 }
  isBuilding(x: number, z: number) { const i = Math.floor((x + HALF) * 2), j = Math.floor((z + HALF) * 2), H = TN / 2; if (i < 0 || j < 0 || i >= H * 4 || j >= H * 4) return false; const a = i / H | 0, b = j / H | 0; return this.houseT[b * 4 + a][(j - b * H) * H + i - a * H] > 100 }
  /** What lies on the ground here: 1 green, 2 bare earth, 3 paved */
  cover(x: number, z: number) { const i = Math.floor((x + HALF) / 2), j = Math.floor((z + HALF) / 2); if (i < 0 || j < 0 || i >= 880 || j >= 880) return 1; const a = i / 220 | 0, b = j / 220 | 0; return this.coverT[b * 4 + a][(j - b * 220) * 220 + i - a * 220] }
  height = (x: number, z: number) => {
    if (inArena(x)) return this.arena?.height(x - ARENA, z) || 0; if (x > 1000) return rampHeight(x - YARD.x, z - YARD.z)
    const fx = (x + HALF) * RES - .5, fz = (z + HALF) * RES - .5, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, base = terrain(x, z); if (i < 0 || j < 0 || i >= TN * 4 - 1 || j >= TN * 4 - 1) return base
    const r = (this.road(i, j) * (1 - u) + this.road(i + 1, j) * u) * (1 - v) + (this.road(i, j + 1) * (1 - u) + this.road(i + 1, j + 1) * u) * v, X = x + O.x, Z = z + O.z
    let hole = 0; for (const [cx, cz, q, d] of this.dips.get(Math.floor(x / 4) * 1000 + Math.floor(z / 4)) || []) { const e = Math.hypot(x - cx, z - cz) / q; if (e < 1) hole += d * (1 - e * e) * (1 - e * e) }
    return base - hole + KERB * (1 - r / 255) + (noise(X * 1.1, Z * 1.1) + noise(X * .37, Z * .37) * 2 - 1.5) * .0055 // slightly uneven tarmac
  }
  /** Manhole covers, drains and repairs you can feel through the wheels */
  dip(x: number, z: number, r: number, depth: number) { for (let i = Math.floor((x - r) / 4); i <= Math.floor((x + r) / 4); i++) for (let j = Math.floor((z - r) / 4); j <= Math.floor((z + r) / 4); j++) { const k = i * 1000 + j, l = this.dips.get(k); l ? l.push([x, z, r, depth]) : this.dips.set(k, [[x, z, r, depth]]) } }
  grip = (x: number, z: number) => (x > 1000 || this.road(Math.floor((x + HALF) * RES), Math.floor((z + HALF) * RES)) > 60 ? 1 : 0.8) * (1 - .28 * this.wet)
  protected key(x: number, z: number) { return (Math.floor(x / 8) + 1000) * 4096 + Math.floor(z / 8) + 1000 }
  addSeg(ax: number, az: number, bx: number, bz: number) { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 4), s = { ax, az, bx, bz }; let last = -1; for (let i = 0; i <= n; i++) { const k = this.key(ax + (bx - ax) * i / n, az + (bz - az) * i / n); if (k !== last) { const l = this.segs.get(k); l ? l.push(s) : this.segs.set(k, [s]); last = k } } }
  addBox(x: number, z: number, yaw: number, w: number, l: number, to?: Seg[]) { const s = Math.sin(yaw), c = Math.cos(yaw), q = [[-w / 2, l / 2], [w / 2, l / 2], [w / 2, -l / 2], [-w / 2, -l / 2]].map(([r, f]) => [x + s * f + c * r, z - c * f + s * r]); for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; to ? to.push({ ax: a[0], az: a[1], bx: b[0], bz: b[1] }) : this.addSeg(a[0], a[1], b[0], b[1]) } }
  contacts = (x: number, z: number) => { if (inArena(x)) return [...(this.arena?.segs || []), ...(this.arena?.dyn || [])].filter(s => { const dx = s.bx - s.ax, dz = s.bz - s.az, t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(s.ax + dx * t - x, s.az + dz * t - z) < 6 }); const o: Seg[] = []; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const l = this.segs.get(this.key(x + i * 8, z + j * 8)); if (l) for (const s of l) if (!o.includes(s)) o.push(s) } for (const s of this.dyn) if (Math.hypot(s.ax - x, s.az - z) < 8) o.push(s); return o }
  protected cellOf(x: number, z: number) { return (Math.floor(x / 40) + 400) * 1000 + Math.floor(z / 40) + 400 }
  /** Builds the street graph and the quick lookup from the list of roads */
  protected index() {
    for (const r of this.map.roads) { r.nodes.forEach((n, i) => { this.pos.set(n, r.pts[i]) }); for (let i = 1; i < r.pts.length; i++) { const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 12) || 1; let last = 1e9; for (let k = 0; k <= n; k++) { const c = this.cellOf(ax + (bx - ax) * k / n, az + (bz - az) * k / n); if (c === last) continue; last = c; const l = this.cells.get(c); l ? l.push([r, i]) : this.cells.set(c, [[r, i]]) } } }
    for (const r of this.map.roads) for (let i = 1; i < r.nodes.length; i++) { this.link(r.nodes[i - 1], r.nodes[i], r); if (!r.one) this.link(r.nodes[i], r.nodes[i - 1], r, true) }
    const no = new Map<string, number[]>(); for (const [a, v, b] of this.map.bans) { const k = a + '>' + v, l = no.get(k); l ? l.push(b) : no.set(k, [b]) } if (no.size) for (const l of this.adj.values()) for (const e of l) { const n = no.get(e.road.id + '>' + e.to); if (n) e.no = n } }
  private link(a: number, b: number, road: Road, back = false) { const p = this.pos.get(a)!, q = this.pos.get(b)!, len = Math.hypot(q[0] - p[0], q[1] - p[1]); if (len < .05) return; const e: Edge = { to: b, road, len, back, dir: [(q[0] - p[0]) / len, (q[1] - p[1]) / len] as P2 }; const l = this.adj.get(a); l ? l.push(e) : this.adj.set(a, [e]) }
  nearest(x: number, z: number) { let best = 1e9, road: Road | null = null, dir: P2 = [0, -1], side = 0; for (let ring = 0; ring < 30 && best > (ring - 1.3) * 40; ring++) for (let u = -ring; u <= ring; u++) for (let v = -ring; v <= ring; v += Math.abs(u) === ring ? 1 : 2 * ring || 1) for (const [r, i] of this.cells.get(this.cellOf(x + u * 40, z + v * 40)) || []) { const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i], dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L)), ex = x - ax - dx * t, ez = z - az - dz * t, d = Math.hypot(ex, ez); if (d < best) { best = d; road = r; const l = Math.sqrt(L); dir = [dx / l, dz / l]; side = (-ex * dir[1] + ez * dir[0]) } } return { road, dist: best, dir, side } }
  /** Road or pavement within d metres? */
  near(x: number, z: number, d: number) { for (let i = 0; i < 8; i++) if (this.isRoad(x + Math.cos(i * .785) * d, z + Math.sin(i * .785) * d)) return true; return this.isRoad(x, z) }
  limitAt(r: Road | null) { return !r ? 50 : r.lim >= 20 && r.lim <= 90 ? r.lim : r.kind === 'service' || r.kind === 'living_street' ? 30 : 50 }
  /** Stand a car on the slope under its wheels */
  stand(x: number, z: number, yaw: number, m = new THREE.Matrix4()) { const s = Math.sin(yaw), c = Math.cos(yaw), H = (f: number, r: number) => x > 1000 ? 0 : terrain(x + s * f + c * r, z - c * f + s * r), p = Math.atan((H(1.3, 0) - H(-1.3, 0)) / 2.6), q = Math.atan((H(0, -.7) - H(0, .7)) / 1.4); m.makeRotationFromEuler(new THREE.Euler(p, -yaw, -q, 'YXZ')); m.setPosition(x, H(0, 0), z); return m }
}
