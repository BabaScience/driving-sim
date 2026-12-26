import test from 'node:test'
import assert from 'node:assert/strict'
import { Flow, EYE, RATE, STEPS, type Second } from '../src/flow.ts'
import { reach } from '../src/link.ts'
const fine: Second = { drawn: 60, shown: 59, late: 0, decode: 5, lost: 0, screen: 60 }, smooth = () => { const f = new Flow(); f.best = false; return f }, run = (f: Flow, s: Second, n: number) => { let c = 0; for (let i = 0; i < n; i++) if (f.second(s)) c++; return c }
test('a good phone that takes 18 ms to decode keeps the sharp picture', () => { const f = new Flow(); run(f, { ...fine, decode: 18 }, 300); assert.equal(f.eye, EYE[1]); assert.equal(f.brake, '') })
test('best picture: a poor Wi-Fi takes data, never the size', () => { const f = new Flow(); run(f, { ...fine, shown: 30, late: 12, lost: .05 }, 300); assert.equal(f.brake, 'net'); assert.equal(f.eye, EYE[1]); assert.ok(f.rate >= 11 && f.hold >= 40) })
test('smooth: a poor Wi-Fi takes size too', () => { const f = smooth(); run(f, { ...fine, shown: 35, late: 9, lost: .05 }, 60); assert.equal(f.rate, RATE.at(-1)); assert.ok(f.eye < 900); assert.equal(f.light, new Flow().light) })
test('best picture on a slow computer: stays large and keeps light and reflections', () => { const f = new Flow(); run(f, { ...fine, drawn: 26, shown: 26 }, 200); assert.equal(f.light, 1); assert.ok(f.draw >= 1400 && f.eye >= 1280) })
test('a very slow computer goes down to something that moves', () => { const f = new Flow(); run(f, { ...fine, drawn: 15, shown: 15 }, 200); assert.equal(f.pc, STEPS.length - 1) })
test('smooth on a slow computer: gives up size', () => { const f = smooth(); run(f, { ...fine, drawn: 40, shown: 40 }, 200); assert.equal(f.pc, STEPS.length - 1) })
test('a phone that shows nothing of the large picture gets a smaller one', () => { const f = new Flow(); run(f, { ...fine, shown: 2, decode: 60 }, 60); assert.equal(f.brake, 'phone'); assert.ok(f.eye <= 900) })
test('battery saver: say so, change nothing', () => { const f = new Flow(); assert.equal(run(f, { ...fine, shown: 30, screen: 30 }, 60), 0); assert.equal(f.brake, 'battery') })
test('short trouble every half minute does not add up', () => { const f = new Flow(); for (let k = 0; k < 20; k++) { run(f, { ...fine, shown: 30, late: 12 }, 3); run(f, fine, 27) } assert.ok(f.net <= 2); run(f, fine, 300); assert.equal(f.net, 0) })
test('a fast computer climbs to the sharpest picture', () => { const f = new Flow(); run(f, fine, 200); assert.equal(f.pc, 0) })
test('a phone with many dots gets the largest picture, and loses it when it cannot keep up', () => { const f = new Flow(); f.large = true; run(f, fine, 200); assert.equal(f.eye, EYE[0]); run(f, { ...fine, shown: 20, decode: 40 }, 20); assert.equal(f.eye, EYE[1]) })
test('the view turns further than the head, without a jump', () => { const d = Math.PI / 180; assert.ok(Math.abs(reach(40 * d, 1.35) / d - 54) < .01); for (const w of [1, 1.35, 1.6]) { assert.ok(Math.abs(reach(Math.PI, w) - Math.PI) < 1e-9); let last = reach(-Math.PI, w); for (let a = -179; a <= 180; a++) { const v = reach(a * d, w); assert.ok(v > last && v - last < 1.7 * d); last = v } } })
test('a computer that is not smooth at the largest size goes back once and stays there', () => { const f = new Flow(); f.large = true; let moves = 0; for (let i = 0; i < 900; i++) if (f.second({ ...fine, drawn: f.px < 2 ? 36 : 58, shown: f.px < 2 ? 36 : 57 })) moves++; assert.equal(f.px, 2); assert.equal(f.eye, EYE[1]); assert.ok(moves <= 2, String(moves)) })
