// Step 4: the street plan of the whole city for the navigator, and the list of places it can find. Streets come from the finished squares, so they are exactly the ones you can drive.
import fs from 'node:fs'; import zlib from 'node:zlib'; import { T } from './geo.mjs'
const OUT = new URL('../../public/roma/', import.meta.url).pathname, roads = new Map()
for (const f of fs.readdirSync(OUT)) { const m = /^(-?\d+)_(-?\d+)\.bin$/.exec(f); if (!m) continue; const q = JSON.parse(zlib.gunzipSync(fs.readFileSync(OUT + f))), X = +m[1] * T * 100, Z = +m[2] * T * 100
  for (const r of q.rd) { if (roads.has(r[0]) || q.nm[r[2]] === 'service') continue; let id = 0, a = 0, b = 0; const pts = []; for (let i = 0; i < r[7].length; i += 2) pts.push([X + (a += r[7][i]), Z + (b += r[7][i + 1])]); roads.set(r[0], { id: r[0], name: q.nm[r[1]], kind: q.nm[r[2]], one: r[3] ? 1 : 0, lanes: r[4], w: r[5], nodes: r[6].map(d => id += d), pts, lim: r[9], bits: r[10] }) } }
const names = [...new Set([...roads.values()].flatMap(r => [r.name, r.kind]))], at = new Map(names.map((n, i) => [n, i])), L = [...roads.values()].sort((a, b) => a.pts[0][0] - b.pts[0][0])
const ids = new Map(), N = [], P = []; for (const r of L) r.nodes.forEach((n, i) => { if (!ids.has(n)) { ids.set(n, N.length); N.push(n); P.push(r.pts[i]) } })
const delta = l => { let p = 0; return l.map(v => { const d = v - p; p = v; return d }) }
const o = { nm: names, id: delta(N), x: delta(P.map(p => p[0])), z: delta(P.map(p => p[1])), rd: L.map(r => [at.get(r.name), at.get(r.kind), r.one, r.lanes, r.w, r.lim, r.bits, ...delta(r.nodes.map(n => ids.get(n)))]) }
const z = zlib.gzipSync(JSON.stringify(o), { level: 9 }); fs.writeFileSync(OUT + 'net.bin', z); console.log(L.length, 'streets', N.length, 'points', new Set(L.map(r => r.name)).size, 'names', z.length / 1e3 | 0, 'kB')
