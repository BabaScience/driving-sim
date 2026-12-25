import type { Layout } from './exercises.ts'
/** What an examiner watches besides the manoeuvre itself: indicator, mirrors, a look behind, and who goes first (art. 154: signal in time, look, do not hinder those already on the road). Knows nothing about pictures or pedals, so it can be tested alone. */
export interface Sight { v: number; gear: number; /** -1 left, 1 right, 2 hazard */ sig: number; /** how far the head is turned, left is positive */ gaze: number; x: number; z: number; yaw: number }
export type Ask = { id: string; t: string; how: string }
type K = (n: 'signal' | 'right' | 'left' | 'back') => string
const ASK = 20, FAIL = 30, angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
export class Manners {
  y: Layout; key: K; onFault: (t: string, tip: string, grave: boolean) => void; /** faults and how many times */ small = new Map<string, number>(); grave = new Set<string>(); waited = 0
  private t = 0; private eye = { left: -99, right: -99, mid: -99, back: -99 }; private sig = [-99, -99, -99]; private stillT = 1; private leg: { d: number; x: number; z: number; ok: boolean } | null = null; private legs = 0; private out = false; signed = false; private yaw0 = 0; private born = false
  constructor(y: Layout, key: K, onFault: Manners['onFault']) { this.y = y; this.key = key; this.onFault = onFault }
  /** Put back at the start: the faults stay, the checks begin again */
  reset() { this.eye = { left: -99, right: -99, mid: -99, back: -99 }; this.sig = [-99, -99, -99]; this.leg = null; this.legs = 0; this.out = this.signed = this.born = false; this.stillT = 1 }
  fault(t: string, tip: string, grave = false) { this.small.set(t, (this.small.get(t) || 0) + 1); if (grave) this.grave.add(t); this.onFault(t, tip, grave) }
  /** Before moving off: a mirror or over the shoulder; before pulling out into others, on that side */
  private aheadOk(w: number) { const e = this.eye, T = this.t - w; return this.y.out ? Math.max(e.left, e.back) > T : Math.max(e.left, e.right, e.mid, e.back) > T }
  private backOk(w: number) { const e = this.eye, T = this.t - w; return e.back > T || Math.min(e.left, e.right) > T }
  update(dt: number, s: Sight) {
    this.t += dt; const e = this.eye, g = s.gaze, t = this.t; if (!this.born) { this.born = true; this.yaw0 = s.yaw }
    if (g > .38) e.left = t; if (g < -.7) e.right = t; if (g < -.22 && g > -.75) e.mid = t; if (Math.abs(g) > 1.6) e.back = t; if (s.sig === -1 || s.sig === 1) this.sig[s.sig + 1] = t
    const d = s.v > .2 ? 1 : s.v < -.2 ? -1 : 0; if (Math.abs(s.v) < .12) { if ((this.stillT += dt) > .5) this.leg = null } else this.stillT = 0
    if (d && (!this.leg || this.leg.d !== d)) this.leg = Math.sign(s.gear) === d ? { d, x: s.x, z: s.z, ok: false } : null /* rolling the wrong way is something else */
    const l = this.leg, gone = l ? Math.hypot(s.x - l.x, s.z - l.z) : 0
    if (l && !l.ok && gone > .5) { l.ok = true; this.legs++
      if (l.d < 0) { if (!this.backOk(FAIL)) this.fault('Retromarcia senza guardare dietro', 'Prima gira la testa.') } else if (this.legs === 1 || this.y.out && !this.out) { if (!this.aheadOk(FAIL)) this.fault(this.y.out ? 'Uscita senza guardare' : 'Partenza senza guardare gli specchietti', this.y.out ? 'Specchietto e testa girata, poi esci.' : 'Un’occhiata, poi parti.'); this.out = true } }
    const Y = this.y; if (Y.sig && !this.signed) { const turned = Math.abs(angle(s.yaw - this.yaw0)), begun = !!l && (!Y.goal ? gone > .6 : Y.pull ? l.d > 0 && (turned > .1 || gone > 1.2) : l.d < 0 && gone > .5 || turned > .25)
      if (begun) { this.signed = true; const T = t - 15, on = this.sig[Y.sig + 1] > T, off = this.sig[1 - Y.sig] > T; if (!on && !(Y.any && off)) off ? this.fault('Freccia dalla parte sbagliata', `Serviva quella ${Y.sig > 0 ? 'destra' : 'sinistra'}.`) : this.fault('Manovra senza freccia', 'Chi arriva deve capire che cosa fai.') } } }
  /** What to do now, standing still, before moving in direction d. coming: someone who goes first is about to pass */
  ask(d: 1 | -1, sig: number, coming: boolean): Ask | null {
    const Y = this.y, k = this.key; if (Y.sig && !this.signed && sig !== Y.sig && !(Y.any && Math.abs(sig) === 1)) return { id: 'freccia' + Y.sig, t: Y.sig > 0 ? 'Freccia a destra' : 'Freccia a sinistra', how: `Premi ${k(Y.sig > 0 ? 'right' : 'signal')}. ${Y.out ? 'Chi passa deve sapere che stai uscendo.' : 'Prima della manovra, non durante.'}` }
    if (d < 0 ? !this.backOk(ASK) : (!this.legs || !!Y.out && !this.out) && !this.aheadOk(ASK)) return d < 0 ? { id: 'guarda-1', t: 'Guarda dietro', how: `Tieni ${k('back')}. Controlla che non ci sia nessuno.` } : { id: 'guarda1', t: Y.out ? 'Guarda a sinistra' : 'Guarda gli specchietti', how: `Tieni ${k('left')}. Poi parti.` }
    if (coming && Y.out && !this.out) { this.waited++; return { id: 'aspetta', t: 'Aspetta: arriva un’auto', how: 'È già sulla strada, quindi passa prima. Parti quando è libero.' } } return null }
  get list() { return [...this.small].map(([t, n]) => n > 1 ? `${t}: ${n} volte` : t) }
  get total() { return [...this.small.values()].reduce((a, n) => a + n, 0) }
}
