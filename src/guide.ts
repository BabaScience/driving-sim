import type { Level } from './assist.ts'
/** What every button does at each level. The on-screen picture and the menu table both read this list. */
export const BUTTONS: Record<Level, Record<string, string>> = (() => {
  const all = { LS: 'Sterzo', RS: 'Guarda intorno', RT: 'Gas', A: 'Freno a mano', Y: 'Motore, clacson', UP: 'Luci', DOWN: 'Tergicristalli', LEFT: 'Radio', RIGHT: 'Altra stazione', VIEW: 'Cintura', MENU: 'Menu' }
  const auto = { LT: 'Freno', LB: 'Freccia sinistra', RB: 'Freccia destra', L3: 'Lampeggio', R3: 'Guarda dietro' }
  return { easy: { ...all, ...auto, B: 'Quattro frecce', X: 'Avanti, retro' }, medium: { ...all, ...auto, B: 'Marcia su', X: 'Marcia giù' }, real: { ...all, LT: 'Frizione', RB: 'Freno', LB: 'Clacson', L3: 'Freccia sinistra', R3: 'Freccia destra', B: 'Marcia su', X: 'Marcia giù' } }
})()
export const NAMES: Record<string, string> = { LS: 'Levetta sinistra', RS: 'Levetta destra', LT: 'Grilletto sinistro', RT: 'Grilletto destro', LB: 'Dorsale sinistro', RB: 'Dorsale destro', L3: 'Clic levetta sinistra', R3: 'Clic levetta destra', A: 'A (✕)', B: 'B (○)', X: 'X (□)', Y: 'Y (△)', UP: 'Croce su', DOWN: 'Croce giù', LEFT: 'Croce sinistra', RIGHT: 'Croce destra', VIEW: 'View / Share', MENU: 'Menu / Options' }
const IDX: Record<string, number> = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, VIEW: 8, MENU: 9, L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 }
/** Small picture of the controller. Parts light up while you press them. */
export class Guide {
  private parts: Record<string, SVGElement> = {}; private text: Record<string, SVGTextElement> = {}; private level: Level | '' = ''
  constructor(el: HTMLElement) {
    const p = (k: string, s: string) => s.replace(/^<(\w+)/, `<$1 data-k="${k}" class="p"`), t = (k: string, x: number, y: number, a = 'start') => `<text data-t="${k}" x="${x}" y="${y}" text-anchor="${a}"></text>`, l = (x: number, y: number, s: string) => `<text class="n" x="${x}" y="${y}" text-anchor="middle">${s}</text>`
    el.innerHTML = `<svg viewBox="-54 2 568 242" role="img" aria-label="Che cosa fa ogni pulsante del controller"><path class="body" d="M173 66H287Q318 68 328 116L340 180Q341 208 318 207Q302 206 282 176H178Q158 206 142 207Q119 208 120 180L132 116Q142 68 173 66Z"/>
${p('LT', '<rect x="160" y="10" width="50" height="22" rx="6"/>')}${p('RT', '<rect x="250" y="10" width="50" height="22" rx="6"/>')}${p('LB', '<rect x="154" y="38" width="62" height="18" rx="6"/>')}${p('RB', '<rect x="244" y="38" width="62" height="18" rx="6"/>')}
${p('L3', '<circle cx="172" cy="104" r="19"/>')}${p('R3', '<circle cx="262" cy="150" r="19"/>')}<circle class="cap" data-c="L" cx="172" cy="104" r="10"/><circle class="cap" data-c="R" cx="262" cy="150" r="10"/>
${p('UP', '<rect x="193" y="131" width="12" height="13" rx="2"/>')}${p('DOWN', '<rect x="193" y="156" width="12" height="13" rx="2"/>')}${p('LEFT', '<rect x="180" y="144" width="13" height="12" rx="2"/>')}${p('RIGHT', '<rect x="205" y="144" width="13" height="12" rx="2"/>')}
${p('VIEW', '<circle cx="213" cy="96" r="6"/>')}${p('MENU', '<circle cx="247" cy="96" r="6"/>')}${p('Y', '<circle cx="292" cy="86" r="9.5"/>')}${p('X', '<circle cx="273" cy="104" r="9.5"/>')}${p('B', '<circle cx="311" cy="104" r="9.5"/>')}${p('A', '<circle cx="292" cy="122" r="9.5"/>')}${l(292, 90, 'Y')}${l(273, 108, 'X')}${l(311, 108, 'B')}${l(292, 126, 'A')}
<path class="ln" d="M112 21H160M112 47H154M112 98H153M300 21H348M306 47H348M278 160L346 199M193 150L112 158"/>
${t('LT', 108, 25, 'end')}${t('LB', 108, 51, 'end')}${t('LS', 108, 92, 'end')}${t('L3', 108, 109, 'end')}${t('UP', 108, 140, 'end')}${t('DOWN', 108, 157, 'end')}${t('LEFT', 108, 174, 'end')}${t('RIGHT', 108, 191, 'end')}
${t('RT', 352, 25)}${t('RB', 352, 51)}${t('Y', 352, 82)}${t('B', 352, 99)}${t('X', 352, 116)}${t('A', 352, 133)}${t('RS', 352, 192)}${t('R3', 352, 209)}${t('VIEW', 226, 230, 'end')}${t('MENU', 236, 230)}</svg>`
    el.querySelectorAll<SVGElement>('[data-k]').forEach(e => { this.parts[e.dataset.k!] = e }); el.querySelectorAll<SVGTextElement>('[data-t]').forEach(e => { this.text[e.dataset.t!] = e }); this.svg = el.querySelector('svg')!; this.gl = el.querySelector('[data-c=L]')!; this.gr = el.querySelector('[data-c=R]')!
  }
  /** Point at the buttons to press now; the rest goes quiet */
  mark(keys: string[], done = false) { const part = keys.map(k => k === 'LS' ? 'L3' : k === 'RS' ? 'R3' : k); for (const [k, e] of Object.entries(this.parts)) { e.classList.toggle('want', part.includes(k)); e.classList.toggle('done', done && part.includes(k)) } for (const [k, e] of Object.entries(this.text)) { e.classList.toggle('want', keys.includes(k)); e.classList.toggle('dim', !keys.includes(k)) } }
  private gl: SVGElement; private gr: SVGElement; private svg: SVGSVGElement; private saidAt = 0; said = ''
  /** Small: just the controller, without the names around it */
  small(on: boolean) { this.svg.setAttribute('viewBox', on ? '112 4 236 210' : '-54 2 568 242'); this.svg.classList.toggle('small', on) }
  update(level: Level, pad: Gamepad) {
    if (level !== this.level) { this.level = level; const pre: Record<string, string> = { UP: '↑ ', DOWN: '↓ ', LEFT: '← ', RIGHT: '→ ', A: 'A: ', B: 'B: ', X: 'X: ', Y: 'Y: ', L3: 'Clic: ', R3: 'Clic: ', VIEW: '◀ ', MENU: '▶ ' }; for (const [k, e] of Object.entries(this.text)) { e.textContent = (pre[k] || '') + BUTTONS[level][k]; e.classList.toggle('sig', /^Freccia/.test(BUTTONS[level][k])) } for (const [k, e] of Object.entries(this.parts)) e.classList.toggle('sig', /^Freccia/.test(BUTTONS[level][k])) }
    for (const [k, e] of Object.entries(this.parts)) { const on = (pad.buttons[IDX[k]]?.value || 0) > .15; e.classList.toggle('on', on); if (on) { this.said = BUTTONS[level][k]; this.saidAt = performance.now() } }
    if (this.said && performance.now() - this.saidAt > 1100) this.said = ''
    this.gl.setAttribute('transform', `translate(${(pad.axes[0] || 0) * 7} ${(pad.axes[1] || 0) * 7})`); this.gr.setAttribute('transform', `translate(${(pad.axes[2] || 0) * 7} ${(pad.axes[3] || 0) * 7})`)
  }
}
