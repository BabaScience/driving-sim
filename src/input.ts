import type { Car, Controls } from './physics.ts'
import type { Level } from './assist.ts'
export interface Settings { level: Level; sens: number; look: number; invert: boolean }
/** What the driver is using right now */
export type Hands = 'pad' | 'keys'
export type Action = 'gearUp' | 'gearDown' | 'handbrake' | 'left' | 'right' | 'menu' | 'recentre' | 'lights' | 'wipers' | 'belt' | 'neutral' | 'hazard' | 'flip' | 'radio' | 'station' | 'guide' | 'map'
const cl = (v: number, a = 0, b = 1) => v < a ? a : v > b ? b : v
const dead = (v: number, d = .09) => Math.abs(v) < d ? 0 : Math.sign(v) * (Math.abs(v) - d) / (1 - d)
interface Src { t: 'a' | 'b'; i: number; rest: number; dir: number }
export type PadMap = Record<string, Src>
/** What the setup asks for: [name, instruction, slot in the standard layout] */
export const SETUP: [string, string][] = [['a0', 'Spingi la levetta SINISTRA verso destra'], ['a2', 'Spingi la levetta DESTRA verso destra'], ['a3', 'Spingi la levetta DESTRA in basso'], ['b6', 'Premi a fondo il GRILLETTO SINISTRO'], ['b7', 'Premi a fondo il GRILLETTO DESTRO'], ['b4', 'Premi il dorsale sinistro'], ['b5', 'Premi il dorsale destro'], ['b0', 'Premi A'], ['b1', 'Premi B'], ['b2', 'Premi X'], ['b3', 'Premi Y'], ['b9', 'Premi il pulsante Menu / Start'], ['b14', 'Premi la croce a sinistra'], ['b15', 'Premi la croce a destra'], ['b12', 'Premi la croce in su'], ['b13', 'Premi la croce in giù'], ['b8', 'Premi View / Share'], ['b10', 'Premi la levetta SINISTRA come un pulsante'], ['b11', 'Premi la levetta DESTRA come un pulsante']]
/** Turns controller, keyboard and mouse into feet and hands. */
export class Input {
  set: Settings; keys = new Set<string>(); pad: Gamepad | null = null; lookX = 0; lookY = 0; horn = false; start = false; behind = false; flash = false; raw = { steer: 0, throttle: 0, brake: 0, clutch: 0 }
  /** Z, X, C held: a look left, behind, right */
  get glance() { const k = this.keys; return k.has('KeyX') ? -2.75 : k.has('KeyZ') ? .95 : k.has('KeyC') ? -1.05 : 0 }
  /** Follows the driver: the last thing touched wins, and without a controller it is the keyboard */
  hands: Hands = 'keys'; onHands: (h: Hands, lost: boolean) => void = () => {}; /** true while the keys belong to the car, not to the page */ live: () => boolean = () => true; /** a real key was pressed at least once */ typed = false; private rest: number[] | null = null
  private use(h: Hands, lost = false) { if (h === this.hands) return; this.hands = h; this.onHands(h, lost) }
  /** A controller counts as touched when it moved clearly since the keyboard took over: worn sticks and resting pedals do not */
  private follow(p: Gamepad | null) { if (!p) { if (this.rest) { this.rest = null; this.use('keys', this.hands === 'pad') } return } const now = [...p.axes, ...p.buttons.map(b => b.value)]; if (!this.rest) { this.rest = now; this.use('pad') } else if (this.hands === 'keys' && now.some((v, i) => Math.abs(v - (this.rest![i] || 0)) > .5)) this.use('pad'); else if (this.hands === 'pad') this.rest = now }
  /** Keys held as a steering direction: -1 left, 1 right */
  get turn() { const K = this.keys; return (K.has('KeyD') || K.has('ArrowRight') ? 1 : 0) - (K.has('KeyA') || K.has('ArrowLeft') ? 1 : 0) }
  private prev: boolean[] = []; private heldT: Record<number, number> = {}; private k = { throttle: 0, brake: 0, clutch: 0 }; onAction: (a: Action) => void = () => {}; onGear: (g: number) => void = () => {}
  constructor(set: Settings) { this.set = set
    addEventListener('keydown', e => { if (e.repeat || e.metaKey || e.ctrlKey || /INPUT|TEXTAREA/.test((e.target as HTMLElement).tagName) && e.code !== 'Escape') return; this.typed = true; const live = this.live(); this.keys.add(e.code); if (live && !/^(Escape|Enter|Tab|Key[GMT]|F\d+|Alt.*|Meta.*|Control.*)$/.test(e.code)) this.use('keys'); if (live && /^(Space|Arrow)/.test(e.code)) e.preventDefault(); const m: Record<string, Action> = { Space: 'handbrake', KeyQ: 'left', KeyE: 'right', Escape: 'menu', KeyC: 'recentre', KeyL: 'lights', KeyV: 'wipers', KeyB: 'belt', KeyG: 'guide', KeyX: 'flip', KeyJ: 'hazard', KeyM: 'map', KeyO: 'radio', KeyP: 'station' }; if (m[e.code]) { this.onAction(m[e.code]); if (e.code === 'KeyM') e.preventDefault() } const d = /^Digit([0-6])$/.exec(e.code); if (d) this.onGear(+d[1]); if (e.code === 'KeyR') this.onGear(-1); if (e.code === 'KeyN') this.onGear(0) })
    addEventListener('keyup', e => this.keys.delete(e.code)); addEventListener('blur', () => this.keys.clear()) }
  /** The same controller can be listed twice (macOS does this). Use the copy that actually moves. */
  private seen = new Map<number, string>(); private active = -1; private sent = ''; private sentAt = 0
  private choose(): Gamepad | null {
    const all = [...navigator.getGamepads()].filter((p): p is Gamepad => !!p && p.connected && p.axes.length + p.buttons.length > 3), now = performance.now()
    for (const p of all) { const s = p.axes.map(a => Math.round(a * 5)).join() + '|' + p.buttons.map(b => Math.round(b.value * 4)).join(), old = this.seen.get(p.index); if (old !== undefined && old !== s && (p.index === this.active || !all.some(q => q.index === this.active) || now - this.movedAt > 700)) { this.active = p.index; this.movedAt = now } this.seen.set(p.index, s) }
    if (import.meta.env?.DEV && now - this.sentAt > 700) { this.sentAt = now; const r = JSON.stringify({ focus: document.hasFocus(), using: this.active, pads: all.map(p => ({ i: p.index, id: p.id, map: p.mapping, ax: p.axes.map(a => +a.toFixed(1)), bt: p.buttons.map((b, i) => b.value > .1 ? `${i}:${b.value.toFixed(1)}` : '').filter(Boolean), n: p.buttons.length })) }); if (r !== this.sent) { this.sent = r; void fetch('/__pad', { method: 'POST', body: `${/Comet|Edg|Brave/.exec(navigator.userAgent)?.[0] || navigator.userAgent.split(' ').slice(-2).join(' ')} ${r}` }).catch(() => {}) } }
    return all.find(p => p.index === this.active) || all.find(p => p.mapping === 'standard') || all[0] || null
  }
  private movedAt = 0
  maps: Record<string, PadMap> = (() => { try { return JSON.parse(localStorage.getItem('padmaps') || '{}') } catch { return {} } })()
  setup: { step: number; map: PadMap; base: { a: number[]; b: number[] } | null; wait: boolean } | null = null
  /** Guided setup: ask for one move at a time and remember which axis or button answered. */
  private learn(p: Gamepad) {
    const q = this.setup!; if (!q.base) { q.base = { a: [...p.axes], b: p.buttons.map(b => b.value) }; return }
    const B = q.base; let best: Src | null = null, m = .55; p.axes.forEach((v, i) => { const d = v - B.a[i]; if (Math.abs(d) > m) { m = Math.abs(d); best = { t: 'a', i, rest: B.a[i], dir: Math.sign(d) } } }); if (!best) p.buttons.forEach((b, i) => { if (b.value - B.b[i] > .55) best = { t: 'b', i, rest: 0, dir: 1 } })
    if (q.wait) { if (!best) q.wait = false; return } if (best) { q.map[SETUP[q.step][0]] = best; this.next(p) }
  }
  next(p = this.raw0) { const q = this.setup; if (!q) return; q.step++; q.wait = true; if (q.step >= SETUP.length) { if (p) { this.maps[p.id] = q.map; try { localStorage.setItem('padmaps', JSON.stringify(this.maps)) } catch { /* private window */ } } this.setup = null } }
  raw0: Gamepad | null = null
  /** Rearrange a controller into the standard layout using the learned map */
  private normal(p: Gamepad): Gamepad {
    const m = this.maps[p.id]; if (!m) return p
    const get = (k: string, stick: boolean) => { const s = m[k]; if (!s) return 0; if (s.t === 'b') return p.buttons[s.i]?.value || 0; const v = p.axes[s.i] ?? s.rest; return stick ? cl((v - s.rest) * s.dir, -1, 1) : cl((v - s.rest) / (s.dir - s.rest || 1)) }
    return { id: p.id, index: p.index, connected: true, mapping: 'standard', timestamp: p.timestamp, axes: [get('a0', true), 0, get('a2', true), get('a3', true)], buttons: Array.from({ length: 17 }, (_, i) => { const v = get('b' + i, false); return { value: v, pressed: v > .5, touched: v > 0 } }), vibrationActuator: p.vibrationActuator } as unknown as Gamepad
  }
  read(dt: number, car: Car, mouse: { clutch: number; brake: number; throttle: number }, city: boolean, paused: boolean) {
    const phys = this.raw0 = this.choose(); this.follow(phys); if (phys && this.setup) this.learn(phys); this.pad = phys && !this.setup ? this.normal(phys) : null
    const p = this.pad, b = (i: number) => p?.buttons[i]?.value || 0, dn = (i: number) => !!p?.buttons[i]?.pressed, K = (...c: string[]) => c.some(x => this.keys.has(x)), L = this.set.level === 'real', E = this.set.level === 'easy'
    if (p) { const now = p.buttons.map(x => x.pressed), hit = (i: number) => now[i] && !this.prev[i]; const map: [number, Action][] = [[0, 'handbrake'], [1, E ? 'hazard' : 'gearUp'], [2, E ? 'flip' : 'gearDown'], [L ? 10 : 4, 'left'], [L ? 11 : 5, 'right'], [12, 'lights'], [13, 'wipers'], [14, 'radio'], [15, 'station'], [9, 'menu']]
      // both sticks clicked together: hazard lights. View: a tap is the belt, a hold shows or hides the picture
      if (L && now[10] && now[11] && (hit(10) || hit(11))) this.onAction('hazard'); else for (const [i, a] of map) if (hit(i)) this.onAction(a)
      for (const [i, tap, long] of [[8, 'belt', 'guide'], ...(E ? [] : [[1, '', 'neutral'], [2, '', 'neutral']])] as [number, Action | '', Action][]) { const h = this.heldT[i] || 0; if (now[i]) { this.heldT[i] = h + dt; if (h < .8 && h + dt >= .8) this.onAction(long) } else { if (h && h < .8 && tap) this.onAction(tap); this.heldT[i] = 0 } }
      this.prev = now }
    // pedals. A button foot presses in quickly, then keeps adding pressure; the clutch comes up slowly through the bite.
    const ramp = (n: 'throttle' | 'brake' | 'clutch', on: boolean, up: number, down: number) => { this.k[n] = cl(this.k[n] + (on ? up : -down) * dt); return this.k[n] }
    // a key is all or nothing: while the clutch is still biting, the foot only gives the gas needed to hold about 2000 revs
    const gas = K('KeyW', 'ArrowUp'), bite = L && !!car.gear && car.c.clutch > .12 && Math.abs(car.speed) < 4.5, load = Math.abs(car.clutchTorque), most = bite ? cl(.26 + load / 140 + (2000 - car.rpm) / 1000, .1, .95) : 1, kT = gas && this.k.throttle > most ? this.k.throttle = Math.max(most, this.k.throttle - 5 * dt) : Math.min(ramp('throttle', gas, 1.1, 4), gas ? most : 1), brOn = K('KeyS', 'ArrowDown') || L && dn(5), kB = ramp('brake', brOn, this.k.brake < .3 ? 2.4 : .75, 5), clOn = K('ShiftLeft', 'ShiftRight'), /* with the handbrake or the brake on, the foot waits at the biting point: a key cannot be held halfway */ wait = L && !clOn && !!car.gear && car.engineOn && Math.abs(car.speed) < .4 && (car.c.handbrake > .5 || brOn), /* and it goes no further while the engine is losing its breath, as long as there is gas */ low = gas && this.k.clutch > .3 && this.k.clutch < .66 && Math.abs(car.speed) < 3 && car.engineOn, kC = !clOn && low && car.rpm < 1250 ? this.k.clutch = Math.min(.66, this.k.clutch + .5 * dt) : !clOn && low && car.rpm < 1500 || wait && this.k.clutch > .3 && this.k.clutch < .68 && (gas ? load > 52 : this.k.clutch < .62) ? this.k.clutch : ramp('clutch', clOn, 7, this.k.clutch > .68 ? 3 : this.k.clutch > .3 ? .28 : 1.6)
    const raw = this.raw; raw.throttle = Math.max(b(7), kT, mouse.throttle * .35); raw.brake = Math.max(L ? 0 : b(6), kB, mouse.brake * .6); raw.clutch = Math.max(L ? b(6) : 0, kC, mouse.clutch); raw.steer = p ? dead(p.axes[0]) : 0
    this.lookX = p ? dead(p.axes[2] || 0, .12) : 0; this.lookY = p ? dead(p.axes[3] || 0, .12) : 0; this.horn = K('KeyH') || L && dn(4); this.behind = !L && dn(11); this.start = dn(3) || K('KeyI'); this.flash = K('KeyF') || !L && dn(10)
    if (paused) return
    const C: Controls = car.c, v = Math.abs(car.speed)
    C.throttle += (raw.throttle ** 1.35 - C.throttle) * cl(dt * 18); C.brake += (raw.brake ** 1.5 - C.brake) * cl(dt * 20); if (L) C.clutch += (raw.clutch - C.clutch) * cl(dt * 22)
    // hands on the wheel: limited speed, less lock when fast, and it only centres itself when rolling
    const hand = (city ? 1.9 : 1.45) * this.set.sens, key = this.turn
    if (raw.steer) { const lim = 1 / (1 + (v / 9) ** 1.6), t = Math.sign(raw.steer) * Math.abs(raw.steer) ** 1.5 * lim; C.steer += cl(t - C.steer, -hand * dt, hand * dt) }
    else if (key) C.steer = cl(C.steer + key * hand * .62 / (1 + v / 8) * dt, -1, 1)
    else { const r = Math.min(2.2, v * .42) * dt; C.steer -= cl(C.steer, -r, r) }
  }
  rumble(weak: number, strong: number, ms: number) { try { void (this.pad as unknown as { vibrationActuator?: { playEffect(t: string, o: object): Promise<unknown> } } | null)?.vibrationActuator?.playEffect('dual-rumble', { duration: ms, weakMagnitude: cl(weak), strongMagnitude: cl(strong) })?.catch?.(() => {}) } catch { /* no vibration on this controller */ } }
}
