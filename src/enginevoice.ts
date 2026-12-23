// Engine, starter, gear whine and horn, computed sample by sample from what the parts do. No recordings.
// Four-stroke: every cylinder fires once in two turns; how many there are, and when they fire, comes from the car (garage.ts). Each firing sends a pressure pulse down the exhaust and a knock through the block.
import { GARAGE, type EngineSound } from './garage.ts'
export interface VoiceIn { /** 0..1: how far the turbo has spun up */ boost?: number; rpm: number; throttle: number; on: number; crank: number; horn: number; mesh: number; whine: number }
const TAU = Math.PI * 2
/** A ringing part: metal plate, air in a box, the cabin */
class Mode { private a = 0; private b = 0; private g = 0; private y1 = 0; private y2 = 0; constructor(f: number, q: number, sr: number) { const w = TAU * f / sr, r = Math.exp(-w / (2 * q)); this.a = 2 * r * Math.cos(w); this.b = -r * r; this.g = (1 - r * r) * Math.sin(w) / 1 } run(x: number) { const y = this.g * x + this.a * this.y1 + this.b * this.y2; this.y2 = this.y1; this.y1 = y; return y } }
/** A pipe: the pulse runs to the end, flips, and comes back weaker and duller */
class Pipe { private d: Float32Array; private i = 0; private l = 0; private fb: number; constructor(sec: number, fb: number, sr: number) { this.d = new Float32Array(Math.max(2, Math.round(sec * sr))); this.fb = fb } run(x: number) { const o = this.d[this.i]; this.l += (o - this.l) * .42; this.d[this.i] = x - this.l * this.fb; this.i = (this.i + 1) % this.d.length; return x + o * .8 } }
/** Two-disc electric horn: a steel plate hammered by a magnet, once per swing, with a bright ring on top */
export class HornVoice {
  private p = [0, .37]; private e = 0; private m: Mode[][]; private hp = 0; private sr: number; private f: number[]
  constructor(sr: number, f = [420, 350]) { this.sr = sr; this.f = f; this.m = f.map((_, i) => [new Mode(2050 + i * 260, 7, sr), new Mode(3020 + i * 310, 9, sr), new Mode(4300, 6, sr)]) }
  run(on: number) {
    this.e += (on - this.e) * (on > this.e ? 1 / (.012 * this.sr) : 1 / (.02 * this.sr)); if (this.e < 1e-4) return 0; let s = 0
    for (let i = 0; i < 2; i++) { const f = this.f[i] * (.965 + .035 * Math.min(1, this.e * 1.02)); this.p[i] += f / this.sr; let hit = 0; if (this.p[i] >= 1) { this.p[i] -= 1; hit = 1 } const w = Math.sin(TAU * this.p[i]), plate = Math.tanh(3.2 * w + .9) - .35, k = hit * 26 * (.92 + Math.random() * .16), m = this.m[i]; s += plate * .3 + m[0].run(k + plate * .5) * .55 + m[1].run(k + plate * .4) * .42 + m[2].run(k) * .12 }
    this.hp += (s - this.hp) * .02; return (s - this.hp) * this.e * .42
  }
}
export class EngineVoice {
  private sr: number; private r = 0; private th = 0; private ph = 0; private slot = -1; private vslot = -1; private x = 0; private xs = 0; private hit = 0; private tap = 0; private suck = 0; private sucks = 0; private n1 = 0; private m1 = 0; private m2 = 0; private dc = 0; private starter = 0; private sp = 0; private mp = 0; private wh = 0; private onv = 0; private wander = 0
  private long: Pipe; private short: Pipe; private block: Mode[]; private valve: Mode; private box: Mode; private box2: Mode; private cab: Mode[]; private gear: Mode; horn: HornVoice
  // no two cylinders are quite the same: this is what makes an engine sound like an engine and not like an organ
  private q: EngineSound; private N: number; private tp = 0; private bo = 0; private fp = 0; private rush: Mode
  constructor(sr: number, q: EngineSound = GARAGE.panda.sound) { this.sr = sr; this.q = q; this.N = q.fire.length; this.rush = new Mode(5200, 1.5, sr); const K = q.block; const m = (f: number, q: number) => new Mode(f, q, sr); this.long = new Pipe(q.pipe[0], .5, sr); this.short = new Pipe(q.pipe[1], .34, sr); this.block = [m(265 * K, 4), m(540 * K, 5), m(1130 * K, 6), m(2150 * K, 6)]; this.valve = m(3600, 5); this.box = m(145, 2.2); this.box2 = m(410, 2.5); this.cab = [m(78, 1.1), m(124, 1.4)]; this.gear = m(620, 1.2); this.horn = new HornVoice(sr, q.horn) }
  run(p: VoiceIn) {
    const sr = this.sr, dt = 1 / sr; this.r += (p.rpm - this.r) * 90 * dt; this.th += (p.throttle - this.th) * 28 * dt; this.onv += (p.on - this.onv) * 30 * dt; this.wander += (Math.random() - .5 - this.wander * .5) * 6 * dt
    const q = this.q, N = this.N, r = this.r, load = this.th, on = this.onv, noise = Math.random() * 2 - 1; let out = 0
    if (r > 25) {
      this.ph += r / 120 * dt * (1 + this.wander * .05); if (this.ph >= 1) this.ph -= 1
      let c = N - 1; while (c && this.ph < q.fire[c]) c--; const into = (this.ph - q.fire[c]) * N, idle = Math.max(0, 1 - r / 1900), per = 120 / N / Math.max(300, r)
      if (this.slot !== c && into > q.late[c] + .008) { this.slot = c; const j = 1 + (Math.random() - .5) * (.1 + idle * .34 * (1 - load * .5)), a = (on * (.2 + .8 * load ** .8) + (1 - on) * .1) * q.amp[c] * j; this.x += a; this.hit = Math.max(this.hit, on * (a + (q.knock > 2 ? .34 : 0)) * (.75 + idle * .3)); this.suck += .12 + load * .88 }
      const vs = Math.floor(this.ph * N * 4); if (vs !== this.vslot) { this.vslot = vs; if (vs & 1) this.tap = .7 + Math.random() * .5 }
      // exhaust: fast rise, fall within part of the cycle, hiss riding on it
      this.x *= Math.exp(-dt / (.0011 + per * .2)); this.xs += (this.x - this.xs) * Math.min(1, dt / .00032); const puff = this.xs * (1 + noise * (.1 + load * .24)), pipe = this.short.run(this.long.run(puff)), fc = (210 + load * 520 + r * .055) * q.tone, k = 1 - Math.exp(-TAU * fc * dt); this.m1 += (pipe - this.m1) * k; this.m2 += (this.m1 - this.m2) * k
      // block and valve gear, heard through the dashboard
      const burst = this.hit * noise; this.hit *= Math.exp(-dt / .0016); const B = this.block, bl = B[0].run(burst * 1.2 + this.hit * .25) + B[1].run(burst) * .8 + B[2].run(burst) * .55 + B[3].run(burst) * .32; const tk = this.valve.run(this.tap * noise); this.tap *= Math.exp(-dt / .0006)
      // intake: gulps of air when the throttle is open
      this.suck *= Math.exp(-dt / (.0016 + per * .28)); this.sucks += (this.suck - this.sucks) * Math.min(1, dt / .0008); this.n1 += (noise - this.n1) * .2; const air = this.sucks * (.6 + this.n1 * 1.1), it = this.box.run(air) + this.box2.run(air) * .7
      // the body shell hums with the second-order shake of a four-cylinder
      const shake = Math.sin(TAU * this.ph * N) * (.05 + (r / 6000) ** 1.6 * .5) + Math.sin(TAU * this.ph * N / 2 + 1) * (N === 4 ? .035 : .06) + Math.sin(TAU * this.ph * N * 2 + .6) * (r / 6000) ** 2 * .16, hum = this.cab[0].run(shake + this.m2 * .5) + this.cab[1].run(shake + this.m2 * .4), lv = .5 + .5 * Math.min(1, r / 3500)
      out = this.m2 * 1.25 * (.55 + load * .6) * q.exhaust + bl * (.5 + load * .5) * 1.5 * q.knock + tk * (.05 + r / 6000 * .12) * on * q.valves + it * (.12 + load * .75) * q.intake + (hum * .3 + shake * .3) * lv * q.hum
      if (q.fan) { this.fp += r / 60 * 21 * dt; out += (Math.sin(TAU * (this.fp % 1)) * .05 + this.rush.run(noise) * .5 + this.n1 * .12) * q.fan * Math.min(1.4, r / 4000) ** 1.6 * .5 }
      if (q.turbo) { this.bo += ((p.boost || 0) - this.bo) * 9 * dt; this.tp += (1900 + this.bo * 5200 + r * .25) * dt; out += (Math.sin(TAU * (this.tp % 1)) * .02 + this.rush.run(noise) * .1) * q.turbo * this.bo * this.bo }
      out *= (on * .85 + .15) * (.5 + r / 3400) * q.gain
    }
    // starter motor: ring gear whine that sags on every compression
    this.starter += (p.crank - this.starter) * (p.crank ? 40 : 14) * dt; if (this.starter > .003) { const sag = 1 - .24 * Math.max(0, Math.sin(TAU * this.ph * N)); this.sp += (90 + Math.max(120, Math.min(r, 420)) / 60 * 112) * sag * dt; const w = this.sp % 1, s = (w * 2 - 1) * .5 + Math.sin(TAU * this.sp * 2) * .3 + Math.sin(TAU * this.sp * .5) * .25; out += (this.gear.run(s * .9 + noise * .35) * .9 + s * .1) * this.starter * sag * .8 * q.starter }
    // straight-cut gears: strong in reverse, a hint in first
    this.wh += (p.whine - this.wh) * 12 * dt; if (this.wh > .001) { this.mp += p.mesh * dt; out += (Math.sin(TAU * this.mp) + .4 * Math.sin(TAU * this.mp * 2 + .4) + .18 * Math.sin(TAU * this.mp * 3)) * this.wh * .16 }
    this.dc += (out - this.dc) * 60 * dt; return Math.tanh((out - this.dc) * 1.15) * .8
  }
}
