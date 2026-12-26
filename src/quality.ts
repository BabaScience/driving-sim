// How much the game draws. Office laptops choke on the number of shapes, not only on the number of pixels, so a lighter level shortens the view, thins out far things and draws shadows and mirrors less often.
export type Tier = 'high' | 'mid' | 'low' | /** no graphics card: plain.ts */ 'min'
export type Gfx = 'auto' | Tier
export interface Level { /** most pixels in a picture */ px: number; samples: number; full: boolean; shadow: number; box: number; /** draw shadows and mirrors once every so many pictures */ every: number; mirror: number; /** how far things keep their detail, 1 = all the way */ k: number; view: number; cars: number; people: number; /** pictures a second behind the menu, 0 = a still */ menu: number }
export const LEVELS: Record<Tier, Level> = {
  high: { px: 8.3e6, samples: 4, full: true, shadow: 4096, box: 55, every: 1, mirror: 1, k: 1, view: 2500, cars: 24, people: 34, menu: 60 },
  mid: { px: 1.7e6, samples: 2, full: false, shadow: 2048, box: 45, every: 2, mirror: 2, k: .55, view: 620, cars: 14, people: 20, menu: 30 },
  low: { px: 1e6, samples: 0, full: false, shadow: 1024, box: 32, every: 3, mirror: 3, k: .3, view: 330, cars: 8, people: 10, menu: 0 },
  min: { px: 3.2e5, samples: 0, full: false, shadow: 16, box: 32, every: 1e9, mirror: 8, k: .18, view: 180, cars: 6, people: 5, menu: 0 } }
/** The headset draws everything twice. It keeps the light, the reflections and the shadows of the best level and leaves out small things far away, which nobody sees through the lenses. */
export const HEADSET: Level[] = [{ ...LEVELS.high, k: .55, view: 900, every: 4, mirror: 3 }, { ...LEVELS.high, k: .4, view: 620, samples: 2, every: 6, mirror: 4 }]
export const SCALES = [1, .8, .65, .5]
/** A strong card keeps every detail. If a huge screen is still too much, the picture gets a little smaller, never blurred: the last step is about 3.8 million pixels. */
export const FINE = [1, .84, .68]
export const scaleOf = (t: Tier, i: number) => (t === 'high' ? FINE : SCALES)[i] ?? 1
/** No graphics card at work: the processor paints everything. Common on company computers, and fixed by one switch in the browser. */
export const software = (gpu: string) => /swiftshader|basic render|llvmpipe|softpipe|software|warp\b/i.test(gpu)
/** First guess from the name of the graphics card. A wrong guess is corrected while driving. */
/** Cards that must always show the best picture */
export const strong = (gpu: string, cores = 8) => guess(gpu, cores) === 'high'
export function guess(gpu: string, cores = 8): Tier {
  if (software(gpu)) return 'min'; if (cores <= 4) return 'low'
  if (/intel.*\barc\b.*\b[ab]\d{3}\b/i.test(gpu) || /\brtx\b|\bgtx\b|radeon (rx|pro)|quadro/i.test(gpu)) return /\bgtx\b.*\b(6|7|8|9)\d\dm?\b|rx (4|5)\d\d\b/i.test(gpu) ? 'mid' : 'high'
  if (/apple (m\d)/i.test(gpu)) return 'high'
  if (/iris.*xe|\barc\b|radeon.*\b(6|7|8)\d0m\b|geforce/i.test(gpu)) return 'mid'
  if (/intel|radeon|amd|mali|adreno|powervr|apple/i.test(gpu)) return 'low'
  return 'mid'
}
const order: Tier[] = ['high', 'mid', 'low', 'min']
export const lower = (a: Tier, b: Tier) => order[Math.max(order.indexOf(a), order.indexOf(b))]
/** Watches the speed while driving and takes one step down at a time. A step that does not help is taken back: some screens cap the speed for other reasons. */
export class Tuner {
  tier: Tier; scale = 0; done = false; /** even the lightest picture was too slow: start with the smallest next time */ poor = false; private n = 0; private ms = 0; private rest = 4000; private before = 0; private was: [Tier, number] = ['high', 0]
  /** a real graphics card: keep the high level whatever happens */ strong: boolean
  constructor(tier: Tier, scale = 0, strong = false) { this.tier = tier; this.scale = scale; this.strong = strong }
  /** Loading or a short freeze: these pictures say nothing about the card */
  skip() { this.n = this.ms = 0; this.rest = Math.max(this.rest, 1500) }
  /** Call for every picture; true when tier or scale changed */
  frame(ms: number): boolean {
    if (this.done || ms > 4000) return false; if (this.rest > 0) { this.rest -= ms; return false } this.n++; this.ms += ms; if (this.ms < 4000) return false
    const fps = this.n * 1000 / this.ms; this.n = this.ms = 0
    if (this.before && fps < this.before * 1.06 && this.before > 20) { [this.tier, this.scale] = this.was; this.done = true; return true }
    this.before = 0; if (fps >= 45) return false
    if (this.strong && this.tier === 'high') { if (this.scale >= FINE.length - 1) { this.done = true; return false } this.was = [this.tier, this.scale]; this.before = fps; this.rest = 3000; this.scale++; return true }
    const last = this.tier === 'low' || this.tier === 'min'; if (this.tier === 'min' && fps >= 28) return false /* sharpness counts too */; if (last && this.scale === SCALES.length - 1) { this.done = true; this.poor = this.tier === 'low' && fps < 18; return false }
    this.was = [this.tier, this.scale]; this.before = fps; this.rest = 3000; if (!last) this.tier = fps < 16 ? 'low' : order[order.indexOf(this.tier) + 1]; else this.scale++; return true
  }
}
/** The level the page started with decides which pictures are loaded at all */
export const START = { tier: 'high' as Tier }
