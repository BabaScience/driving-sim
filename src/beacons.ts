import * as THREE from 'three'
import type { Signal } from './streets.ts'
import { terrain } from './terrain.ts'
/** The glow of lit traffic lights: a real lamp shines at the driver and reads from 150 m, a painted disc is a few dots. Far away it never gets smaller than the eye would see it; near the car it leaves the lamp alone. */
const COL = { red: [1, .05, .03], yellow: [1, .5, .03], green: [.05, 1, .42] }, ROW = { red: .3, yellow: 0, green: -.3 }
export class Beacons {
  points: THREE.Points; private heads: { s: Signal; x: number; y: number; z: number }[] = []; private of: Signal[] | null = null; private was = ''; private vp = new THREE.Vector4()
  constructor() {
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { h: { value: 1000 } }, vertexShader: `attribute vec3 tint; attribute vec2 face; uniform float h; varying vec3 c; varying float core;
      void main() { vec4 v = viewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * v; vec3 to = cameraPosition - position; float d = length(to), f = h * .5 * projectionMatrix[1][1]; float own = .23 * f / d, seen = max(own, f * .0046), front = smoothstep(.25, .8, dot(normalize(to.xz), face));
        c = tint * front * smoothstep(12., 45., d) * (1. - smoothstep(260., 340., d)); core = 1. / 3.4; gl_PointSize = c == vec3(0.) ? 0. : seen * 3.4; }`,
      fragmentShader: `varying vec3 c; varying float core; void main() { float r = length(gl_PointCoord - .5) * 2.; if (r > 1.) discard; float a = 1. - smoothstep(core * .75, core * 1.15, r), g = pow(1. - r, 2.5); gl_FragColor = vec4(c * (a * 3.2 + g * .55), 1.); }` })
    this.points = new THREE.Points(new THREE.BufferGeometry(), m); this.points.frustumCulled = false; this.points.name = 'beacons'; this.points.renderOrder = 5
    this.points.onBeforeRender = r => { m.uniforms.h.value = r.getCurrentViewport(this.vp).w; m.uniformsNeedUpdate = true }
  }
  update(signals: Signal[]) {
    if (signals !== this.of) { this.of = signals; this.was = ''; this.heads = signals.flatMap(s => (s.heads || []).map(([x, y, z]) => ({ s, x: x - s.dir[0] * .32, y: y + terrain(x, z), z: z - s.dir[1] * .32 }))); const n = this.heads.length, g = new THREE.BufferGeometry(); this.points.geometry.dispose(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('tint', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('face', new THREE.BufferAttribute(new Float32Array(this.heads.flatMap(h => [-h.s.dir[0], -h.s.dir[1]])), 2)); this.points.geometry = g }
    const now = signals.map(s => s.state[0]).join(''); if (now === this.was) return; this.was = now; const p = this.points.geometry.attributes.position as THREE.BufferAttribute, t = this.points.geometry.attributes.tint as THREE.BufferAttribute
    this.heads.forEach((h, i) => { p.setXYZ(i, h.x, h.y + ROW[h.s.state], h.z); const c = COL[h.s.state]; t.setXYZ(i, c[0], c[1], c[2]) }); p.needsUpdate = t.needsUpdate = true
  }
}
