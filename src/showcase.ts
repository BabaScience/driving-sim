type V = [number, number, number]
/** Slow camera moves through the real streets, behind the menu. Heights are above the ground. */
const SHOTS: { a: V; b: V; to: V; at: V }[] = [
  { a: [150, 3.2, -142], b: [161, 3, -142], to: [190, 2, -140], at: [200, 2, -140] },
  { a: [112, 3.4, -122], b: [116.5, 3.1, -126.5], to: [132, 2.2, -106], at: [136, 2.2, -103] },
  { a: [19, 2.8, -59], b: [27, 2.7, -67], to: [60, 3, -105], at: [67, 3, -110] },
  { a: [168, 5.4, -143], b: [179, 4.4, -143], to: [210, 2, -141], at: [221, 2, -142] },
]
const LONG = 13, FADE = 1.1
export class Showcase {
  at: V = [...SHOTS[0].a]; to: V = [...SHOTS[0].to]; private i = 0; private t = 0; private still = matchMedia('(prefers-reduced-motion: reduce)').matches
  veil: HTMLElement
  constructor(veil: HTMLElement) { this.veil = veil }
  update(dt: number) {
    if (!this.still) this.t += dt; if (this.t > LONG) { this.t = 0; this.i = (this.i + 1) % SHOTS.length }
    const s = SHOTS[this.i], k = this.t / LONG, mix = (p: V, q: V): V => [0, 1, 2].map(n => p[n] + (q[n] - p[n]) * k) as V; this.at = mix(s.a, s.b); this.to = mix(s.to, s.at)
    this.veil.style.opacity = this.still ? '0' : String(Math.max(0, 1 - this.t / FADE, 1 - (LONG - this.t) / FADE))
  }
}
