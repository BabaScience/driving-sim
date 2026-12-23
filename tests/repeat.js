// Repeats whole lessons and says what the instructor braked for and what was hit: await repeat(3, 'medium')
window.repeat = async (n, level = 'medium', wall = 19000, exam = false, seed = 0) => {
  const o = [], T = sim.teacher, { car, traffic, police } = sim
  const random = Math.random, up = traffic.update.bind(traffic); let film = [], tick = 0
  traffic.update = (...a) => { up(...a); if (++tick % 15 === 0) { const A = police.ahead; film.push([`me ${car.x.toFixed(1)},${car.z.toFixed(1)} v${car.speed.toFixed(1)} st${car.c.steer.toFixed(2)} br${car.c.brake.toFixed(1)}`, A ? 'gap' + A.gap.toFixed(1) : '-', ...traffic.cars.filter(q => q.on && Math.hypot(q.x - car.x, q.z - car.z) < 16).map(q => { const x = q.x - car.x, z = q.z - car.z, S = Math.sin(car.yaw), C = Math.cos(car.yaw); return `${q.kind} f${(x * S - z * C).toFixed(1)} r${(x * C + z * S).toFixed(1)} v${q.v.toFixed(1)} turn${(Math.atan2(Math.sin(q.yaw - car.yaw), Math.cos(q.yaw - car.yaw)) * 57.3).toFixed(0)} w${q.wait.toFixed(0)} g${q.give.toFixed(0)} s${q.squeeze.toFixed(0)}` })].join(' ; ')); if (film.length > 16) film.shift() } }
  try { for (let i = 0; i < n; i++) {
    if (seed) { let k = seed + i; Math.random = () => { k = k + 0x6D2B79F5 | 0; let t = Math.imul(k ^ k >>> 15, 1 | k); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
    const why = [], films = [], hit = T.touched, hurt = T.hurt, note = () => films.push([...film]), small = T.small.bind(T), near = () => traffic.cars.filter(q => q.on && Math.hypot(q.x - car.x, q.z - car.z) < 14).map(q => `${q.kind} ${(q.x - car.x).toFixed(1)},${(q.z - car.z).toFixed(1)} v${q.v.toFixed(1)} yaw${q.yaw.toFixed(1)}`).join('|')
    T.small = t => { if (/frenare/.test(t)) { const A = police.ahead; why.push(`BRAKE at ${car.x.toFixed(0)},${car.z.toFixed(0)} yaw${car.yaw.toFixed(1)} v${car.speed.toFixed(1)} ${A ? (A.person ? 'person' : 'car') + ' gap' + A.gap.toFixed(1) + ' v' + A.v.toFixed(1) : ''} [${near()}]`); note() } return small(t) }
    T.hurt = () => { why.push(`PERSON at ${car.x.toFixed(0)},${car.z.toFixed(0)} yaw${car.yaw.toFixed(1)} v${car.speed.toFixed(1)} ` + sim.people.list.filter(q => Math.hypot(q.x - car.x, q.z - car.z) < 5).map(q => { const x = q.x - car.x, z = q.z - car.z, S = Math.sin(car.yaw), C = Math.cos(car.yaw); return `${q.mode} f${(x * S - z * C).toFixed(1)} r${(x * C + z * S).toFixed(1)}` }).join('|')); note(); return hurt.call(T) }
    T.touched = v => { films.push([...film]); return hit.call(T, v) }
    try { const r = await drive({ level, wall, exam }); o.push([r.phase, r.report && r.report.pass, r.minor.filter(m => m[0] !== 'Marce grattate').map(m => m.join(' ')).join('; '), r.offences.map(q => q.id).join(), ...why, ...r.log.filter(l => l[0] === 'HIT').map(l => l.join(' ')), films]) } finally { delete T.small; T.touched = hit; T.hurt = hurt }
  } } finally { Math.random = random; traffic.update = up }
  return JSON.stringify(o, null, 1)
}
