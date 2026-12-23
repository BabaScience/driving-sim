// Takes the whole controller tour with a pretend controller. Load it in the page in dev mode, then `await tourTest('real')`.
window.tourTest = async level => {
  const { car, opt, tour, input } = sim, real = navigator.getGamepads, P = { id: 'test', index: 9, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })) }, set = (n, v) => { const i = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, VIEW: 8, L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 }[n]; P.buttons[i] = { value: v, pressed: v > .5 } }, clear = () => { for (const k of ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'VIEW', 'L3', 'R3', 'UP', 'DOWN', 'LEFT', 'RIGHT']) set(k, 0); P.axes.fill(0) }, log = []
  navigator.getGamepads = () => [P]; opt.level = level; opt.learned = {}; clear(); sim.begin('pad'); let last = null, t = 0, n = 0, R = level === 'real'
  try { while (tour.active && n++ < 60 * 200) {
    const s = tour.step; if (s !== last) { if (last) log.push(last.t + ' ' + t.toFixed(1)); last = s; t = 0; if (!R) clear(); else { const lt = P.buttons[6].value; clear(); if (tour.i > 9) set('LT', lt) } } t += 1 / 60; const k = s.keys.at(-1), blink = Math.floor(t / .25) % 2 === 0 ? 1 : 0
    if (tour.praise > 0) { if (!s.drive && !R) clear(); if (R && k !== 'LT') for (const q of s.keys) if (q !== 'LT' && q !== 'LS' && q !== 'RS') set(q, q === 'RT' ? .4 : 0) }
    else if (s.keys[0] === 'LS' || s.keys[0] === 'RS') P.axes[s.keys[0] === 'LS' ? 0 : 2] = t < .7 ? -1 : 1
    else if (s.t === 'Rilasciala piano') set('LT', t < .4 ? 1 : Math.max(0, 1 - (t - .4) / 2.2))
    else if (s.t === 'Avvia il motore' || s.t === 'Spegni il motore') { set('Y', 1); if (R && s.t === 'Avvia il motore') set('LT', 1) }
    else if (s.t === 'Parti' || s.t === 'Vai un po’ indietro') { set('RT', R ? .5 : .5); if (R) set('LT', Math.max(0, .72 - t * .2)) }
    else if (s.t === 'Seconda marcia') { if (car.kmh < 14 && car.gear === 1) set('RT', .6); else { set('RT', 0); if (R) { set('LT', car.gear === 2 ? Math.max(0, P.buttons[6].value - .02) : 1); set('B', car.gear !== 2 && car.c.clutch > .9 ? blink : 0) } else set('B', car.gear === 2 ? 0 : blink) } }
    else if (/^(Ferma|Frena)/.test(s.t)) { set('RT', 0); set(R ? 'RB' : 'LT', .7); if (R) set('LT', car.kmh < 12 ? 1 : 0) }
    else if (s.t === 'Torna in folle') { if (R) set('LT', 1); set('B', t > .3 ? 1 : 0) }
    else { if (R) set('LT', 1); for (const q of s.keys) if (q !== 'LT') set(q, s.t === 'Clacson' || s.t === 'Guarda dietro' ? 1 : s.keys.length > 1 && q === 'L3' ? blink : blink); if (s.drive) set('RT', .3) }
    sim.step(1 / 60); if (t > 25) { log.push('STUCK ' + s.t + ' gear ' + car.gear + ' ' + car.kmh.toFixed(1) + ' eng ' + car.engineOn + ' hint ' + tour.hint); break }
  } } finally { navigator.getGamepads = real }
  if (last) log.push(last.t + ' ' + t.toFixed(1)); return { level, done: !!opt.learned[level], steps: tour.steps.length, sec: Math.round(n / 60), hits: sim.coach.stats.hits, pos: [car.x - 1500, car.z].map(Math.round), log }
}
