import type { Hands } from './input.ts'
/** How a key is written in a sentence: [Maiusc], [1], [↑]. The page draws it as a key, the voice reads it out, the picture lights it up. */
const CODES: Record<string, string[]> = { Maiusc: ['ShiftLeft', 'ShiftRight'], Spazio: ['Space'], '↑': ['ArrowUp', 'KeyW'], '↓': ['ArrowDown', 'KeyS'], '←': ['ArrowLeft', 'KeyA'], '→': ['ArrowRight', 'KeyD'], Esc: ['Escape'] }
export const codes = (k: string) => CODES[k] || [/^\d$/.test(k) ? 'Digit' + k : 'Key' + k]
const SAY: Record<string, string> = { '↑': 'il tasto su', '↓': 'il tasto giù', '←': 'il tasto sinistra', '→': 'il tasto destra', Maiusc: 'Maiuscolo' }
/** A sentence for the voice */
export const spoken = (t: string) => t.replace(/\[([^\]]+)\]/g, (_, k: string) => SAY[k] || k)
/** Writes a sentence on the page, with its keys drawn as keys */
export function put(el: HTMLElement, t: string) { if (el.dataset.t === t) return; el.dataset.t = t; const l = t.split(/\[([^\]]+)\]/), out: (Node | string)[] = []; for (let i = 0; i < l.length; i++) { if (i % 2 === 0) { out.push(l[i]); continue } const k = document.createElement('kbd'), end = /^[.,:;)!?]+/.exec(l[i + 1])?.[0] || ''; k.textContent = l[i]; if (!end) { out.push(k); continue } /* a full stop never starts a line on its own */ const w = document.createElement('span'); w.style.whiteSpace = 'nowrap'; w.append(k, end); l[i + 1] = l[i + 1].slice(end.length); out.push(w) } el.replaceChildren(...out) }
const PAD: [RegExp, string][] = [[/grilletto sinistro/, 'LT'], [/grilletto destro/, 'RT'], [/dorsale sinistro/, 'LB'], [/dorsale destro/, 'RB'], [/clic sulla levetta sinistra/, 'L3'], [/clic sulla levetta destra/, 'R3'], [/la levetta destra/, 'RS'], [/A \/ ✕/, 'A'], [/B \/ ○/, 'B'], [/X \/ □/, 'X'], [/Y \/ △/, 'Y'], [/View \/ Share/, 'VIEW']]
/** The buttons an instruction talks about. "Frizione" counts also when its button is not named. */
export function wants(t: string, hands: Hands) { const clutch = /frizione/i.test(t), l = hands === 'pad' ? PAD.filter(([r]) => r.test(t)).map(q => q[1]) : [...t.matchAll(/\[([^\]]+)\]/g)].map(m => m[1]); const c = hands === 'pad' ? 'LT' : 'Maiusc'; if (clutch && !l.includes(c)) l.push(c); return l }

