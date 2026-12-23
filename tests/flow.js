// Traffic check: runs the other drivers without the player moving and reports the ones that stay stopped too long, with the reason.
window.flowTest = async (minutes = 6, at = [119, -407], limit = 45) => {
  const { car, world, traffic, people } = sim, n = world.nearest(...at), d = n.dir, h = Math.atan2(d[0], -d[1]), side = 40, long = [], T = new Map(); car.place(at[0] - d[1] * side, at[1] + d[0] * side, h); let worst = 0
  for (let i = 0; i < minutes * 60 * 30; i++) {
    world.update(1 / 30); traffic.update(1 / 30, car, world.dyn); people.update(1 / 30, car, traffic.cars)
    for (const c of traffic.cars) { const t = c.on && c.v < .1 ? (T.get(c) || 0) + 1 / 30 : 0; if (t > limit && (T.get(c) || 0) <= limit) long.push({ x: Math.round(c.x), z: Math.round(c.z), yaw: +c.yaw.toFixed(1), sig: Math.min(...world.signals.filter(g => g.state !== "green").map(g => Math.round(Math.hypot(g.p[0] - c.x, g.p[1] - c.z)))), wait: +c.wait.toFixed(0), give: +c.give.toFixed(1), rule: c.rule && c.rule !== c.done && c.rule.kind, d: Math.round(Math.hypot(c.x - car.x, c.z - car.z)), near: traffic.cars.filter(q => q !== c && q.on && Math.hypot(q.x - c.x, q.z - c.z) < 9).map(q => [Math.round(q.x - c.x), Math.round(q.z - c.z), +q.yaw.toFixed(1), +q.v.toFixed(1)]) }); T.set(c, t); worst = Math.max(worst, t) }
    if (i % 900 === 0) await new Promise(r => setTimeout(r))
  }
  return { worst: Math.round(worst), stuck: long.length, long: long.slice(0, 8) }
}
