import test from 'node:test'
import assert from 'node:assert/strict'
import { Car, SPEC } from '../src/physics.ts'
import { GARAGE, CAR_IDS, CARDS, use, type CarId } from '../src/garage.ts'
const flat = { height: () => 0, grip: () => 1 }, hill = { height: (_x: number, z: number) => -z * .12, grip: () => 1 }
const run = (c: Car, t: number, f?: (t: number) => void) => { for (let i = 0; i < t * 120; i++) { f?.(i / 120); c.update(1 / 120) } }
const start = (g: typeof flat = flat) => { const c = new Car(g); c.place(0, 0, 0); c.ignition = c.cranking = true; c.c.clutch = 1; run(c, 1.6); assert.ok(c.engineOn, 'starts'); return c }
/** 0-100 or 0-80 in seconds, top speed in km/h, metres from 100 (or 80) to zero */
const WANT: Record<CarId, { to: number; t: [number, number]; top: [number, number]; stop: [number, number] }> = {
  panda: { to: 100, t: [11, 19], top: [145, 175], stop: [34, 56] }, cinquino: { to: 80, t: [24, 48], top: [88, 108], stop: [28, 50] }, compatta: { to: 100, t: [9, 13], top: [175, 205], stop: [32, 48] },
  suv: { to: 100, t: [8.5, 12.5], top: [180, 215], stop: [33, 50] }, spider: { to: 100, t: [6.2, 9], top: [200, 235], stop: [30, 44] }, coupe: { to: 100, t: [4, 6.2], top: [245, 300], stop: [29, 44] } }
for (const id of CAR_IDS) test(`${id}: pulls away, climbs, stalls, reaches its speed and stops`, () => {
  use(id); const W = WANT[id]
  { const c = start(); run(c, 4); assert.ok(Math.abs(c.rpm - SPEC.idle) < 260, `idle ${c.rpm}`); assert.ok(Math.abs(c.pitch) < .03 && Math.hypot(c.x, c.z) < .05, `sits ${c.pitch}`) }
  { const c = start(); c.gear = 1; c.c.handbrake = 0; c.c.clutch = 0; run(c, 1.5); assert.ok(!c.engineOn, 'dropping the clutch stalls it') }
  { const c = start(); c.gear = 1; c.c.handbrake = 0; run(c, 2.5, t => { c.c.throttle = .3; c.c.clutch = Math.max(0, .7 - .28 * t) }); assert.ok(c.engineOn && c.kmh > 4, `moves off ${c.kmh}`) }
  { const G = id === 'cinquino' ? .7 : .48, c = start(hill); c.gear = 1; run(c, 2, t => { c.c.throttle = G; c.c.clutch = .7 - .1 * t }); c.c.handbrake = 0; run(c, 3, t => { c.c.clutch = Math.max(0, .5 - .17 * t); c.c.throttle = G }); assert.ok(c.engineOn && c.z < -1, `hill ${c.z} on ${c.engineOn}`) }
  const c = start(); c.gear = 1; c.c.handbrake = 0; let t = 0, sh = 0, hit = 0, last = 0, at = 0; while (t < 150) { c.c.throttle = sh > 0 ? 0 : t < 1 ? .7 : 1; c.c.clutch = sh > 0 ? 1 : Math.max(0, .62 - t * .55); if (sh > 0) sh -= 1 / 120; else if (c.rpm > SPEC.redline * (c.gear >= 4 ? .9 : .94) && c.gear < SPEC.top) { c.gear++; sh = .3 } c.update(1 / 120); t += 1 / 120; if (!hit && c.kmh > W.to) hit = t; if (t - at > 6) { if (hit && c.kmh - last < .4) break; last = c.kmh; at = t } }
  const top = c.kmh, vm = W.to / 3.6; let b = 0, z0 = NaN; c.c.throttle = 0; c.c.clutch = 1; while (c.kmh > W.to && b < 90) { c.c.brake = .15; c.update(1 / 120); b += 1 / 120 } z0 = c.z; void vm; c.c.brake = 1; b = 0; while (c.speed > .05 && b < 12) { c.update(1 / 120); b += 1 / 120 }
  const d = Math.abs(c.z - z0); console.log(id, `0-${W.to}: ${hit.toFixed(1)} s, top ${top.toFixed(0)} km/h in ${c.gear}, stop ${d.toFixed(1)} m`, 'hp', Math.max(...GARAGE[id].curve.map(([r, q]) => r * q / 7022)).toFixed(0), CARDS[id].hp)
  assert.ok(hit > W.t[0] && hit < W.t[1], `0-${W.to} ${hit}`); assert.ok(top > W.top[0] && top < W.top[1], `top ${top}`); assert.ok(d > W.stop[0] && d < W.stop[1], `stop ${d}`)
  { const q = start(); q.vz = -20; q.w.fill(20 / SPEC.R); q.c.handbrake = 0; q.c.steer = .8; let m = 0; run(q, 4, () => m = Math.max(m, Math.abs(q.roll))); assert.ok(Number.isFinite(q.x) && m < .24, `roll ${m}`) }
  use('panda')
})
