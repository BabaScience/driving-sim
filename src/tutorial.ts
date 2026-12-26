import type { Car } from './physics.ts'
import type { Cabin } from './cabin.ts'
import type { Hands, Input } from './input.ts'
import type { Assist, Level } from './assist.ts'
/** One thing to try. keys: the buttons that light up. ok: true once the car has really done it. */
export interface TourStep { keys: string[]; t: string; how: string; ok: (dt: number) => boolean; drive?: boolean; after?: () => void }
/** The tour of the controls: every button or key, one at a time, in the empty yard. */
export class Tour {
  active = false; steps: TourStep[] = []; i = 0; praise = 0; hint = ''; level: Level = 'easy'; hands: Hands = 'pad'; onStep: (s: TourStep) => void = () => {}; onDone: (l: Level) => void = () => {}
  private seen: Record<string, number> = {}; private acts = new Set<string>()
  car: Car; cab: Cabin; input: Input; assist: Assist
  constructor(car: Car, cab: Cabin, input: Input, assist: Assist) { this.car = car; this.cab = cab; this.input = input; this.assist = assist }
  get step(): TourStep | undefined { return this.active ? this.steps[this.i] : undefined }
  act(a: string) { if (this.active && !this.praise) this.acts.add(a) }
  end() { this.active = false }
  /** The driver took the other thing in hand: go on from the same point with that */
  swap(h: Hands) { if (!this.active || h === this.hands) return; const t = this.step!.t, i = this.i; this.begin(this.level, h, true); const n = this.steps.findIndex(s => s.t === t); this.i = n < 0 ? Math.min(i, this.steps.length - 1) : n; this.onStep(this.steps[this.i]) }
  begin(level: Level, hands: Hands, quiet = false) {
    this.hands = hands; this.level = level; this.active = true; this.i = 0; this.praise = 0; this.hint = ''; this.seen = {}; this.acts.clear()
    const c = this.car, s = this.cab.sw, raw = this.input.raw, I = this.input, easy = level === 'easy', real = level === 'real', brake = real ? 'RB' : 'LT', brakeName = real ? 'dorsale destro' : 'grilletto sinistro'
    const both = (v: number, k: string, lim: number) => { if (v < -lim) this.seen[k + '-'] = 1; if (v > lim) this.seen[k + '+'] = 1; return !!(this.seen[k + '-'] && this.seen[k + '+']) }, keep = (on: boolean, dt: number, sec: number) => { this.seen.keep = on ? (this.seen.keep || 0) + dt : 0; return this.seen.keep > sec }, act = (a: string) => () => this.acts.has(a)
    if (hands === 'keys') { this.steps = this.keyboard(both, keep, act); if (!quiet) this.onStep(this.steps[0]); return }
    const L: TourStep[] = [
      { keys: ['RS'], t: 'Guarda intorno', how: 'Spingi la levetta destra a sinistra, poi a destra. Se la lasci, la testa torna dritta.', ok: () => both(I.lookX, 'look', .7) },
      { keys: ['LS'], t: 'Gira il volante', how: 'Spingi la levetta sinistra a sinistra, poi a destra. Guarda il volante.', ok: () => both(raw.steer, 'steer', .7) },
      { keys: ['VIEW'], t: 'Allaccia la cintura', how: 'Tocca il pulsantino al centro, quello a sinistra.', ok: () => s.belt }]
    if (real) L.push({ keys: ['LT'], t: 'Premi la frizione', how: 'Premi a fondo il grilletto sinistro.', ok: () => raw.clutch > .93 }, { keys: ['LT'], t: 'Rilasciala piano', how: 'Mettici circa due secondi. La fascia tratteggiata sulla barra della frizione è lo stacco: lì vai ancora più piano.', ok: dt => { const v = raw.clutch; if (v > .68) this.seen.bite = 0; else if (v > .32) this.seen.bite = (this.seen.bite || 0) + dt; if (v < .1 && (this.seen.bite || 0) < .5) { this.hint = 'Troppo veloce. Premila di nuovo e rilasciala più piano.' } return v < .1 && (this.seen.bite || 0) >= .5 } })
    L.push({ keys: ['Y'], t: 'Avvia il motore', how: 'Tieni premuto Y finché senti il motore.', ok: () => c.engineOn },
      { keys: [brake], t: 'Frena', how: `Tieni premuto il ${brakeName}. ${real ? 'Più a lungo lo tieni, più forte frena.' : 'Più premi, più forte frena.'}`, ok: dt => keep(raw.brake > .5, dt, .4) },
      { keys: [real ? 'L3' : 'LB'], t: 'Freccia a sinistra', how: real ? 'Premi la levetta sinistra, come un pulsante.' : 'Premi il dorsale sinistro.', ok: () => s.signal === -1 },
      { keys: [real ? 'R3' : 'RB'], t: 'Freccia a destra', how: real ? 'Premi la levetta destra, come un pulsante.' : 'Premi il dorsale destro.', ok: () => s.signal === 1 },
      { keys: [real ? 'R3' : 'RB'], t: 'Spegni la freccia', how: 'Premi di nuovo lo stesso. Dopo una curva si spegne da sola.', ok: () => s.signal === 0 })
    if (easy) L.push({ keys: ['B'], t: 'Quattro frecce', how: 'Premi B. Lampeggiano tutte e quattro, per avvisare gli altri.', ok: () => s.hazard, after: () => { s.hazard = false } })
    if (real) L.push({ keys: ['L3', 'R3'], t: 'Quattro frecce', how: 'Premi le due levette nello stesso momento.', ok: () => s.hazard, after: () => { s.hazard = false; s.signal = 0 } })
    L.push({ keys: ['UP'], t: 'Fari', how: 'Premi due volte la croce in su: prima le luci di posizione, poi i fari.', ok: () => s.lights === 2 },
      { keys: ['DOWN'], t: 'Tergicristalli', how: 'Premi la croce in giù. Ogni volta vanno più veloci.', ok: () => s.wipers > 0, after: () => { s.wipers = 0 } },
      { keys: ['LEFT'], t: 'Accendi o spegni la radio', how: 'Premi la croce a sinistra.', ok: act('radio') },
      { keys: ['RIGHT'], t: 'Cambia stazione', how: 'Premi la croce a destra.', ok: act('station'), after: () => { s.radio = false } })
    if (real) L.push({ keys: ['LB'], t: 'Clacson', how: 'Premi il dorsale sinistro.', ok: () => I.horn }); else L.push({ keys: ['L3'], t: 'Lampeggia con i fari', how: 'Premi la levetta sinistra, come un pulsante.', ok: () => I.flash }, { keys: ['R3'], t: 'Guarda dietro', how: 'Tieni premuta la levetta destra, come un pulsante. Ti serve in retromarcia.', ok: dt => keep(I.behind, dt, .5) })
    if (level === 'medium') L.push({ keys: ['B'], t: 'Prima marcia', how: 'Premi B una volta: dal folle alla prima.', ok: () => c.gear === 1 })
    if (real) L.push({ keys: ['LT', 'B'], t: 'Prima marcia', how: 'Tieni giù il grilletto sinistro, poi premi B. Non lasciare il grilletto.', ok: () => c.gear === 1 })
    L.push({ keys: ['A'], t: 'Abbassa il freno a mano', how: `Premi A.${real ? ' Tieni giù la frizione.' : ''}`, ok: () => !this.cab.hbOn },
      { keys: real ? ['LT', 'RT'] : ['RT'], drive: true, t: 'Parti', how: real ? 'Un po’ di gas con il grilletto destro, e alza piano la frizione finché l’auto si muove.' : 'Premi piano il grilletto destro.', ok: () => c.kmh > 6 && (!real || c.c.clutch < .25) })
    if (!real) L.push({ keys: ['Y'], drive: true, t: 'Clacson', how: 'Mentre l’auto si muove, Y è il clacson.', ok: () => I.horn })
    if (level === 'medium') L.push({ keys: ['B'], drive: true, t: 'Seconda marcia', how: 'Arriva a circa 15 km/h, lascia il gas e premi B.', ok: () => c.gear === 2 && c.kmh > 4 })
    if (real) L.push({ keys: ['LT', 'B'], drive: true, t: 'Seconda marcia', how: 'A circa 15 km/h: lascia il gas, frizione giù, premi B, frizione su.', ok: () => c.gear === 2 && c.c.clutch < .25 && c.kmh > 4 })
    L.push({ keys: real ? ['RB', 'LT'] : ['LT'], drive: true, t: 'Ferma l’auto', how: real ? 'Frena tenendo premuto il dorsale destro. Premi la frizione appena prima di fermarti.' : 'Premi piano il grilletto sinistro finché l’auto si ferma.', ok: dt => keep(c.engineOn && Math.abs(c.kmh) < .4 && raw.brake > .05, dt, .3) })
    if (easy) L.push({ keys: ['X'], t: 'Metti la retromarcia', how: 'Con l’auto ferma, premi X.', ok: () => this.assist.back }); else L.push({ keys: real ? ['LT', 'X'] : ['X'], t: 'Metti la retromarcia', how: `${real ? 'Frizione giù. ' : ''}Premi X finché vedi R. Dalla seconda: prima, poi folle, poi R.`, ok: () => c.gear === -1 })
    L.push({ keys: real ? ['LT', 'RT'] : ['RT', 'R3'], drive: true, t: 'Vai un po’ indietro', how: real ? 'Poco gas, e alza piano la frizione. Guarda dietro con la levetta destra.' : 'Guarda dietro (tieni premuta la levetta destra) e dai poco gas.', ok: () => c.kmh < -2.5 },
      { keys: real ? ['RB', 'LT'] : ['LT'], drive: true, t: 'Fermati di nuovo', how: `Frena con il ${brakeName}${real ? ', frizione giù' : ''}.`, ok: dt => keep(c.engineOn && Math.abs(c.kmh) < .4 && raw.brake > .05, dt, .3) })
    if (easy) L.push({ keys: ['X'], t: 'Torna in avanti', how: 'Premi di nuovo X.', ok: () => !this.assist.back }); else L.push({ keys: real ? ['LT', 'B'] : ['B'], t: 'Torna in folle', how: `${real ? 'Frizione giù, poi tieni' : 'Tieni'} premuto B per un secondo. Funziona da ogni marcia.`, ok: act('neutral') })
    L.push({ keys: ['A'], t: 'Tira il freno a mano', how: 'Premi A.', ok: () => this.cab.hbOn }, { keys: ['Y'], t: 'Spegni il motore', how: 'Con l’auto ferma, tieni premuto Y.', ok: () => !c.engineOn && !s.key })
    this.steps = L; if (!quiet) this.onStep(L[0])
  }
  /** The same tour for who drives with the keys: right hand on the arrows, left hand on Maiusc and the numbers */
  private keyboard(both: (v: number, k: string, lim: number) => boolean, keep: (on: boolean, dt: number, sec: number) => boolean, act: (a: string) => () => boolean): TourStep[] {
    const c = this.car, s = this.cab.sw, raw = this.input.raw, I = this.input, stopped = (dt: number) => keep(c.engineOn && Math.abs(c.kmh) < .4 && raw.brake > .05, dt, .3)
    return [
      { keys: ['Z', 'C'], t: 'Guarda intorno', how: 'Tieni premuto [Z] per guardare a sinistra, poi [C] per guardare a destra. Puoi anche trascinare con il mouse.', ok: () => both(I.glance, 'look', .7) },
      { keys: ['←', '→'], t: 'Gira il volante', how: 'Mano destra sulle frecce. Tieni premuto [←], poi [→]. Più a lungo premi, più il volante gira.', ok: () => both(c.c.steer, 'steer', .3) },
      { keys: ['B'], t: 'Allaccia la cintura', how: 'Premi [B].', ok: () => s.belt },
      { keys: ['Maiusc'], t: 'Premi la frizione', how: 'Mano sinistra. Tieni premuto [Maiusc], il tasto delle maiuscole.', ok: () => raw.clutch > .93 },
      { keys: ['Maiusc'], t: 'Lasciala salire', how: 'Premi [Maiusc] e poi lascialo. La frizione sale da sola e rallenta nello stacco, la fascia tratteggiata sulla barra.', ok: () => { if (raw.clutch > .9) this.seen.down = 1; return !!this.seen.down && raw.clutch < .1 } },
      { keys: ['I'], t: 'Avvia il motore', how: 'Tieni premuto [I] finché senti il motore.', ok: () => c.engineOn },
      { keys: ['↓'], t: 'Frena', how: 'Tieni premuto [↓]. Più a lungo lo tieni, più forte frena.', ok: dt => keep(raw.brake > .4, dt, .3) },
      { keys: ['Q'], t: 'Freccia a sinistra', how: 'Premi [Q].', ok: () => s.signal === -1 },
      { keys: ['E'], t: 'Freccia a destra', how: 'Premi [E].', ok: () => s.signal === 1 },
      { keys: ['E'], t: 'Spegni la freccia', how: 'Premi di nuovo [E]. Dopo una curva si spegne da sola.', ok: () => s.signal === 0 },
      { keys: ['J'], t: 'Quattro frecce', how: 'Premi [J]. Lampeggiano tutte e quattro, per avvisare gli altri.', ok: () => s.hazard, after: () => { s.hazard = false; s.signal = 0 } },
      { keys: ['L'], t: 'Fari', how: 'Premi due volte [L]: prima le luci di posizione, poi i fari.', ok: () => s.lights === 2 },
      { keys: ['V'], t: 'Tergicristalli', how: 'Premi [V]. Ogni volta vanno più veloci.', ok: () => s.wipers > 0, after: () => { s.wipers = 0 } },
      { keys: ['O'], t: 'Accendi o spegni la radio', how: 'Premi [O]. Con [P] cambi stazione.', ok: act('radio'), after: () => { s.radio = false } },
      { keys: ['Maiusc', '1'], t: 'Prima marcia', how: 'Tieni giù [Maiusc] e premi [1]. Non lasciare ancora [Maiusc].', ok: () => c.gear === 1 },
      { keys: ['Spazio'], t: 'Abbassa il freno a mano', how: 'Premi [Spazio]. Tieni giù [Maiusc].', ok: () => !this.cab.hbOn },
      { keys: ['↑', 'Maiusc'], drive: true, t: 'Parti', how: 'Tieni premuto [↑], poi lascia [Maiusc]. Continua con [↑] finché l’auto si muove.', ok: () => c.kmh > 6 && c.c.clutch < .25 },
      { keys: ['I'], drive: true, t: 'Clacson', how: 'Mentre l’auto si muove, [I] è il clacson. Funziona anche [H].', ok: () => I.horn },
      { keys: ['Maiusc', '2'], drive: true, t: 'Seconda marcia', how: 'A circa 15 km/h: lascia [↑], tieni giù [Maiusc], premi [2], lascia [Maiusc].', ok: () => c.gear === 2 && c.c.clutch < .25 && c.kmh > 4 },
      { keys: ['↓', 'Maiusc'], drive: true, t: 'Ferma l’auto', how: 'Tieni premuto [↓]. Premi [Maiusc] appena prima di fermarti, altrimenti il motore si spegne.', ok: stopped },
      { keys: ['Maiusc', 'R'], t: 'Metti la retromarcia', how: 'Con l’auto ferma: tieni giù [Maiusc] e premi [R].', ok: () => c.gear === -1 },
      { keys: ['↑', 'Maiusc', 'X'], drive: true, t: 'Vai un po’ indietro', how: 'Tieni premuto [X] per guardare dietro. Poi [↑], e lascia [Maiusc].', ok: () => c.kmh < -2.5 },
      { keys: ['↓', 'Maiusc'], drive: true, t: 'Fermati di nuovo', how: 'Tieni premuti [↓] e [Maiusc].', ok: stopped },
      { keys: ['Maiusc', 'N'], t: 'Torna in folle', how: 'Tieni giù [Maiusc] e premi [N].', ok: () => c.gear === 0 },
      { keys: ['Spazio'], t: 'Tira il freno a mano', how: 'Premi [Spazio].', ok: () => this.cab.hbOn }, { keys: ['I'], t: 'Spegni il motore', how: 'Con l’auto ferma, tieni premuto [I].', ok: () => !c.engineOn && !s.key }]
  }
  skip() { if (this.active && !this.praise) this.next() }
  private next() { const s = this.steps[this.i]; s.after?.(); this.i++; this.seen = {}; this.acts.clear(); this.hint = ''; this.praise = 0; if (this.i >= this.steps.length) { this.active = false; this.onDone(this.level) } else this.onStep(this.steps[this.i]) }
  update(dt: number) {
    const s = this.step; if (!s) return; if (this.praise > 0) { this.praise -= dt; if (this.praise <= 0) this.next(); return }
    const c = this.car, needs = this.i > this.steps.findIndex(x => x.t === 'Avvia il motore') && s.t !== 'Spegni il motore'
    // something went wrong on the way: say how to get back
    const was = this.hint; if (needs && !c.engineOn) this.hint = `Il motore si è spento. Tieni premuto ${this.hands === 'pad' ? 'Y' : '[I]'} per riavviarlo${this.level === 'real' ? ', con la frizione giù' : ''}.`; else if (s.drive && this.cab.hbOn) this.hint = `Il freno a mano è tirato. Premi ${this.hands === 'pad' ? 'A' : '[Spazio]'} per abbassarlo.`; else if (s.t === 'Parti' && this.level !== 'easy' && c.gear !== 1) this.hint = 'Qui ti serve la prima.'; else if (/^Il |^Qui /.test(was)) this.hint = ''
    if (s.ok(dt)) { this.praise = .9; this.hint = '' }
  }
}
