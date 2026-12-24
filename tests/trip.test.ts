import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { entry } from '../api/join.js'
import { Atlas } from '../src/atlas.ts'
import { PLACES } from '../src/places.ts'
import { Watch } from '../src/review.ts'
import { Licence } from '../src/law.ts'
const read = (f: string) => JSON.parse(gunzipSync(readFileSync(new URL('../public/roma/' + f + '.bin', import.meta.url))).toString()), A = new Atlas(read('net'), read('places'), PLACES.map(p => ({ name: p.name, kind: 'Zona', p: [p.at[0], p.at[1]] })))
test('the navigator finds what people type', () => { for (const [q, want] of [['via nazionale 20', 'Via Nazionale 20'], ['fontana di trevi', 'Fontana di Trevi'], ['pantheon', 'Pantheon'], ['stadio olimpico', 'Stadio Olimpico'], ['COLOSSEO', 'Colosseo']]) assert.equal(A.search(q, [0, 0], 1)[0]?.name, want); assert.equal(A.search('zzzqq', [0, 0], 1).length, 0) })
test('there is a legal way between all districts, without gaps', () => { for (const a of PLACES) for (const b of PLACES) { if (a === b) continue; const r = A.route({ x: a.at[0], z: a.at[1], yaw: a.at[2] }, [b.at[0], b.at[1]]); assert.ok(r, `${a.id} to ${b.id}`); for (let i = 1; i < r.steps.length; i++) assert.equal(r.steps[i - 1].e.to, r.steps[i].at); assert.ok(r.metres >= Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]) - 900) } })
const car = { kmh: 30, x: 0, z: 0, accF: 0, accR: 0, impact: 0, gear: 2, engineOn: true, rpm: 2000, c: { clutch: 0, throttle: .3, brake: 0 } }, drive = (w: Watch) => { for (let i = 0; i < 6000; i++) w.update(1 / 60, car as never, i % 600 < 60 ? .6 : 0, [i * .139, 0], 'Via Prova') }
test('review: a clean drive scores high, every mistake is placed, a grave one caps the mark', () => {
  const w = new Watch(); drive(w); const l = new Licence(), r = w.result(l); assert.ok(r.score >= 95, String(r.score)); assert.equal(r.slips.length, 0); assert.ok(Math.abs(r.km - .834) < .01)
  l.book('red', 1, 'x'); w.offence('red', [5, 5], 'Via Prova'); const q = w.result(l); assert.ok(q.score <= 74); assert.equal(q.grave, 1); assert.deepEqual(q.slips[0].p, [5, 5]); w.person([6, 6], 'Via Prova'); w.person([7, 7], 'Via Prova'); assert.equal(w.slips.length, 2); assert.equal(w.slips[1].n, 2); assert.ok(w.result(l).score <= 25); for (let i = 0; i < 9; i++) l.book('red', i, 'x'); assert.ok(new Watch().result(l).score <= 20, 'ten serious errors')
})
test('launch list: keeps only a real address with consent', () => {
  assert.equal(entry('x'), null); assert.equal(entry('{"email":"a@b.it"}'), null, 'no consent'); assert.equal(entry('{"email":"ab.it","yes":true}'), null); assert.equal(entry('{"email":"<b>@b.it","yes":true}'), null)
  assert.deepEqual(entry(JSON.stringify({ email: ' A@B.it ', yes: true, from: '<x>', stage: 'Ho il foglio rosa', fear: 'boh', extra: 1 })), { email: 'a@b.it', from: '', stage: 'Ho il foglio rosa' })
})
test('the navigator never takes a turn that a sign forbids', () => {
  const N = read('net'), ids: number[] = [], bans = new Set<string>(); let q = 0; for (const d of N.id) ids.push(q += d); for (let i = 0; i < N.ban.length; i += 3) bans.add([0, 1, 2].map(k => ids[N.ban[i + k]]).join('>')); assert.ok(bans.size > 3000)
  let n = 0, turns = 0; for (const a of PLACES) for (const b of PLACES) { if (a === b) continue; const p = A.route({ x: a.at[0], z: a.at[1] }, [b.at[0], b.at[1]]); if (!p) continue; n++; for (let i = 1; i < p.steps.length; i++) { turns++; assert.ok(!bans.has([p.steps[i - 1].at, p.steps[i].at, p.steps[i].e.to].join('>')), `${a.id} to ${b.id}`) } }
  assert.ok(n > 120 && turns > 10000, `${n} ${turns}`)
})
