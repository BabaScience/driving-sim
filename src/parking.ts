import { SPEC, type Car } from './physics.ts'
import type { Target } from './world.ts'
/** One thing to do now. `now` = say it at once, over anything else. */
export interface Advice { id: string; t: string; how: string; now?: boolean }
type Phase = 'go' | 'stop1' | 'back1' | 'lock1' | 'turn1' | 'stop2' | 'lock2' | 'turn2' | 'stop3' | 'straight' | 'in' | 'stop4' | 'redo' | 'adjust' | 'undo1' | 'undo2' | 'bad'
/** Rear axle turning radius at full lock, and where the axle and the middle of the car are from its centre of mass. */
let R = 0, MID = 0; const LEN = () => SPEC.front + SPEC.rear
const it = (n: number) => n.toFixed(1).replace('.', ',')
/** Talks the driver through a parking manoeuvre: straight, full lock, back, and so on, from where the car really is. */
export class Park {
  phase: Phase = 'go'; tries = 1; private theta = 0; private hbT = 0; private word = 'dritto'; private wordT = 0; private lockT = 0; private touched = false; private redos = 0; private undos = 0
  /** How far this driver rolls after hearing "stop", in seconds of travel. Learned at every stop. */
  private late0 = .75; private v0 = 0; private run = 0
  car: Car; t: Target; bay: boolean; reversing: () => boolean; hb: () => boolean; restart: () => void; key: { back: string; fwd: string; hb: string; first: string }
  constructor(car: Car, t: Target, reversing: () => boolean, hb: () => boolean, restart: () => void, key: { back: string; fwd: string; hb: string; first: string }) { R = (SPEC.a + SPEC.b) / Math.tan(SPEC.lock); MID = (SPEC.front - SPEC.rear) / 2; this.car = car; this.t = t; this.bay = t.name === 'bay'; this.reversing = reversing; this.hb = hb; this.restart = restart; this.key = key }
  /** Where the middle of the car is, seen from the box: f forward, r right (metres), a turned right (radians), rf/rr the rear axle. */
  pose() {
    const c = this.car, t = this.t, s = Math.sin(t.yaw), k = Math.cos(t.yaw), at = (o: number) => { const dx = c.x + Math.sin(c.yaw) * o - t.x, dz = c.z - Math.cos(c.yaw) * o - t.z; return [dx * s - dz * k, dx * k + dz * s] }
    const [f, r] = at(MID), [rf, rr] = at(-SPEC.b), a = Math.atan2(Math.sin(c.yaw - t.yaw), Math.cos(c.yaw - t.yaw)); return { f, r, a, rf, rr }
  }
  get inside() { const p = this.pose(), t = this.t; return Math.abs(p.f) < Math.max(.25, (t.len - LEN()) / 2 + .2) && Math.abs(p.r) < (t.w - 2 * SPEC.halfW) / 2 + .2 && Math.abs(Math.sin(p.a)) < .14 }
  /** What is still wrong, in words. */
  off() {
    const p = this.pose(), t = this.t, o: string[] = [], far = Math.hypot(p.f, p.r); if (far > 4) return `mancano ancora ${Math.round(far)} metri`
    const cm = (v: number) => `${Math.round(Math.abs(v) * 10) * 10} centimetri`, flip = Math.cos(p.a) < 0 ? -1 : 1
    if (Math.abs(p.r) >= (t.w - 2 * SPEC.halfW) / 2 + .18) o.push(`${cm(p.r)} troppo a ${p.r * flip > 0 ? 'destra' : 'sinistra'}`); if (Math.abs(p.f) >= Math.max(.22, (t.len - LEN()) / 2 + .15)) o.push(`${cm(p.f)} troppo ${p.f * flip > 0 ? 'avanti' : 'indietro'}`)
    const g = Math.round(Math.abs(Math.asin(Math.sin(p.a))) * 57.3); if (g >= 8) o.push(`l’auto è storta di ${g} gradi`); return o.join(', e ') || 'ci sei quasi'
  }
  private left(p = this.pose()) { if (this.bay) return -R - p.rr; const D = Math.max(.3, -p.r); this.theta = Math.acos(Math.max(-1, 1 - D / (2 * R))); return -MID - SPEC.b + 2 * R * Math.sin(this.theta) - p.rf + .35 }
  /** The car touched something: the manoeuvre is over, start again. */
  touch() { this.touched = true; this.phase = 'bad' }
  /** Where the rear axle would end, sideways, if the wheel went to full left lock from here (parallel). */
  private ends(p = this.pose(), lead = 0) { return p.rr + lead * Math.sin(-p.a) + R * (1 - Math.cos(-p.a + lead / R)) }
  /** Which way to steer a little, to stay on the line. */
  private steerWord(e: number, dt: number, lim: number) { this.wordT += dt; const w = e > lim ? 'sinistra' : e < -lim ? 'destra' : Math.abs(e) < lim * .6 ? 'dritto' : this.word; if (w !== this.word && this.wordT > .7) { this.word = w; this.wordT = 0 } }
  /** Moves to the next part of the manoeuvre when this one is done. */
  update(dt: number) {
    const c = this.car, v = Math.abs(c.speed), p = this.pose(), still = v < .15, lead = v * this.late0, turn = lead / R + .03, st = c.c.steer, full = (d: number) => { this.lockT = st * d > .8 ? this.lockT + dt : 0; return st * d > .96 || this.lockT > 1.2 }, go = (n: Phase) => { if (n.startsWith('stop')) { this.v0 = v; this.run = 0 } this.phase = n; this.hbT = this.lockT = 0 }
    if (this.phase.startsWith('stop')) { this.run += v * dt; if (still && this.v0 > .4) { this.late0 = Math.min(2, Math.max(.4, (this.late0 + this.run / this.v0) / 2)); this.v0 = 0 } }
    if (still && this.hb() && !this.inside) { if ((this.hbT += dt) > 6 && this.late) { this.tries++; this.phase = 'go'; this.word = 'dritto'; this.touched = false; this.redos = this.undos = 0; this.hbT = 0; this.restart() } return } this.hbT = 0
    if (this.bay && 'go stop1 back1 lock1 turn1 stop2'.includes(this.phase) && Math.abs(p.a) < .4 && Math.abs(p.r) < 1.2 && p.f > -9 && this.phase !== 'stop2' && this.phase !== 'turn1') go('in')
    switch (this.phase) {
      case 'go': this.steerWord(this.bay ? -(p.f + 11) * .2 + p.a - Math.PI / 2 : (p.r + 2.45) * .3 + p.a, dt, .13); if (this.left(p) < lead + .05 && this.left(p) > -6) go('stop1'); break
      case 'stop1': if (still) { const d = this.left(p); go(d < -.8 ? 'back1' : d > 1.1 ? 'go' : 'lock1') } break
      case 'back1': if (this.left(p) > -.1 - lead) go('stop1'); break
      case 'lock1': if (this.bay ? full(-1) : this.reversing() && full(1)) go('turn1'); break
      case 'turn1': if (this.bay ? p.a < turn : this.ends(p, lead) > .02) go('stop2'); break
      case 'stop2': if (still) { const o = this.bay ? -p.a : this.ends(p) * .5; go(o > .13 + this.undos * .06 ? (this.undos++, 'undo1') : o < -.2 ? 'turn1' : this.bay ? 'straight' : 'lock2') } break
      case 'undo1': if (this.bay ? p.a > -.02 - turn : this.ends(p, -lead) < .06) go('stop2'); break
      case 'undo2': if (p.a < .02 + turn) go('stop3'); break
      case 'lock2': if (full(-1)) go('turn2'); break
      case 'turn2': if (-p.a < lead / R + .01) go('stop3'); break
      case 'stop3': if (still) go(p.a > .11 + this.undos * .03 ? (this.undos++, 'undo2') : p.a < -.13 ? 'turn2' : 'straight'); break
      case 'straight': if (Math.abs(st) < .12) go(this.bay ? 'in' : Math.abs(p.r) < (this.t.w - 2 * SPEC.halfW) / 2 + .2 && Math.abs(Math.sin(p.a)) < .14 ? 'adjust' : 'bad'); break
      case 'in': { this.steerWord(p.r * .5 + p.a, dt, .1); if (p.f < -4 && (Math.abs(p.r) > 1.7 || Math.abs(p.a) > .7)) go('bad'); else if (p.f > -4 && p.f < -1 && (Math.abs(p.r) > .55 || Math.abs(p.a) > .26)) go(this.redos++ > 1 ? 'bad' : 'redo'); else if (p.f > -lead - .1) go('stop4'); break }
      case 'stop4': if (still && !this.inside) go(p.f < -.6 && Math.abs(p.r) < .5 ? 'in' : p.f > .8 && Math.abs(p.r) < .5 && Math.abs(p.a) < .14 ? 'adjust' : this.redos++ > 1 ? 'bad' : 'redo'); break
      case 'redo': if (p.f < -7.5) { this.word = ''; go('in') } break
      case 'adjust': if (Math.abs(p.f) < .3 + lead && v > .15) go('stop4'); break
    }
  }
  private get late() { return !'go stop1 back1 lock1'.includes(this.phase) }
  get advice(): Advice {
    const p = this.pose(), v = Math.abs(this.car.speed), rev = this.reversing(), ph = this.phase, need = ['back1', 'redo'].includes(ph) || this.bay && ph === 'undo1' || !this.bay && ['lock1', 'turn1', 'turn2'].includes(ph) || ph === 'adjust' && p.f > 0 ? -1 : ['go', 'in', 'adjust', 'undo1', 'undo2'].includes(ph) || this.bay && ['lock1', 'turn1'].includes(ph) ? 1 : 0
    if (this.hb() && v < .15) return this.late ? { id: 'again', t: 'Non sei ancora dentro', how: `${this.touched ? 'Hai toccato qualcosa' : `Fuori posto: ${this.off()}`}. Tra poco ti riporto all’inizio e riproviamo. Se vuoi correggere da qui, abbassa il freno a mano.` } : { id: 'hb', t: 'Abbassa il freno a mano', how: `Non sei ancora nel riquadro blu: ${this.off()}. ${this.key.hb}.` }
    if (need < 0 && !rev && v < .6) return { id: 'rev' + ph, t: 'Metti la retromarcia', how: `${this.key.back}. Poi guarda dietro.` }; if (need > 0 && rev && v < .6) return { id: 'fwd' + ph, t: 'Torna in marcia avanti', how: `${this.key.fwd}.` }
    if (need > 0 && !this.car.gear && this.key.first && v < .6) return { id: 'first' + ph, t: 'Metti la prima', how: `${this.key.first}.` }
    const stop = (id: string, how: string): Advice => ({ id, t: 'Fermati', how, now: true })
    if (v > (ph === 'go' ? 3.4 : 1.7) && !ph.startsWith('stop')) return { id: 'slow', t: 'Più piano', how: 'Vai a passo d’uomo, con il piede vicino al freno.', now: true }
    switch (ph) {
      case 'go': { const d = this.left(p); return this.word !== 'dritto' ? { id: 'go' + this.word, t: `Un po’ a ${this.word}`, how: this.bay ? 'Correggi poco, poi torna dritto.' : 'Resta a circa mezzo metro dalle auto parcheggiate, poi torna dritto.' } : { id: 'go', t: 'Vai avanti piano, dritto', how: this.bay ? `Il posto è a sinistra, sotto la freccia blu. Ti dico io quando fermarti.${d > 0 ? ` Mancano ${it(d)} metri.` : ''}` : `Affianca l’auto davanti al posto libero. Ti dico io quando fermarti.${d > 0 ? ` Mancano ${it(d)} metri.` : ''}` } }
      case 'stop1': return stop('stop1', 'Frena fino a fermarti del tutto.')
      case 'back1': return { id: 'back1', t: 'Torna un po’ indietro', how: 'Hai superato il punto giusto. Vai indietro piano, dritto.' }
      case 'lock1': return this.bay ? { id: 'lock1', t: 'Volante tutto a sinistra', how: 'Resta fermo con l’auto, gira fino in fondo e tieni il volante così.' } : { id: 'lock1', t: 'Volante tutto a destra', how: 'Con l’auto ferma, gira fino in fondo e tieni il volante così.' }
      case 'turn1': return this.bay ? { id: 'turn1', t: 'Vai avanti piano', how: 'Tieni il volante tutto a sinistra, finché l’auto guarda dritta nel posto.' } : { id: 'turn1', t: 'Vai indietro piano', how: 'Tieni il volante tutto a destra. L’auto entra di traverso.' }
      case 'stop2': return stop('stop2', 'Bene così. Fermati del tutto.')
      case 'undo1': return this.bay ? { id: 'undo1', t: 'Un po’ indietro, piano', how: 'Hai girato troppo. Tieni il volante tutto a sinistra e torna indietro poco.' } : { id: 'undo1', t: 'Un po’ avanti, piano', how: 'L’auto è troppo dentro. Tieni il volante tutto a destra e vai avanti poco.' }
      case 'undo2': return { id: 'undo2', t: 'Un po’ avanti, piano', how: 'Hai girato troppo. Tieni il volante tutto a sinistra e vai avanti poco.' }
      case 'lock2': return { id: 'lock2', t: 'Volante tutto a sinistra', how: 'Con l’auto ferma, gira fino in fondo dall’altra parte e tienilo così.' }
      case 'turn2': return { id: 'turn2', t: 'Ancora indietro, piano', how: 'Tieni il volante tutto a sinistra. L’auto si raddrizza lungo il marciapiede.' }
      case 'stop3': return stop('stop3', 'Sei parallelo al marciapiede.')
      case 'straight': return { id: 'straight', t: 'Raddrizza il volante', how: 'Riportalo al centro prima di muoverti.' }
      case 'in': return this.word === 'dritto' || !this.word ? { id: 'in', t: 'Avanti piano, dritto', how: `Entra tra le linee.${p.f < -.3 ? ` Mancano ${it(-p.f)} metri.` : ''}` } : { id: 'in' + this.word, t: `Un po’ a ${this.word}`, how: 'Correggi poco, poi torna dritto.' }
      case 'stop4': return stop('stop4', 'Questo è il punto giusto.')
      case 'redo': return { id: 'redo', t: 'Torna indietro, dritto', how: `Sei fuori linea: ${this.off()}. Esci piano dal posto, poi rientriamo.` }
      case 'adjust': return p.f > 0 ? { id: 'adjB', t: 'Un po’ indietro', how: `Piano, dritto: ${it(Math.abs(p.f))} metri.` } : { id: 'adjF', t: 'Un po’ avanti', how: `Piano, dritto: ${it(Math.abs(p.f))} metri.` }
      case 'bad': return { id: 'bad', t: 'Rifacciamo la manovra', how: `${this.touched ? 'Hai toccato qualcosa' : `Fuori posto: ${this.off()}`}. ${this.key.hb}, e ti riporto all’inizio.` }
    }
  }
}
