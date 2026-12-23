// Lines the twelve people up in front of the car and looks at them: await lineUp(from, howMany, distance, yaw offset, walking pose)
window.lineUp = async (from = 0, n = 6, d = 3.4, turn = 0, walk = false) => {
  const { people: P, car, world: w } = sim, s = Math.sin(car.yaw), k = Math.cos(car.yaw), at = (f, r) => [car.x + s * f + k * r, car.z - k * f + s * r]
  if (P.list.length < 12) throw new Error('people not there yet: ' + P.list.length)
  for (let i = 0; i < 12; i++) { const q = P.list.find(p => p.kind === i), on = i >= from && i < from + n, [x, z] = at(on ? 7 : 60, on ? (i - from - (n - 1) / 2) * .85 : i); Object.assign(q, { x, z, yaw: car.yaw + Math.PI + turn, mode: 'walk', hit: 999 }) }
  if (walk) { const u = P.update.bind(P); P.update = (...a) => { u(...a); for (const K of P.crowd) for (const m of K.lods) { const p = m.geometry.attributes.aPose; for (let i = 0; i < m.count; i++) p.setXYZW(i, 3 + m.id % 7, 0, 1, 0); p.needsUpdate = true } } }
  const [ex, ez] = at(7 - d, 0), [tx, tz] = at(7, 0), h = w.height(tx, tz); await look(ex, h + 1.45, ez, tx, h + .95, tz)
}
// Do feet stay on the ground while walking? Largest slide of the planted foot, in cm per second of walk
window.feet = () => sim.people.crowd.map(K => { const { verts } = K.meta.lods[1], d = K.maps[3].image.data, W = K.meta.walk; let worst = 0, sum = 0; for (let f = 0; f < W; f++) { const g = (f + 1) % W; let n = 0, m = 0; for (let v = 0; v < verts; v++) { const a = (f * verts + v) * 4, b = (g * verts + v) * 4; if (d[a + 1] < 180 && d[b + 1] < 180) { n++; m += Math.abs((d[b + 2] - d[a + 2]) / 12000 - K.meta.stride / W) } } if (n) { m = m / n; sum += m; worst = Math.max(worst, m) } } return K.meta.name + ' ' + (sum / K.meta.secs * 100).toFixed(1) })
