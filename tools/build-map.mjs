// Turns raw OpenStreetMap data into metres-based road, kerb, building and sign shapes.
import fs from 'node:fs'
import C from 'clipper-lib'
import { load } from './osm.mjs'
const osm = { elements: load() }
const LAT0 = 41.92285, LON0 = 12.5733, S = 1000
const kx = 111320 * Math.cos(LAT0 * Math.PI / 180), ky = 110574
const P = g => [+((g.lon - LON0) * kx).toFixed(2), +(-(g.lat - LAT0) * ky).toFixed(2)] // x east, z south
const HALF = 880
const inside = ([x, z]) => Math.abs(x) < HALF && Math.abs(z) < HALF
const roadKinds = new Set(['primary', 'primary_link', 'tertiary', 'residential', 'unclassified', 'service'])

function widthOf(t) {
  const one = t.oneway === 'yes', lanes = +t.lanes || (one ? 1 : 2)
  if (t.highway.startsWith('primary')) return Math.max(lanes * 3.3 + 0.8, 5.2)
  if (t.highway === 'tertiary') return Math.max(lanes * 3.3 + 1.2, 5.5)
  if (t.highway === 'service') return one ? 4.6 : 5.4
  return one ? 8 : 9.6 // residential: room for parked cars on both sides
}
const roads = [], buildings = [], green = [], woods = [], water = [], pitches = [], pools = [], walls = [], paths = []
for (const e of osm.elements) {
  const t = e.tags || {}
  if (e.type === 'relation' && e.rings) for (const g of e.rings) { const pts = g.map(P); if (pts[0][0] === pts.at(-1)[0] && pts[0][1] === pts.at(-1)[1]) pts.pop(); if (!pts.some(inside)) continue; if (t.natural === 'water') water.push(pts); else if (t.building) buildings.push({ pts, levels: +t['building:levels'] || 0, kind: t.building, id: e.id }); else if (/wood|scrub/.test(t.natural || '')) woods.push({ pts, k: t.natural }); else if (/park|garden/.test(t.leisure || '') || /grass/.test((t.landuse || '') + (t.natural || ''))) green.push(pts) }
  if (e.type !== 'way' || !e.geometry || e.geometry.length < 2) continue
  const pts = e.geometry.map(P); if (!pts.some(inside)) continue; const closed = e.nodes[0] === e.nodes.at(-1)
  if (/^(wall|fence|hedge|retaining_wall)$/.test(t.barrier || '')) walls.push({ pts, k: t.barrier })
  if (/footway|path|pedestrian|steps|cycleway/.test(t.highway || '') && !t.footway?.match(/crossing|sidewalk/)) paths.push({ pts, k: t.highway })
  if (closed && t.leisure === 'pitch') pitches.push({ pts: pts.slice(0, -1), k: t.sport || '' }); if (closed && t.leisure === 'swimming_pool') pools.push(pts.slice(0, -1)); if (closed && /wood|scrub/.test(t.natural || '')) woods.push({ pts: pts.slice(0, -1), k: t.natural }); if (t.natural === 'tree_row') walls.push({ pts, k: 'trees' })
  if (roadKinds.has(t.highway) && t.tunnel !== 'yes' && pts.some(inside)) {
    roads.push({ id: e.id, name: t.name || '', kind: t.highway, one: t.oneway === 'yes', lanes: +t.lanes || (t.oneway === 'yes' ? 1 : 2), w: widthOf(t), nodes: e.nodes, pts, bridge: !!t.bridge })
  } else if (t.building && t.building !== 'roof') buildings.push({ pts: pts.slice(0, -1), levels: +t['building:levels'] || 0, kind: t.building, id: e.id })
  else if (/park|garden|pitch/.test(t.leisure || '') || /grass|farmland|basin/.test(t.landuse || '')) green.push(pts.slice(0, -1))
}
const toC = pts => pts.map(([x, z]) => ({ X: Math.round(x * S), Y: Math.round(z * S) }))
const fromC = path => path.map(p => [+(p.X / S).toFixed(2), +(p.Y / S).toFixed(2)])
function buffer(lines, r, end = C.EndType.etOpenRound) {
  const co = new C.ClipperOffset(2, 0.03 * S); for (const l of lines) co.AddPath(toC(l), C.JoinType.jtRound, end)
  const out = []; co.Execute(out, r * S); return out
}
function clip(op, a, b) {
  const c = new C.Clipper(); c.AddPaths(a, C.PolyType.ptSubject, true); if (b?.length) c.AddPaths(b, C.PolyType.ptClip, true)
  const tree = new C.PolyTree(); const f = C.PolyFillType.pftNonZero; c.Execute(op, tree, f, f)
  return { tree, paths: C.Clipper.PolyTreeToPaths(tree) }
}
const { ctUnion, ctDifference, ctIntersection } = C.ClipType
const union = l => clip(ctUnion, l).paths
// Where a mapped building overlaps the carriageway, trim the building: keep a drivable corridor plus a narrow pavement.
{ const by = new Map(); for (const r of roads) { if (r.bridge) continue; const h = r.kind === 'service' ? 1.9 : r.one ? 3 : 4.3; by.set(h, [...by.get(h) || [], r.pts]) } const lane = union([...by].flatMap(([h, l]) => { const co = new C.ClipperOffset(2, 0.05 * S); for (const q of l) co.AddPath(toC(q), C.JoinType.jtRound, C.EndType.etOpenButt); const o = []; co.Execute(o, h * S); return o })); let cut = 0
  for (const b of [...buildings]) { const p = toC(b.pts); if (!C.Clipper.Orientation(p)) p.reverse(); const a0 = Math.abs(C.Clipper.Area(p)), out = clip(ctDifference, [p], lane).paths.sort((x, y) => Math.abs(C.Clipper.Area(y)) - Math.abs(C.Clipper.Area(x)))[0]; if (!out) { buildings.splice(buildings.indexOf(b), 1); cut++; continue } const a1 = Math.abs(C.Clipper.Area(out)); if (a1 < a0 * .995) { b.pts = fromC(C.Clipper.CleanPolygon(out, 60)); cut++ } } console.log('buildings trimmed off the road:', cut) }
