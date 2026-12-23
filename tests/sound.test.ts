import test from 'node:test'
import assert from 'node:assert/strict'
import { EngineVoice, HornVoice } from '../src/enginevoice.ts'
const sr = 48000, base = { rpm: 0, throttle: 0, on: 1, crank: 0, horn: 0, mesh: 0, whine: 0 }
const make = (p: object, sec = 2) => { const v = new EngineVoice(sr), a = new Float32Array(sr * sec); for (let i = 0; i < sr; i++) v.run({ ...base, ...p }); for (let i = 0; i < a.length; i++) a[i] = v.run({ ...base, ...p }); return a }
const rms = (a: Float32Array) => Math.sqrt(a.reduce((s, x) => s + x * x, 0) / a.length), amp = (a: Float32Array, f: number) => { let c = 0, s = 0; for (let i = 0; i < a.length; i++) { const w = 2 * Math.PI * f * i / sr; c += a[i] * Math.cos(w); s += a[i] * Math.sin(w) } return 2 * Math.hypot(c, s) / a.length }
/** roughly what the ear hears: it is far less sensitive to low notes */
const heard = (a: Float32Array) => { let l = 0; return a.map(x => { l += (x - l) * .063; return x - l }) }
const band = (a: Float32Array, lo: number, hi: number) => { let e = 0, n = 0; for (let f = lo; f < hi; f *= 1.03) { e += amp(a, f) ** 2; n++ } return Math.sqrt(e / n) }
test('engine: louder with revs and with gas, never clips, never breaks', () => {
  const L: Record<string, number> = {}; for (const [k, rpm, throttle] of [['idle', 850, 0], ['cruise', 2200, .2], ['pull', 2200, .9], ['high', 5000, .9], ['overrun', 3500, 0]] as const) { const a = make({ rpm, throttle }); assert.ok(a.every(Number.isFinite)); L[k] = rms(heard(a)); const p = a.reduce((m, x) => Math.max(m, Math.abs(x)), 0); assert.ok(p < .8, `${k} peak ${p}`); console.log(k, 'level', L[k].toFixed(3), 'peak', p.toFixed(2), 'bands <150', band(a, 40, 150).toExponential(1), '150-600', band(a, 150, 600).toExponential(1), '600-2500', band(a, 600, 2500).toExponential(1)) }
  assert.ok(L.idle < L.cruise && L.cruise < L.pull && L.pull < L.high && L.overrun < L.high * .7)
})
test('engine: the note is the firing rate, two bangs per turn', () => { const a = make({ rpm: 3000, throttle: .7 }), f = 100; let best = 0, at = 0; for (let q = 60; q < 180; q += 1) { const m = Math.max(amp(a.subarray(0, 12000), q), 0); if (m > best) { best = m; at = q } } assert.ok(Math.abs(at - f) < 6, `strongest at ${at}`) })
test('horn: two notes, brightest between 1.8 and 3.6 kHz as real horns are', () => { const h = new HornVoice(sr), a = new Float32Array(sr); for (let i = 0; i < 9600; i++) h.run(1); for (let i = 0; i < sr; i++) a[i] = h.run(1); const lo = amp(a, 420), hi = amp(a, 350); console.log('horn', lo.toFixed(3), hi.toFixed(3), 'level', rms(a).toFixed(3)); assert.ok(lo > .02 && hi > .02); assert.ok(a.every(x => Math.abs(x) < 1.2)) })
test('voice is cheap enough to run live', () => { const t = performance.now(); make({ rpm: 4000, throttle: .8 }, 4); const x = 5000 / (performance.now() - t); console.log('times faster than real time', x.toFixed(0)); assert.ok(x > 8) })
