// The evening sky: the photographed midday sky painted again with a low sun, warm near it and violet away from it. No second picture to download.
import * as THREE from 'three'
/** Height of the evening sun above the horizon, in radians */
export const LOW = 14 * Math.PI / 180
const mix = (a: number[], b: number[], k: number) => a.map((v, i) => v + (b[i] - v) * k), step = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
/** th: where the sun stands in the picture, in radians around the middle */
export function dusk(day: THREE.DataTexture, th: number): THREE.DataTexture {
  const { data: A, width: w, height: h } = day.image as unknown as { data: Uint16Array; width: number; height: number }, W = Math.min(2048, w), H = W / 2, k = w / W, D = new Uint16Array(W * H * 4), f = THREE.DataUtils.fromHalfFloat, t = THREE.DataUtils.toHalfFloat, one = t(1), S = [Math.cos(LOW) * Math.cos(th), Math.sin(LOW), Math.cos(LOW) * Math.sin(th)]
  for (let y = 0; y < H; y++) { const el = (.5 - (y + .5) / H) * Math.PI, e = Math.max(0, Math.sin(el)), ce = Math.cos(el); for (let x = 0; x < W; x++) {
    const a = ((x + .5) / W - .5) * 2 * Math.PI, c = ce * Math.cos(a) * S[0] + Math.sin(el) * S[1] + ce * Math.sin(a) * S[2], i = (y * W + x) * 4, j = (Math.min(h - 1, y * k | 0) * w + Math.min(w - 1, x * k | 0)) * 4, r = f(A[j]), g = f(A[j + 1]), b = f(A[j + 2]), near = Math.max(0, c)
    // the clear sky: gold low down by the sun, rose around, blue violet above
    let q = mix(mix([1.05, .62, .34], [.5, .42, .5], 1 - step(-.1, .9, c)), [.2, .31, .58], step(0, .5, e)); const glow = Math.pow(near, 7) * .8 + Math.pow(near, 60) * 2.2; q = [q[0] + glow * 1.15, q[1] + glow * .62, q[2] + glow * .24]
    // clouds of the photograph: where it is not blue. Lit from below and from the side
    const m = Math.max(r, g, b), cloud = el > 0 ? step(.55, .95, r / Math.max(.001, b)) * step(.1, .5, m) * step(.02, .14, e) : 0, lit = Math.min(1.5, m) * (.55 + .75 * step(-.4, 1, c)); q = mix(q, [1.05 * lit, .72 * lit, .62 * lit], cloud * .7)
    if (el < 0) { const d = step(0, .25, -el); q = mix(q, [.13, .125, .13], d) } const disc = c > .99985 ? 260 : c > .9994 ? 40 * step(.9994, .99985, c) : 0
    D[i] = t(q[0] + disc); D[i + 1] = t(q[1] + disc * .72); D[i + 2] = t(q[2] + disc * .4); D[i + 3] = one } }
  const T = new THREE.DataTexture(D, W, H, THREE.RGBAFormat, THREE.HalfFloatType); T.mapping = THREE.EquirectangularReflectionMapping; T.colorSpace = day.colorSpace; T.minFilter = T.magFilter = THREE.LinearFilter; T.wrapS = THREE.RepeatWrapping; T.flipY = day.flipY; T.needsUpdate = true; return T
}
