import test from 'node:test'
import assert from 'node:assert/strict'
import { Car, SPEC } from '../src/physics.ts'
const flat = { height: () => 0, grip: () => 1 }
const mk = (g: any = flat) => { const c = new Car(g); c.place(0, 0, 0); return c }
const run = (c: Car, t: number, f?: (t: number) => void) => { for (let i = 0; i < t * 120; i++) { f?.(i / 120); c.update(1 / 120) } }
const start = (c: Car) => { c.ignition = true; c.cranking = true; c.c.clutch = 1; run(c, 1.5); assert.ok(c.engineOn, 'engine should start') }
/** smooth pull away in first */
const pull = (c: Car, gas = 0.3, secs = 2.5) => { c.gear = 1; c.c.handbrake = 0; run(c, secs, t => { c.c.throttle = gas; c.c.clutch = Math.max(0, 0.7 - 0.7 * t / secs) }) }

test('starts and idles', () => { const c = mk(); start(c); run(c, 3); assert.ok(c.rpm > 700 && c.rpm < 1150, `idle ${c.rpm}`) })
test('sits still when parked', () => { const c = mk(); run(c, 5); assert.ok(Math.hypot(c.x, c.z) < 0.02 && Math.abs(c.pitch) < 0.03, `${c.x} ${c.z} ${c.pitch} y${c.y}`) })
test('dropping the clutch at idle stalls', () => { const c = mk(); start(c); c.gear = 1; c.c.handbrake = 0; c.c.clutch = 0; run(c, 1.5); assert.ok(!c.engineOn && c.stalled, `rpm ${c.rpm} v ${c.kmh}`) })
test('smooth clutch release moves off', () => { const c = mk(); start(c); pull(c); assert.ok(c.engineOn && c.kmh > 5, `v ${c.kmh} rpm ${c.rpm}`) })
test('slow release with no gas creeps, like a real petrol car', () => { const c = mk(); start(c); pull(c, 0, 6); run(c, 2); assert.ok(c.engineOn && c.kmh > 3 && c.kmh < 10, `v ${c.kmh} rpm ${c.rpm} on ${c.engineOn}`) })
test('handbrake on: pulling away stalls or holds', () => { const c = mk(); start(c); c.gear = 1; c.c.handbrake = 1; run(c, 2, t => { c.c.clutch = Math.max(0, .7 - .4 * t) }); assert.ok(Math.abs(c.z) < 0.6, `moved ${c.z}`) })
test('0-100 is in Panda territory', () => {
  const c = mk(); start(c); pull(c, 0.8, 1.2); let t = 1.2, sh = 0
  while (c.kmh < 100 && t < 40) { c.c.throttle = sh > 0 ? 0 : 1; c.c.clutch = sh > 0 ? 1 : 0; if (sh > 0) sh -= 1 / 120; else if (c.rpm > 5900 && c.gear < 5) { c.gear++; sh = 0.35 } c.update(1 / 120); t += 1 / 120 }
  assert.ok(t > 11 && t < 19, `0-100 in ${t}`); console.log('0-100', t.toFixed(1))
  const x0 = c.z; let b = 0; c.c.throttle = 0; c.c.clutch = 1; c.c.brake = 1; while (c.speed > 0.05 && b < 10) { c.update(1 / 120); b += 1 / 120 }
  const d = Math.abs(c.z - x0); console.log('100-0', d.toFixed(1)); assert.ok(d > 34 && d < 56, `brake ${d}`)
})
test('turning circle about 9-11 m and right is right', () => { const c = mk(); start(c); pull(c, 0.1, 5); c.c.steer = 1; c.c.throttle = 0; let a = 1e9, b = -1e9; run(c, 25, () => { a = Math.min(a, c.x); b = Math.max(b, c.x) }); console.log('circle', (b - a).toFixed(1), c.kmh.toFixed(1)); assert.ok(b > 5 && b - a > 6 && b - a < 11, `${a} ${b}`) })
const hill = { height: (_x: number, z: number) => -z * 0.12, grip: () => 1 }
test('rolls back on a hill, handbrake holds', () => { const c = mk(hill); run(c, 4); assert.ok(Math.abs(c.z) < 0.1, `hold ${c.z}`); c.c.handbrake = 0; run(c, 2); assert.ok(c.z > 1, `roll ${c.z}`) })
test('hill start works with gas and bite', () => { const c = mk(hill); start(c); c.gear = 1; run(c, 2, t => { c.c.throttle = 0.45; c.c.clutch = 0.7 - 0.1 * t }); c.c.handbrake = 0; run(c, 2.5, t => { c.c.clutch = Math.max(0, 0.5 - 0.2 * t); c.c.throttle = .5 }); assert.ok(c.engineOn && c.z < -1, `z ${c.z} on ${c.engineOn}`) })
test('wall stops the car', () => { const c = new Car(flat, () => [{ ax: -5, az: -8, bx: 5, bz: -8 }]); c.place(0, 0, 0); c.vz = -8; c.c.handbrake = 0; run(c, 3); assert.ok(c.z > -8 + SPEC.front - 0.3, `z ${c.z}`) })
test('hard cornering stays finite and upright', () => { const c = mk(); c.vz = -22; c.w.fill(22 / SPEC.R); c.c.handbrake = 0; c.c.steer = 0.8; let m = 0; run(c, 4, () => m = Math.max(m, Math.abs(c.roll))); assert.ok(Number.isFinite(c.x) && m < 0.2, `roll ${m}`) })

test('Easy and Medium: dropping onto the brake, or a wall, cannot stall the engine', () => { const c = mk(); start(c); pull(c); c.guard = true; c.c.throttle = 0; c.c.clutch = 0; c.c.brake = 1; run(c, 2, () => {}); assert.ok(c.engineOn && Math.abs(c.kmh) < .5, `rpm ${c.rpm}`); const w = new Car(flat, () => [{ ax: -5, az: -8, bx: 5, bz: -8 }]); w.place(0, 0, 0); start(w); w.guard = true; w.gear = 1; w.c.handbrake = 0; w.c.throttle = .5; w.c.clutch = .4; run(w, 6, t => { w.c.clutch = Math.max(0, .5 - t * .2) }); assert.ok(w.engineOn, 'stalled at the wall') })
