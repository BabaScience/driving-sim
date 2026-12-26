// Keeps the picture in the headset smooth: looks once a second at the computer, the Wi-Fi and the phone, and takes a little sharpness away where it gets stuck.
/** One second: pictures drawn here, pictures shown on the phone, how many came late, milliseconds to decode one, share of data lost, screen refreshes of the phone */
export interface Second { drawn: number; shown: number; late: number; decode: number; lost: number; screen: number }
export type Brake = '' | 'pc' | 'net' | 'phone' | 'battery'
/** Width of one eye, and the most data a second in Mbit */
export const EYE = [1024, 896, 768, 640, 512], RATE = [16, 11, 7.5, 5, 3]
export class Flow {
  /** steps down in sharpness for the computer and the phone, in data for the network, in detail of the city */ px = 0; net = 0; light = 0; brake: Brake = ''; shown = 0; private l: Second[] = []; private rest = 8; private good = 0; private cap = false; private up = false
  get eye() { return EYE[Math.min(EYE.length - 1, Math.max(this.px, this.net))] } get rate() { return RATE[this.net] } /** how long the phone may keep pictures to even out the Wi-Fi, in ms */ get hold() { return [0, 25, 40, 55, 70][this.net] }
  /** Loading or a pause: these seconds say nothing */
  skip() { this.l = []; this.rest = Math.max(this.rest, 2) }
  /** True when something changed */
  second(s: Second): boolean {
    this.shown = s.shown; if (this.rest > 0) { this.rest--; return false } this.l.push(s); if (this.l.length < 3) return false; if (this.l.length > 3) this.l.shift(); const n = this.l.length, a = (k: keyof Second) => this.l.reduce((v, q) => v + q[k], 0) / n
    const drawn = a('drawn'), screen = a('screen'), most = Math.min(drawn, screen), sleepy = screen > 24 && screen < 34
    this.brake = sleepy ? 'battery' : drawn < 48 ? 'pc' : a('decode') > 14 || screen < 48 ? 'phone' : a('lost') > .02 || a('shown') < most * .86 || a('late') > 3 ? 'net' : ''
    if (!this.brake || this.brake === 'battery') { if (++this.good < 40 || this.cap || !this.net && !this.px) return false; /* a while of calm: try one step up, once */ this.good = 0; this.up = true; if (this.net) this.net--; else this.px--; return this.wait() }
    this.good = 0; if (this.up) this.cap = true; this.up = false
    if (this.brake === 'net') { if (this.net >= RATE.length - 1) return false; this.net++; return this.wait() }
    if (this.brake === 'pc' && this.light < 2 && this.light <= this.px) { this.light++; return this.wait() }
    if (this.px >= EYE.length - 1) { if (this.brake === 'phone' && this.net < 2) { this.net++; return this.wait() } return false } this.px++; return this.wait() }
  private wait() { this.l = []; this.rest = 3; return true }
}
