import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { canvas, rng } from './textures.ts'
import { hexa, merge } from './carmodel.ts'
import { SPEC, type Car } from './physics.ts'
import { START } from './quality.ts'
/** Without a graphics card round things get fewer corners */
const few = (n: number, m: number) => START.tier === 'min' ? m : n
// Interiors, left-hand drive: a third-generation Panda, a small classic, and a modern dashboard that each of the other cars fills in its own way (garage.ts). Frame: x right, y up, -z forward, metres, origin on the ground under the centre of mass.

export interface Switches { belt: boolean; key: 0 | 1; lights: 0 | 1 | 2; high: boolean; signal: -1 | 0 | 1; hazard: boolean; wipers: 0 | 1 | 2 | 3; washer: number; fogR: boolean; demist: boolean; ac: boolean; fan: number; radio: boolean; volume: number; lamp: boolean; visor: boolean; winL: number; winR: number; winLt: number; winRt: number; horn: boolean; city: boolean }
export interface Hit { id: string; label: () => string; down?: () => void; up?: () => void; drag?: (dx: number, dy: number) => void; wheel?: (d: number) => void; meshes: THREE.Mesh[] }
export interface CabinEvents { sound(name: string, v?: number): void; grind(): void; message(t: string): void; media(d: number): void }
export const EYE = new THREE.Vector3(-0.36, 1.235, 0.24)
/** Where each gear sits: column and up or down. With six gears reverse is far left. */
export const GATE: Record<number, [number, number]> = {}
export function gate(top: number) { for (const k of Object.keys(GATE)) delete GATE[+k]; Object.assign(GATE, { 0: [0, 0], 1: [-1, 1], 2: [-1, -1], 3: [0, 1], 4: [0, -1], '-1': top > 5 ? [-2, 1] : [1, -1] }, top > 4 ? { 5: [1, 1] } : {}, top > 5 ? { 6: [1, -1] } : {}) }
gate(5)
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

