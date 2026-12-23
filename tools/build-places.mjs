// Named shops, bus stops, the metro entrance and every mapped parking bay.
import fs from 'node:fs'
import { load } from './osm.mjs'
const d = { elements: load() }, id = new Map(d.elements.filter(e => e.type === 'node').map(e => [e.id, e])), kx = 111320 * Math.cos(41.92285 * Math.PI / 180), P = n => [+((n.lon - 12.5733) * kx).toFixed(2), +(-(n.lat - 41.92285) * 110574).toFixed(2)]
const out = { shops: [], bus: [], bays: [], metro: null }
for (const e of d.elements) { const t = e.tags || {}, kind = t.shop || t.amenity || t.office || t.leisure || t.tourism; let p = e.type === 'node' ? P(e) : null, q = null; if (e.type === 'way' && e.nodes) { q = e.nodes.map(i => id.get(i)).filter(Boolean).map(P); if (q.length > 1 && q[0][0] === q.at(-1)[0] && q[0][1] === q.at(-1)[1]) q.pop(); p = [0, 1].map(k => +(q.reduce((a, b) => a + b[k], 0) / q.length).toFixed(2)) }
  if (!p || Math.abs(p[0]) > 870 || Math.abs(p[1]) > 870) continue
  if (t.name && kind && !/park$|parking|bus_station|garden/.test(kind)) out.shops.push({ n: t.name, k: kind, p }); if (t.highway === 'bus_stop') out.bus.push({ n: t.name, p }); if (t.railway === 'subway_entrance') out.metro = p
  if (t.amenity === 'parking_space' && q?.length === 4) { const a = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]), b = Math.hypot(q[2][0] - q[1][0], q[2][1] - q[1][1]), [i, l, w] = a > b ? [0, a, b] : [1, b, a]; if (l > 3.5 && l < 7.5 && w > 1.7 && w < 4) out.bays.push([...p, +Math.atan2(q[i + 1][0] - q[i][0], -(q[i + 1][1] - q[i][1])).toFixed(3), +l.toFixed(1), +w.toFixed(1)]) } }
fs.writeFileSync(new URL('../data/old/places.json', import.meta.url), JSON.stringify(out)); console.log(out.shops.length, 'shops', out.bus.length, 'stops', out.bays.length, 'bays')
