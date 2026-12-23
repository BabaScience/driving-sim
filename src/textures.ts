import * as THREE from 'three'
export const rng = (seed: number) => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
export function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!, w, h)
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t
}
function speckle(g: CanvasRenderingContext2D, w: number, h: number, n: number, lo: number, hi: number, a: number, r = rng(3), s = 2) {
  for (let i = 0; i < n; i++) { const v = lo + (hi - lo) * r() | 0; g.fillStyle = `rgba(${v},${v},${v * .97 | 0},${a})`; g.fillRect(r() * w, r() * h, 1 + r() * s, 1 + r() * s) }
}
export const asphalt = () => { const t = canvas(1024, 1024, (g, w, h) => {
  const r = rng(9); g.fillStyle = '#5b5c5e'; g.fillRect(0, 0, w, h)
  for (let i = 0; i < 60; i++) { const x = r() * w, y = r() * h, R = 60 + r() * 160, d = g.createRadialGradient(x, y, 0, x, y, R), v = r() > .5 ? 255 : 0; d.addColorStop(0, `rgba(${v},${v},${v},.045)`); d.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = d; g.fillRect(0, 0, w, h) }
  speckle(g, w, h, 60000, 40, 150, .35, r)
  g.strokeStyle = 'rgba(25,25,27,.5)'; for (let i = 0; i < 7; i++) { g.lineWidth = 1 + r() * 2; g.beginPath(); let x = r() * w, y = r() * h; g.moveTo(x, y); for (let k = 0; k < 14; k++) { x += (r() - .5) * 90; y += (r() - .4) * 70; g.lineTo(x, y) } g.stroke() }
  g.fillStyle = 'rgba(48,48,50,.55)'; g.fillRect(640, 200, 150, 230)
}); t.repeat.set(1 / 9, 1 / 9); return t }
export const paving = () => { const t = canvas(512, 512, (g, w, h) => {
  const r = rng(4); g.fillStyle = '#9b968c'; g.fillRect(0, 0, w, h)
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const v = 138 + r() * 28 | 0; g.fillStyle = `rgb(${v},${v - 4},${v - 13})`; g.fillRect(x * 64 + 2, y * 64 + 2, 60, 60) }
  speckle(g, w, h, 14000, 70, 200, .18, r)
}); t.repeat.set(1 / 3, 1 / 3); return t }
export const grass = () => { const t = canvas(1024, 1024, (g, w, h) => {
  const r = rng(12); g.fillStyle = '#7c8054'; g.fillRect(0, 0, w, h)
  for (let i = 0; i < 120; i++) { const x = r() * w, y = r() * h, R = 40 + r() * 140, d = g.createRadialGradient(x, y, 0, x, y, R); d.addColorStop(0, r() > .55 ? 'rgba(160,140,95,.32)' : 'rgba(70,95,45,.3)'); d.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = d; g.fillRect(0, 0, w, h) }
  for (let i = 0; i < 40000; i++) { const k = r(); g.strokeStyle = k > .5 ? `rgba(90,${105 + r() * 40 | 0},50,.5)` : `rgba(${150 + r() * 40 | 0},140,90,.4)`; const x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - .5) * 5, y - 3 - r() * 6); g.stroke() }
}); t.repeat.set(1 / 12, 1 / 12); return t }

