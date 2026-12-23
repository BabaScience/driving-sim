import * as THREE from 'three'
import { unpacked } from './net.ts'
/** Real-looking people (Microsoft Rocketbox, MIT). Every pose is baked in a texture, so a whole crowd costs a few draw calls. */
interface Meta { name: string; walk: number; idle: number; stride: number; secs: number; lods: { verts: number; tris: number; at: number }[] }
export interface Kind { meta: Meta; lods: THREE.InstancedMesh[]; maps: THREE.Texture[] }
const KINDS = 12, WIDE = 2048
const HEAD = `uniform highp isampler2D uPoses; uniform float uVerts; attribute vec4 aPose; attribute vec3 aTint; varying vec3 vTint;
ivec4 poseAt(float f) { int i = int(f) * int(uVerts) + gl_VertexID; return texelFetch(uPoses, ivec2(i % ${WIDE}, i / ${WIDE}), 0); }
vec3 poseN(ivec4 t) { int n = t.w + 32768; vec2 o = (vec2(float(n % 256), float(n / 256)) - 128.) / 127.; float y = 1. - abs(o.x) - abs(o.y); if (y < 0.) o = (1. - abs(o.yx)) * vec2(o.x < 0. ? -1. : 1., o.y < 0. ? -1. : 1.); return normalize(vec3(o.x, y, o.y)); }
void posed(out vec3 p, out vec3 n) {
  float w = floor(aPose.x), i = floor(aPose.y); ivec4 a = poseAt(w), b = poseAt(mod(w + 1., 20.)), c = poseAt(20. + i), d = poseAt(20. + mod(i + 1., 12.));
  p = mix(mix(vec3(c.xyz), vec3(d.xyz), fract(aPose.y)), mix(vec3(a.xyz), vec3(b.xyz), fract(aPose.x)), aPose.z) / 12000.;
  n = normalize(mix(mix(poseN(c), poseN(d), fract(aPose.y)), mix(poseN(a), poseN(b), fract(aPose.x)), aPose.z)); }
`
function patch(m: THREE.Material, poses: THREE.Texture, verts: number, lit: boolean) {
  m.onBeforeCompile = s => {
    s.uniforms.uPoses = { value: poses }; s.uniforms.uVerts = { value: verts }
    s.vertexShader = HEAD + s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvec3 pP, pN; posed(pP, pN); vTint = aTint;').replace('#include <beginnormal_vertex>', 'vec3 objectNormal = pN;').replace('#include <begin_vertex>', 'vec3 transformed = pP;')
    // clothes change colour from one person to the next, skin does not
    if (lit) s.fragmentShader = 'varying vec3 vTint;\n' + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nif (vMapUv.x < .6154) { vec3 k = sqrt(max(diffuseColor.rgb, 0.)); float sat = (k.r - k.b) / max(k.r, .01), skin = smoothstep(.1, .2, sat) * step(k.g, k.r) * step(k.b, k.g + .02) * smoothstep(.3, .42, k.r); diffuseColor.rgb *= mix(vTint, vec3(1.), skin); }')
      // hair locks are lit like the head below them, seen from either side
      .replace('#include <normal_fragment_maps>', 'vec3 plain = normalize(vNormal);\n#include <normal_fragment_maps>\nif (vMapUv.x > .6154 && vMapUv.y > .625 || !(dot(normal, normal) > .5)) normal = plain;')
  }
  m.customProgramCacheKey = () => 'crowd' + lit
}
export async function loadCrowd(cap: number, shadows = true): Promise<Kind[]> {
  const pic = (u: string, srgb: boolean) => new THREE.TextureLoader().loadAsync(u).then(t => { t.flipY = false; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t })
  return Promise.all(Array.from({ length: KINDS }, async (_, k) => {
    const get = async (u: string) => { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return r }
    const [meta, bin, map, normalMap] = await Promise.all([get(`people/${k}.json`).then(r => r.json() as Promise<Meta>), get(`people/${k}.bin`).then(unpacked), pic(`people/${k}_color.webp`, true), pic(`people/${k}_normal.webp`, false)]), maps: THREE.Texture[] = [map, normalMap]
    const lods = meta.lods.map(({ verts, tris, at }) => {
      const n = verts * (meta.walk + meta.idle), rows = Math.ceil(n / WIDE), data = new Int16Array(rows * WIDE * 4); data.set(new Int16Array(bin, at, n * 4))
      const poses = new THREE.DataTexture(data, WIDE, rows, THREE.RGBAIntegerFormat, THREE.ShortType); poses.internalFormat = 'RGBA16I'; poses.needsUpdate = true; maps.push(poses)
      const g = new THREE.BufferGeometry(), p = new Float32Array(verts * 3); for (let i = 0; i < verts; i++) for (let c = 0; c < 3; c++) p[i * 3 + c] = data[i * 4 + c] / 12000
      g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(bin, at + n * 8, verts * 2), 2, true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, at + n * 8 + verts * 4, tris * 3), 1))
      for (const [name, size] of [['aPose', 4], ['aTint', 3]] as const) { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * size), size); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a) }
      const mat = new THREE.MeshStandardMaterial({ map, normalMap, roughness: .82, alphaTest: .45, side: THREE.DoubleSide }), depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: .45, side: THREE.DoubleSide }); patch(mat, poses, verts, true); patch(depth, poses, verts, false)
      const m = new THREE.InstancedMesh(g, mat, cap); m.customDepthMaterial = depth; m.frustumCulled = false; m.castShadow = shadows; m.receiveShadow = true; m.count = 0; m.visible = false; return m })
    return { meta, lods, maps } }))
}
