/** Moves through the menu with the controller: stick or cross to choose, A to open, B to go back. */
const REPEAT = .17, FIRST = .38
export class MenuPad {
  private was: boolean[] = []; private dir = ''; private wait = 0; private marked: Element | null = null
  onBack: () => void = () => {}
  /** The part of the page that is on top now, or null when the car is driving */
  layer: () => HTMLElement | null; constructor(layer: () => HTMLElement | null) { this.layer = layer }
  private list(el: HTMLElement) { return [...el.querySelectorAll<HTMLElement>('button,input,select,a[href]')].filter(e => !(e as HTMLButtonElement).disabled && (e.offsetParent || (e as HTMLInputElement).type === 'file') && e.getClientRects().length) }
  update(dt: number, pad: Gamepad | null, busy: boolean) {
    const el = this.layer(), now = pad ? pad.buttons.map(b => b.pressed) : [], hit = (i: number) => !!now[i] && !this.was[i] && this.was.length > 0, x = pad?.axes[0] || 0, y = pad?.axes[1] || 0
    const dir = now[12] || y < -.6 ? 'up' : now[13] || y > .6 ? 'down' : now[14] || x < -.6 ? 'left' : now[15] || x > .6 ? 'right' : ''
    if (el && pad && !busy) {
      const ry = pad.axes[3] || 0; if (Math.abs(ry) > .2) (el.querySelector('.card') || el).scrollTop += ry * 900 * dt // right stick reads down a long list
      if (dir) { if (dir !== this.dir) { this.move(el, dir); this.wait = FIRST } else if ((this.wait -= dt) < 0) { this.wait = REPEAT; this.move(el, dir) } }
      if (hit(0)) { const f = document.activeElement as HTMLElement; if (f && el.contains(f)) f.click(); else this.move(el, 'first') } else if (hit(1)) this.onBack()
    }
    this.dir = dir; this.was = now
    // a mark of our own: the browser hides its focus ring when the page has not been clicked yet
    const f = document.activeElement, mark = el && document.body.classList.contains('bypad') && f && el.contains(f) ? f : null; if (mark !== this.marked) { this.marked?.classList.remove('sel'); mark?.classList.add('sel'); this.marked = mark }
  }
  /** One step in a direction, asked by the arrow keys */
  go(dir: string) { const el = this.layer(); if (el) this.move(el, dir) }
  private move(el: HTMLElement, dir: string) {
    document.body.classList.add('bypad'); const f = document.activeElement as HTMLElement, all = this.list(el); if (!all.length) return
    if (!f || !el.contains(f) || dir === 'first') { (all.find(e => e.dataset.first !== undefined) || all[0]).focus(); return }
    // left and right change a slider or a choice; up and down leave it
    if (dir === 'left' || dir === 'right') { const d = dir === 'left' ? -1 : 1; if (f instanceof HTMLSelectElement) { f.selectedIndex = Math.max(0, Math.min(f.options.length - 1, f.selectedIndex + d)); f.dispatchEvent(new Event('input')); f.dispatchEvent(new Event('change')); return } if (f instanceof HTMLInputElement && f.type === 'range') { const n = Math.max(+f.step, (+f.max - +f.min) / 20); f.value = String(+f.value + d * n); f.dispatchEvent(new Event('input')); return } }
    const c = (e: HTMLElement) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] }, [fx, fy] = c(f), v = dir === 'left' || dir === 'right' ? 0 : 1, s = dir === 'left' || dir === 'up' ? -1 : 1; let best: HTMLElement | null = null, m = Infinity
    for (const e of all) { if (e === f) continue; const p = c(e), along = (p[v] - [fx, fy][v]) * s, off = Math.abs(p[1 - v] - [fx, fy][1 - v]); if (along < 6 || !v && off > 60) continue; const q = along + off * 1.6; if (q < m) { m = q; best = e } }
    if (best) { best.focus(); best.scrollIntoView({ block: 'nearest' }) }
  }
}
