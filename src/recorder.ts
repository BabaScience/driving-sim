/** What the car did, seen from outside: remembered while you drive, shown again by replay.ts. An exercise is kept whole; on the road only the moments around each mistake, and the last metres. */
export interface Shown { /** car model or person */ k: string | number; x: number; z: number; yaw: number; /** wheel travel, or step of the walk */ r: number; s: number; c: number; b: number; m?: number; tint?: number[]; h?: number }
/** Places are in the whole city, or in the exercise yard as they are */
export interface Snap { t: number; x: number; z: number; y: number; yaw: number; pitch: number; roll: number; steer: number; v: number; gear: number; brake: boolean; sig: number; clock: number; run: number; cars: Shown[]; folk: Shown[] }
export interface Mark { t: number; text: string; bad: boolean; kind: 'hit' | 'slip' | 'cut'; x: number; z: number }
export interface Clip { name: string; street: string; snaps: Snap[]; marks: Mark[]; bad: boolean; end: number }
type Pose = Omit<Snap, 't' | 'run'>
const STEP = 1 / 15, BEFORE = 10, AFTER = 4, KEEP = 25, MOST = 14
const kept = (l: Clip[]) => { while (l.length > MOST) { const i = l.findIndex(c => !c.bad); l.splice(i < 0 ? 0 : i, 1) } }
export class Recorder {
  whole = true; clips: Clip[] = []; private ring: Snap[] = []; private marks: Mark[] = []; private t = 0; private wait = 0; private still = 0; private run = 0; private open: Clip | null = null; private last = new Map<string, number>()
  /** whole: an exercise in the yard, kept from start to end */
  start(whole: boolean) { this.whole = whole; this.clips = []; this.ring = []; this.marks = []; this.t = this.wait = this.still = this.run = 0; this.open = null; this.last.clear() }
  tick(dt: number, pose: () => Pose, v: number) {
    // standing still in an exercise is not worth watching twice
    this.still = Math.abs(v) < .05 ? this.still + dt : 0; if (this.whole && this.still > 1) return
    this.t += dt; if ((this.wait -= dt) > 0) return; this.wait = Math.max(0, this.wait + STEP); const s = { t: this.t, run: this.run, ...pose() }; this.ring.push(s)
    if (!this.whole) { while (this.ring.length && this.ring[0].t < this.t - KEEP) this.ring.shift(); const o = this.open; if (o) { o.snaps.push(s); if (this.t > o.end) this.open = null } } else if (this.ring.length > 27000) this.ring.shift() }
  /** Something worth seeing again happened */
  mark(text: string, bad: boolean, at: { x: number; z: number }, street = '', kind: Mark['kind'] = 'slip') {
    if (this.t - (this.last.get(text) ?? -9) < 3) return; this.last.set(text, this.t); const m: Mark = { t: this.t, text, bad, kind, x: at.x, z: at.z }; if (this.whole) { this.marks.push(m); return } if (!this.ring.length) return
    if (this.open) { this.open.marks.push(m); this.open.end = this.t + AFTER; if (bad && !this.open.bad) { this.open.bad = true; this.open.name = text } return }
    this.clips.push(this.open = { name: text, street, snaps: this.ring.filter(s => s.t >= this.t - BEFORE), marks: [m], bad, end: this.t + AFTER }); kept(this.clips) }
  /** The car was put back at the start */
  cut(text: string) { if (!this.whole) return; this.run++; this.still = 0; this.marks.push({ t: this.t, text, bad: false, kind: 'cut', x: 0, z: 0 }); this.last.clear() }
  /** Everything there is to watch now; tail: the name for the last metres on the road */
  watch(name: string, tail: string): Clip[] {
    const live = (l: Snap[]) => l.length > 8 && l.some(s => Math.abs(s.v) > .15); if (this.whole) return live(this.ring) ? [{ name, street: '', snaps: this.ring, marks: this.marks, bad: false, end: this.t }] : []
    const l = this.clips.filter(c => c.snaps.length > 8), end = this.clips.at(-1); if (live(this.ring) && !(end && end.snaps.at(-1)!.t > this.t - 3)) l.push({ name: tail, street: '', snaps: this.ring, marks: [], bad: false, end: this.t }); return l }
}
/** The moment t of a clip, between two remembered ones */
export function at(l: Snap[], t: number): Snap {
  let a = 0, b = l.length - 1; if (t >= l[b].t) return l[b]; if (t <= l[0].t) return l[0]; while (b - a > 1) { const m = a + b >> 1; l[m].t <= t ? a = m : b = m }
  const p = l[a], q = l[b]; if (p.run !== q.run || Math.hypot(p.x - q.x, p.z - q.z) > 6) return p; const f = (t - p.t) / Math.max(1e-6, q.t - p.t), m = (x: number, y: number) => x + (y - x) * f, turn = (x: number, y: number) => x + Math.atan2(Math.sin(y - x), Math.cos(y - x)) * f
  const mix = (u: Shown[], v: Shown[]) => u.map((c, i) => { const d = v[i]; return !d || d.k !== c.k || Math.hypot(d.x - c.x, d.z - c.z) > 4 ? c : { ...c, x: m(c.x, d.x), z: m(c.z, d.z), yaw: turn(c.yaw, d.yaw), r: d.r < c.r - 3 ? c.r : m(c.r, d.r), s: m(c.s, d.s) } })
  return { ...p, t, x: m(p.x, q.x), z: m(p.z, q.z), y: m(p.y, q.y), yaw: turn(p.yaw, q.yaw), pitch: m(p.pitch, q.pitch), roll: m(p.roll, q.roll), steer: m(p.steer, q.steer), v: m(p.v, q.v), clock: m(p.clock, q.clock), cars: mix(p.cars, q.cars), folk: mix(p.folk, q.folk) }
}
/** Where the car changed between forwards and backwards: the start, every turn-round and the end */
export function turns(l: Snap[]): number[] {
  const out = [0]; let d = 0, still = 0; for (let i = 0; i < l.length; i++) { const v = l[i].v; if (Math.abs(v) < .12) { if (!still) still = i; continue } const n = Math.sign(v); if (Math.abs(v) > .2) { if (d && n !== d) out.push(still || i); d = n; still = 0 } } if (l.length > 1) out.push(l.length - 1); return out
}
/** The part of a clip that belongs to one attempt */
export const attempt = (l: Snap[], run: number) => l.filter(s => s.run === run)