/** Facade sheet: 4 bays by 4 floors. Returns colour, roughness and night-light maps. */
export function facade(ground: boolean) {
  const W = 1024, H = ground ? 256 : 1024, r0 = 77, floors = ground ? 1 : 4
  const paint = (mode: 0 | 1 | 2) => canvas(W, H, g => {
    const r = rng(r0); g.fillStyle = ['#f4efe6', '#e8e8e8', '#000'][mode]; g.fillRect(0, 0, W, H)
    if (mode === 0) { speckle(g, W, H, 16000, 150, 255, .10, rng(2), 3); if (ground) { const d = g.createLinearGradient(0, 130, 0, 256); d.addColorStop(0, 'rgba(90,80,70,0)'); d.addColorStop(1, 'rgba(80,70,60,.42)'); g.fillStyle = d; g.fillRect(0, 0, W, H) } else for (let f = 0; f < 4; f++) { g.fillStyle = 'rgba(120,105,85,.28)'; g.fillRect(0, f * 256, W, 7); g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, f * 256 + 7, W, 4) } }
    for (let f = 0; f < floors; f++) for (let b = 0; b < 4; b++) {
      const x = b * 256, y = f * 256, k = r(), lit = r() > .52, drop = r(), warm = r()
      const rect = (c: string, X: number, Y: number, w: number, h: number) => { g.fillStyle = c; g.fillRect(x + X, y + Y, w, h) }
      if (ground && b % 4 === 1) { // garage shutter
        if (mode === 0) { rect('#77736b', 28, 56, 200, 200); for (let i = 0; i < 16; i++) rect(i % 2 ? '#8d8a82' : '#6a6861', 32, 60 + i * 12.2, 192, 11); rect('#55524c', 28, 50, 200, 8) } else if (mode === 1) rect('#999', 28, 56, 200, 200)
      } else if (ground && b % 4 === 3) { // front door
        if (mode === 0) { rect('#d8cfbf', 62, 26, 132, 230); rect('#4a3524', 74, 38, 108, 218); rect('#20262a', 84, 48, 40, 150); rect('#20262a', 132, 48, 40, 150); rect('#c9a85a', 122, 150, 12, 5) } else if (mode === 1) { rect('#222', 84, 48, 40, 150); rect('#222', 132, 48, 40, 150) } else { rect('#d9a860', 84, 48, 40, 150); rect('#d9a860', 132, 48, 40, 150) }
      } else {
        const door = !ground && b % 2 === 0, top = 54, h = door ? 196 : 128, l = 78, w = 100
        if (mode === 0) {
          rect('#e6dccb', l - 10, top - 10, w + 20, h + (door ? 10 : 20)); rect('#cfc7b8', l, top, w, h)
          const gl = g.createLinearGradient(0, y + top, 0, y + top + h); gl.addColorStop(0, '#39454d'); gl.addColorStop(1, '#1d2529'); g.fillStyle = gl; g.fillRect(x + l + 5, y + top + 5, w / 2 - 8, h - 10); g.fillRect(x + l + w / 2 + 3, y + top + 5, w / 2 - 8, h - 10)
          if (warm > .5) { g.fillStyle = 'rgba(230,220,200,.35)'; g.fillRect(x + l + 5, y + top + 5, 22, h - 10); g.fillRect(x + l + w - 27, y + top + 5, 22, h - 10) }
          const s = k > .45 ? '#5c6b52' : '#7b5b40' // rolled or folding shutters
          if (drop > .35) { const d = (h) * (drop - .3) * 1.3; rect(s, l, top, w, d); for (let i = 0; i < d; i += 7) rect('rgba(0,0,0,.22)', l, top + i, w, 2) }
        } else if (mode === 1) { rect('#1a1a1a', l + 5, top + 5, w - 10, h - 10); if (drop > .35) rect('#ccc', l, top, w, h * (drop - .3) * 1.3) }
        else if (lit) { rect(warm > .4 ? '#e8b566' : '#cdd3c0', l + 5, top + 5, w - 10, h - 10); if (drop > .35) rect('#000', l, top, w, h * (drop - .3) * 1.3) }
      }
    }
  }, mode !== 1)
  return { map: paint(0), roughnessMap: paint(1), emissiveMap: paint(2) }
}
export const leaves = (pine: boolean) => canvas(256, 256, g => {
  const r = rng(pine ? 5 : 6)
  for (let i = 0; i < (pine ? 1500 : 620); i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 116, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d, l = 25 + r() * 26
    g.fillStyle = g.strokeStyle = `hsl(${pine ? 95 + r() * 25 : 72 + r() * 32},${pine ? 34 : 42}%,${l * (pine ? .72 : 1)}%)`
    if (pine) { g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - .5) * 22, y - r() * 18); g.stroke() } else { g.beginPath(); g.ellipse(x, y, 4 + r() * 5, 2.5 + r() * 2.5, r() * 6, 0, 7); g.fill() } }
})
const F = (g: CanvasRenderingContext2D, t: string, x: number, y: number, px: number, c: string, w = 240) => { g.fillStyle = c; g.font = `bold ${px}px "Helvetica Neue",Arial`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, y, w) }
/** Italian road signs (Codice della Strada figures) */
export const sign = (kind: string) => canvas(256, 256, g => {
  g.clearRect(0, 0, 256, 256); const disc = (c: string, r: number) => { g.beginPath(); g.arc(128, 128, r, 0, 7); g.fillStyle = c; g.fill() }, tri = (k: number, c: string, up: boolean) => { const s = up ? -1 : 1, y = up ? 156 : 100; g.beginPath(); g.moveTo(128 - 122 * k, y - 72 * k * s); g.lineTo(128 + 122 * k, y - 72 * k * s); g.lineTo(128, y + 140 * k * s); g.closePath(); g.lineJoin = 'round'; g.fillStyle = c; g.fill() }
  const square = (c: string) => { g.fillStyle = '#fff'; g.beginPath(); g.roundRect(6, 6, 244, 244, 18); g.fill(); g.fillStyle = c; g.beginPath(); g.roundRect(14, 14, 228, 228, 12); g.fill() }, walker = (x: number, y: number, k: number, c: string) => { g.fillStyle = g.strokeStyle = c; g.lineWidth = 15 * k; g.lineCap = 'round'; g.beginPath(); g.arc(x, y - 58 * k, 12 * k, 0, 7); g.fill(); const l = (...q: number[]) => { g.beginPath(); g.moveTo(x + q[0] * k, y + q[1] * k); for (let i = 2; i < q.length; i += 2) g.lineTo(x + q[i] * k, y + q[i + 1] * k); g.stroke() }; l(0, -36, -3, 4); l(-3, 4, -26, 48); l(-3, 4, 14, 24, 22, 50); g.lineWidth = 10 * k; l(0, -34, -24, -8); l(0, -34, 24, -12) }
  const red = '#c1121f', blue = '#1450a0'
  if (kind === 'stop') { const o = (r: number, c: string) => { g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i + .5) * Math.PI / 4; g.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r) } g.closePath(); g.fillStyle = c; g.fill() }; o(126, '#fff'); o(116, red); F(g, 'STOP', 128, 134, 80, '#fff') }
  if (kind === 'yield') { tri(1, red, false); tri(.66, '#fff', false) }
  if (kind === 'noentry') { disc('#fff', 126); disc(red, 120); g.fillStyle = '#fff'; g.fillRect(36, 104, 184, 48) }
  if (kind.startsWith('limit')) { disc(red, 126); disc('#fff', 96); F(g, kind.slice(5), 128, 134, 104, '#111', 170) }
  if (kind === 'oneway') { g.fillStyle = '#fff'; g.fillRect(48, 0, 160, 256); g.fillStyle = blue; g.fillRect(55, 7, 146, 242); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(128, 24); g.lineTo(182, 96); g.lineTo(146, 96); g.lineTo(146, 230); g.lineTo(110, 230); g.lineTo(110, 96); g.lineTo(74, 96); g.fill() }
  if (kind === 'zebra') { square(blue); tri(.72, '#fff', true); walker(128, 172, .82, '#111'); g.fillStyle = '#111'; for (let i = 0; i < 5; i++) g.fillRect(72 + i * 24, 212, 14, 8) }
  if (kind === 'noparking') { disc('#fff', 126); disc(red, 122); disc(blue, 94); g.save(); g.translate(128, 128); g.rotate(Math.PI / 4); g.fillStyle = red; g.fillRect(-98, -14, 196, 28); g.restore() }
  if (kind === 'parking') { square(blue); F(g, 'P', 128, 138, 190, '#fff') }
  if (kind === 'priority') { g.save(); g.translate(128, 128); g.rotate(Math.PI / 4); g.fillStyle = '#111'; g.fillRect(-86, -86, 172, 172); g.fillStyle = '#fff'; g.fillRect(-83, -83, 166, 166); g.fillStyle = '#f2b705'; g.fillRect(-56, -56, 112, 112); g.restore() }
  if (kind === 'lights') { tri(1, red, true); tri(.7, '#fff', true); for (const [c, y] of [['#d11', 98], ['#eb0', 134], ['#0a4', 170]] as const) { g.beginPath(); g.arc(128, y, 15, 0, 7); g.fillStyle = c; g.fill() } }
  if (kind === 'children') { tri(1, red, true); tri(.72, '#fff', true); walker(106, 160, .7, '#111'); walker(154, 168, .58, '#111') }
  if (kind === 'metro') { g.fillStyle = '#d0021b'; g.beginPath(); g.roundRect(6, 6, 244, 244, 26); g.fill(); F(g, 'M', 128, 140, 210, '#fff') }
})
export const drawBus = (g: CanvasRenderingContext2D, name: string) => { g.fillStyle = '#f4f3ee'; g.fillRect(0, 0, 192, 320); g.fillStyle = '#8a1026'; g.fillRect(0, 0, 192, 78); F(g, 'FERMATA', 96, 30, 30, '#fff', 180); F(g, 'BUS', 96, 60, 24, '#ffd9a0', 180); const w = name.split('/'); w.forEach((t, i) => F(g, t, 96, 112 + i * 30, 26, '#222', 178)); g.fillStyle = '#8a1026'; g.fillRect(12, 180, 168, 3); for (let i = 0; i < 6; i++) { g.fillStyle = '#999'; g.fillRect(20, 200 + i * 18, 110 + (i * 37) % 40, 6) } }
/** The white marble street plates of Rome */
export const drawPlate = (g: CanvasRenderingContext2D, name: string) => { const d = g.createLinearGradient(0, 0, 768, 288); d.addColorStop(0, '#f3efe6'); d.addColorStop(1, '#d9d1c1'); g.fillStyle = d; g.fillRect(0, 0, 768, 288); g.strokeStyle = 'rgba(120,110,95,.25)'; g.lineWidth = 3; for (let i = 0; i < 7; i++) { g.beginPath(); g.moveTo(i * 130 - 60, 0); g.bezierCurveTo(i * 130 + 40, 90, i * 110, 190, i * 130 + 60, 288); g.stroke() } g.strokeStyle = '#4a443a'; g.lineWidth = 5; g.strokeRect(16, 16, 736, 256); g.fillStyle = '#26221c'; g.textAlign = 'center'; g.textBaseline = 'middle'; const t = name.toUpperCase(), w = t.split(' '), cut = t.length > 17 ? Math.ceil(w.length / 2) : w.length, L = [w.slice(0, cut).join(' '), w.slice(cut).join(' ')].filter(Boolean); L.forEach((q, i) => { g.font = `600 ${L.length > 1 ? 82 : 92}px Optima,"Trajan Pro",serif`; g.fillText(q, 384, L.length > 1 ? 92 + i * 104 : 146, 690) }) }
export const stopWord = () => canvas(512, 256, g => { g.clearRect(0, 0, 512, 256); g.save(); g.scale(1, 1.5); F(g, 'STOP', 256, 86, 190, '#e4e1d6', 480); g.restore() })