export class Cabin {
  group = new THREE.Group(); hits: Hit[] = []; seat = 0
  sw: Switches = { belt: false, key: 0, lights: 0, high: false, signal: 0, hazard: false, wipers: 0, washer: 0, fogR: false, demist: false, ac: false, fan: 1, radio: false, volume: .5, lamp: false, visor: false, winL: 0, winR: 0, winLt: 0, winRt: 0, horn: false, city: false }
  mirrors: { mesh: THREE.Mesh; holder: THREE.Group; rt: THREE.WebGLRenderTarget; cam: THREE.PerspectiveCamera; pos: THREE.Vector3; aim: THREE.Vector3; yaw: number; pitch: number; name: string }[] = []
  pedalMouse = { clutch: 0, brake: 0, throttle: 0 }; keyHeld = 0; cranking = false; lever = { x: 0, y: 0, drag: false }; blink = false
  hood = new THREE.Group(); ambient: THREE.PointLight
  private wheel = new THREE.Group(); private lev = new THREE.Group(); private hb = new THREE.Group(); private keyG = new THREE.Group(); private stalkL = new THREE.Group(); private stalkR = new THREE.Group(); private want = { x: 0, y: 0 }; private ped: Record<string, THREE.Group> = {}; private belt!: THREE.Mesh; private tongue!: THREE.Mesh; private visor = new THREE.Group(); private glassL!: THREE.Mesh; private glassR!: THREE.Mesh; private wip: THREE.Group[] = []; private leds: Record<string, THREE.MeshStandardMaterial> = {}; private fanKnob: THREE.Mesh | null = null; private lampM!: THREE.MeshStandardMaterial
  private dial!: CanvasRenderingContext2D; private dialT!: THREE.CanvasTexture; private radioG!: CanvasRenderingContext2D; private radioT!: THREE.CanvasTexture; private rainG!: CanvasRenderingContext2D; private rainT!: THREE.CanvasTexture; rainMesh!: THREE.Mesh
  private blinkT = 0; private wipT = 0; private dialAcc = 0; private test = 0; private wasBlink = false; private needle = [0, 0]; private hbA = 1; private r = rng(1)
  wasParked = true; media = ['', '']; car: Car; ev: CabinEvents
  private M!: Record<string, THREE.MeshStandardMaterial>
  constructor(car: Car, ev: CabinEvents) {
    this.car = car; this.ev = ev; this.ambient = new THREE.PointLight(0xffe2b8, 0, 2.5, 1.6); this.build()
  }
  /** Puts this car's own cabin together, in place of the one before */
  build() {
    const Q = SPEC.look; this.group.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose() }); for (const m of this.mirrors) m.rt.dispose()
    this.group.clear(); this.hits.length = this.mirrors.length = 0; this.wip = []; this.ped = {}; this.leds = {}; for (const k of ['wheel', 'lev', 'hb', 'keyG', 'stalkL', 'stalkR', 'visor', 'hood'] as const) this[k] = new THREE.Group(); this.group.scale.set(...Q.size); this.group.position.y = Q.up; gate(SPEC.top); this.want = { x: 0, y: 0 }; this.lever = { x: 0, y: 0, drag: false }; this.needle = [0, 0]
    const grain = canvas(256, 256, (g, w, h) => { const r = rng(2); g.fillStyle = '#808080'; g.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { const v = 90 + r() * 80 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.arc(r() * w, r() * h, 1 + r() * 1.6, 0, 7); g.fill() } }, false); grain.repeat.set(4, 4); const fine = grain.clone(); fine.repeat.set(13, 13)
    const cloth = canvas(128, 128, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { const v = 190 + ((x * 7 + y * 13) % 5) * 13; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x * 4, y * 4 + (x % 2), 3, 3) } }); cloth.repeat.set(5, 5)
    const weave = canvas(256, 256, (g, w, h) => { const r = rng(4); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); for (let i = 0; i < 14000; i++) { const v = 175 + r() * 80 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(r() * w, r() * h, 1 + r() * 3, 1) } }); weave.repeat.set(3, 3)
    const m = (o: THREE.MeshStandardMaterialParameters, e = .4) => new THREE.MeshStandardMaterial({ envMapIntensity: e, ...o })
    this.M = { dash: m({ color: Q.dash, roughness: .84, bumpMap: fine, bumpScale: .9 }, .3), trim: m({ color: Q.trim, roughness: Q.style === 'panda' ? .5 : .32, bumpMap: grain, bumpScale: Q.style === 'panda' ? .3 : .04 }, .6), black: m({ color: 0x131313, roughness: .65 }, .25), gloss: m({ color: 0x0a0a0a, roughness: .22 }, .3), silver: m({ color: Q.metal, metalness: .85, roughness: .34 }, .8), chrome: m({ color: 0xdfe2e4, metalness: 1, roughness: .1 }, 1), cloth: m({ color: Q.cloth, map: cloth, roughness: 1 }, .22), cloth2: m({ color: Q.cloth2, map: cloth, roughness: 1 }, .22), lining: m({ color: Q.lining, roughness: 1, side: THREE.DoubleSide, map: weave, bumpMap: weave, bumpScale: .5 }, .1), leather: m({ color: 0x181817, roughness: .6, bumpMap: grain, bumpScale: .4 }, .25), rubber: m({ color: 0x0b0b0c, roughness: .95 }), carpet: m({ color: 0x1b1a19, roughness: 1 }, .15), belt: m({ color: 0x1f2023, roughness: .8, side: THREE.DoubleSide }), red: m({ color: 0xb3161b, roughness: .4 }), paint: new THREE.MeshPhysicalMaterial({ color: Q.paint, metalness: .1, roughness: .35, clearcoat: 1, clearcoatRoughness: .05, side: THREE.DoubleSide }) }
    this.ambient.position.set(0, 1.38, .15); this.group.add(this.ambient)
    this.shell(); if (Q.style === 'panda') this.dash(); else if (Q.style === 'classic') this.classic(); else this.modern(); this.column(); this.console(); this.floor(); this.seats(); this.doors(); this.glass(); this.mirror()
    this.group.traverse(o => { if (o instanceof THREE.Mesh) o.receiveShadow = true })
  }
  // ---- helpers
  private add(g: THREE.BufferGeometry, m: THREE.Material, p: THREE.Object3D = this.group, x = 0, y = 0, z = 0) { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); p.add(o); return o }
  private rb(w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, p: THREE.Object3D = this.group, r = .012) { return this.add(START.tier === 'min' && Math.min(w, h, d) < .04 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, few(3, 1), Math.min(r, w / 2.01, h / 2.01, d / 2.01)), m, p, x, y, z) }
  private cyl(r0: number, r1: number, h: number, m: THREE.Material, x: number, y: number, z: number, p: THREE.Object3D = this.group, seg = 28) { return this.add(new THREE.CylinderGeometry(r0, r1, h, seg), m, p, x, y, z) }
  private tube(pts: THREE.Vector3[], r: number, m: THREE.Material, p: THREE.Object3D = this.group) { return this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, r, 10), m, p) }
  private hit(h: Omit<Hit, 'meshes'>, ...meshes: THREE.Mesh[]) { const q = { ...h, meshes }; this.hits.push(q); for (const m of meshes) m.userData.hit = q; return q }
  private zone(w: number, h: number, d: number, x: number, y: number, z: number, p: THREE.Object3D = this.group) { const o = this.add(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, transparent: true, opacity: 0 }), p, x, y, z); o.renderOrder = -1; return o }
  private icon(t: string, w: number, h: number, col = '#e8e8e8', px = 60) { return new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false, color: 0xb0b0b0, map: canvas(256, Math.round(256 * h / w), (g, W, H) => { g.fillStyle = col; g.strokeStyle = col; g.lineWidth = 9; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `bold ${px}px Arial`; if (t === '△') { g.lineWidth = 14; g.lineJoin = 'round'; for (const k of [1, .5]) { g.beginPath(); g.moveTo(W / 2, H / 2 - H * .4 * k); g.lineTo(W / 2 + H * .42 * k, H / 2 + H * .3 * k); g.lineTo(W / 2 - H * .42 * k, H / 2 + H * .3 * k); g.closePath(); g.stroke() } } else g.fillText(t, W / 2, H / 2) }) }) }

  private shell() {
    const g = this.group, M = this.M, Q = SPEC.look, top = Q.roof
    // windscreen pillars, roof rails, rear pillars, in trim inside and paint outside
    for (const s of [-1, 1]) {
      const bar = (a: THREE.Vector3, b: THREE.Vector3, w: number, d: number, m: THREE.Material, out = 0) => { const L = a.distanceTo(b), o = this.add(new RoundedBoxGeometry(w, L, d, few(2, 1), .012), m, g); o.position.copy(a).add(b).multiplyScalar(.5); o.position.x += out * s; o.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()); o.castShadow = true }
      bar(V(.715 * s, .95, -.83), V(.575 * s, 1.455, -.10), .055, .075, M.lining); bar(V(.715 * s, .95, -.83), V(.575 * s, 1.455, -.10), .035, .07, M.paint, .035)
      if (top) { bar(V(.70 * s, .5, .52), V(.58 * s, 1.45, .46), .05, .13, M.lining); bar(V(.70 * s, .9, .52), V(.58 * s, 1.45, .46), .03, .13, M.black, .035)
      bar(V(.70 * s, .92, 1.42), V(.57 * s, 1.43, 1.30), .06, .24, M.lining); bar(V(.70 * s, .92, 1.42), V(.57 * s, 1.43, 1.30), .03, .26, M.paint, .04)
      bar(V(.575 * s, 1.455, -.12), V(.57 * s, 1.445, 1.45), .06, .06, M.lining); bar(V(.6 * s, 1.47, -.12), V(.6 * s, 1.46, 1.5), .04, .06, M.paint, .01) }
      this.rb(.10, .022, 2.5, M.rubber, s * .795, 1.004, .42, g, .009); this.rb(.022, .11, 2.4, M.dash, s * .753, .957, .42, g, .009)
      // outer skin, seen in the door mirrors
      const f = new THREE.Shape([[-1.6, .3], [-1.36, .3], [-1.25, .55], [-.98, .66], [-.70, .55], [-.6, .3], [.98, .3], [1.06, .55], [1.32, .66], [1.6, .55], [1.68, .3], [1.9, .35], [1.92, .9], [1.75, .985], [-.86, .975], [-1.45, .87], [-1.66, .72]].map(([z, y]) => new THREE.Vector2(z, y)))
      const sk = new THREE.ExtrudeGeometry(f, { depth: .02, bevelEnabled: true, bevelSize: .02, bevelThickness: .03, bevelSegments: few(2, 1) }); sk.rotateY(-Math.PI / 2); sk.translate(s * .80, 0, 0); this.add(sk, M.paint).castShadow = true
      for (const z of [-.02, .55]) this.add(new THREE.BoxGeometry(.004, .6, .006), M.rubber, g, s * .835, .67, z === -.02 ? -.66 : .53)
      this.rb(.03, .03, .16, M.black, s * .845, .86, .34); this.rb(.02, .06, 1.9, M.black, s * .845, .52, .1)
    }
    // roof
    if (top) { const rf = new THREE.PlaneGeometry(1.2, 1.7, 12, 12); { const p = rf.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, .035 * (1 - (x / .6) ** 2) - .012 * Math.max(0, -y) ** 2) } rf.computeVertexNormals() } rf.rotateX(-Math.PI / 2)
    this.add(rf, M.lining, g, 0, 1.452, .7); const o = this.add(rf.clone(), M.paint, g, 0, 1.482, .7); o.castShadow = true }
    this.rb(1.16, .035, .09, M.lining, 0, 1.455, -.10)
    // bonnet and cowl
    const H = Q.hood, bn = new THREE.PlaneGeometry(1.44, H.len, 26, 14); { const p = bn.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) / .72, t = (p.getY(i) + H.len / 2) / H.len; p.setZ(i, -.05 * x * x * x * x - .012 * (Math.abs(x) > .55 ? 0 : 1) - H.drop * t * t * t + H.dome * Math.exp(-((Math.abs(x) / .42) ** 4)) * Math.sin(Math.min(1, t * 1.25 + .12) * Math.PI) ** .6); p.setX(i, p.getX(i) * (1 - .1 * t)) } bn.computeVertexNormals() } bn.rotateX(-Math.PI / 2); bn.rotateX(-.045); this.hood.add(this.add(bn, M.paint, this.hood, 0, .985, -.85 - H.len / 2)); g.add(this.hood)
    if (H.stripe !== null) for (const q of [-.13, .13]) { const sg = bn.clone(), p = sg.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) / .72; p.setX(i, q + x * .085) } const src = bn.attributes.position, W = 27; for (let i = 0; i < p.count; i++) { const row = Math.floor(i / W), at = (q + ((i % W) / 26 * 2 - 1) * .061 + .72) / 1.44 * 26, a = Math.floor(at), f = at - a, k = row * W + a; p.setY(i, src.getY(k) * (1 - f) + src.getY(k + 1) * f + .003); p.setZ(i, src.getZ(k)) } sg.computeVertexNormals(); this.add(sg, new THREE.MeshStandardMaterial({ color: H.stripe, roughness: .35, side: THREE.DoubleSide }), this.hood, 0, .985, -.85 - H.len / 2) }
    this.rb(1.42, .03, .14, M.black, 0, .965, -.865); for (let i = 0; i < 26; i++) this.rb(.03, .006, .09, M.rubber, -.62 + i * .05, .982, -.865)
    // tail: boot lid, rear window frame, parcel shelf
    if (!top) { this.rb(1.42, .05, 1.1, M.paint, 0, .945, 1.3, g, .02); this.rb(1.3, .5, .05, M.dash, 0, .7, .76, g, .02); for (const s of [-1, 1]) { const h = this.tube([V(s * .36 - .17, .93, .8), V(s * .36 - .15, 1.12, .8), V(s * .36, 1.17, .8), V(s * .36 + .15, 1.12, .8), V(s * .36 + .17, .93, .8)], .019, M.silver); h.castShadow = true } this.rb(1.1, .2, .008, new THREE.MeshStandardMaterial({ color: 0x9fb8b0, transparent: true, opacity: .16, roughness: .05, depthWrite: false }), 0, 1.02, .8) }
    if (top) { this.rb(1.3, .62, .06, M.lining, 0, .67, 1.72); this.rb(1.36, .62, .05, M.paint, 0, .66, 1.79); this.rb(1.18, .09, .08, M.lining, 0, 1.42, 1.52); this.rb(1.2, .06, .1, M.paint, 0, 1.455, 1.58)
    for (const s of [-1, 1]) { const q = hexa([[s * .60 - .09, .96, 1.62], [s * .60 + .09, .96, 1.62], [s * .60 + .09, .96, 1.80], [s * .60 - .09, .96, 1.80], [s * .53 - .06, 1.44, 1.42], [s * .53 + .06, 1.44, 1.42], [s * .53 + .06, 1.44, 1.58], [s * .53 - .06, 1.44, 1.58]]); this.add(q, M.lining); const w = this.rb(.03, .5, .3, M.lining, s * .645, 1.2, 1.5); w.rotation.z = s * .25 }
    this.rb(1.24, .025, .48, M.dash, 0, .93, 1.42) }
    // sun visor and ceiling lamp
    this.visor.position.set(-.33, 1.44, -.13); g.add(this.visor); const vz = this.rb(.36, .015, .14, M.lining, 0, -.006, .075, this.visor); this.hit({ id: 'visor', label: () => this.sw.visor ? 'Parasole: alza' : 'Parasole: abbassa', down: () => { this.sw.visor = !this.sw.visor; this.ev.sound('click') } }, vz); const v2 = this.rb(.36, .015, .14, M.lining, .33, 1.434, -.055); v2.name = 'visorR'
    this.lampM = new THREE.MeshStandardMaterial({ color: 0xe8e4da, roughness: .4, emissive: 0xffd9a0, emissiveIntensity: 0 }); this.rb(.2, .02, .1, M.dash, 0, 1.467, .06); const lp = this.rb(.13, .012, .06, this.lampM, 0, 1.455, .06); this.hit({ id: 'lamp', label: () => 'Luce interna: ' + (this.sw.lamp ? 'spegni' : 'accendi'), down: () => { this.sw.lamp = !this.sw.lamp; this.ev.sound('click') } }, lp)
  }
  private dash() {
    const M = this.M, g = this.group
    const prof = (pts: number[][], w: number, m: THREE.Material, x: number, bev = .02) => { const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]); s.splineThru(pts.slice(1).map(([a, b]) => new THREE.Vector2(a, b))); s.closePath(); const e = new THREE.ExtrudeGeometry(s, { depth: w - bev * 2, bevelEnabled: true, bevelSize: bev, bevelThickness: bev, bevelSegments: few(3, 1), curveSegments: few(22, 5) }); e.translate(0, 0, -(w - bev * 2) / 2); e.rotateY(-Math.PI / 2); return this.add(e, m, g, x) }
    prof([[-.86, .955], [-.7, .985], [-.5, .98], [-.40, .955], [-.375, .92], [-.385, .88], [-.42, .70], [-.52, .58], [-.8, .56]], 1.43, M.dash, 0)
    // coloured fascia band with the shelf above the glovebox
    this.rb(.60, .13, .03, M.trim, .41, .865, -.375, g, .025); this.rb(.54, .02, .06, M.dash, .41, .795, -.375)
    this.rb(.52, .15, .03, M.dash, .42, .69, -.405, g, .02); this.rb(.1, .018, .02, M.black, .42, .735, -.388)
    this.rb(.60, .12, .03, M.trim, -.41, .875, -.40, g, .025)
    for (const [x, y, z] of [[-.63, .90, -.352], [.63, .90, -.352], [-.064, .933, -.318], [.064, .933, -.318]]) { this.rb(.112, .078, .03, M.black, x, y, z, g, .018); this.rb(.1, .064, .03, M.rubber, x, y, z + .003, g, .012); this.rb(.006, .05, .02, M.black, x, y, z + .016, g, .002); this.rb(.014, .012, .012, M.silver, x, y, z + .026, g, .003); for (let i = 0; i < 5; i++) { const b = this.rb(.096, .004, .02, M.dash, x, y - .024 + i * .012, z + .014, g, .0015); b.rotation.x = .3 } }
    // instrument pod
    prof([[-.56, .97], [-.50, 1.045], [-.40, 1.086], [-.318, 1.080], [-.326, 1.068], [-.38, 1.058], [-.42, .97]], .40, M.dash, -.36, .016)
    for (const s of [-1, 1]) this.rb(.022, .15, .13, M.dash, -.36 + s * .188, 1.0, -.355, g, .01)
    const c = document.createElement('canvas'); c.width = 1280; c.height = 480; this.dial = c.getContext('2d')!; this.dialT = new THREE.CanvasTexture(c); this.dialT.colorSpace = THREE.SRGBColorSpace; this.dialT.anisotropy = 8
    const face = this.add(new THREE.PlaneGeometry(.352, .132), new THREE.MeshBasicMaterial({ map: this.dialT, toneMapped: false }), g, -.36, .99, -.338); face.rotation.x = -.3
    // centre stack
    this.rb(.27, .37, .07, M.gloss, 0, .80, -.352, g, .03); this.rb(.285, .385, .05, M.silver, 0, .80, -.360, g, .035); this.stack(0)
  }
  /** Radio, buttons and air: the same switches in every car, `dy` lower or higher. `screen`: where the radio's display is when it is not above its buttons. */
  private stack(dy: number, screen: { w: number; y: number; z: number; tilt: number } | null = null, plain = false, F = -.316) {
    const M = this.M, g = this.group, S = this.sw
    const rc = document.createElement('canvas'); rc.width = 512; rc.height = 128; this.radioG = rc.getContext('2d')!; this.radioT = new THREE.CanvasTexture(rc); this.radioT.colorSpace = THREE.SRGBColorSpace
    const SW = screen?.w || .14, sy = screen?.y || .846 + dy, sz = screen?.z || F, face = this.add(new THREE.PlaneGeometry(SW, SW / 4), new THREE.MeshBasicMaterial({ map: this.radioT, toneMapped: false }), g, 0, sy, sz); face.rotation.x = screen?.tilt || 0
    if (!plain) this.rb(.155, .004, .006, M.rubber, 0, .884 + dy, F, g, .001); if (!plain) for (let i = 0; i < 6; i++) { const b = this.rb(.0225, .013, .008, M.black, -.0625 + i * .025, .8715 + dy, F + .002, g, .003); this.add(new THREE.PlaneGeometry(.02, .011), this.icon(String(i + 1), .02, .011, undefined, 84), b, 0, 0, .0043) }
    const vol = this.cyl(.016, .018, .022, M.silver, -.1, .845 + dy, F + .008); vol.rotation.x = Math.PI / 2; this.hit({ id: 'radio', label: () => this.sw.radio ? `Spegni la radio (rotella: volume ${Math.round(this.sw.volume * 100)}%)` : 'Accendi la radio', down: () => { this.sw.radio = !this.sw.radio; this.ev.sound('click') }, wheel: d => { this.sw.volume = Math.max(0, Math.min(1, this.sw.volume - d * .08)) } }, vol)
    const v2 = this.cyl(.016, .018, .022, M.silver, .1, .845 + dy, F + .008); v2.rotation.x = Math.PI / 2; this.hit({ id: 'tune', label: () => 'Stazione o brano successivo (rotella per scorrere)', down: () => { this.sw.radio = true; this.ev.media(1); this.ev.sound('click') }, wheel: d => { this.ev.media(d > 0 ? 1 : -1) } }, v2)
    const scr = this.add(new THREE.PlaneGeometry(SW, SW / 4), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }), g, 0, sy, sz + .0008); scr.rotation.x = screen?.tilt || 0; this.hit({ id: 'source', label: () => 'Passa dalla radio ai tuoi brani', down: () => { this.sw.radio = true; this.ev.media(0); this.ev.sound('click') } }, scr)
    const btn = (id: string, name: string, t: string, x: number, y: number, get: () => boolean, set: () => void, w = .038, h = .021, col?: string, px?: number) => { const b = this.rb(w, h, .014, id === 'hazard' ? M.red : M.black, x, y, F + .004, g, .005); const ic = this.add(new THREE.PlaneGeometry(w * .9, h * .9), this.icon(t, w, h, col, px), b, 0, 0, .0078); const lm = new THREE.MeshStandardMaterial({ color: 0x221100, emissive: 0xffa020, emissiveIntensity: 0 }); this.leds[id] = lm; this.add(new THREE.BoxGeometry(w * .35, .0018, .002), lm, b, 0, -h * .36, .0078); this.hit({ id, label: () => `${name}: ${get() ? 'spegni' : 'accendi'}`, down: () => { set(); b.position.z = F - .001; this.ev.sound('click') }, up: () => { b.position.z = F + .004 } }, b, ic) }
    if (plain) { btn('hazard', 'Quattro frecce', '△', 0, .795 + dy, () => S.hazard, () => S.hazard = !S.hazard, .034, .022, '#fff'); this.fanKnob = null; return }
    if (SPEC.id === 'panda') btn('city', 'Sterzo City (volante più leggero)', 'CITY', -.1, .795 + dy, () => S.city, () => S.city = !S.city, .04, .022, undefined, 84)
    btn('fogR', 'Retronebbia', 'NEB', -.054, .795 + dy, () => S.fogR, () => S.fogR = !S.fogR, .04, .022, '#ffb347', 84)
    btn('hazard', 'Quattro frecce', '△', 0, .795 + dy, () => S.hazard, () => S.hazard = !S.hazard, .05, .028, '#fff')
    btn('demist', 'Lunotto termico', 'LUN.', .054, .795 + dy, () => S.demist, () => S.demist = !S.demist, .04, .022, undefined, 78)
    btn('ac', 'Aria condizionata', 'A/C', .1, .795 + dy, () => S.ac, () => S.ac = !S.ac, .04, .022, undefined, 90)
    for (const [i, x] of [-.085, 0, .085].entries()) { const k = this.cyl(.024, .027, .024, M.black, x, .742 + dy, F + .01); k.rotation.x = Math.PI / 2; const ring = this.add(new THREE.TorusGeometry(.028, .002, few(8, 6), few(32, 30)), M.silver, g, x, .742 + dy, F + .003); ring.name = 'ring'; this.add(new THREE.BoxGeometry(.003, .002, .02), new THREE.MeshBasicMaterial({ color: 0xffffff }), k, 0, .0125, -.012)
      if (i === 1) { this.fanKnob = k; this.hit({ id: 'fan', label: () => `Ventola ${S.fan} (clic per cambiare)`, down: () => { S.fan = (S.fan + 1) % 5; this.ev.sound('click') }, wheel: d => { S.fan = Math.max(0, Math.min(4, S.fan - Math.sign(d))) } }, k) } }
  }
  private profile(pts: number[][], w: number, m: THREE.Material, x: number, bev = .02) { const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]); s.splineThru(pts.slice(1).map(([a, b]) => new THREE.Vector2(a, b))); s.closePath(); const e = new THREE.ExtrudeGeometry(s, { depth: w - bev * 2, bevelEnabled: true, bevelSize: bev, bevelThickness: bev, bevelSegments: few(3, 1), curveSegments: few(22, 5) }); e.translate(0, 0, -(w - bev * 2) / 2); e.rotateY(-Math.PI / 2); return this.add(e, m, this.group, x) }
  private dialFace(w: number, h: number, pw: number, ph: number, y: number, z: number, tilt: number) { const c = document.createElement('canvas'); c.width = pw; c.height = ph; this.dial = c.getContext('2d')!; this.dialT = new THREE.CanvasTexture(c); this.dialT.colorSpace = THREE.SRGBColorSpace; this.dialT.anisotropy = 8; const f = this.add(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: this.dialT, toneMapped: false }), this.group, -.36, y, z); f.rotation.x = tilt; return f }
  /** A round air vent with a metal ring */
  private vent(x: number, y: number, z: number, r = .043) { const M = this.M, g = this.group, b = this.cyl(r, r, .03, M.black, x, y, z); b.rotation.x = Math.PI / 2; this.add(new THREE.TorusGeometry(r, .0042, few(12, 6), few(40, 30)), M.silver, g, x, y, z + .016); for (let i = -2; i <= 2; i++) this.rb(2 * Math.sqrt(r * r - (i * r * .36) ** 2) - .008, .0032, .012, M.dash, x, y + i * r * .36, z + .013, g, .001); this.cyl(.008, .008, .01, M.silver, x, y, z + .02).rotation.x = Math.PI / 2 }
  /** Small classic: a painted steel dashboard, one round clock, a shelf, a few switches */
  private classic() {
    const M = this.M, g = this.group, steel = new THREE.MeshPhysicalMaterial({ color: SPEC.look.paint, roughness: .34, clearcoat: 1, clearcoatRoughness: .08, envMapIntensity: .7 })
    this.profile([[-.86, .955], [-.66, .985], [-.47, .985], [-.405, .955], [-.392, .90], [-.40, .84], [-.43, .815], [-.6, .80], [-.86, .80]], 1.43, steel, 0, .012); this.rb(1.42, .022, .05, M.black, 0, .984, -.44, g, .011)
    this.rb(1.4, .012, .24, M.dash, 0, .70, -.45, g, .005); this.rb(1.4, .05, .012, M.trim, 0, .718, -.335, g, .005); for (const x of [-.5, 0, .5]) this.rb(.012, .1, .02, M.silver, x, .76, -.42, g, .003)
    this.rb(1.0, .008, .006, M.chrome, .2, .868, -.383, g, .002)
    const pod = this.cyl(.102, .108, .1, M.trim, -.36, 1.012, -.378, g, 40); pod.rotation.x = Math.PI / 2 - .3; const f = this.dialFace(.178, .178, 512, 512, 1.0268, -.3295, -.3); f.geometry.dispose(); f.geometry = new THREE.CircleGeometry(.092, 48); const ring = this.add(new THREE.TorusGeometry(.094, .0062, few(14, 6), few(60, 30)), M.chrome, g, -.36, 1.0268, -.3285); ring.rotation.x = -.3
    this.vent(-.66, .90, -.392, .03); this.vent(.66, .90, -.392, .03)
    for (const [i, n] of ['LUCI', 'QUADRO', 'TERGI'].entries()) { const x = -.135 + i * .045; this.cyl(.009, .009, .012, M.chrome, x, .905, -.386).rotation.x = Math.PI / 2; const t = this.cyl(.0035, .005, .03, M.black, x, .908, -.37); t.rotation.x = 1.2; this.add(new THREE.PlaneGeometry(.034, .009), this.icon(n, .034, .009, '#26282a', 58), g, x, .882, -.3795) }
    this.rb(.22, .10, .05, M.gloss, .0, .80, -.385, g, .01); this.stack(-.018, { w: .12, y: .826, z: -.3585, tilt: 0 }, true, -.352)
    this.rb(.15, .055, .006, M.chrome, .43, .915, -.386, g, .003); this.rb(.142, .047, .006, steel, .43, .915, -.384, g, .003)
  }
  /** Modern dashboard: soft top, a band across, two clocks under a hood, a screen in the middle */
  private modern() {
    const M = this.M, g = this.group, Q = SPEC.look, round = Q.vents === 'round', wide = SPEC.id === 'suv', carbon = SPEC.id === 'coupe'
    this.profile(wide ? [[-.86, .96], [-.7, 1.0], [-.5, 1.0], [-.41, .975], [-.375, .93], [-.38, .86], [-.42, .68], [-.52, .56], [-.8, .54]] : [[-.86, .95], [-.7, .975], [-.52, .97], [-.43, .945], [-.385, .90], [-.375, .85], [-.43, .70], [-.52, .58], [-.8, .56]], 1.43, M.dash, 0)
    if (carbon) { const t = canvas(64, 64, (c, w, h) => { c.fillStyle = '#17181a'; c.fillRect(0, 0, w, h); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const k = (x + y) % 4 < 2; c.fillStyle = k ? '#2c2e31' : '#101113'; c.fillRect(x * 8, y * 8, 7, 7) } }); t.repeat.set(9, 2); M.trim = new THREE.MeshPhysicalMaterial({ map: t, roughness: .3, clearcoat: 1, clearcoatRoughness: .05 }) }
    if (wide) { const t = canvas(512, 64, (c, w, h) => { const r = rng(6); c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { const y = r() * h, v = 150 + r() * 90 | 0; c.strokeStyle = `rgba(${v},${v - 25},${v - 45},.55)`; c.lineWidth = .6 + r() * 1.8; c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(w * .3, y + r() * 9 - 4, w * .7, y + r() * 9 - 4, w, y + r() * 5 - 2); c.stroke() } }); M.trim.map = t; M.trim.needsUpdate = true }
    // the band across, with a thin line of metal under it
    this.rb(.55, .066, .028, M.trim, .43, .862, -.35, g, .012); this.rb(.12, .066, .028, M.trim, -.635, .862, -.35, g, .012); this.rb(.55, .005, .03, M.silver, .43, .827, -.348, g, .002); this.rb(.52, .15, .03, M.dash, .43, .70, -.402, g, .02); this.rb(.09, .016, .02, M.black, .43, .748, -.386)
    for (const [x, y, z] of [[-.63, .932, -.362], [.63, .932, -.362], [-.115, .905, -.345], [.115, .905, -.345]]) if (round) this.vent(x, y, z, Math.abs(x) < .2 ? .034 : .042); else { const w = Math.abs(x) < .2 ? .05 : .115; this.rb(w, .056, .03, M.black, x, y, z, g, .012); this.rb(w + .008, .064, .02, M.silver, x, y, z - .004, g, .014); for (let i = 0; i < 4; i++) this.rb(w - .014, .004, .02, M.dash, x, y - .0165 + i * .011, z + .012, g, .0015).rotation.x = .3; this.rb(.008, .012, .012, M.silver, x, y, z + .024, g, .003) }
    // clocks: a long hood, or two deep tunnels in the sporty ones
    this.profile([[-.56, .96], [-.50, 1.04], [-.40, 1.080], [-.305, 1.076], [-.314, 1.062], [-.38, 1.052], [-.42, .96]], .42, M.dash, -.36, .016); for (const s of [-1, 1]) this.rb(.02, .15, .14, M.dash, -.36 + s * .197, .995, -.35, g, .01); this.dialFace(.352, .132, 1280, 480, .987, -.338, -.3)
    if (round) for (const s of [-1, 1]) { const r = this.add(new THREE.TorusGeometry(.0585, .0042, few(12, 6), few(48, 30)), M.silver, g, -.36 + s * .1114, .987, -.334); r.rotation.x = -.3 }
    // screen
    const w = wide ? .27 : round ? .19 : .24, h = wide ? .125 : .105, y = wide ? 1.045 : 1.01, z = -.395; const f = this.rb(w, h, .014, M.gloss, 0, y, z, g, .008); f.rotation.x = -.12; const ic = this.add(new THREE.PlaneGeometry(w * .94, h * .36), new THREE.MeshBasicMaterial({ toneMapped: false, map: canvas(512, 90, (c, W, H) => { c.fillStyle = '#070b10'; c.fillRect(0, 0, W, H); for (const [i, n] of ['MAPPE', 'TELEFONO', 'MEDIA', 'AUTO'].entries()) { c.fillStyle = i === 2 ? '#23405e' : '#141c26'; c.beginPath(); c.roundRect(8 + i * 125, 10, 119, 70, 12); c.fill(); c.fillStyle = '#a9bfd4'; c.font = '600 19px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(n, 67 + i * 125, 46) } }) }), f, 0, -h * .27, .0076); ic.name = 'apps'
    this.rb(.25, .27, .07, M.gloss, 0, .735, -.362, g, .03); this.rb(.262, .282, .05, M.silver, 0, .735, -.369, g, .035); this.stack(-.055, { w: Math.min(w * .94, .22), y: y + h * .17, z: z + .0125, tilt: -.12 })
    // three small clocks turned to the driver
    if (Q.extra) for (const [i, n] of ['OLIO', 'TEMP', 'VOLT'].entries()) { const x = .17 + i * .078, pod = this.cyl(.034, .036, .05, M.dash, x, .985, -.405); pod.rotation.x = Math.PI / 2 - .2; const q = this.add(new THREE.CircleGeometry(.029, 32), new THREE.MeshBasicMaterial({ toneMapped: false, map: canvas(128, 128, (c, W) => { c.fillStyle = '#0b0b0d'; c.fillRect(0, 0, W, W); c.strokeStyle = '#ddd'; c.lineWidth = 3; for (let k = 0; k < 9; k++) { const a = (150 + k * 30) * Math.PI / 180; c.beginPath(); c.moveTo(64 + Math.cos(a) * 54, 64 + Math.sin(a) * 54); c.lineTo(64 + Math.cos(a) * 44, 64 + Math.sin(a) * 44); c.stroke() } c.strokeStyle = '#ffb21e'; c.lineWidth = 5; const a = (235 + i * 22) * Math.PI / 180; c.beginPath(); c.moveTo(64, 64); c.lineTo(64 + Math.cos(a) * 46, 64 + Math.sin(a) * 46); c.stroke(); c.fillStyle = '#ccc'; c.font = 'bold 18px Arial'; c.textAlign = 'center'; c.fillText(n, 64, 104) }) }), g, x, .9895, -.3785); q.rotation.x = -.2; const t = this.add(new THREE.TorusGeometry(.031, .003, few(10, 6), few(36, 30)), M.silver, g, x, .9895, -.379); t.rotation.x = -.2 }
  }
  private column() {
    const M = this.M, g = this.group, tilt = -.42, col = new THREE.Group(); col.position.set(-.36, .945, -.165); col.rotation.x = tilt; g.add(col) // local +z faces the driver
    const sh = this.rb(.115, .10, .2, M.black, 0, -.012, -.13, col, .03); sh.name = 'shroud'
    const w = this.wheel; col.add(w)
    const Q = SPEC.look, WR = Q.wheelR, thin = Q.wheel === 'thin', three = Q.wheel === 'three', rim = thin ? new THREE.MeshStandardMaterial({ color: Q.trim, roughness: .25, envMapIntensity: .7 }) : M.leather; this.add(new THREE.TorusGeometry(WR, thin ? .0095 : three ? .0168 : .0155, few(18, 6), few(72, 30)), rim, w)
    if (!thin) for (const a of three ? [.45, Math.PI - .45] : [.55, Math.PI - .55, Math.PI + 1.0, -1.0]) this.add(new THREE.TorusGeometry(WR, three ? .0195 : .0175, few(14, 6), 12, .42), M.leather, w).rotation.z = a - .21
    if (thin) for (const a of [-.32, Math.PI + .32, -Math.PI / 2]) for (const o of [-.012, .012]) { const l = this.rb(WR - .03, .0055, .0035, M.chrome, Math.cos(a) * WR * .56 - Math.sin(a) * o, Math.sin(a) * WR * .56 + Math.cos(a) * o, -.006, w, .001); l.rotation.z = a }
    else if (three) { for (const s of [-1, 1]) { this.rb(.11, .03, .014, M.black, s * .115, .004, -.012, w, .008); this.rb(.085, .009, .017, M.silver, s * .108, -.012, -.01, w, .004); for (const k of [-1, 1]) this.rb(.012, .009, .02, M.gloss, s * .098 + k * .011, .008, -.005, w, .003) } this.rb(.05, .11, .013, M.silver, 0, -.115, -.013, w, .008); this.rb(.026, .08, .015, M.black, 0, -.11, -.012, w, .006) }
    else for (const s of [-1, 1]) { this.rb(.12, .034, .016, M.black, s * .115, .008, -.012, w, .008); this.rb(.09, .012, .018, M.silver, s * .105, .012, -.009, w, .005); const l = this.rb(.026, .13, .014, M.silver, s * .052, -.105, -.012, w, .007); l.rotation.z = s * .38 }
    const hs = new THREE.Shape(); hs.moveTo(-.06, .05); hs.quadraticCurveTo(0, .064, .06, .05); hs.quadraticCurveTo(.079, .044, .075, .02); hs.quadraticCurveTo(.066, -.035, .045, -.058); hs.quadraticCurveTo(0, -.074, -.045, -.058); hs.quadraticCurveTo(-.066, -.035, -.075, .02); hs.quadraticCurveTo(-.079, .044, -.06, .05)
    if (thin || three) hs.curves.length = 0, hs.setFromPoints(Array.from({ length: 41 }, (_, i) => new THREE.Vector2(Math.cos(i / 20 * Math.PI) * (thin ? .034 : .055), Math.sin(i / 20 * Math.PI) * (thin ? .034 : .052))))
    const hub = this.add(new THREE.ExtrudeGeometry(hs, { depth: .022, bevelEnabled: true, bevelSize: .011, bevelThickness: .012, bevelSegments: few(6, 1), curveSegments: few(14, 5) }).translate(0, 0, -.016), thin ? rim : SPEC.look.style === 'panda' ? M.dash : M.black, w, 0, -.004, .004), seam = this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hs.getPoints(10).map(p => V(p.x * .93, p.y * .93, .0182)), true), 90, .0007, 5, true), M.rubber, hub); seam.name = 'seam'
    const badge = this.cyl(.0165, .0165, .003, SPEC.id === 'panda' ? M.red : M.silver, 0, .008, .0225, w); badge.rotation.x = Math.PI / 2; this.add(new THREE.TorusGeometry(.0175, .0024, few(10, 6), few(40, 30)), M.chrome, w, 0, .008, .0235)
    const word = (t: string, W: number, H: number, x: number, y: number, z: number, p: THREE.Object3D) => this.add(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ color: 0x8d8d8a, transparent: true, depthWrite: false, roughness: .7, map: canvas(256, 64, (g, w, h) => { g.fillStyle = '#fff'; g.font = 'bold 40px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, w / 2, h / 2) }) }), p, x, y, z); if (!thin) { word('AIRBAG', .034, .0085, 0, three ? -.036 : -.047, .0196, hub); if (SPEC.id === 'panda') word('AIRBAG', .05, .0125, .63, .822, -.3588, this.group) }
    if (!thin) { const st: THREE.BufferGeometry[] = []; for (let i = 0; i < 150; i++) { const a = i / 150 * 6.2832; st.push(new THREE.BoxGeometry(.0046, .0011, .0011).rotateZ(a + Math.PI / 2 + .35).translate(Math.cos(a) * (WR - .0125), Math.sin(a) * (WR - .0125), .0098)) } this.add(merge(st), new THREE.MeshStandardMaterial({ color: three ? Q.cloth2 : 0x8c8a84, roughness: .9 }), w) }
    this.hit({ id: 'horn', label: () => 'Clacson (tieni premuto)', down: () => { this.sw.horn = true; hub.position.z = .001 }, up: () => { this.sw.horn = false; hub.position.z = .004 } }, hub, badge)
    // stalks: left = indicators and lights, right = wipers
    const stalk = (G: THREE.Group, s: number) => { G.position.set(s * .055, .012, -.06); col.add(G); const a = this.cyl(.008, .0065, .1, M.black, s * .055, 0, 0, G); a.rotation.z = Math.PI / 2; const b = this.cyl(.0125, .0125, .045, M.black, s * .122, 0, 0, G); b.rotation.z = Math.PI / 2; const c = this.cyl(.0135, .0135, .024, M.dash, s * .158, 0, 0, G); c.rotation.z = Math.PI / 2; const st = this.cyl(.0137, .0137, .004, M.silver, s * .144, 0, 0, G); st.rotation.z = Math.PI / 2; return { up: this.zone(.095, .035, .05, s * .095, .02, 0, G), dn: this.zone(.095, .035, .05, s * .095, -.02, 0, G), tip: this.zone(.036, .05, .05, s * .163, 0, 0, G) } }
    const S = this.sw, L = stalk(this.stalkL, -1), R = stalk(this.stalkR, 1)
    this.hit({ id: 'sigR', label: () => S.signal === -1 ? 'Freccia: spegni' : 'Freccia a DESTRA (leva su)', down: () => this.signal(S.signal === -1 ? 0 : 1) }, L.up); this.hit({ id: 'sigL', label: () => S.signal === 1 ? 'Freccia: spegni' : 'Freccia a SINISTRA (leva giù)', down: () => this.signal(S.signal === 1 ? 0 : -1) }, L.dn)
    this.hit({ id: 'lights', label: () => `Luci: ${['spente', 'posizione', 'anabbaglianti'][S.lights]} (clic per girare, rotella: ${S.high ? 'spegni' : 'accendi'} abbaglianti)`, down: () => this.nextLights(), wheel: () => { S.high = !S.high; this.ev.sound('click') } }, L.tip)
    this.hit({ id: 'wipUp', label: () => `Tergicristalli: ${['spenti', 'intermittenti', 'lenti', 'veloci'][S.wipers]} (clic: meno)`, down: () => { S.wipers = Math.max(0, S.wipers - 1) as 0; this.ev.sound('click') } }, R.up); this.hit({ id: 'wipDn', label: () => `Tergicristalli: ${['spenti', 'intermittenti', 'lenti', 'veloci'][S.wipers]} (clic: più)`, down: () => { S.wipers = Math.min(3, S.wipers + 1) as 0; this.ev.sound('click') } }, R.dn); this.hit({ id: 'wash', label: () => 'Lavavetri', down: () => { S.washer = 1.6; this.ev.sound('wash') } }, R.tip)
    // ignition
    this.keyG.position.set(-.235, .872, -.262); g.add(this.keyG); this.keyG.rotation.y = .35; const br = this.cyl(.019, .021, .02, M.silver, 0, 0, 0, this.keyG); br.rotation.x = Math.PI / 2; const kk = new THREE.Group(); kk.name = 'turn'; this.keyG.add(kk); this.rb(.004, .012, .03, M.chrome, 0, 0, .02, kk, .001); const kh = this.rb(.013, .036, .04, M.black, 0, 0, .05, kk, .006); const fob = this.rb(.03, .05, .012, M.red, .002, -.075, .05, this.keyG, .006); const kr = this.add(new THREE.TorusGeometry(.016, .0013, few(8, 6), 24), M.chrome, this.keyG, 0, -.034, .062); kr.rotation.y = 1.2
    this.hit({ id: 'key', label: () => this.car.engineOn ? 'Chiave: clic per spegnere il motore' : S.key ? 'Chiave: TIENI PREMUTO per avviare (clic breve: spegni)' : 'Chiave: clic per accendere il quadro, tieni premuto per avviare', down: () => this.keyDown(), up: () => this.keyUp() }, kh, fob, br, this.zone(.07, .08, .08, 0, 0, .04, this.keyG))
  }
  signal(v: number) { this.sw.signal = v as 0; this.ev.sound('stalk') }
  nextLights() { this.sw.lights = (this.sw.lights + 1) % 3 as 0; if (this.sw.lights < 2) this.sw.high = false; this.ev.sound('click') }
  private wasOff = false
  keyDown() { this.keyHeld = .0001; this.wasOff = !this.sw.key; if (this.car.engineOn) { this.sw.key = 0; this.keyHeld = 0; this.ev.sound('key') } else if (!this.sw.key) { this.sw.key = 1; this.test = 3; this.ev.sound('key') } }
  keyUp() { if (!this.keyHeld) return; if (this.keyHeld < .22 && !this.wasOff && !this.car.engineOn) { this.sw.key = 0; this.ev.sound('key') } this.keyHeld = 0; this.cranking = false }
  private console() {
    const M = this.M, g = this.group
    // raised lever console, the Panda's trademark
    const low = SPEC.look.lever === 'floor', bare = SPEC.look.style === 'classic', LY = low ? bare ? .40 : .515 : .62, LZ = low ? -.17 : -.262
    if (low) { if (!bare) { this.rb(.21, .14, .52, M.dash, 0, .43, -.30, g, .03); const t = this.rb(.17, .012, .165, SPEC.look.style === 'modern' ? M.trim : M.gloss, 0, .508, LZ, g, .02); t.name = 'plate'; this.rb(.18, .008, .178, M.silver, 0, .505, LZ, g, .02) } }
    else this.add(hexa([[-.12, .30, -.45], [.12, .30, -.45], [.12, .30, -.14], [-.12, .30, -.14], [-.115, .655, -.36], [.115, .655, -.36], [.115, .60, -.17], [-.115, .60, -.17]]), M.dash)
    if (!low) { const top = this.rb(.17, .012, .165, M.gloss, 0, .636, -.262, g, .02); top.rotation.x = .28; const rg = this.rb(.182, .008, .178, M.silver, 0, .634, -.262, g, .02); rg.rotation.x = .28 }
    this.lev.position.set(0, LY, LZ); if (bare) this.lev.scale.set(.8, 1.7, .8); else if (low && SPEC.look.vents === 'round') this.lev.scale.y = .86; g.add(this.lev)
    const boot = this.add(new THREE.LatheGeometry([[.058, .02], [.05, .03], [.052, .037], [.038, .048], [.04, .055], [.026, .068], [.012, .085]].map(([a, b]) => new THREE.Vector2(a, b)), 24), M.leather, this.lev); boot.scale.z = .95
    this.cyl(.0065, .008, .1, M.chrome, 0, .11, 0, this.lev); const kn = this.add(new THREE.SphereGeometry(.026, few(28, 12), few(20, 8)), bare ? M.black : SPEC.look.vents === 'round' ? M.silver : M.leather, this.lev, 0, .178, 0); kn.scale.set(.95, bare ? .7 : 1.15, .95); this.cyl(.014, .011, .03, M.silver, 0, .146, 0, this.lev)
    const cap = this.add(new THREE.CircleGeometry(.0165, 28), new THREE.MeshBasicMaterial({ toneMapped: false, color: 0xc8c8c8, map: canvas(256, 256, c => { c.fillStyle = '#0c0d0e'; c.fillRect(0, 0, 256, 256); c.strokeStyle = c.fillStyle = '#eee'; c.lineWidth = 7; c.beginPath(); const G = Object.entries(GATE).filter(([n]) => n !== '0'), xs = G.map(([, p]) => p[0]), lo = Math.min(...xs), st = 116 / (Math.max(...xs) - lo), X = (v: number) => 70 + (v - lo) * st; for (const [, [x, y]] of G) { c.moveTo(X(x), 128); c.lineTo(X(x), 128 - y * 46) } c.moveTo(70, 128); c.lineTo(186, 128); c.stroke(); c.font = `bold ${st < 45 ? 36 : 44}px Arial`; c.textAlign = 'center'; c.textBaseline = 'middle'; for (const [n, [x, y]] of G) c.fillText(n === '-1' ? 'R' : n, X(x), 128 - y * 77) }) }), this.lev, 0, .2045, .009); cap.rotation.x = -1.15
    this.hit({ id: 'gear', label: () => `Cambio: ${this.gearName()}. Frizione giù, poi trascina`, down: () => { this.lever.drag = true }, up: () => this.dropLever(), drag: (dx, dy) => this.dragLever(dx, dy) }, kn, cap, this.zone(.075, .1, .075, 0, .165, 0, this.lev))
    // tunnel, cup holders and handbrake
    this.rb(.2, .22, .8, M.dash, 0, .36, .26, g, .04); if (SPEC.look.style !== 'classic') for (const z of low ? [.01, .1] : [-.06, .03]) { const c = this.cyl(.037, .034, .02, M.rubber, 0, .468, z); c.name = 'cup'; const r = this.add(new THREE.TorusGeometry(.038, .003, few(8, 6), 28), M.silver, g, 0, .474, z); r.rotation.x = Math.PI / 2 }
    this.hb.position.set(0, .465, .44); g.add(this.hb); const arm = this.rb(.03, .036, .3, M.black, 0, .02, -.15, this.hb, .014); const grip = this.rb(.036, .042, .13, M.leather, 0, .02, -.26, this.hb, .018); const bt = this.cyl(.008, .008, .02, M.chrome, 0, .02, -.33, this.hb); bt.rotation.x = Math.PI / 2; const bb = this.rb(.06, .05, .12, M.leather, 0, .0, -.03, this.hb, .02)
    this.hit({ id: 'handbrake', label: () => this.hbOn ? 'Freno a mano: abbassa' : 'Freno a mano: tira', down: () => this.toggleHandbrake() }, arm, grip, bt, bb, this.zone(.08, .09, .3, 0, .03, -.2, this.hb))
    // belt buckle
    this.rb(.035, .16, .025, M.black, -.125, .53, .30, g, .008); const bk = this.rb(.03, .02, .02, M.red, -.125, .617, .30, g, .004); this.hit({ id: 'belt', label: () => this.sw.belt ? 'Cintura: slaccia' : 'Cintura: allaccia', down: () => this.toggleBelt() }, bk, this.zone(.08, .11, .08, -.125, .61, .30))
  }
  hbOn = true
  toggleHandbrake() { this.hbOn = !this.hbOn; this.ev.sound(this.hbOn ? 'ratchet' : 'release') }
  toggleBelt() { this.sw.belt = !this.sw.belt; this.ev.sound('belt') }
  gearName(g = this.car.gear) { return g === 0 ? 'folle' : g < 0 ? 'retromarcia' : ['', 'prima', 'seconda', 'terza', 'quarta', 'quinta', 'sesta'][g] }
  // ---- gear lever: follows the H pattern under the mouse
  dragLever(dx: number, dy: number) {
    const L = this.lever, w = this.want, xs = Object.values(GATE).map(p => p[0]), lo = Math.min(...xs), hi = Math.max(...xs); w.x = THREE.MathUtils.clamp(w.x + dx / 42, lo - .25, hi + .25); w.y = THREE.MathUtils.clamp(w.y - dy / 52, -1.15, 1.15)
    const col = Math.max(lo, Math.min(hi, Math.round(w.x)))
    if (Math.abs(L.y) < .28) L.x = w.x; if (Math.abs(w.y) > .28) { L.x += (col - L.x) * .6; if (Math.abs(col - L.x) < .3 || Math.abs(L.y) > .28) L.y = w.y } else L.y = w.y
    if (Math.abs(L.y) >= .28) L.x = Math.round(L.x); L.y = Math.max(-1, Math.min(1, L.y))
    if (Math.abs(L.y) < .3 && this.car.gear) this.engage(0)
    if (Math.abs(L.y) > .72) { const c = Math.round(L.x), at = Object.entries(GATE).find(([, p]) => p[0] === c && p[1] === Math.sign(L.y)), g = at ? +at[0] : null; if (g === null || g !== this.car.gear && !this.engage(g)) { L.y = .5 * Math.sign(L.y); w.y = L.y } }
  }
  dropLever() { this.lever.drag = false; const [x, y] = GATE[this.car.gear]; this.want = { x, y } }
  /** Try to put the gearbox in a gear. Without the clutch it grinds and refuses. */
  engage(g: number) {
    const c = this.car; if (g === c.gear) return true
    if (!c.canShift(g)) { this.ev.grind(); return false }
    if (g === -1 && c.speed > .8 || g > 0 && c.speed < -1.2 && g === 1) { this.ev.grind(); this.ev.message('Ferma l’auto prima di passare da avanti a retromarcia.'); return false }
    c.gear = g; this.ev.sound(g ? 'gear' : 'neutral'); return true
  }
  shiftTo(g: number) { if (GATE[g] && this.engage(g)) { const [x, y] = GATE[g]; this.want = { x, y } } }
  private floor() {
    const M = this.M, g = this.group; this.rb(1.56, .03, 2.9, M.carpet, 0, .2, .4); for (const q of [-1, 1]) { this.rb(.12, .26, 2.75, M.dash, q * .735, .33, .4, g, .02); this.rb(.05, .8, .3, M.dash, q * .735, .56, -.86, g, .01) } const bulk = this.rb(1.5, .7, .03, M.carpet, 0, .42, -.80); bulk.rotation.x = -.2; this.rb(.42, .008, .5, M.rubber, -.36, .22, -.25)
    for (const [id, x, w, h, name] of [['clutch', -.47, .062, .05, 'Frizione'], ['brake', -.36, .07, .05, 'Freno'], ['throttle', -.255, .042, .1, 'Acceleratore']] as const) { const p = new THREE.Group(); p.position.set(x, .60, -.70); g.add(p); this.ped[id] = p; const a = this.rb(.014, .3, .018, M.silver, 0, -.15, .02, p, .005); a.rotation.x = -.12; const pad = this.rb(w, h, .015, M.rubber, 0, id === 'throttle' ? -.29 : -.30, .05, p, .006); pad.rotation.x = -.5; for (let i = 0; i < 3; i++) this.rb(w * .8, .004, .004, M.silver, 0, -.014 + i * .014, .008, pad, .001); this.hit({ id, label: () => `${name} (tieni premuto)`, down: () => { this.pedalMouse[id] = 1 }, up: () => { this.pedalMouse[id] = 0 } }, pad, a) }
  }
  private seats() {
    const M = this.M, g = this.group
    for (const x of [-.36, .36]) { this.rb(.5, .14, .5, M.cloth, x, .40, .28, g, .05); this.rb(.3, .02, .42, M.cloth2, x, .47, .27, g, .01); for (const s of [-1, 1]) this.rb(.08, .12, .46, M.cloth, x + s * .215, .44, .29, g, .035); const b = new THREE.Group(); b.position.set(x, .46, .52); b.rotation.x = .26; g.add(b); this.rb(.47, .60, .11, M.cloth, 0, .29, .03, b, .05); this.rb(.28, .5, .02, M.cloth2, 0, .3, -.028, b, .01); for (const s of [-1, 1]) this.rb(.08, .5, .13, M.cloth, s * .205, .27, .0, b, .04); for (const s of [-1, 1]) this.cyl(.005, .005, .08, M.chrome, s * .05, .61, .03, b); this.rb(.26, .16, .085, M.cloth, 0, .70, .02, b, .035) }
    if (SPEC.look.roof) { this.rb(1.24, .16, .45, M.cloth, 0, .42, 1.0, g, .05); const rb = this.rb(1.24, .5, .11, M.cloth, 0, .70, 1.24, g, .05); rb.rotation.x = .2; for (const x of [-.36, .36]) this.rb(.24, .09, .07, M.cloth, x, 1.0, 1.30, g, .03) }
    // seatbelt: hangs on the pillar, or crosses the chest when buckled
    const strap = (p: THREE.Vector3[]) => { const c = new THREE.CatmullRomCurve3(p), n = 24, v: number[] = []; for (let i = 0; i < n; i++) { const a = c.getPoint(i / n), b = c.getPoint((i + 1) / n), w = V(.0, .013, .024); const q = [a.clone().sub(w), a.clone().add(w), b.clone().add(w), b.clone().sub(w)]; for (const k of [0, 1, 2, 0, 2, 3]) v.push(q[k].x, q[k].y, q[k].z) } const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); ge.computeVertexNormals(); return ge }
    this.belt = this.add(strap([V(-.60, 1.16, .44), V(-.52, 1.06, .30), V(-.36, .86, .20), V(-.2, .68, .20), V(-.125, .62, .29)]), M.belt); this.belt.visible = false
    const hang = this.add(strap([V(-.605, 1.16, .43), V(-.615, .9, .44), V(-.63, .45, .46)]), M.belt); hang.name = 'hang'; this.tongue = this.rb(.012, .05, .04, M.chrome, -.6, .95, .425, g, .004)
    this.rb(.02, .05, .05, M.black, -.605, 1.17, .44); this.hit({ id: 'belt2', label: () => this.sw.belt ? 'Cintura: slaccia' : 'Cintura: tira e allaccia', down: () => this.toggleBelt() }, hang, this.tongue, this.belt, this.zone(.05, .3, .1, -.6, .95, .43))
  }
  private doors() {
    const M = this.M, g = this.group
    for (const s of [-1, 1]) {
      this.rb(.05, .56, 1.28, M.dash, s * .715, .68, -.14, g, .02); this.rb(.05, .56, .9, M.dash, s * .715, .68, 1.0, g, .02); this.rb(.03, .17, .7, M.cloth2, s * .692, .80, -.02, g, .012)
      const arm = this.rb(.07, .045, .46, M.dash, s * .668, .70, -.0, g, .018); arm.name = 'arm'; this.rb(.05, .12, .5, M.black, s * .68, .47, -.1, g, .02); const h = this.rb(.012, .024, .1, M.chrome, s * .678, .86, -.24, g, .006); this.hit({ id: 'door' + s, label: () => 'Maniglia: tieni chiuse le porte mentre guidi', down: () => this.ev.sound('click') }, h)
      const sp = this.cyl(.06, .06, .008, M.black, s * .686, .56, -.42); sp.rotation.z = Math.PI / 2
    }
    // window switches in the driver's armrest
    for (const [i, id, k] of [[0, 'winLt', 'sinistro'], [1, 'winRt', 'destro']] as const) { const b = this.rb(.022, .012, .034, M.black, -.665 + i * .028, .727, -.15, g, .004); this.hit({ id, label: () => `Finestrino ${k}: ${this.sw[id] ? 'chiudi' : 'apri'}`, down: () => { this.sw[id] = this.sw[id] ? 0 : 1; b.rotation.x = .2; this.ev.sound('click') }, up: () => { b.rotation.x = 0 } }, b, this.zone(.027, .03, .04, -.665 + i * .028, .73, -.15)) }
  }
  private glass() {
    const g = this.group, gl = () => new THREE.MeshStandardMaterial({ color: 0x9fb8b0, transparent: true, opacity: .07, roughness: .03, metalness: 0, envMapIntensity: .8, side: THREE.DoubleSide, depthWrite: false })
    const quad = (p: number[][], m: THREE.Material) => { const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute([0, 1, 2, 0, 2, 3].flatMap(i => p[i]), 3)); b.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2)); b.computeVertexNormals(); return this.add(b, m) }
    const ws = [[-.70, .965, -.84], [.70, .965, -.84], [.56, 1.45, -.12], [-.56, 1.45, -.12]]; quad(ws, gl())
    // the black dotted border printed on real windscreens, a tinted strip, and a little dust
    const frit = canvas(2048, 1024, (g, W, H) => { g.clearRect(0, 0, W, H); const r = rng(9), edge = (x: number, y: number) => Math.min(x / W * 1.4 / .05, (W - x) / W * 1.4 / .05, y / H * .87 / .036, (H - y) / H * .87 / .06); g.fillStyle = '#08090a'; const b = [46, 34]; g.fillRect(0, 0, W, 22); g.fillRect(0, H - 52, W, 52); g.fillRect(0, 0, b[0], H); g.fillRect(W - b[0], 0, b[0], H); for (let y = 6; y < H; y += 12) for (let x = 6 + (y / 12 % 2) * 6; x < W; x += 12) { const e = edge(x, y); if (e > .45 && e < 1.5) { g.beginPath(); g.arc(x, y, Math.max(0, 6.4 * (1.5 - e)), 0, 7); g.fill() } } g.fillRect(W / 2 - 95, 0, 190, 90); { const q = g.createLinearGradient(0, H, 0, H * .35); q.addColorStop(0, 'rgba(190,196,200,.13)'); q.addColorStop(1, 'rgba(190,196,200,0)'); g.fillStyle = q; g.fillRect(0, 0, W, H) } const d = g.createLinearGradient(0, 0, 0, 190); d.addColorStop(0, 'rgba(24,44,64,.34)'); d.addColorStop(1, 'rgba(24,44,64,0)'); g.fillStyle = d; g.fillRect(0, 0, W, 190); for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(225,215,195,${.03 + r() * .09})`; g.beginPath(); g.arc(r() * W, r() * H, .6 + r() * 1.7, 0, 7); g.fill() } g.strokeStyle = 'rgba(230,225,210,.045)'; g.lineWidth = 7; for (const [x, L] of [[W * .143, 850], [W * .557, 700]]) for (let k = 0; k < 9; k++) { g.beginPath(); g.arc(x, H - 10, L * (.35 + k * .075), -Math.PI * .93, -.07); g.stroke() } g.fillStyle = 'rgba(240,240,235,.85)'; g.fillRect(W - 210, H - 200, 120, 120); g.fillStyle = '#16407c'; g.fillRect(W - 204, H - 194, 108, 34); g.fillStyle = '#222'; g.font = 'bold 30px Arial'; g.fillText('RCA', W - 182, H - 115) })
    quad(ws.map(([x, y, z]) => [x, y + .001, z + .002]), new THREE.MeshStandardMaterial({ map: frit, transparent: true, depthWrite: false, roughness: .6, envMapIntensity: .3 })).renderOrder = 2
    const c = document.createElement('canvas'); c.width = 1024; c.height = 512; this.rainG = c.getContext('2d')!; this.rainT = new THREE.CanvasTexture(c); this.rainT.colorSpace = THREE.SRGBColorSpace; this.rainMesh = quad(ws.map(([x, y, z]) => [x, y, z + .004]), new THREE.MeshBasicMaterial({ map: this.rainT, transparent: true, depthWrite: false, toneMapped: false })); this.rainMesh.visible = false
    this.glassL = quad([[-.715, .95, -.80], [-.70, .95, .47], [-.585, 1.44, .43], [-.585, 1.44, -.12]], gl()); this.glassR = quad([[.715, .95, -.80], [.70, .95, .47], [.585, 1.44, .43], [.585, 1.44, -.12]], gl())
    if (SPEC.look.roof) { for (const s of [-1, 1]) quad([[s * .70, .95, .58], [s * .70, .95, 1.36], [s * .585, 1.43, 1.24], [s * .585, 1.44, .52]], gl())
    const rw = quad([[-.54, .97, 1.74], [.54, .97, 1.74], [.48, 1.41, 1.53], [-.48, 1.41, 1.53]], gl()); rw.name = 'rear'; const lines: THREE.BufferGeometry[] = []; for (let i = 1; i < 11; i++) { const t = i / 11; const b = new THREE.BoxGeometry(1.02 - t * .1, .0013, .0013); b.translate(0, .97 + .44 * t, 1.735 - .21 * t); lines.push(b) } this.add(merge(lines), new THREE.MeshBasicMaterial({ color: 0x3a2013, transparent: true, opacity: .35 })) }
    // wipers lie on the glass; the pane leans back, so build them in its plane
    const n = V(0, .72, .485).normalize(); void n; for (const [x, L] of [[-.5, .58], [.08, .48]]) { const w = new THREE.Group(); w.position.set(x, .975, -.848); w.rotation.x = -Math.PI / 2 + Math.atan2(.485, .72); const a = new THREE.Group(); w.add(a); this.rb(L, .008, .012, this.M.rubber, L / 2, 0, .018, a, .003); this.rb(L * .5, .012, .008, this.M.black, L * .25, 0, .028, a, .003); g.add(w); a.userData.L = L; this.wip.push(a) }
  }
  private mirror() {
    const M = this.M, mk = (name: string, pos: THREE.Vector3, w: number, h: number, fov: number, aim: THREE.Vector3, px: number) => {
      const holder = new THREE.Group(); holder.position.copy(pos); this.group.add(holder)
      const rt = new THREE.WebGLRenderTarget(px, Math.round(px * h / w), { type: THREE.HalfFloatType, samples: 2 }); rt.texture.wrapS = THREE.RepeatWrapping; rt.texture.repeat.x = -1; rt.texture.offset.x = 1
      const mesh = this.rounded(w, h, Math.min(w, h) * .28, new THREE.MeshBasicMaterial({ map: rt.texture, color: name === 'Specchietto interno' ? 0xe6e6ea : 0xd6dce0 })); mesh.position.z = .012; holder.add(mesh); this.rb(w + .016, h + .016, .024, M.black, 0, 0, -.003, holder, .012)
      const q = { mesh, holder, rt, cam: new THREE.PerspectiveCamera(fov, w / h, .25, 330), pos, aim: aim.normalize(), yaw: 0, pitch: 0, name }; this.mirrors.push(q)
      this.hit({ id: name, label: () => `${name}: trascina per regolare`, drag: (dx, dy) => { q.yaw = THREE.MathUtils.clamp(q.yaw + dx * .0012, -.3, .3); q.pitch = THREE.MathUtils.clamp(q.pitch + dy * .0012, -.25, .25) } }, mesh); return holder
    }
    mk('Specchietto interno', V(0, 1.372, -.16), .25, .068, 11.5, V(0, -.03, 1), 1024); this.tube([V(0, 1.40, -.17), V(0, 1.43, -.17), V(0, 1.45, -.13)], .007, M.black)
    for (const s of [-1, 1]) { mk(s < 0 ? 'Specchietto sinistro' : 'Specchietto destro', V(s * .925, 1.065, -.50), .185, .135, s < 0 ? 17 : 20, V(s * .15, -.045, 1), 512); const p = this.rb(.215, .165, .09, M.paint, s * .93, 1.065, -.565, this.group, .04); p.rotation.y = s * -.12; this.rb(.16, .04, .07, M.black, s * .80, .995, -.55, this.group, .012) }
  }
  private rounded(w: number, h: number, r: number, m: THREE.Material) { const s = new THREE.Shape(), a = w / 2, b = h / 2; s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.quadraticCurveTo(a, -b, a, -b + r); s.lineTo(a, b - r); s.quadraticCurveTo(a, b, a - r, b); s.lineTo(-a + r, b); s.quadraticCurveTo(-a, b, -a, b - r); s.lineTo(-a, -b + r); s.quadraticCurveTo(-a, -b, -a + r, -b); const g = new THREE.ShapeGeometry(s, 6), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / w + .5, p.getY(i) / h + .5); return new THREE.Mesh(g, m) }

  /** Point each mirror so the driver's eye sees behind the car, then aim its camera along the reflected ray. */
  aimMirrors(eye: THREE.Vector3) {
    const base = EYE.clone(); base.y += this.seat
    for (const m of this.mirrors) {
      const n = base.clone().sub(m.pos).normalize().add(m.aim).normalize(), e = new THREE.Euler(m.pitch, m.yaw, 0, 'YXZ'); n.applyEuler(e); m.holder.lookAt(this.group.localToWorld(m.pos.clone().add(n)))
      const d = m.pos.clone().sub(eye).normalize().reflect(n), p = this.group.localToWorld(m.pos.clone()), q = this.group.localToWorld(m.pos.clone().add(d)); m.cam.up.set(0, 1, 0).applyQuaternion(this.group.quaternion); m.cam.position.copy(p); m.cam.lookAt(q); m.cam.updateMatrixWorld()
    }
  }
  update(dt: number, wheelTurn: number, rain: number) {
    const S = this.sw, c = this.car, k = (r: number) => 1 - Math.exp(-dt * r)
    if (this.keyHeld) { this.keyHeld += dt; const go = this.keyHeld > (this.wasOff ? .5 : .22) && !c.engineOn; if (go && !this.cranking) this.cranking = true } if (c.engineOn) this.cranking = false
    c.ignition = S.key === 1; if (!c.ignition) c.engineOn = false; c.cranking = this.cranking
    const kt = this.keyG.getObjectByName('turn')!; kt.rotation.z += (-(this.cranking ? 1.5 : S.key ? .95 : 0) - kt.rotation.z) * k(18)
    this.wheel.rotation.z = -wheelTurn
    this.stalkL.rotation.z += (-S.signal * .13 - this.stalkL.rotation.z) * k(20); this.stalkR.rotation.z += (-S.wipers * .07 - this.stalkR.rotation.z) * k(20)
    if (!this.lever.drag) { const [x, y] = GATE[c.gear], L = this.lever; L.y += (y - L.y) * k(16); L.x += (x - L.x) * k(16) }
    const buzz = c.engineOn ? Math.sin(performance.now() * .09) * .003 : 0; this.lev.rotation.set(-this.lever.y * .24 + .12 + buzz, 0, -this.lever.x * .16)
    this.hbA += ((this.hbOn ? 1 : 0) - this.hbA) * k(14); this.hb.rotation.x = .04 + this.hbA * .42
    const P = c.c; this.ped.clutch.rotation.x = .02 + P.clutch * .36; this.ped.brake.rotation.x = P.brake * .2; this.ped.throttle.rotation.x = P.throttle * .24
    this.belt.visible = S.belt; this.group.getObjectByName('hang')!.visible = !S.belt; this.tongue.visible = !S.belt
    this.visor.rotation.x += ((S.visor ? 1.45 : 0) - this.visor.rotation.x) * k(9)
    for (const [a, b, m] of [['winL', 'winLt', this.glassL], ['winR', 'winRt', this.glassR]] as const) { S[a] += Math.sign(S[b] - S[a]) * Math.min(Math.abs(S[b] - S[a]), dt * .35); m.position.y = -S[a] * .47; m.visible = S[a] < .97 }
    this.lampM.emissiveIntensity = S.lamp ? 3 : 0; this.ambient.intensity = S.lamp ? .55 : 0; if (this.fanKnob) this.fanKnob.rotation.y = -S.fan * .6
    for (const id of ['city', 'fogR', 'demist', 'ac']) if (this.leds[id]) this.leds[id].emissiveIntensity = S.key && S[id as 'city'] ? 4 : 0
    // indicators, with the click
    const on = S.hazard || S.signal && S.key; if (on) { this.blinkT += dt; this.blink = this.blinkT % .72 < .36 } else { this.blinkT = 0; this.blink = false } if (this.blink !== this.wasBlink) { this.ev.sound(this.blink ? 'tick' : 'tock'); this.wasBlink = this.blink } this.leds.hazard.emissiveIntensity = S.hazard && this.blink ? 5 : 0
    // wipers and rain
    if (S.washer > 0) S.washer -= dt; const mode = S.key ? (S.washer > 0 ? 2 : S.wipers) : 0, per = mode === 3 ? .85 : 1.35, moving = this.wipT > 0 || mode; if (moving) { const was = this.wipT; this.wipT += dt / per; if (was === dt / per) this.ev.sound('wipe'); if (this.wipT >= 1) { this.wipT = mode === 1 ? -2.6 : 0; if (mode) this.ev.sound('wipe'); if (!mode) this.wipT = 0 } }
    const ang = this.wipT > 0 ? Math.sin(this.wipT * Math.PI) ** 1.0 * 1.75 : 0; this.wip.forEach(w => w.rotation.z = .06 + ang)
    this.rainMesh.visible = rain > 0 || S.washer > 0; if (this.rainMesh.visible) this.drops(dt, rain || .5, ang)
    this.dialAcc += dt; if (this.dialAcc > few(.033, .12)) { this.gauges(this.dialAcc); this.dialAcc = 0 } if (this.test > 0) this.test -= dt
  }
  private drops(dt: number, rain: number, ang: number) {
    const g = this.rainG, W = 1024, H = 512; g.globalCompositeOperation = 'source-over'
    for (let i = 0; i < 260 * dt * rain; i++) { const x = this.r() * W, y = this.r() * H, r = 1.5 + this.r() * 4.5; const d = g.createRadialGradient(x - r * .3, y - r * .4, 0, x, y, r); d.addColorStop(0, 'rgba(255,255,255,.55)'); d.addColorStop(.55, 'rgba(150,165,175,.28)'); d.addColorStop(1, 'rgba(30,40,45,.34)'); g.fillStyle = d; g.beginPath(); g.ellipse(x, y, r * .85, r * 1.1, 0, 0, 7); g.fill() }
    if (ang > .02) { g.globalCompositeOperation = 'destination-out'; g.lineWidth = 26; g.lineCap = 'round'; g.strokeStyle = '#000'; for (const w of this.wip) { const L = w.userData.L, px = (w.parent!.position.x + .7) / 1.4 * W, a = .06 + ang, sx = W / 1.4 * 1.05, sy = H / .868; g.beginPath(); g.moveTo(px + Math.cos(a) * L * .16 * sx, H - 6 - Math.sin(a) * L * .16 * sy); g.lineTo(px + Math.cos(a) * L * sx, H - 6 - Math.sin(a) * L * sy); g.stroke() } }
    this.rainT.needsUpdate = true
  }
  chime = false
  private gauges(dt: number) {
    const g = this.dial, c = this.car, S = this.sw, on = S.key === 1, lit = S.lights > 0, t = this.test > 0, Q = SPEC.look, D = Q.face, old = Q.style === 'classic'; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = D.bg; g.fillRect(0, 0, 1280, 512)
    const f = Math.min(1, dt * 14); this.needle[0] += ((on ? Math.abs(c.kmh) : 0) - this.needle[0]) * f; this.needle[1] += ((on ? c.rpm : 0) - this.needle[1]) * f
    const dial = (x: number, max: number, step: number, sub: number, val: number, unit: string, red: number, div = 1) => {
      g.lineWidth = 5; g.strokeStyle = '#6f757b'; g.beginPath(); if (Q.vents === 'round' || old) g.arc(x, 240, 203, 0, 7); else g.roundRect(x - 205, 30, 410, 420, 130); g.stroke(); const A = (v: number) => (135 + 270 * v / max) * Math.PI / 180, col = lit && on ? old ? '#7a5a1e' : '#ffd9a8' : D.ink
      for (let v = 0; v <= max + .1; v += sub) { const a = A(v), big = v % step < .1, q = big ? 26 : 14; g.strokeStyle = v >= red ? '#ff3b30' : col; g.lineWidth = big ? 6 : 3; g.beginPath(); g.moveTo(x + Math.cos(a) * 184, 240 + Math.sin(a) * 184); g.lineTo(x + Math.cos(a) * (184 - q), 240 + Math.sin(a) * (184 - q)); g.stroke(); if (big) { g.fillStyle = v >= red ? '#ff6b60' : col; g.font = 'bold 34px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(v / div), x + Math.cos(a) * 132, 240 + Math.sin(a) * 132) } }
      g.font = '24px Arial'; g.fillStyle = '#99a'; g.fillText(unit, x, 330); const a = A(Math.min(max, val)); g.strokeStyle = D.needle; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - Math.cos(a) * 28, 240 - Math.sin(a) * 28); g.lineTo(x + Math.cos(a) * 165, 240 + Math.sin(a) * 165); g.stroke(); g.lineCap = 'butt'; g.fillStyle = '#1b1d20'; g.beginPath(); g.arc(x, 240, 30, 0, 7); g.fill() }
    const F = Math.min(1, dt * 14); void F
    if (old) { // one clock only: speed, with a few lamps and the gear lever in your hand
      g.setTransform(1.2, 0, 0, 1.2, 256 - 240 * 1.2, 256 - 240 * 1.2); dial(240, D.vmax, D.vstep, 10, this.needle[0], 'km/h', 999); g.fillStyle = '#26282a'; g.font = 'bold 22px Arial'; g.fillText(c.odo.toFixed(0).padStart(6, '0'), 240, 372)
      const dot = (x: number, y: number, col: string, a: boolean, s: string) => { g.fillStyle = a ? col : '#b9b09a'; g.beginPath(); g.arc(x, y, 11, 0, 7); g.fill(); g.fillStyle = '#4a4740'; g.font = 'bold 9px Arial'; g.fillText(s, x, y + 18) }
      dot(190, 292, '#e0261c', on && (!c.engineOn || t), 'OLIO'); dot(223, 300, '#e0261c', on && (!c.engineOn || t), 'GEN'); dot(257, 300, '#e0261c', on && (this.hbOn || t), 'FRENO'); dot(290, 292, '#16a53c', this.blink && !!(S.hazard || S.signal), 'FRECCE'); dot(207, 196, '#16a53c', on && S.lights > 0, 'LUCI'); dot(273, 196, '#2c6fe0', on && S.high && S.lights === 2, 'ABB'); this.dialT.needsUpdate = true; return this.radioFace(on) }
    dial(235, D.vmax, D.vstep, D.vstep / 2, this.needle[0], 'km/h', 999); dial(1045, D.rmax, D.rstep, D.rstep / 2, this.needle[1], 'giri x1000', Math.round(SPEC.redline / 500) * 500 - (SPEC.id === 'panda' ? 500 : 0), 1000)
    g.fillStyle = on ? '#1c2a33' : '#0d0f11'; g.beginPath(); g.roundRect(470, 150, 340, 214, 16); g.fill()
    if (on) { g.fillStyle = '#dff3ff'; g.font = 'bold 84px Arial'; g.fillText(c.gear === 0 ? 'N' : c.gear < 0 ? 'R' : String(c.gear), 540, 214); g.font = 'bold 50px Arial'; g.fillText(`${Math.round(Math.abs(c.kmh))} km/h`, 690, 198); const d = new Date(); g.font = '30px Arial'; g.fillText(`${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`, 690, 246); g.fillText(`${c.odo.toFixed(1)} km`, 700, 288)
      for (const [i, v, n] of [[0, c.fuel, SPEC.id === 'suv' ? 'GASOLIO' : 'BENZ'], [1, c.temp, 'TEMP']] as const) { g.font = '20px Arial'; g.fillText(n, 512 + i * 160, 334); for (let k = 0; k < 8; k++) { g.fillStyle = k < v * 8 ? '#9fe0ff' : '#33464f'; g.fillRect(545 + i * 160, 324, 0, 0); g.fillRect(546 + i * 160 + k * 11, 325, 8, 18) } g.fillStyle = '#dff3ff' } 
      if (c.gear > 0 && c.engineOn && c.c.throttle < .7) { const up = c.rpm > SPEC.redline * .46 && c.gear < SPEC.top, dn = c.rpm < Math.min(1050, SPEC.redline * .2) && c.gear > 1 && c.speed > 2; if (up || dn) { g.fillStyle = '#7dffa0'; g.font = 'bold 34px Arial'; g.fillText(up ? '▲' : '▼', 594, 214) } } }
    // warning lamps
    const lamp = (x: number, y: number, s: string, col: string, a: boolean, w = 54) => { g.fillStyle = a ? col : '#1b1d20'; g.font = 'bold 25px Arial'; g.textAlign = 'center'; g.beginPath(); g.roundRect(x - w / 2, y - 19, w, 38, 8); g.lineWidth = 3; g.strokeStyle = g.fillStyle; g.stroke(); g.fillText(s, x, y + 2) }
    const arrow = (x: number, s: number, a: boolean) => { g.fillStyle = a ? '#29ff62' : '#16281b'; g.beginPath(); g.moveTo(x + s * 34, 62); g.lineTo(x, 34); g.lineTo(x, 50); g.lineTo(x - s * 26, 50); g.lineTo(x - s * 26, 74); g.lineTo(x, 74); g.lineTo(x, 90); g.fill() }
    arrow(505, -1, this.blink && (S.hazard || S.signal < 0)); arrow(775, 1, this.blink && (S.hazard || S.signal > 0))
    lamp(585, 62, 'ANA', '#29ff62', on && S.lights > 0, 62); lamp(690, 62, 'ABB', '#3f8cff', on && S.high && S.lights === 2, 74); lamp(505, 122, '(P)', '#ff3b30', on && (this.hbOn || t)); lamp(575, 122, 'CINT', '#ff3b30', on && (!S.belt || t), 72); lamp(645, 122, 'OLIO', '#ff3b30', on && (!c.engineOn || t)); lamp(710, 122, 'BAT', '#ff3b30', on && (!c.engineOn || t)); lamp(776, 122, 'ABS', '#ffb020', on && (t || c.abs)); lamp(535, 408, 'MOT', '#ffb020', on && (!c.engineOn || t), 60); if (SPEC.id === 'panda') lamp(620, 408, 'CITY', '#29ff62', on && S.city, 70); else if (SPEC.tcs) lamp(620, 408, 'ESC', '#ffb020', on && t, 62); lamp(705, 408, 'NEB', '#ffb020', on && S.fogR, 62)
    this.dialT.needsUpdate = true; this.radioFace(on)
  }
  private radioFace(on: boolean) {
    const S = this.sw, r = this.radioG; r.fillStyle = '#0a1216'; r.fillRect(0, 0, 512, 128); if (on) { r.fillStyle = S.radio ? '#8fe3ff' : '#456'; r.textAlign = 'center'; r.textBaseline = 'middle'; if (S.radio) { r.font = 'bold 50px Arial'; r.fillText(this.media[0], 256, 44, 490); r.fillStyle = '#5a9db3'; r.font = '600 30px Arial'; r.fillText(this.media[1], 256, 98, 490) } else { r.font = 'bold 54px Arial'; r.fillText('RADIO SPENTA', 256, 68) } } this.radioT.needsUpdate = true
  }
  steerLimit() { return SPEC.wheelTurns }
}
