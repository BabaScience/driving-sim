// Drives several whole lessons in a row and keeps only what went wrong.
window.many = async (list, budget = 40000) => {
  const t0 = performance.now(), out = []
  for (const o of list) { if (performance.now() - t0 > budget - 14000) { out.push('no time: ' + o.level); break } const r = await window.drive({ wall: Math.min(26000, budget - (performance.now() - t0)), ...o }); out.push([o.level + (o.exam ? ' exam' : ''), r.phase, r.minor.filter(m => m[0] !== 'Marce grattate').map(m => m.join(' ')), r.offences.map(q => q.id).join(), r.report && r.report.pass, r.log.filter(l => ['HIT', 'BACK', 'STUCK'].includes(l[0])).slice(0, 3).map(l => l.join(' '))]) }
  return JSON.stringify(out)
}
