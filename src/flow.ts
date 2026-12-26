// Keeps the picture in the headset smooth: looks once a second at the computer, the Wi-Fi and the phone, and takes a little sharpness away where it gets stuck.
/** One second: pictures drawn here, pictures shown on the phone, how many came late, milliseconds to decode one, share of data lost, screen refreshes of the phone */
export interface Second { drawn: number; shown: number; late: number; decode: number; lost: number; screen: number }
/** Width of one eye as it is drawn, as it is sent, and the most data a second in Mbit */
export const DRAW = [2816, 2304, 1920, 1664, 1408, 1152, 960, 768, 576], EYE = [1792, 1440, 1280, 1088, 896, 704, 512], RATE = [45, 30, 20, 11, 6, 3]
/** What a slow computer gives up, in this order: [size, detail]. Light, reflections and shadows stay until detail 2: only small things far away go before that. */
export const STEPS = [[0, 0], [1, 0], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [5, 2], [6, 2], [6, 3], [7, 3], [8, 3]]
export type Brake = '' | 'pc' | 'net' | 'phone' | 'battery'
export class Flow {
  /** steps down in size and detail for the computer, in size for the phone, in data for the network */ pc = 3; dec = 0; net = 0; get px() { return STEPS[this.pc][0] } get light() { return STEPS[this.pc][1] }
  /** The best picture never gets small: it rather loses a few pictures a second. Smooth goes the other way. */ best = true; /** the screen of the phone has dots enough for the largest picture */ large = false; brake: Brake = ''; shown = 0; private l: Second[] = []; private rest = 8; private good = 0; private cap = 0; private up = false; /** the best step this computer keeps smooth */ private top = 0
  get draw() { return Math.min(DRAW[this.px], this.eye * 1.6) } get eye() { return EYE[Math.min(EYE.length - 1, Math.max(this.px < 2 ? 0 : Math.max(1, this.px - 2), this.dec + +!this.large, this.best ? 0 : this.net))] } get rate() { return RATE[this.net] } /** how long the phone may keep pictures to even out the Wi-Fi, in ms */ get hold() { return [0, 20, 30, 40, 55, 70][this.net] }
  /** Loading or a pause: these seconds say nothing */
  skip() { this.l = []; this.rest = Math.max(this.rest, 2) }
  /** True when something changed */
  second(s: Second): boolean {
    this.shown = s.shown; if (this.cap > 0) this.cap--; if (this.rest > 0) { this.rest--; return false } this.l.push(s); if (this.l.length < 3) return false; if (this.l.length > 3) this.l.shift(); const n = this.l.length, a = (k: keyof Second) => this.l.reduce((v, q) => v + q[k], 0) / n
    const drawn = a('drawn'), screen = a('screen'), shown = a('shown'), lost = a('lost'), most = Math.min(drawn, screen), sleepy = screen > 24 && screen < 34, want = !this.best ? 50 : this.px < 2 ? 46 : 30 /* the two largest sizes only where they stay smooth: a late picture is worse than a few dots less */
    // the time to decode one picture says little: good phones take 20 ms and still show every one. Only pictures that never appear count.
    const behind = shown < most * (this.best ? .72 : .86)
    this.brake = sleepy ? 'battery' : drawn < want ? 'pc' : behind && a('decode') > 14 && lost < .02 || screen < 40 ? 'phone' : lost > .03 || behind || a('late') > (this.best ? 8 : 5) ? 'net' : ''
    if (!this.brake || this.brake === 'battery') { if (this.brake) return false; if (++this.good < 25 || this.cap || !this.net && !this.dec && (this.pc <= this.top || drawn < (this.pc <= 3 ? 55 : want + (this.best ? 8 : 14)))) return false; /* a while of calm: one step up again */ this.good = 0; this.up = true; if (this.net) this.net--; else if (this.dec) this.dec--; else this.pc--; return this.wait() }
    this.good = 0; if (this.up) { this.cap = 120; if (this.brake === 'pc') this.top = this.pc + 1 } /* that was too much: try again in two minutes */ this.up = false
    if (this.brake === 'net') { if (this.net >= (this.best ? 3 : RATE.length - 1)) return false; this.net++; return this.wait() }
    if (this.brake === 'phone') { if (this.dec >= (this.best && shown > 12 ? 1 : EYE.length - 1)) return false; this.dec++; return this.wait() }
    // the computer: the picture keeps its reflections and shadows as long as it can, a few dots go first
    if (this.pc >= (this.best && drawn > 22 ? 5 : STEPS.length - 1)) return false; this.pc++; return this.wait() }
  private wait() { this.l = []; this.rest = 3; return true }
}
