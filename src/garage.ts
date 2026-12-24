// The cars you can drive. Every number is what a real car of this kind has: torque at each engine speed, gear ratios, weight and where it sits, tyres, brakes.
// The driver and a bag are already in the weight. `use()` puts one car's numbers in SPEC, which the physics, the parking guide and the sound read.
export type CarId = 'panda' | 'cinquino' | 'compatta' | 'suv' | 'spider' | 'coupe'
export interface EngineSound {
  /** when each cylinder fires, as a part of the two-turn cycle, and how loud and late each one is */ fire: number[]; amp: number[]; late: number[]
  /** exhaust: length of the long and short pipe in seconds, tone, loudness */ pipe: [number, number]; tone: number; exhaust: number
  /** knock and size of the block, valve noise, air intake */ knock: number; block: number; valves: number; intake: number
  /** hum of the body with the engine's shake, whistle of the turbo, fan of an air-cooled engine */ hum: number; turbo: number; fan: number; gain: number; starter: number; horn: [number, number]
}
export interface Look {
  paint: number; dash: number; trim: number; cloth: number; cloth2: number; lining: number
  /** size of the cabin against the Panda's, and how much higher it sits */ size: [number, number, number]; up: number
  style: 'panda' | 'classic' | 'modern'; wheel: 'four' | 'thin' | 'three'; wheelR: number; vents: 'square' | 'round'; roof: boolean; lever: 'high' | 'floor'
  hood: { len: number; drop: number; dome: number; stripe: number | null }; face: { bg: string; ink: string; needle: string; vmax: number; vstep: number; rmax: number; rstep: number }; metal: number; extra: boolean
}
export interface Spec {
  id: CarId; mass: number; izz: number; ipitch: number; iroll: number; a: number; b: number; track: number; cg: number; R: number; gears: Record<string, number>; top: number; final: number; idle: number; redline: number; lock: number; wheelTurns: number; halfW: number; front: number; rear: number; engineI: number; wheelI: number; kf: number; kr: number; c: number; sag: number; arb: number
  curve: number[][]; clutch: number; fric: number; /** share of the drive that goes to the front */ drive: number; brakeF: number; brakeR: number; hand: number; abs: boolean; tcs: boolean; drag: number; grip: number; /** seconds the turbo needs, and how much of the torque is there without it */ turbo: { lag: number; base: number } | null; idleHelp: number
  sound: EngineSound; look: Look
}
export interface CarCard { name: string; about: string; hp: number; drive: string; weight: number; engine: string; /** measured in this simulator, tests/cars.test.ts */ top: number; sprint: string; gears: number }
const rad = (d: number) => d * Math.PI / 180
/** Fills in what follows from weight and size: springs that carry it, dampers, inertia */
function make(o: Omit<Spec, 'izz' | 'ipitch' | 'iroll' | 'kf' | 'kr' | 'c'> & Partial<Spec>): Spec { const L = o.a + o.b, W = o.mass * 9.81 / 2 / (o.sag + .009), k = o.mass / 1015; return { izz: 1.23 * o.mass * (L / 2.3) ** 2, ipitch: 1.13 * o.mass * (L / 2.3) ** 2, iroll: .325 * o.mass * (o.track / 1.41) ** 2, kf: W * o.b / L, kr: W * o.a / L, c: 1900 * k * Math.sqrt(.115 / o.sag), ...o } }
const four = { fire: [0, .25, .5, .75], amp: [1, .9, 1.07, .95], late: [0, .006, -.004, .003] }
export const GARAGE: Record<CarId, Spec> = {
  panda: { id: 'panda', mass: 1015, izz: 1250, ipitch: 1150, iroll: 330, a: .98, b: 1.32, track: 1.41, cg: .54, R: .283, gears: { '-1': -3.818, 0: 0, 1: 3.909, 2: 2.158, 3: 1.345, 4: .974, 5: .766 }, top: 5, final: 3.73, idle: 820, redline: 6300, lock: .56, wheelTurns: rad(500), halfW: .8, front: 1.7, rear: 1.95, engineI: .14, wheelI: .75, kf: 21000, kr: 19000, c: 1900, sag: .115, arb: 9000,
    curve: [[0, 0], [400, 38], [800, 70], [1500, 86], [2200, 97], [3000, 102], [4000, 98], [5000, 91], [5500, 88], [6200, 72], [6800, 0]], clutch: 210, fric: 1, drive: 1, brakeF: 1750, brakeR: 640, hand: 1050, abs: true, tcs: false, drag: .42, grip: 1, turbo: null, idleHelp: .62,
    sound: { ...four, pipe: [.0092, .0034], tone: 1, exhaust: 1, knock: 1, block: 1, valves: 1, intake: 1, hum: 1, turbo: 0, fan: 0, gain: 1, starter: 1, horn: [420, 350] },
    look: { paint: 0xe8e6df, dash: 0x262625, trim: 0x9a2a22, cloth: 0x3b3b3e, cloth2: 0x77736c, lining: 0x9a958b, size: [1, 1, 1], up: 0, style: 'panda', wheel: 'four', wheelR: .178, vents: 'square', roof: true, lever: 'high', hood: { len: .78, drop: .1, dome: 0, stripe: null }, face: { bg: '#07080a', ink: '#e9edf0', needle: '#ff4a2e', vmax: 200, vstep: 20, rmax: 7000, rstep: 1000 }, metal: 0xa9adb0, extra: false } },
  // two cylinders cooled by air, behind the back seat; drum brakes, no help of any kind
  cinquino: make({ id: 'cinquino', mass: 590, a: 1.05, b: .79, track: 1.13, cg: .5, R: .26, gears: { '-1': -5.14, 0: 0, 1: 3.7, 2: 2.067, 3: 1.3, 4: .875 }, top: 4, final: 5.125, idle: 780, redline: 5300, lock: .55, wheelTurns: rad(520), halfW: .66, front: 1.55, rear: 1.42, engineI: .08, wheelI: .42, sag: .12, arb: 3500,
    curve: [[0, 0], [400, 13], [800, 21], [1500, 26], [2300, 29], [3000, 30], [3600, 29.5], [4200, 28.4], [4600, 27.5], [5200, 23], [5900, 0]], clutch: 88, fric: .42, drive: 0, brakeF: 640, brakeR: 420, hand: 620, abs: false, tcs: false, drag: .4, grip: .86, turbo: null, idleHelp: .5,
    sound: { fire: [0, .5], amp: [1.25, 1.1], late: [0, .008], pipe: [.0061, .0021], tone: 1.25, exhaust: 1.15, knock: 1.5, block: 1.35, valves: 3.2, intake: .8, hum: 1.5, turbo: 0, fan: .8, gain: 1.05, starter: .8, horn: [330, 330] },
    look: { paint: 0x8fb7c4, dash: 0x8fb7c4, trim: 0xe9e1cd, cloth: 0x7a2a25, cloth2: 0xd9cdb4, lining: 0xcfc6b2, size: [.85, .97, .86], up: -.02, style: 'classic', wheel: 'thin', wheelR: .195, vents: 'round', roof: true, lever: 'floor', hood: { len: .62, drop: .2, dome: .03, stripe: null }, face: { bg: '#e9e1cb', ink: '#26282a', needle: '#b3161b', vmax: 120, vstep: 20, rmax: 6000, rstep: 1000 }, metal: 0xd6d8da, extra: false } }),
  compatta: make({ id: 'compatta', mass: 1240, a: 1, b: 1.55, track: 1.52, cg: .54, R: .308, gears: { '-1': -3.18, 0: 0, 1: 3.77, 2: 1.96, 3: 1.28, 4: .88, 5: .67 }, top: 5, final: 4.06, idle: 850, redline: 6000, lock: .57, wheelTurns: rad(480), halfW: .87, front: 1.84, rear: 2.2, engineI: .15, wheelI: .95, sag: .105, arb: 14000,
    curve: [[0, 0], [400, 45], [850, 88], [1300, 130], [1750, 175], [3000, 176], [4000, 168], [5000, 140], [5500, 124], [6000, 100], [6500, 0]], clutch: 300, fric: .85, drive: 1, brakeF: 2450, brakeR: 950, hand: 1300, abs: true, tcs: true, drag: .4, grip: 1.03, turbo: { lag: .45, base: .56 }, idleHelp: .62,
    sound: { fire: [0, 1 / 3, 2 / 3], amp: [1.1, .92, 1.02], late: [0, .005, -.005], pipe: [.0104, .0041], tone: .82, exhaust: .9, knock: .7, block: .9, valves: .6, intake: .85, hum: 1.35, turbo: .55, fan: 0, gain: .95, starter: 1.1, horn: [440, 370] },
    look: { paint: 0x1f5f9e, dash: 0x1c1d1f, trim: 0x1f5f9e, cloth: 0x26282b, cloth2: 0x4b545e, lining: 0xb9b6ae, size: [1.05, 1, 1.05], up: 0, style: 'modern', wheel: 'three', wheelR: .18, vents: 'square', roof: true, lever: 'floor', hood: { len: .85, drop: .12, dome: .01, stripe: null }, face: { bg: '#05070b', ink: '#dfe9f5', needle: '#4aa3ff', vmax: 240, vstep: 40, rmax: 7000, rstep: 1000 }, metal: 0x8d9296, extra: false } }),
  suv: make({ id: 'suv', mass: 1775, a: 1.2, b: 1.48, track: 1.6, cg: .68, R: .347, gears: { '-1': -3.75, 0: 0, 1: 3.92, 2: 2.05, 3: 1.32, 4: .95, 5: .76, 6: .62 }, top: 6, final: 3.75, idle: 800, redline: 4600, lock: .58, wheelTurns: rad(520), halfW: .92, front: 2.08, rear: 2.42, engineI: .3, wheelI: 1.5, sag: .125, arb: 17000,
    curve: [[0, 0], [400, 90], [800, 185], [1200, 270], [1600, 365], [1750, 380], [2500, 380], [3000, 340], [3500, 301], [4000, 263], [4500, 205], [5000, 0]], clutch: 620, fric: 2.1, drive: .5, brakeF: 3900, brakeR: 1900, hand: 2400, abs: true, tcs: true, drag: .56, grip: 1, turbo: { lag: .6, base: .45 }, idleHelp: .8,
    sound: { ...four, amp: [1, .93, 1.05, .97], pipe: [.0121, .005], tone: .6, exhaust: .75, knock: 3.6, block: .8, valves: 1.2, intake: .6, hum: 1.25, turbo: .7, fan: 0, gain: .95, starter: 1.3, horn: [400, 330] },
    look: { paint: 0x4a5147, dash: 0x232220, trim: 0x6f5a43, cloth: 0x584638, cloth2: 0x7a6250, lining: 0xaaa499, size: [1.12, 1.03, 1.12], up: .19, style: 'modern', wheel: 'four', wheelR: .188, vents: 'square', roof: true, lever: 'floor', hood: { len: 1, drop: .05, dome: .035, stripe: null }, face: { bg: '#0a0908', ink: '#f1e9da', needle: '#ff8a2a', vmax: 240, vstep: 40, rmax: 6000, rstep: 1000 }, metal: 0xb5afa4, extra: false } }),
  spider: make({ id: 'spider', mass: 1135, a: 1.15, b: 1.16, track: 1.5, cg: .46, R: .308, gears: { '-1': -4.7, 0: 0, 1: 5.087, 2: 2.991, 3: 2.035, 4: 1.594, 5: 1.286, 6: 1 }, top: 6, final: 2.866, idle: 850, redline: 7300, lock: .55, wheelTurns: rad(460), halfW: .86, front: 1.94, rear: 1.98, engineI: .13, wheelI: .95, sag: .085, arb: 15000,
    curve: [[0, 0], [400, 50], [850, 105], [1500, 150], [2500, 182], [3500, 194], [4600, 200], [5500, 190], [6500, 172], [7000, 161], [7500, 138], [8000, 0]], clutch: 340, fric: 1.35, drive: 0, brakeF: 2050, brakeR: 1350, hand: 1300, abs: true, tcs: true, drag: .43, grip: 1.1, turbo: null, idleHelp: .55,
    sound: { ...four, amp: [1.05, .95, 1.1, .92], pipe: [.0078, .0027], tone: 1.45, exhaust: 1.35, knock: .8, block: 1.15, valves: .9, intake: 1.7, hum: .8, turbo: 0, fan: 0, gain: 1, starter: 1, horn: [440, 360] },
    look: { paint: 0xa3151c, dash: 0x17171a, trim: 0xa3151c, cloth: 0x1c1c1f, cloth2: 0x8c2a22, lining: 0x1b1b1d, size: [1.03, .92, .98], up: -.05, style: 'modern', wheel: 'three', wheelR: .176, vents: 'round', roof: false, lever: 'floor', hood: { len: 1.12, drop: .15, dome: .05, stripe: null }, face: { bg: '#060607', ink: '#f4f4f4', needle: '#ff2a1e', vmax: 240, vstep: 40, rmax: 8000, rstep: 1000 }, metal: 0xc4c7ca, extra: false } }),
  coupe: make({ id: 'coupe', mass: 1820, a: 1.26, b: 1.46, track: 1.6, cg: .5, R: .345, gears: { '-1': -3.32, 0: 0, 1: 3.66, 2: 2.43, 3: 1.69, 4: 1.32, 5: 1, 6: .65 }, top: 6, final: 3.55, idle: 700, redline: 7000, lock: .56, wheelTurns: rad(450), halfW: .94, front: 2.16, rear: 2.6, engineI: .32, wheelI: 1.6, sag: .085, arb: 26000,
    curve: [[0, 0], [400, 150], [700, 270], [1200, 360], [2000, 430], [3000, 485], [4600, 530], [5500, 520], [6500, 486], [7000, 440], [7600, 0]], clutch: 880, fric: 3.2, drive: 0, brakeF: 4700, brakeR: 2500, hand: 2300, abs: true, tcs: true, drag: .47, grip: 1.14, turbo: null, idleHelp: .5,
    // two banks of four with uneven gaps between bangs on each side: that is the burble
    sound: { fire: [0, .125, .25, .375, .5, .625, .75, .875], amp: [1.2, .5, 1.05, 1.15, .45, 1.1, .55, .5], late: [0, .003, -.002, .002, 0, -.003, .003, .001], pipe: [.0138, .0058], tone: .74, exhaust: 1.5, knock: .6, block: .75, valves: .5, intake: 1.1, hum: 1.1, turbo: 0, fan: 0, gain: 1.05, starter: 1.2, horn: [470, 390] },
    look: { paint: 0x2b2f36, dash: 0x141416, trim: 0x2a2b2e, cloth: 0x18181a, cloth2: 0x2c2d31, lining: 0x232326, size: [1.12, .95, 1.1], up: -.03, style: 'modern', wheel: 'three', wheelR: .182, vents: 'round', roof: true, lever: 'floor', hood: { len: 1.3, drop: .1, dome: .07, stripe: 0xe8e6df }, face: { bg: '#0b0b0d', ink: '#f2f2ee', needle: '#ffb21e', vmax: 280, vstep: 40, rmax: 8000, rstep: 1000 }, metal: 0xd0d3d6, extra: true } }),
}
export const CARDS: Record<CarId, CarCard> = {
  panda: { name: 'Cubetta 1.2', about: 'Leggera e facile. Quella giusta per imparare.', hp: 69, drive: 'Anteriore', weight: 940, engine: '4 cilindri a benzina', top: 155, sprint: '0–100 in 17 s', gears: 5 },
  cinquino: { name: 'Cinquino 1970', about: 'Due cilindri dietro, quattro marce, nessun aiuto.', hp: 18, drive: 'Posteriore', weight: 515, engine: '2 cilindri ad aria', top: 98, sprint: '0–80 in 30 s', gears: 4 },
  compatta: { name: 'Compatta 1.0 Turbo', about: 'Moderna. Il turbo spinge un attimo dopo.', hp: 98, drive: 'Anteriore', weight: 1165, engine: '3 cilindri turbo', top: 185, sprint: '0–100 in 12,6 s', gears: 5 },
  suv: { name: 'SUV 2.2 Diesel', about: 'Alto e pesante. Tanta forza a pochi giri.', hp: 150, drive: 'Integrale', weight: 1700, engine: '4 cilindri diesel', top: 187, sprint: '0–100 in 11,7 s', gears: 6 },
  spider: { name: 'Spider 2.0', about: 'Senza tetto. Vuole girare alto.', hp: 160, drive: 'Posteriore', weight: 1060, engine: '4 cilindri a benzina', top: 202, sprint: '0–100 in 8,5 s', gears: 6 },
  coupe: { name: 'Coupé V8', about: 'Potentissima. Piano con il gas.', hp: 450, drive: 'Posteriore', weight: 1745, engine: 'V8 a benzina', top: 278, sprint: '0–100 in 6 s', gears: 6 },
}
export const CAR_IDS = Object.keys(GARAGE) as CarId[]
/** The car being driven. Always the same object: only the numbers in it change. */
export const SPEC: Spec = { ...GARAGE.panda }
export function use(id: CarId) { Object.assign(SPEC, GARAGE[id] || GARAGE.panda) }
