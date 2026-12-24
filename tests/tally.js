// How many signs of each kind stand in the loaded area, next to the places on the map
window.tally = () => { const t = Object.entries(sim.world.time).filter(([k]) => k[0] === '+').map(([k, v]) => k.slice(1) + ' ' + v), m = {}; for (const q of sim.world.map.marks) m[q.k] = (m[q.k] || 0) + 1; return t.join(', ') + ' || ' + JSON.stringify(m) }
