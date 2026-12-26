import test from 'node:test'
import assert from 'node:assert/strict'
import { Flow, DRAW, EYE, RATE, STEPS, type Second } from '../src/flow.ts'
const fine: Second = { drawn: 60, shown: 59, late: 0, decode: 5, lost: 0, screen: 60 }, run = (f: Flow, s: Second, n: number) => { let c = 0; for (let i = 0; i < n; i++) if (f.second(s)) c++; return c }
test('a smooth picture stays as sharp as it was', () => { const f = new Flow(); f.pc = 0; assert.equal(run(f, fine, 120), 0); f.pc = 2; assert.equal(f.pc, 2); assert.ok(f.eye >= 1280 && f.draw > f.eye); assert.equal(f.brake, '') })
test('slow Wi-Fi: less data and a little waiting, the city keeps its detail', () => { const f = new Flow(); run(f, { ...fine, shown: 35, late: 9, lost: .05 }, 60); assert.equal(f.brake, 'net'); assert.equal(f.rate, RATE.at(-1)); assert.ok(f.hold > 50); assert.equal(f.light, new Flow().light) })
test('slow computer: small far things and a few dots first, the look of the light much later', () => { const f = new Flow(), s = { ...fine, drawn: 30, shown: 30 }; run(f, s, 11); assert.deepEqual([f.pc, f.light], [3, 1]); run(f, s, 90); assert.deepEqual([f.pc, f.light, f.eye, f.net], [STEPS.length - 1, 3, EYE.at(-1), 0]); assert.ok(f.draw >= DRAW.at(-1)!) })
test('enough pictures a second: the sharpness stays; whoever wants it smoother gets it smoother', () => { const s = { ...fine, drawn: 44, shown: 43 }, f = new Flow(); run(f, s, 90); assert.equal(f.pc, 2); const g = new Flow(); g.want = 52; run(g, s, 11); assert.equal(g.pc, 3) })
test('a fast computer climbs to the sharpest picture', () => { const f = new Flow(); run(f, fine, 200); assert.equal(f.pc, 0) })
test('slow phone: fewer dots', () => { const f = new Flow(); run(f, { ...fine, shown: 40, decode: 20 }, 11); assert.equal(f.brake, 'phone'); assert.equal(f.dec, 1) })
test('battery saver: say so, change nothing', () => { const f = new Flow(); assert.equal(run(f, { ...fine, shown: 30, screen: 30 }, 60), 0); assert.equal(f.brake, 'battery') })
test('after a calm while it tries one step up, and stops trying if that was too much', () => { const f = new Flow(), bad = { ...fine, shown: 40, late: 8 }; run(f, bad, 11); assert.equal(f.net, 1); run(f, fine, 50); assert.equal(f.net, 0); run(f, bad, 6); assert.equal(f.net, 1); run(f, fine, 200); assert.equal(f.net, 1) })
