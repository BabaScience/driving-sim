// All downloaded map tiles as one list. Ways and simple multipolygons get their shape as `geometry`.
import fs from 'node:fs'
export function load() {
  const dir = new URL('../data/osm-tiles/', import.meta.url), all = new Map()
  for (const f of fs.readdirSync(dir)) for (const e of JSON.parse(fs.readFileSync(new URL(f, dir))).elements) { const k = e.type + e.id; if (!all.has(k)) all.set(k, e) }
  const list = [...all.values()]
  for (const e of list) if (e.type === 'way') e.geometry = e.nodes.map(n => all.get('node' + n)).filter(Boolean)
  for (const e of list) if (e.type === 'relation' && e.tags && (e.tags.building || e.tags.natural || e.tags.landuse || e.tags.leisure)) { // join the outer ways end to end
    const parts = e.members.filter(m => m.type === 'way' && m.role !== 'inner').map(m => all.get('way' + m.ref)?.nodes).filter(Boolean).map(a => [...a]); e.rings = []
    while (parts.length) { let r = parts.shift(), go = true; while (go && r[0] !== r.at(-1)) { go = false; for (let i = 0; i < parts.length; i++) { const p = parts[i]; if (p[0] === r.at(-1)) r.push(...p.slice(1)); else if (p.at(-1) === r.at(-1)) r.push(...p.reverse().slice(1)); else continue; parts.splice(i, 1); go = true; break } } if (r.length > 3) e.rings.push(r.map(n => all.get('node' + n)).filter(Boolean)) } }
  return list
}
