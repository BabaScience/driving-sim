// Car physics: engine, clutch, gearbox, differential, brakes, tyres and suspension.
// Axes: x east, z south, y up. Heading 0 looks along -z. Local: f = forward, r = right.
export interface Ground { height(x: number, z: number): number; grip(x: number, z: number): number }
export interface Seg { ax: number; az: number; bx: number; bz: number }
export type Contacts = (x: number, z: number, r: number) => Seg[]

import { SPEC } from './garage.ts'
export { SPEC }
const RPM = 30 / Math.PI, G = 9.81
const clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v
export function maxTorque(rpm: number) {
  const CURVE = SPEC.curve; for (let i = 1; i < CURVE.length; i++) if (rpm < CURVE[i][0]) { const [a, ta] = CURVE[i - 1], [b, tb] = CURVE[i]; return ta + (tb - ta) * (rpm - a) / (b - a) }
  return 0
}
/** How much torque the clutch can carry. pedal: 0 = foot off, 1 = on the floor. Bites between 0.68 and 0.32. */
export const BITE = [0.32, 0.68]
export function clutchCapacity(pedal: number) { const e = clamp((BITE[1] - pedal) / (BITE[1] - BITE[0]), 0, 1); return SPEC.clutch * e * e * (1.6 - 0.6 * e) }

