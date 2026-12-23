import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'
import { Route, type Leg, type P2 } from '../src/route.ts'
import { Licence, speedOffence } from '../src/law.ts'
const M = JSON.parse(fs.readFileSync(new URL('../public/map.json', import.meta.url), 'utf8')), adj = new Map<number, Leg[]>(), pos = new Map<number, P2>()
for (const r of M.roads) for (let i = 1; i < r.nodes.length; i++) { const a = r.nodes[i - 1], b = r.nodes[i], p = r.pts[i - 1], q = r.pts[i], len = Math.hypot(q[0] - p[0], q[1] - p[1]); if (len < .01) continue; const d: P2 = [(q[0] - p[0]) / len, (q[1] - p[1]) / len]; pos.set(a, p); pos.set(b, q); const add = (x: number, e: Leg) => adj.set(x, [...adj.get(x) || [], e]); add(a, { to: b, road: r, dir: d, len }); if (!r.one) add(b, { to: a, road: r, dir: [-d[0], -d[1]], len }) }
let seed = 1; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647
test('routes are long enough, legal, and never need a U-turn', () => {
  const R = new Route(adj, pos); let turns = 0; console.log('circuit metres', Math.round(R.size), [...new Set([...(R as any).ok].map((e: Leg) => e.road.name))].join(', ')); for (let k = 0; k < 40; k++) { assert.ok(R.plan(32, -77, .8, 2300, rnd)); assert.ok(R.length >= 2300, `only ${R.length}`)
    for (let i = 1; i < R.steps.length; i++) { const a = R.steps[i - 1].e, b = R.steps[i].e; assert.equal(a.to, R.steps[i].at); assert.ok(a.dir[0] * b.dir[0] + a.dir[1] * b.dir[1] > -.6, 'U-turn'); assert.ok(adj.get(R.steps[i].at)!.includes(b), 'against one-way') } turns += R.turns.filter(t => t.kind === 'left' || t.kind === 'right').length }
  console.log('turns per lesson', turns / 40); assert.ok(turns / 40 > 4) })
test('position along the route is found again', () => { const R = new Route(adj, pos); R.plan(32, -77, .8, 2300, rnd); let s = 0; for (let q = 0; q < R.length; q += 3) { const { p, dir } = R.pointAt(q), l = R.locate(p[0] - dir[1] * 1.6, p[1] + dir[0] * 1.6, s); assert.ok(l.d < 2.2 && Math.abs(l.s - q) < 5, `${q} ${l.s} ${l.d}`); s = l.s } })
test('speed bands follow art. 142 with the 5 km/h allowance', () => { assert.equal(speedOffence(54, 50), null); assert.equal(speedOffence(58, 50), 'speed1'); assert.equal(speedOffence(70, 50), 'speed2'); assert.equal(speedOffence(98, 50), 'speed3') })
test('licence counts points and only confirmed fines', () => { const l = new Licence(); l.book('red', 1, 'x'); l.book('stop', 2, 'x'); assert.equal(l.points, 8); assert.equal(l.fines, 167); assert.equal(l.unknown, 1) })
