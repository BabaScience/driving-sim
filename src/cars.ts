import * as THREE from 'three'
import { unpacked } from './net.ts'
// Other cars: brand-free models by Comrade1280 and Daniel Zhabotinsky (CC BY 4.0), prepared by tools/build-cars.py. Front faces -z, origin on the ground, middle of the car.
export type Kind = 'milano' | 'compact' | 'hatch' | 'wagon' | 'sedan' | 'minivan' | 'suv' | 'offroad'
export const KINDS: Kind[] = ['milano', 'compact', 'hatch', 'wagon', 'sedan', 'minivan', 'suv', 'offroad']
export const CAR_PARTS = ['body', 'lens', 'glass'] as const
export type CarPart = typeof CAR_PARTS[number]
export interface CarShape { near: Record<CarPart, THREE.BufferGeometry>; far: Record<CarPart, THREE.BufferGeometry>; len: number; w: number; mats: Record<CarPart, THREE.Material>; moving: Record<CarPart, THREE.Material> }
const PLATES: Record<Kind, string> = { milano: 'AF 417 KL', compact: 'FW 238 MR', hatch: 'GA 905 TZ', wagon: 'EX 162 DN', sedan: 'DV 731 BS', minivan: 'FL 584 VC', suv: 'GH 346 PE', offroad: 'ET 879 JA' }
/** Italian plate: white, blue bands at both ends */
function plate(g: CanvasRenderingContext2D, t: string, x: number, y: number, w: number, h: number) {
  g.fillStyle = '#f3f3ee'; g.fillRect(x, y, w, h); g.fillStyle = '#1d3f9a'; g.fillRect(x, y, w * .085, h); g.fillRect(x + w * .915, y, w * .085, h); g.strokeStyle = '#2a2a2c'; g.lineWidth = 3; g.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3)
  g.fillStyle = '#f3f3ee'; g.font = `bold ${h * .27}px Arial`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('I', x + w * .043, y + h * .78); g.strokeStyle = '#f2cf3a'; g.setLineDash([2, 4]); g.lineWidth = 3; g.beginPath(); g.arc(x + w * .043, y + h * .3, h * .13, 0, 7); g.stroke(); g.setLineDash([])
  g.fillStyle = '#17181a'; g.font = `bold ${h * .8}px "DIN Condensed", "Arial Narrow", Arial`; g.fillText(t, x + w / 2, y + h * .56, w * .78)
}
/** Paint only the painted parts; on moving cars wheels roll and steer */
function paintwork(m: THREE.MeshPhysicalMaterial, moving: boolean) {
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `
#if defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )
  diffuseColor.rgb *= mix(vec3(1.), vColor.rgb, texture2D(roughnessMap, vRoughnessMapUv).r);
#endif`)
    if (moving) s.vertexShader = 'attribute vec4 aWheel; attribute vec2 aMove;\nvec3 wheel(vec3 v) { float a = -aMove.x / aWheel.y, c = cos(a), n = sin(a); v = vec3(v.x, c * v.y - n * v.z, n * v.y + c * v.z); if (aWheel.w > 1.5) { c = cos(aMove.y); n = sin(aMove.y); v = vec3(c * v.x - n * v.z, v.y, n * v.x + c * v.z); } return v; }\n' + s.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nif (aWheel.w > .5) objectNormal = wheel(objectNormal);').replace('#include <begin_vertex>', '#include <begin_vertex>\nif (aWheel.w > .5) transformed = wheel(position - aWheel.xyz) + aWheel.xyz;')
  }
  m.customProgramCacheKey = () => 'car' + moving; return m
}
/** Lamps: which triangle belongs to headlight, tail light, left and right indicator comes from the model; how bright each is comes from the driver */
function lamps(m: THREE.MeshStandardMaterial) {
  m.onBeforeCompile = s => { s.vertexShader = 'attribute vec4 aLamp, aOn; varying float vOn, vTurn;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvTurn = dot(aLamp.zw, aOn.zw); vOn = dot(aLamp.xy, aOn.xy) * (1. - step(.5, vTurn));'); s.fragmentShader = 'varying float vOn, vTurn;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += (diffuseColor.rgb + .06 * diffuseColor.rgb / max(max(diffuseColor.r, diffuseColor.g), .02)) * vOn + vec3(1., .3, .015) * (.35 + .65 * max(diffuseColor.r, diffuseColor.g)) * vTurn * 1.1;') }
  m.customProgramCacheKey = () => 'lamps'; return m
}
export async function loadCars(): Promise<Record<Kind, CarShape>> {
  const get = async (u: string) => { const r = await fetch('cars/' + u); if (!r.ok) throw new Error(u + ' ' + r.status); return r }, pic = (u: string) => new THREE.ImageLoader().loadAsync('cars/' + u)
  const map = new THREE.Texture(await pic('lamps.webp')); map.flipY = false; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; map.needsUpdate = true
  const lens = new THREE.MeshStandardMaterial({ map, roughness: .12, metalness: .1, envMapIntensity: 1.2, side: THREE.DoubleSide }), lensOn = lamps(new THREE.MeshStandardMaterial({ map, roughness: .12, metalness: .1, envMapIntensity: 1.2, side: THREE.DoubleSide })), glass = new THREE.MeshStandardMaterial({ color: 0x0b1013, metalness: .35, roughness: .05, transparent: true, opacity: .72, envMapIntensity: 1.3 })
  type Part = { v: number; n: number; p: number; q: number; u: number; i: number; e?: number }
  const all = await Promise.all(KINDS.map(async k => {
    const [meta, bin, img, orm] = await Promise.all([get(k + '.json').then(r => r.json() as Promise<{ len: number; w: number; lods: Record<CarPart, Part>[] }>), get(k + '.bin').then(unpacked), pic(k + '.webp'), pic(k + '_m.webp')])
    const geo = (d: Part, part: CarPart) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(bin, d.p, d.v * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(bin, d.q, d.v * 4), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(bin, d.u, d.v * 2), 2, true)); if (d.e !== undefined) g.setAttribute(part === 'lens' ? 'aLamp' : 'aWheel', new THREE.BufferAttribute(new Float32Array(bin, d.e, d.v * 4), 4)); g.setIndex(new THREE.BufferAttribute(d.v > 65535 ? new Uint32Array(bin, d.i, d.n) : new Uint16Array(bin, d.i, d.n), 1)); return g }
    const set = (l: Record<CarPart, Part>) => Object.fromEntries(CAR_PARTS.map(p => [p, geo(l[p], p)])) as Record<CarPart, THREE.BufferGeometry>
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d')!; g.drawImage(img, 0, 0); plate(g, PLATES[k], 1536, 912, 512, 112)
    const t = new THREE.CanvasTexture(c), o = new THREE.Texture(orm); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; o.needsUpdate = true; t.flipY = o.flipY = false
    const mk = (moving: boolean) => paintwork(new THREE.MeshPhysicalMaterial({ map: t, roughnessMap: o, metalnessMap: o, roughness: 1, metalness: 1, clearcoat: 1, clearcoatMap: o, clearcoatRoughness: .05, side: THREE.DoubleSide, shadowSide: THREE.BackSide }), moving)
    return [k, { near: set(meta.lods[0]), far: set(meta.lods[1]), len: meta.len, w: meta.w, mats: { body: mk(false), lens, glass }, moving: { body: mk(true), lens: lensOn, glass } }] as const }))
  return Object.fromEntries(all) as unknown as Record<Kind, CarShape>
}