/** What each key does, for the picture and the table */
export const KEYS: [string[], string][] = [[['↑'], 'Gas'], [['↓'], 'Freno'], [['←', '→'], 'Sterzo'], [['Maiusc'], 'Frizione'], [['1', '2', '3', '4', '5'], 'Marce'], [['N'], 'Folle'], [['R'], 'Retromarcia'], [['Spazio'], 'Freno a mano'], [['Q'], 'Freccia sinistra'], [['E'], 'Freccia destra'], [['I'], 'Motore, clacson'], [['B'], 'Cintura'], [['Z'], 'Guarda a sinistra'], [['X'], 'Guarda dietro'], [['C'], 'Guarda a destra'], [['L'], 'Luci'], [['V'], 'Tergicristalli'], [['J'], 'Quattro frecce'], [['F'], 'Lampeggio'], [['H'], 'Clacson'], [['O'], 'Radio'], [['P'], 'Altra stazione'], [['M'], 'Mappa'], [['G'], 'Disegno dei tasti'], [['T'], 'Schermo intero'], [['Esc'], 'Menu']]
const NAME: Record<string, string> = Object.fromEntries(KEYS.flatMap(([l, n]) => l.map(k => [k, n]))); NAME['6'] = 'Marce'; NAME['←'] = NAME['→'] = 'Sterzo'
type Cap = [key: string, x: number, y: number, w?: number]
type Word = [text: string, x: number, y: number, anchor?: string, fine?: boolean]
/** Picture of the keys that drive the car, by what they do. Keys light up while you press them. */
export class Board {
  private el: HTMLElement; private caps: Record<string, SVGElement> = {}; private is = false; private top = 0; private want = ''; private last: string[] = []; private saidAt = 0; said = ''
  constructor(el: HTMLElement) { this.el = el; this.draw(5) }
  private draw(top: number) {
    this.top = top; this.want = ''; const gears = [...Array.from({ length: top }, (_, i) => String(i + 1)), 'N', 'R'], s = this.is, pitch = s && top > 5 ? 30 : 34, c: Cap[] = gears.map((k, i) => [k, 6 + i * pitch, 6, pitch - 4]), t: Word[] = []
    if (s) c.push(['Maiusc', 6, 42, 64], ['Q', 78, 42], ['E', 112, 42], ['↑', 180, 42], ['Spazio', 6, 78, 64], ['B', 78, 78], ['I', 112, 78], ['←', 146, 78], ['↓', 180, 78], ['→', 214, 78])
    else {
      t.push(['Marce, folle, retro', 6 + gears.length * 34 + 8, 26]); const row = (i: number) => 50 + i * 38
      ;([['Maiusc', 'Frizione'], ['Spazio', 'Freno a mano']] as const).forEach(([k, n], i) => { c.push([k, 6, row(i), 76]); t.push([n, 90, row(i) + 20]) })
      ;([['Q', 'Freccia sinistra'], ['E', 'Freccia destra'], ['I', 'Motore, clacson']] as const).forEach(([k, n], i) => { c.push([k, 6, row(i + 2)]); t.push([n, 44, row(i + 2) + 20]) })
      ;([['B', 'Cintura'], ['L', 'Luci'], ['V', 'Tergicristalli'], ['J', 'Quattro frecce'], ['O', 'Radio']] as const).forEach(([k, n], i) => { c.push([k, 206, row(i)]); t.push([n, 244, row(i) + 20]) })
      c.push(['↑', 460, row(0)], ['←', 426, row(0) + 34], ['↓', 460, row(0) + 34], ['→', 494, row(0) + 34], ['Z', 426, row(3)], ['X', 460, row(3)], ['C', 494, row(3)], ['M', 426, row(4)])
      t.push(['Gas', 498, row(0) + 20], ['Sterzo', 418, row(0) + 54, 'end'], ['Freno', 475, row(0) + 82, 'middle'], ['o W, A, S, D', 475, row(0) + 100, 'middle', true], ['Guarda', 418, row(3) + 20, 'end'], ['Mappa', 464, row(4) + 20])
    }
    this.el.innerHTML = `<svg class="board${s ? ' small' : ''}" viewBox="${s ? '0 0 250 114' : '0 0 536 238'}" role="img" aria-label="Che cosa fa ogni tasto della tastiera">${c.map(([k, x, y, w = 30]) => `<g data-k="${k}" class="p"><rect x="${x}" y="${y}" width="${w}" height="30" rx="7"/><text class="n" x="${x + w / 2}" y="${y + 20.500}" text-anchor="middle">${k}</text></g>`).join('')}${t.map(([n, x, y, a = 'start', fine]) => `<text x="${x}" y="${y}" text-anchor="${a}"${fine ? ' class="fine"' : ''}>${n}</text>`).join('')}</svg>`
    this.caps = {}; this.el.querySelectorAll<SVGElement>('[data-k]').forEach(e => { this.caps[e.dataset.k!] = e }); this.mark(this.last)
  }
  /** Small: only the keys you need while driving, without the words */
  small(on: boolean) { if (on !== this.is) { this.is = on; this.draw(this.top) } }
  /** Point at the keys to press now */
  mark(keys: string[], done = false) { const id = keys.join() + done; if (id === this.want) return; this.want = id; this.last = keys; for (const [k, e] of Object.entries(this.caps)) { e.classList.toggle('want', keys.includes(k)); e.classList.toggle('done', done && keys.includes(k)) } }
  update(down: Set<string>, top: number) {
    if (top !== this.top) this.draw(top); for (const [k, e] of Object.entries(this.caps)) e.classList.toggle('on', codes(k).some(c => down.has(c)))
    for (const k of Object.keys(NAME)) if (codes(k).some(c => down.has(c))) { this.said = NAME[k]; this.saidAt = performance.now() } if (this.said && performance.now() - this.saidAt > 1100) this.said = ''
  }
}