export interface Controls { throttle: number; brake: number; clutch: number; handbrake: number; steer: number }
export class Car {
  x = 0; z = 0; y = 0; yaw = 0; pitch = 0; roll = 0
  vx = 0; vz = 0; vy = 0; wy = 0; wp = 0; wr = 0
  gear = 0; engineOn = false; ignition = false; cranking = false; we = 0
  w = [0, 0, 0, 0]; dx = [0, 0, 0, 0]; dy = [0, 0, 0, 0]; load = [2500, 2500, 2500, 2500]; comp = [0, 0, 0, 0]; slip = [0, 0, 0, 0]
  c: Controls = { throttle: 0, brake: 0, clutch: 0, handbrake: 1, steer: 0 }
  /** where the body last touched something */ touch: [number, number] = [0, 0]; accF = 0; accR = 0; stalled = false; impact = 0; kerb = 0; clutchSlip = 0; clutchTorque = 0; abs = false; fuel = 0.72; temp = 0.12; /** how far the turbo has spun up */ boost = 0; odo = 48213.4; bias = 0
  guard = false // the lent left foot: opens the clutch in time so the engine cannot stall
  private absT = 0
  ground: Ground; contacts: Contacts
  constructor(ground: Ground, contacts: Contacts = () => []) { this.ground = ground; this.contacts = contacts }
  get rpm() { return this.we * RPM }
  get speed() { return this.vx * Math.sin(this.yaw) - this.vz * Math.cos(this.yaw) } // m/s, forward positive
  get kmh() { return this.speed * 3.6 }
  place(x: number, z: number, yaw: number) {
    Object.assign(this, { x, z, yaw, vx: 0, vz: 0, vy: 0, wy: 0, wp: 0, wr: 0, pitch: 0, roll: 0, accF: 0, accR: 0 })
    this.w.fill(0); this.dx.fill(0); this.dy.fill(0)
    const h = this.corners().map(([px, pz]) => this.ground.height(px, pz))
    this.y = (h[0] + h[1] + h[2] + h[3]) / 4 - SPEC.sag
    this.pitch = Math.atan(((h[0] + h[1]) - (h[2] + h[3])) / 2 / (SPEC.a + SPEC.b)); this.roll = Math.atan(((h[0] + h[2]) - (h[1] + h[3])) / 2 / SPEC.track)
  }
  corners() {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), t = SPEC.track / 2
    return [[SPEC.a, -t], [SPEC.a, t], [-SPEC.b, -t], [-SPEC.b, t]].map(([f, r]) => [this.x + s * f + c * r, this.z - c * f + s * r])
  }
  /** Ratio engine/wheel for the current gear */
  get ratio() { return SPEC.gears[this.gear] * SPEC.final }
  /** True if the gear could be engaged without grinding */
  canShift(g: number) { return g === 0 || !this.engineOn && Math.abs(this.speed) < 0.5 || this.c.clutch > 0.62 }

  update(dt: number) { const n = Math.max(1, Math.round(dt / 0.001)); this.impact = 0; this.kerb = 0; const h = dt / n; for (let i = 0; i < n; i++) this.step(h); this.collide(); this.odo += Math.abs(this.speed) * dt / 1000; if (this.engineOn) { this.temp += (0.5 - this.temp) * dt / 150; this.fuel = Math.max(0, this.fuel - dt * (0.4 + this.c.throttle * 4) / 3.6e5) } }

  private step(dt: number) {
    const S = SPEC, s = Math.sin(this.yaw), c = Math.cos(this.yaw), C = this.c
    let vf = this.vx * s - this.vz * c, vr = this.vx * c + this.vz * s
    // --- engine and clutch
    const rpm = this.we * RPM, k = this.ratio, q = S.drive, wF = (this.w[0] + this.w[1]) / 2, wR = (this.w[2] + this.w[3]) / 2, wAxle = wF * q + wR * (1 - q), heavy = S.mass / 1015, wIn = wAxle * k
    if (this.guard && this.engineOn && rpm < S.idle * .78) C.clutch = 1
    let te = 0
    if (this.engineOn) {
      const idle = clamp((S.idle + (1 - this.temp * 2) * 120 + 30 - rpm) / 190, 0, S.idleHelp)
      let thr = rpm > S.redline ? 0 : Math.min(1, C.throttle + idle * (1 - C.throttle))
      // traction control closes the throttle when the driven wheels run away from the road
      if (S.tcs && this.gear) { const over = wAxle * S.R - (vf + Math.sign(k) * .5) - Math.abs(vf) * .06; if (over * Math.sign(k) > 0) thr *= clamp(1 - over * Math.sign(k) * .55, .06, 1) }
      if (S.turbo) { const to = thr * clamp((rpm - 900) / 700, 0, 1); this.boost += (to - this.boost) * dt / (to > this.boost ? S.turbo.lag : .22); te = maxTorque(rpm) * thr * (rpm < 1100 ? 1 : 1 - (1 - S.turbo.base) * clamp(thr - this.boost, 0, 1)) } else te = maxTorque(rpm) * thr
      te -= ((7 + rpm * 0.0042) * (1 - thr * 0.6) + (thr < 0.02 && rpm > 1100 ? 9 : 0)) * S.fric
      if (rpm < S.idle * .525) { this.engineOn = false; this.stalled = true }
    } else {
      te = -Math.sign(this.we) * Math.min(Math.abs(this.we) * S.engineI / dt, (22 + Math.abs(rpm) * 0.004) * S.fric)
      if (this.cranking && this.ignition) { te = (270 - rpm) * 0.9 * Math.max(1, S.fric); if (rpm > 235) { this.engineOn = true; this.stalled = false; this.cranking = false; this.we = (S.idle + 130) / RPM } }
      else if (this.ignition && rpm > 650 && Math.abs(this.speed) > 2) { this.engineOn = true; this.stalled = false } // bump start
    }
    let tc = 0; const cap = this.gear ? clutchCapacity(C.clutch) : 0
    const rel = this.we - wIn
    if (cap > 0) { const ivw = (q > 0 && q < 1 ? 4 : 2) * S.wheelI / (k * k); tc = clamp(rel / (1 / S.engineI + 1 / ivw) / dt * 0.5, -cap, cap) }
    this.clutchSlip = cap > 0 ? Math.abs(rel) * RPM : 0; this.clutchTorque = tc
    this.we = Math.max(0, this.we + (te - tc) * dt / S.engineI)
    const drive = tc * k * 0.5 * 0.93, dF = drive * q, dR = drive * (1 - q)
    // --- tyres
    let Ff = 0, Fr = 0, Mz = 0, Fy = 0, Mp = 0, Mr = 0
    const steer = C.steer * S.lock, t = S.track / 2, L = S.a + S.b
    for (let i = 0; i < 4; i++) {
      const front = i < 2, right = i % 2 === 1, lf = front ? S.a : -S.b, lr = right ? t : -t
      const px = this.x + s * lf + c * lr, pz = this.z - c * lf + s * lr
      const h = this.ground.height(px, pz)
      // suspension: positive comp pushes the body up
      const by = this.y + lf * this.pitch - lr * this.roll, bv = this.vy + lf * this.wp - lr * this.wr
      const comp = h - by, rate = clamp((comp - this.comp[i]) / dt, -3, 3); this.comp[i] = comp
      let N = (front ? S.kf : S.kr) * comp + S.c * (Math.abs(comp) < 0.5 ? (rate * 0.5 - bv * 0.5) : 0)
      if (comp > S.sag + .075) N += 140000 * heavy * (comp - S.sag - .075)
      N = clamp(N, 0, 16000 * heavy); this.load[i] = N; Fy += N; Mp += N * lf; Mr -= N * lr
      // slope and kerb push
      const e = 0.09, gx = clamp((this.ground.height(px + e, pz) - this.ground.height(px - e, pz)) / (2 * e), -0.7, 0.7), gz = clamp((this.ground.height(px, pz + e) - this.ground.height(px, pz - e)) / (2 * e), -0.7, 0.7)
      const gf = gx * s - gz * c, gr = gx * c + gz * s
      Ff -= N * gf; Fr -= N * gr; Mz += -N * gf * -lr + -N * gr * lf
      if (Math.abs(gx) + Math.abs(gz) > 0.35) this.kerb = Math.max(this.kerb, Math.min(1, Math.hypot(vf, vr) / 5))
      // Ackermann steering
      let a = 0; if (front && Math.abs(steer) > 1e-4) { const rad = L / Math.tan(steer); a = Math.atan(L / (rad - lr)) }
      const ca = Math.cos(a), sa = Math.sin(a)
      const wvf = vf - this.wy * lr, wvr = vr + this.wy * lf
      const vl = wvf * ca + wvr * sa, vs = -wvf * sa + wvr * ca
      // brushes: spring at standstill, slip curve when rolling
      const sx = this.w[i] * S.R - vl, sy = -vs, roll = Math.max(Math.abs(vl), Math.abs(this.w[i] * S.R)), mu = this.ground.grip(px, pz) * S.grip
      const kX = 200000 * heavy, kY = 105000 * heavy, kS = 2600 * heavy, lx = 0.25, ly = 0.42
      this.dx[i] += (sx - roll / lx * this.dx[i]) * dt; this.dy[i] += (sy - roll / ly * this.dy[i]) * dt
      const low = 1 / (1 + roll * 0.6)
      let fx = kX * this.dx[i] + kS * low * sx, fy = kY * this.dy[i] + kS * low * sy
      const m = Math.hypot(fx, fy), lim = mu * N * (1.04 - N * 0.000012 / heavy)
      this.slip[i] = m > lim ? Math.min(1, (m / (lim + 1) - 1) * 0.6 + Math.hypot(sx, sy) * 0.12) : 0
      if (m > lim) { const q = lim / m; fx *= q; fy *= q; const lm = Math.hypot(kX * this.dx[i], kY * this.dy[i]); if (lm > lim) { this.dx[i] *= lim / lm; this.dy[i] *= lim / lm } }
      // wheel spin and brakes
      let tb = C.brake * (front ? S.brakeF : S.brakeR) + (front ? 0 : C.handbrake * S.hand) + N * 0.012 * S.R
      const lock = roll > 3 && Math.abs(vl) > 3 && Math.abs(this.w[i] * S.R) < Math.abs(vl) * 0.8
      if (S.abs && C.brake > 0.1 && lock) { this.absT = 0.12; tb = tb * 0.12 }
      const free = this.w[i] + ((front ? dF : dR) - fx * S.R) * dt / S.wheelI, db = tb * dt / S.wheelI
      this.w[i] = Math.abs(free) <= db ? 0 : free - Math.sign(free) * db
      const bf = fx * ca - fy * sa, br = fx * sa + fy * ca
      Ff += bf; Fr += br; Mz += -bf * lr + br * lf
    }
    this.absT -= dt; this.abs = this.absT > 0
    // --- body
    const v = Math.hypot(vf, vr); Ff -= S.drag * v * vf; Fr -= 0.9 * v * vr
    const af = Ff / S.mass, ar = Fr / S.mass
    this.accF += (af - this.accF) * dt * 12; this.accR += (ar - this.accR) * dt * 12
    this.vx += (af * s + ar * c) * dt; this.vz += (-af * c + ar * s) * dt
    this.wy += Mz / S.izz * dt; this.yaw += this.wy * dt
    this.x += this.vx * dt; this.z += this.vz * dt
    this.vy += (Fy / S.mass - G) * dt; this.y += this.vy * dt
    this.wp += (Mp + Ff * S.cg) / S.ipitch * dt; this.wr += (Mr - Fr * S.cg * 0.8 + (this.comp[0] - this.comp[1]) * S.arb * t) / S.iroll * dt
    this.wp *= 1 - 0.6 * dt; this.wr *= 1 - 0.6 * dt
    this.pitch += this.wp * dt; this.roll += this.wr * dt
  }

  /** Push the car out of walls, parked cars and poles */
  private collide() {
    const S = SPEC
    for (const g of this.contacts(this.x, this.z, 2.6)) {
      const s = Math.sin(this.yaw), c = Math.cos(this.yaw)
      const loc = (x: number, z: number): [number, number] => { const dx = x - this.x, dz = z - this.z; return [dx * s - dz * c, dx * c + dz * s] }
      let [f0, r0] = loc(g.ax, g.az), [f1, r1] = loc(g.bx, g.bz)
      let t0 = 0, t1 = 1; const df = f1 - f0, dr = r1 - r0; let out = false
      for (const [p, q] of [[-df, f0 + S.rear], [df, S.front - f0], [-dr, r0 + S.halfW], [dr, S.halfW - r0]]) {
        if (p === 0) { if (q < 0) out = true } else { const u = q / p; if (p < 0) t0 = Math.max(t0, u); else t1 = Math.min(t1, u) }
      }
      if (out || t0 >= t1) continue
      const A = [f0 + df * t0, r0 + dr * t0], B = [f0 + df * t1, r0 + dr * t1], cf = (A[0] + B[0]) / 2, cr = (A[1] + B[1]) / 2
      const opts = [[S.front - Math.min(A[0], B[0]), -1, 0], [Math.max(A[0], B[0]) + S.rear, 1, 0], [S.halfW - Math.min(A[1], B[1]), 0, -1], [Math.max(A[1], B[1]) + S.halfW, 0, 1]].sort((a, b) => a[0] - b[0])
      const [pen, nf, nr] = opts[0]; if (pen <= 0) continue
      const nx = nf * s + nr * c, nz = -nf * c + nr * s
      this.x += nx * Math.min(pen, 0.2); this.z += nz * Math.min(pen, 0.2)
      const vf = this.speed - this.wy * cr, vr = this.vx * c + this.vz * s + this.wy * cf
      const vn = vf * nf + vr * nr; if (vn >= 0) continue
      const arm = cf * nr - cr * nf, j = -(1.12) * vn / (1 / S.mass + arm * arm / S.izz)
      this.vx += nx * j / S.mass; this.vz += nz * j / S.mass; this.wy += arm * j / S.izz
      if (-vn > this.impact) this.touch = [this.x + s * cf + c * cr, this.z - c * cf + s * cr]; this.impact = Math.max(this.impact, -vn)
    }
  }
}
