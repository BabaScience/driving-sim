// Keeps the picture in the headset smooth: looks once a second at the computer, the Wi-Fi and the phone, and takes a little sharpness away where it gets stuck.
/** One second: pictures drawn here, pictures shown on the phone, how many came late, milliseconds to decode one, share of data lost, screen refreshes of the phone */
export interface Second { drawn: number; shown: number; late: number; decode: number; lost: number; screen: number }
/** What a slow computer gives up, in this order: [size, detail]. Light, reflections and shadows stay until detail 2: only small things far away go before that. */
export const STEPS = [[0, 0], [1, 0], [1, 1], [2, 1], [3, 1], [3, 2], [4, 2], [4, 3], [5, 3], [6, 3]]
export type Brake = '' | 'pc' | 'net' | 'phone' | 'battery'
/** Width of one eye as it is drawn, as it is sent, and the most data a second in Mbit */
export const DRAW = [1920, 1664, 1408, 1152, 960, 768, 576], EYE = [1440, 1280, 1088, 896, 704, 512], RATE = [45, 30, 18, 11, 6, 3]
export class Flow {
  /** steps down in sharpness for the computer, in size for the phone, in data for the network, in detail of the city */ pc = 2; dec = 0; net = 0; get px() { return STEPS[this.pc][0] } get light() { return STEPS[this.pc][1] } /** pictures a second worth giving up sharpness for */ want = 40; brake: Brake = ''; shown = 0; private l: Second[] = []; private rest = 8; private good = 0; private cap = false; private up = false
  get draw() { return Math.min(DRAW[this.px], this.eye * 1.4) } get eye() { return EYE[Math.min(EYE.length - 1, Math.max(this.px - 1, this.dec, this.net))] } get rate() { return RATE[this.net] } /** how long the phone may keep pictures to even out the Wi-Fi, in ms */ get hold() { return [0, 20, 30, 40, 55, 70][this.net] }
  /** Loading or a pause: these seconds say nothing */
  skip() { this.l = []; this.rest = Math.max(this.rest, 2) }
  /** True when something changed */
  second(s: Second): boolean {
    this.shown = s.shown; if (this.rest > 0) { this.rest--; return false } this.l.push(s); if (this.l.length < 3) return false; if (this.l.length > 3) this.l.shift(); const n = this.l.length, a = (k: keyof Second) => this.l.reduce((v, q) => v + q[k], 0) / n
    const drawn = a('drawn'), screen = a('screen'), most = Math.min(drawn, screen), sleepy = screen > 24 && screen < 34
    this.brake = sleepy ? 'battery' : drawn < this.want ? 'pc' : a('decode') > 14 || screen < 48 ? 'phone' : a('lost') > .02 || a('shown') < most * .86 || a('late') > 3 ? 'net' : ''
    if (!this.brake || this.brake === 'battery') { if (this.brake) return false; if (++this.good < 40 || this.cap || !this.net && !this.dec && (!this.pc || drawn < this.want + 12)) return false; /* a while of calm: try one step up, once */ this.good = 0; this.up = true; if (this.net) this.net--; else if (this.dec) this.dec--; else this.pc--; return this.wait() }
    this.good = 0; if (this.up) this.cap = true; this.up = false
    if (this.brake === 'net') { if (this.net >= RATE.length - 1) return false; this.net++; return this.wait() }
    if (this.brake === 'phone') { if (this.dec < EYE.length - 1) { this.dec++; return this.wait() } if (this.net < 2) { this.net++; return this.wait() } return false }
    // the computer: the picture keeps its reflections and shadows as long as it can, a few dots go first
    if (this.pc >= STEPS.length - 1) return false; this.pc++; return this.wait() }
  private wait() { this.l = []; this.rest = 3; return true }
}