let bpaths = buildings.map(b => { const p = toC(b.pts); if (!C.Clipper.Orientation(p)) p.reverse(); return p })
bpaths = union(bpaths)
const bco = new C.ClipperOffset(2, 0.03 * S); bco.AddPaths(bpaths, C.JoinType.jtMiter, C.EndType.etClosedPolygon); const bfat = []; bco.Execute(bfat, 1.3 * S)
const wide = union(roads.flatMap(r => buffer([r.pts], r.w / 2)))
const core = union(roads.flatMap(r => buffer([r.pts], Math.min(r.w / 2, 2.3))))
let road = union([...clip(ctDifference, wide, bfat).paths, ...core])
const box = [toC([[-HALF, -HALF], [HALF, -HALF], [HALF, HALF], [-HALF, HALF]])]
road = clip(ctIntersection, road, box).paths
// round tiny notches and drop slivers
{ const co = new C.ClipperOffset(2, 0.03 * S); co.AddPaths(road, C.JoinType.jtRound, C.EndType.etClosedPolygon); const o = []; co.Execute(o, 0.9 * S)
  const c2 = new C.ClipperOffset(2, 0.03 * S); c2.AddPaths(o, C.JoinType.jtRound, C.EndType.etClosedPolygon); const o2 = []; c2.Execute(o2, -0.9 * S); road = clip(ctIntersection, o2, box).paths }
const polys = tree => { const out = []; const walk = n => { for (const c of n.Childs()) { if (!c.IsHole()) out.push({ o: fromC(C.Clipper.CleanPolygon(c.Contour(), 40)), h: c.Childs().map(h => fromC(C.Clipper.CleanPolygon(h.Contour(), 40))).filter(h => h.length > 2 && Math.abs(C.Clipper.Area(toC(h))) > 3e6) }); walk(c) } }; walk(tree); return out.filter(p => p.o.length > 2) }
const roadT = clip(ctUnion, road).tree
const landT = clip(ctDifference, box, road).tree
const walk = (() => { const co = new C.ClipperOffset(2, 0.05 * S); co.AddPaths(road, C.JoinType.jtRound, C.EndType.etClosedPolygon); const o = []; co.Execute(o, 2.2 * S); return clip(ctDifference, clip(ctIntersection, o, box).paths, road).tree })()
const greenT = clip(ctDifference, union(green.map(g => { const p = toC(g); if (!C.Clipper.Orientation(p)) p.reverse(); return p })), union([...road, ...bfat])).tree
const nodes = osm.elements.filter(e => e.type === 'node' && e.tags).map(e => ({ id: e.id, p: P(e), t: e.tags || {} })).filter(n => inside(n.p))
const pick = f => nodes.filter(f).map(n => ({ id: n.id, p: n.p, dir: n.t.direction || n.t['traffic_signals:direction'] || '' }))
const out = {
  half: HALF, road: polys(roadT), land: polys(landT), walk: polys(walk), green: polys(clip(ctIntersection, C.Clipper.PolyTreeToPaths(greenT), box).tree),
  roads, buildings: buildings.filter(b => b.pts.every(p => Math.abs(p[0]) < HALF + 60 && Math.abs(p[1]) < HALF + 60)),
  water, woods, pitches, pools, walls, paths, signals: pick(n => n.t.highway === 'traffic_signals'), stops: pick(n => n.t.highway === 'stop'), yields: pick(n => n.t.highway === 'give_way'),
  crossings: pick(n => n.t.highway === 'crossing'), trees: pick(n => n.t.natural === 'tree'), lamps: pick(n => n.t.highway === 'street_lamp'), stopsBus: pick(n => n.t.highway === 'bus_stop')
}
fs.writeFileSync(new URL('../public/map.json', import.meta.url), JSON.stringify(out))
console.log('road polys', out.road.length, 'holes', out.road.reduce((a, r) => a + r.h.length, 0), 'land', out.land.length, 'buildings', out.buildings.length, 'roads', roads.length, 'bridges', roads.filter(r => r.bridge).length)
for (const r of roads) if (r.name === 'Via Rivisondoli') console.log(r.id, r.one, JSON.stringify(r.pts))
// quick map picture for checking
const poly = p => 'M' + p.map(q => q.join(',')).join('L') + 'Z'
fs.writeFileSync(new URL('../data/map.svg', import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-HALF} ${-HALF} ${2 * HALF} ${2 * HALF}" width="1400" height="1400"><rect x="-900" y="-900" width="1800" height="1800" fill="#ddd"/>${out.green.map(g => `<path d="${poly(g.o)}" fill="#9c6"/>`).join('')}${out.road.map(r => `<path fill-rule="evenodd" d="${poly(r.o)}${r.h.map(poly).join('')}" fill="#555"/>`).join('')}${out.buildings.map(b => `<path d="${poly(b.pts)}" fill="#c96"/>`).join('')}${roads.filter(r => r.name === 'Via Rivisondoli').map(r => `<path d="M${r.pts.map(p => p.join(',')).join('L')}" stroke="red" fill="none" stroke-width="2"/>`).join('')}${out.signals.map(s => `<circle cx="${s.p[0]}" cy="${s.p[1]}" r="4" fill="#0c0"/>`).join('')}</svg>`)
