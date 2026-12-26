import type { MapData, P2, Places, Poly, Road, Building } from './streets.ts'
import { TILE, HALF } from './streets.ts'
import { shopName } from './names.ts'
// One square of 440 m as written by tools/rome/tile.mjs: centimetres from its corner, every point as the step from the one before.
interface Raw { r: number[][][]; l: number[][][]; w: number[][][]; g: number[][][]; pz: number[][][]; wa: number[][][]; rv: number[][][]; wo: number[][][]; rd: [number, number, number, number, number, number, number[], number[], number, number, number][]; b: [number, number, number, number[], number[]?][]; pi: [number, number[]][]; po: number[][]; wl: [number, number[]][]; pa: [number, number[]][]; sg: number[][]; st: number[][]; yl: number[][]; cr: number[][]; mt: number[][]; bs: [string, number, number][]; sh: [string, number, number, number][]; by: number[][]; tr: number[]; cv: string; h: number[]; nm: string[]; /** for the signs: streets, single points, tram tracks, banned turns */ x?: { w: [number, number, number, number, string, string][]; p: number[][]; t: number[][]; b: [number, number, number][] } }
const KINDS = ['bump', 'rail', 'tram', 'camera', 'ztl', 'fuel', 'taxi', 'hospital', 'school', 'nomark', 'bikecross']
export interface Square { raw: Raw | null; cover: Uint8Array; h: Float32Array }
export interface City { /** squares that exist: column, row, share of built ground in %, usual number of floors */ tiles: [number, number, number, number][]; far: { x0: number; z0: number; step: number; nx: number; nz: number; h: number[] } }
/** Reads one square. Outside the ring road there is only open land. */
export async function square(i: number, j: number, exists: boolean, base = './'): Promise<Square> {
  if (!exists) return { raw: null, cover: new Uint8Array(48400).fill(1), h: new Float32Array(529).fill(NaN) }
  const r = await fetch(`${base}roma/${i}_${j}.bin`); if (!r.ok) throw new Error(`roma/${i}_${j} ${r.status}`)
  const raw = JSON.parse(await new Response(new Blob([await r.arrayBuffer()]).stream().pipeThrough(new DecompressionStream('gzip'))).text()) as Raw, cover = new Uint8Array(48400); let k = 0
  for (const m of raw.cv.matchAll(/([A-C])([0-9a-z]+)\.|(\d)/g)) if (m[1]) { const n = parseInt(m[2], 36); cover.fill(m[1].charCodeAt(0) - 64, k, k + n); k += n } else cover[k++] = +m[3]
  let v = 0; return { raw, cover, h: Float32Array.from(raw.h, d => (v += d) / 100) }
}
/** Joins 16 squares into one map around the point `at` */
export function join(S: Square[], at: P2): { map: MapData; places: Places; seams: (a: P2, b: P2) => boolean } {
  const map: MapData = { half: HALF, road: [], land: [], walk: [], green: [], plaza: [], water: [], river: [], woods: [], roads: [], buildings: [], pitches: [], pools: [], walls: [], paths: [], signals: [], stops: [], yields: [], crossings: [], trees: [], marks: [], tram: [], bans: [] }, places: Places = { shops: [], bus: [], bays: [], metros: [] }, roads = new Map<number, Road>()
  S.forEach((q, n) => { const X = -HALF + n % 4 * TILE, Z = -HALF + (n >> 2) * TILE, un = (l: number[]) => { const o: P2[] = []; let a = 0, b = 0; for (let i = 0; i < l.length; i += 2) { a += l[i]; b += l[i + 1]; o.push([X + a / 100, Z + b / 100]) } return o }, R = q.raw; if (!R) { const m = .06; map.land.push({ o: [[X - m, Z - m], [X + TILE + m, Z - m], [X + TILE + m, Z + TILE + m], [X - m, Z + TILE + m]], h: [] }); return }
    const polys = (l: number[][][]): Poly[] => l.map(p => ({ o: un(p[0]), h: p.slice(1).map(un) })), pt = (l: number[][]) => l.map(p => ({ id: p[0], p: [X + p[1] / 100, Z + p[2] / 100] as P2, dir: ['', 'forward', 'backward'][p[3]] }))
    map.road.push(...polys(R.r)); map.land.push(...polys(R.l)); map.walk.push(...polys(R.w)); map.green.push(...polys(R.g)); map.plaza.push(...polys(R.pz)); map.water.push(...polys(R.wa)); map.river.push(...polys(R.rv)); map.woods.push(...polys(R.wo))
    const extra = new Map((R.x?.w || []).map(w => [w[0], w])); for (const b of R.x?.b || []) map.bans.push(b); for (const p of R.x?.p || []) map.marks.push({ k: KINDS[p[0]], p: [X + p[1] / 100, Z + p[2] / 100], id: p[3] }); for (const t of R.x?.t || []) map.tram.push([[X + t[0] / 100, Z + t[1] / 100], [X + t[2] / 100, Z + t[3] / 100]])
    for (const r of R.rd) if (!roads.has(r[0])) { let id = 0; const w = extra.get(r[0]); roads.set(r[0], { id: r[0], name: R.nm[r[1]], kind: R.nm[r[2]], one: !!r[3], lanes: r[4], w: r[5] / 10, nodes: r[6].map(d => id += d), pts: un(r[7]), bridge: !!r[8], lim: r[9], sett: !!(r[10] & 1), ring: !!(r[10] & 2), bits: w?.[1] || 0, maxh: w?.[2] || 0, maxm: w?.[3] || 0, arrows: [w?.[4] || '', w?.[5] || ''] }) }
    for (const b of R.b) map.buildings.push({ id: b[0], levels: b[1], c: b[2], pts: un(b[3]), roof: b[4] } as Building)
    for (const p of R.pi) map.pitches.push({ k: R.nm[p[0]], pts: un(p[1]) }); map.pools.push(...R.po.map(un)); for (const w of R.wl) map.walls.push({ k: R.nm[w[0]], pts: un(w[1]) }); for (const w of R.pa) map.paths.push({ k: R.nm[w[0]], pts: un(w[1]) })
    map.signals.push(...pt(R.sg)); map.stops.push(...pt(R.st)); map.yields.push(...pt(R.yl)); map.crossings.push(...pt(R.cr)); places.metros.push(...pt(R.mt).map(p => p.p)); for (const b of R.bs) places.bus.push({ n: b[0], p: [X + b[1] / 100, Z + b[2] / 100] }); for (const s of R.sh) { const k = R.nm[s[1]], n = shopName(s[0], k); if (n) places.shops.push({ n, k, p: [X + s[2] / 100, Z + s[3] / 100] }) } for (const b of R.by) places.bays.push([X + b[0] / 100, Z + b[1] / 100, b[2], b[3], b[4]])
    for (let i = 0; i < R.tr.length; i += 3) map.trees.push([X + R.tr[i] / 10, Z + R.tr[i + 1] / 10, R.tr[i + 2] / 10]) })
  // always in the same order, so a street looks the same whichever way you reached it
  map.roads = [...roads.values()].sort((a, b) => a.id - b.id); map.signals.sort((a, b) => a.id - b.id); map.buildings.sort((a, b) => a.id - b.id); void at
  const on = (v: number) => { const r = Math.round(v / TILE) * TILE; return Math.abs(v - r) < .09 ? r : null }, seams = (a: P2, b: P2) => { const x = on(a[0]), z = on(a[1]); return x !== null && x === on(b[0]) || z !== null && z === on(b[1]) }
  return { map, places, seams }
}
