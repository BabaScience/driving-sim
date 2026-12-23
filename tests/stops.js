// Is a standing driver always told what to do? Needs drive.js. `await stopsTest({ exam: true, early: 1, lazy: 1 })`
// early: stops short of the blue sign and waits there. lazy: parks but never touches handbrake or key. dead: does nothing at all for a while after every stop.
window.stopsTest = async (o = {}) => {
  const step = sim.step, T = sim.teacher, { car, cabin } = sim, seen = {}, off = []; let mute = 0, worst = 0, where = '', hold = 0, was = '', t = 0, goT = 0, goMax = 0
  sim.step = dt => { step(dt); t += dt; const k = T.task?.k || '-'; if (T.active) { if (Math.abs(car.kmh) < .5) { seen[k] = +((seen[k] || 0) + dt).toFixed(3); mute = T.task || sim.coach.now ? 0 : mute + dt; if (mute > worst) { worst = mute; where = `${T.phase} s${T.s | 0}` } } else mute = 0; if (k !== was) { was = k; if (off.length < 400) off.push(`${T.t.toFixed(0)} ${k}${T.task ? ': ' + T.task.t + ' | ' + T.task.h : ''}`) } } }
  let r; try { r = await drive(o) } finally { sim.step = step }
  return { silent: +worst.toFixed(1), where, seen: Object.fromEntries(Object.entries(seen).map(([k, v]) => [k, Math.round(v)])), r, cards: off }
}
