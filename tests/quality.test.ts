import { test } from 'node:test'; import assert from 'node:assert/strict'
import { guess, software, lower, Tuner, SCALES } from '../src/quality.ts'
test('the graphics card decides the first level', () => {
  const A = (s: string) => `ANGLE (${s} Direct3D11 vs_5_0 ps_5_0, D3D11)`
  for (const g of ['Intel, Intel(R) UHD Graphics 620 (0x5917)', 'Intel, Intel(R) HD Graphics 520', 'AMD, AMD Radeon(TM) Graphics']) assert.equal(guess(A(g)), 'low', g)
  for (const g of ['Google, Vulkan 1.3.0 (SwiftShader Device (Subzero))', 'Microsoft, Microsoft Basic Render Driver (0x0000008C)']) assert.equal(guess(A(g)), 'min', g)
  for (const g of ['Intel, Intel(R) Iris(R) Xe Graphics', 'Intel, Intel(R) Arc(TM) Graphics (0x00007D55)', 'NVIDIA, NVIDIA GeForce MX450', 'NVIDIA, NVIDIA GeForce GTX 960M']) assert.equal(guess(A(g)), 'mid', g)
  for (const g of ['NVIDIA, NVIDIA GeForce RTX 3060', 'AMD, AMD Radeon RX 6700 XT', 'Apple, ANGLE Metal Renderer: Apple M4 Pro, Unspecified Version']) assert.equal(guess(A(g)), 'high', g)
  assert.equal(guess('NVIDIA GeForce RTX 3060', 4), 'low'); assert.ok(software('Microsoft Basic Render Driver')); assert.ok(!software('Intel UHD')); assert.equal(lower('high', 'mid'), 'mid')
})
const run = (t: Tuner, fps: (t: Tuner) => number, secs: number) => { for (let s = 0; s < secs * 1000;) { const ms = 1000 / fps(t); t.frame(ms); s += ms } return t }
test('a slow computer goes down until it runs', () => { const t = run(new Tuner('high'), t => t.tier === 'high' ? 25 : t.tier === 'mid' ? 38 : 60, 60); assert.equal(t.tier, 'low'); assert.equal(t.scale, 0) })
test('a very slow one reaches the end and stays there', () => { const t = run(new Tuner('high'), () => 6, 120); assert.equal(t.tier, 'low'); assert.equal(t.scale, SCALES.length - 1); assert.ok(t.done) })
test('a screen capped at 30 keeps its good picture', () => { const t = run(new Tuner('high'), () => 30, 60); assert.equal(t.tier, 'high'); assert.ok(t.done) })
test('a fast computer is left alone', () => { const t = run(new Tuner('high'), () => 60, 60); assert.equal(t.tier, 'high') })
test('without a graphics card the picture only gets less sharp', () => { const t = run(new Tuner('min'), () => 9, 120); assert.equal(t.tier, 'min'); assert.equal(t.scale, SCALES.length - 1); assert.ok(!t.poor); const u = run(new Tuner('min'), () => 30, 60); assert.equal(u.scale, 0) })
test('a card too weak for the light picture asks for the smallest one', () => { const t = run(new Tuner('low'), () => 9, 120); assert.ok(t.poor) })
test('a strong card never leaves the high level', () => { const t = new Tuner('high', 0, true); for (let i = 0; i < 4000; i++) t.frame(60 - (t.scale * 12)); assert.equal(t.tier, 'high'); assert.ok(t.scale <= 2) })
test('loading pauses are not blamed on the card', () => { const t = new Tuner('high'); for (let i = 0; i < 3000; i++) { t.skip(); t.frame(80) } assert.equal(t.tier, 'high') })
