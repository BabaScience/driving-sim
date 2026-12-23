import { SPEC, type Car } from './physics.ts'
import type { Input } from './input.ts'
/** easy: the car does clutch and gears. medium: you change gear, the car does the clutch. real: you do everything. */
export type Level = 'easy' | 'medium' | 'real'
export const LEVELS: Record<Level, { name: string; about: string }> = {
  easy: { name: 'Facile', about: 'Sterzi, freni, acceleri e metti le frecce. Frizione e marce le fa l’auto.' },
  medium: { name: 'Medio', about: 'Cambi anche le marce. La frizione la fa l’auto.' },
  real: { name: 'Reale', about: 'Fai tutto tu, con una vera frizione.' },
}
const cl = (v: number, a = 0, b = 1) => v < a ? a : v > b ? b : v, RPM = 30 / Math.PI
const near = (v: number, to: number, d: number) => v + cl(to - v, -d, d)
/** The left foot (and in Easy the right hand) that the car lends you. Runs after the controls are read, before the physics. */
export class Assist {
  back = false; private want: number | null = null; private wait = 0; private hold = 0; private boost = 0
  car: Car; shift: (g: number) => void
  constructor(car: Car, shift: (g: number) => void) { this.car = car; this.shift = shift }
  reset() { this.back = false; this.want = null; this.wait = 0; this.hold = this.boost = 0 }
  /** Medium: ask for a gear. The clutch goes down first. */
  ask(g: number) { this.want = g }
  get next() { return this.want ?? this.car.gear }
  update(dt: number, level: Level, parked: boolean, foot: number, gas: number) {
    this.car.guard = level !== 'real'
    if (level === 'real') { this.want = null; return }
    const c = this.car, C = c.c, easy = level === 'easy', v = Math.abs(c.speed), at = (g: number) => v / SPEC.R * Math.abs(SPEC.gears[g] * SPEC.final) * RPM; this.wait -= dt
    if (easy && this.want === null) {
      const g = c.gear; let to = g
      if (!c.engineOn || parked && C.throttle < .05) to = v < .5 ? 0 : g
      else if (this.back) to = v < .6 || g === -1 ? -1 : g
      else if (g < 1) to = C.throttle > .05 && (g === 0 || v < .6) ? 1 : g
      else if (this.wait < 0) { const up = 2100 + C.throttle * 1800; if (g < 5 && at(g) > up) to = g + 1; else if (g > 1 && at(g) < 1150 + C.throttle * 500 && at(g - 1) < 4200) to = v < 2.6 ? 1 : g - 1 }
      if (to !== g) this.want = to
    }
    if (this.want !== null) {
      C.clutch = near(C.clutch, 1, dt * 9); C.throttle *= .15
      if (C.clutch > .9 || !c.engineOn && v < .5) { this.shift(this.want); this.want = null; this.wait = .9 }
    } else if (!c.gear) C.clutch = near(C.clutch, 0, dt * 6)
    else {
      const w = at(c.gear); let to = 1, rate = 6
      if (w > 1050) { to = 0; rate = C.clutch > .7 ? 5 : 1.7 }
      else if (C.throttle > .03 && foot < .1) { const ok = c.rpm > 840 + C.throttle * 450; to = ok ? 0 : .66; rate = ok ? C.clutch > .68 ? 5 : .4 : 1.2 }
      C.clutch = c.rpm < 720 ? near(C.clutch, 1, dt * 12) : near(C.clutch, to, dt * rate)
    }
    // light gas on a slope: add engine power until the car really moves
    this.boost = near(this.boost, gas > .03 && foot < .1 && c.gear && this.want === null && !parked && v < 1.3 ? .4 : 0, dt * (v < 1.3 && gas > .03 ? .3 : .6)); if (this.boost > 0 && gas > .03 && foot < .1 && this.want === null) C.throttle = Math.max(C.throttle, Math.min(1, gas + this.boost))
    // Easy: the car holds itself when you stop, also on a slope, until the engine pulls
    if (easy) { const still = v < .35 && C.throttle < .04, pulls = Math.abs(c.clutchTorque) > 6 + C.throttle * 14; this.hold = near(this.hold, still || this.hold > .05 && !pulls && v < .35 ? .4 : 0, dt * (still ? 2 : 4)); C.brake = Math.max(C.brake, this.hold) } else this.hold = 0
  }
}
/** Cancels the indicator when the wheel comes back after a turn, like the real stalk. */
export class SelfCancel { private armed = 0; update(signal: number, steer: number) { if (!signal) { this.armed = 0; return false } if (steer * signal > .3) this.armed = signal; if (this.armed === signal && steer * signal < .08) { this.armed = 0; return true } if (this.armed && this.armed !== signal) this.armed = 0; return false } }
