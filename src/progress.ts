// What you have done so far, kept in this browser: stars, best tries, kilometres, and where the car was left.
import { EXERCISES, inSec, type Sec } from './exercises.ts'
export interface Best { s: number; n: number; t?: number; d?: number }
export interface Left { x: number; z: number; yaw: number; street: string; to?: { name: string; kind: string; p: [number, number] }; d: number }
export interface Data { v: 1; ex: Record<string, Best>; km: number; min: number; last?: string; left?: Left; days: string[] }
const KEY = 'infolle', fresh = (): Data => ({ v: 1, ex: {}, km: 0, min: 0, days: [] })
/** Reads a saved copy and throws away anything that does not fit: files can be edited by hand */
export function read(t: string | null): Data { const o = fresh(); try { const d = JSON.parse(t || '{}'); if (!d || typeof d !== 'object') return o; const num = (v: unknown) => typeof v === 'number' && isFinite(v) && v >= 0 ? v : 0; for (const e of EXERCISES) { const q = d.ex?.[e.id]; if (q) o.ex[e.id] = { s: Math.min(3, Math.round(num(q.s))), n: Math.round(num(q.n)), ...(num(q.t) ? { t: num(q.t) } : {}), ...(num(q.d) ? { d: num(q.d) } : {}) } } o.km = num(d.km); o.min = num(d.min); if (EXERCISES.some(e => e.id === d.last)) o.last = d.last; if (Array.isArray(d.days)) o.days = d.days.filter((q: unknown) => typeof q === 'string' && /^\d{4}-\d\d-\d\d$/.test(q)).slice(-400); const l = d.left; if (l && [l.x, l.z, l.yaw].every((v: unknown) => typeof v === 'number' && isFinite(v))) o.left = { x: l.x, z: l.z, yaw: l.yaw, street: String(l.street || '').slice(0, 80), d: num(l.d), ...(l.to && Array.isArray(l.to.p) && l.to.p.every((v: unknown) => typeof v === 'number') ? { to: { name: String(l.to.name).slice(0, 80), kind: '', p: [l.to.p[0], l.to.p[1]] as [number, number] } } : {}) } } catch { /* a broken copy counts as none */ } return o }
export class Progress {
  d: Data; private s: Pick<Storage, 'getItem' | 'setItem'>
  constructor(s: Pick<Storage, 'getItem' | 'setItem'>) { this.s = s; let t: string | null = null; try { t = s.getItem(KEY) } catch { /* private window */ } this.d = read(t) }
  save() { try { this.s.setItem(KEY, JSON.stringify(this.d)) } catch { /* private window */ } }
  /** Keeps the better result; true when it is a new best */
  done(id: string, stars: number, secs: number) { const o = this.d.ex[id], up = !o || stars > o.s; this.d.ex[id] = { s: Math.max(stars, o?.s || 0), n: (o?.n || 0) + 1, t: Math.round(!o?.t || stars > o.s || stars === o.s && secs < o.t ? secs : o.t), d: Date.now() }; this.d.last = id; this.save(); return up }
  drive(km: number, min: number) { this.d.km += km; this.d.min += min; const t = new Date().toISOString().slice(0, 10); if (this.d.days.at(-1) !== t) this.d.days.push(t) }
  stars(s?: Sec): [number, number] { const l = s ? inSec(s) : EXERCISES; return [l.reduce((a, e) => a + (this.d.ex[e.id]?.s || 0), 0), l.length * 3] }
  passed(s?: Sec) { return (s ? inSec(s) : EXERCISES).filter(e => this.d.ex[e.id]?.s).length }
  /** The next one worth doing in a section */
  next(s: Sec, after?: string) { const l = inSec(s), i = after ? l.findIndex(e => e.id === after) + 1 : 0; return l.slice(i).find(e => !this.d.ex[e.id]?.s) || l.find(e => !this.d.ex[e.id]?.s) || l[i] || l[0] }
  export() { return JSON.stringify(this.d) }
  /** Takes in a saved file. What is already better here stays. */
  import(t: string) { const n = read(t); if (!Object.keys(n.ex).length && !n.km) return false; for (const [k, b] of Object.entries(n.ex)) if (!this.d.ex[k] || b.s > this.d.ex[k].s) this.d.ex[k] = b; this.d.km = Math.max(this.d.km, n.km); this.d.min = Math.max(this.d.min, n.min); this.d.days = [...new Set([...this.d.days, ...n.days])].sort(); this.save(); return true }
}
