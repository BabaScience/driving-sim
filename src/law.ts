/** Italian traffic law, as far as it applies to a short city drive.
 * Points: table of art. 126-bis. Minimum fines are given only where a published source confirmed them (checked December 2026); otherwise `eur` is null. */
export interface Offence { name: string; art: string; pts: number; eur: number | null; grave: boolean }
export const LAW = {
  red: { name: 'Passaggio con il semaforo rosso', art: 'art. 146 c. 3', pts: 6, eur: 167, grave: true },
  stop: { name: 'Mancato arresto allo STOP', art: 'art. 145 c. 5', pts: 6, eur: null, grave: true },
  yield: { name: 'Mancata precedenza', art: 'art. 145 c. 10', pts: 5, eur: null, grave: true },
  people: { name: 'Mancata precedenza a un pedone sulle strisce', art: 'art. 191 c. 1', pts: 8, eur: null, grave: true },
  noentry: { name: 'Ingresso in senso vietato', art: 'art. 146 c. 2', pts: 2, eur: 42, grave: true },
  turn: { name: 'Svolta vietata da un segnale', art: 'art. 146 c. 2', pts: 2, eur: 42, grave: true },
  line: { name: 'Striscia continua superata', art: 'art. 146 c. 2', pts: 2, eur: 42, grave: false },
  bus: { name: 'Marcia nella corsia riservata ai bus', art: 'art. 7 c. 14', pts: 0, eur: 83, grave: false },
  wrongside: { name: 'Marcia contromano', art: 'art. 143 c. 11', pts: 4, eur: null, grave: true },
  speed1: { name: 'Fino a 10 km/h oltre il limite', art: 'art. 142 c. 7', pts: 0, eur: 42, grave: false },
  speed2: { name: 'Da 10 a 40 km/h oltre il limite', art: 'art. 142 c. 8', pts: 3, eur: 173, grave: true },
  speed3: { name: 'Da 40 a 60 km/h oltre il limite', art: 'art. 142 c. 9', pts: 6, eur: 543, grave: true },
  belt: { name: 'Guida senza cintura', art: 'art. 172', pts: 5, eur: 83, grave: true },
  signal: { name: 'Svolta o partenza senza freccia', art: 'art. 154 c. 8', pts: 2, eur: null, grave: false },
  gap: { name: 'Distanza di sicurezza non rispettata', art: 'art. 149', pts: 3, eur: null, grave: false },
  lights: { name: 'Guida di notte senza fari', art: 'art. 152', pts: 1, eur: null, grave: false },
} satisfies Record<string, Offence>
export type LawId = keyof typeof LAW
export class Licence {
  points = 20; fines = 0; unknown = 0; log: { id: LawId; t: number; street: string }[] = []
  reset() { this.points = 20; this.fines = 0; this.unknown = 0; this.log = [] }
  book(id: LawId, t: number, street: string) { const o: Offence = LAW[id]; this.points = Math.max(0, this.points - o.pts); if (o.eur) this.fines += o.eur; else this.unknown++; this.log.push({ id, t, street }); return o }
}
export const speedOffence = (kmh: number, limit: number): LawId | null => { const v = kmh - Math.max(5, kmh * .05) - limit; return v > 40 ? 'speed3' : v > 10 ? 'speed2' : v > 0 ? 'speed1' : null } // the measured speed is reduced by 5%, at least 5 km/h
