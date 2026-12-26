import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
const vs = 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0., 1.); }'
const mat = (fs: string, uniforms: Record<string, THREE.IUniform>, tone = false) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false, toneMapped: tone })
/** Camera finish: soft contact shadows where surfaces meet, glow around bright light, and a lens-like picture. */
export class Post {
  private rt: THREE.WebGLRenderTarget; private ao: THREE.WebGLRenderTarget; private b1: THREE.WebGLRenderTarget; private b2: THREE.WebGLRenderTarget; private q = new FullScreenQuad(); private A: THREE.ShaderMaterial; private B: THREE.ShaderMaterial; private G: THREE.ShaderMaterial; private F: THREE.ShaderMaterial; on = true; full = true
  constructor(samples = 4, full = true) {
    this.full = full; const H = { type: THREE.HalfFloatType, depthBuffer: false }; this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples }); const depth = new THREE.DepthTexture(4, 4, THREE.FloatType); if (full) this.rt.depthTexture = depth; this.ao = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false, format: THREE.RedFormat }); this.b1 = new THREE.WebGLRenderTarget(4, 4, H); this.b2 = new THREE.WebGLRenderTarget(4, 4, H)
    this.A = mat(`varying vec2 u; uniform sampler2D d; uniform mat4 ip; uniform vec2 px; uniform float sy;
      vec3 P(vec2 c) { vec4 p = ip * vec4(vec3(c, texture2D(d, c).r) * 2. - 1., 1.); return p.xyz / p.w; }
      void main() { float z = texture2D(d, u).r; if (z >= .99999) { gl_FragColor = vec4(1.); return; } vec3 p = P(u), r = P(u + vec2(px.x, 0.)), l = P(u - vec2(px.x, 0.)), t = P(u + vec2(0., px.y)), b = P(u - vec2(0., px.y));
        vec3 dx = abs(r.z - p.z) < abs(l.z - p.z) ? r - p : p - l, dy = abs(t.z - p.z) < abs(b.z - p.z) ? t - p : p - b, n = normalize(cross(dx, dy)); float dist = -p.z, R = clamp(dist * .11, .05, 1.3), a = 0., rot = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2832;
        for (int i = 0; i < 9; i++) { float k = (float(i) + .5) / 9., g = rot + float(i) * 2.39996; vec2 o = vec2(cos(g), sin(g)) * k * R / dist * sy; o.x *= px.x / px.y; vec3 v = P(u + o) - p; float L = length(v); a += max(0., dot(v / (L + .0001), n) - .12) * smoothstep(R * 1.6, R * .4, L); }
        gl_FragColor = vec4(vec3(clamp(1. - a / 9. * 2.1, 0., 1.)), 1.); }`, { d: { value: depth }, ip: { value: new THREE.Matrix4() }, px: { value: new THREE.Vector2() }, sy: { value: 1 } })
    this.B = mat('varying vec2 u; uniform sampler2D t; uniform vec2 px; void main() { vec3 c = vec3(0.); for (int i = 0; i < 4; i++) { vec2 o = vec2(i < 2 ? -1. : 1., i == 0 || i == 2 ? -1. : 1.) * px; c += min(texture2D(t, u + o).rgb, vec3(12.)); } c /= 4.; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(1.4, 4., l), 1.); }', { t: { value: this.rt.texture }, px: { value: new THREE.Vector2() } })
    this.G = mat('varying vec2 u; uniform sampler2D t; uniform vec2 s; void main() { vec4 c = texture2D(t, u) * .2; for (int i = 1; i < 7; i++) { float w = .2 * exp(-float(i * i) / 14.); c += (texture2D(t, u + s * float(i) * 1.6) + texture2D(t, u - s * float(i) * 1.6)) * w; } gl_FragColor = c * .52; }', { t: { value: null }, s: { value: new THREE.Vector2() } })
    this.F = mat(`varying vec2 u; uniform sampler2D t, a, g; uniform vec2 px; uniform float time;
      void main() { vec3 c = texture2D(t, u).rgb;
#ifdef FULL
        float o = 0.; vec2 hp = px * 2., cn = floor(u / hp + .5) * hp; for (int i = 0; i < 4; i++) o += texture2D(a, cn + vec2(i < 2 ? -1. : 1., i == 0 || i == 2 ? -1. : 1.) * hp).r; o *= .25; /* four smooth reads cover the same 4 x 4 area */ float l = dot(c, vec3(.3, .59, .11)); c *= mix(vec3(o) + (1. - o) * vec3(.05, .045, .06), vec3(1.), smoothstep(1.5, 5., l) * .7); c += texture2D(g, u).rgb * .3;
#endif
        vec2 q = u - .5; c *= 1. - dot(q, q) * .42; gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        vec3 e = gl_FragColor.rgb; e = mix(e, e * e * (3. - 2. * e), .3); float m = dot(e, vec3(.3, .59, .11)); e = mix(vec3(m), e, 1.06); e += (fract(sin(dot(gl_FragCoord.xy + time, vec2(12.9898, 78.233))) * 43758.5453) - .5) * .014; gl_FragColor.rgb = e; }`, { t: { value: this.rt.texture }, a: { value: this.ao.texture }, g: { value: this.b1.texture }, px: { value: new THREE.Vector2() }, time: { value: 0 } }, true); this.F.defines = full ? { FULL: '' } : {}
  }
  get target() { return this.rt }
  /** The light picture leaves out contact shadows and glow */
  set(samples: number, full: boolean) { if (this.rt.samples === samples && this.full === full) return; this.rt.dispose(); this.rt.samples = samples; const d = this.A.uniforms.d.value as THREE.DepthTexture; this.rt.depthTexture = full ? d : null; this.full = full; this.F.defines = full ? { FULL: '' } : {}; this.F.needsUpdate = true }
  render(r: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.PerspectiveCamera, W = 0, H = 0) {
    const s = r.getDrawingBufferSize(new THREE.Vector2()), w = W || s.x, h = H || s.y; if (this.rt.width !== w || this.rt.height !== h) { this.rt.setSize(w, h); this.ao.setSize(w >> 1, h >> 1); this.b1.setSize(w >> 2, h >> 2); this.b2.setSize(w >> 2, h >> 2) }
    const go = (m: THREE.Material, to: THREE.WebGLRenderTarget | null) => { this.q.material = m; r.setRenderTarget(to); this.q.render(r) }, px = new THREE.Vector2(1 / w, 1 / h)
    r.setRenderTarget(this.rt); r.clear(); r.render(scene, cam); this.F.uniforms.px.value.copy(px); this.F.uniforms.time.value = performance.now() % 1000; if (!this.full) return go(this.F, null)
    const A = this.A.uniforms; A.ip.value.copy(cam.projectionMatrixInverse); A.px.value.copy(px); A.sy.value = .5 / Math.tan(cam.fov * Math.PI / 360); go(this.A, this.ao)
    this.B.uniforms.px.value.copy(px); go(this.B, this.b1); const G = this.G.uniforms; for (const k of [1, 2.4]) { G.t.value = this.b1.texture; G.s.value.set(4 / w * k, 0); go(this.G, this.b2); G.t.value = this.b2.texture; G.s.value.set(0, 4 / h * k); go(this.G, this.b1) }
    go(this.F, null)
  }
}
