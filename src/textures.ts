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
export const leaves = (pine: boolean) => canvas(512, 512, g => {
  const r = rng(pine ? 5 : 6)
  /* a spray: twigs that leave the middle, with leaves or bundles of needles along them */
  g.lineCap = 'round'; for (let k = 0, n = pine ? 30 : 26; k < n; k++) { const a = k / n * 6.283 + (r() - .5) * .5, L = 120 + r() * 125, bend = (r() - .5) * 1.1; let x = 256 + (r() - .5) * 90, y = 256 + (r() - .5) * 90, d = a; const N = pine ? 13 : 12; for (let i = 0; i < N; i++) { const X = x + Math.cos(d) * L / N, Y = y + Math.sin(d) * L / N; if (Math.hypot(X - 256, Y - 256) > 244) break; g.strokeStyle = pine ? '#4a3c2c' : '#4d4630'; g.lineWidth = 3.4 - i * .2; g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); g.stroke(); x = X; y = Y; d += bend / N
    if (pine) for (let j = 0; j < 26; j++) { const b = d + (r() - .5) * 2.6, l = 13 + r() * 17; g.strokeStyle = `hsl(${88 + r() * 26},${30 + r() * 12}%,${17 + r() * 22}%)`; g.lineWidth = 1.9; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(b) * l, y + Math.sin(b) * l); g.stroke() }
    else for (const s of [-1, 1, r() < .5 ? .3 : -.4]) { const b = d + s * (.7 + r() * .5), l = 19 + r() * 15, w = l * (.27 + r() * .1), cx = x + Math.cos(b) * l * .6, cy = y + Math.sin(b) * l * .6, h = 70 + r() * 30, v = 24 + r() * 24; if (Math.hypot(cx - 256, cy - 256) > 236) continue; g.save(); g.translate(cx, cy); g.rotate(b); g.fillStyle = `hsl(${h},${38 + r() * 10}%,${v}%)`; g.beginPath(); g.moveTo(-l * .6, 0); g.quadraticCurveTo(0, -w * 1.5, l * .6, 0); g.quadraticCurveTo(0, w * 1.5, -l * .6, 0); g.fill(); g.fillStyle = `hsla(${h},38%,${v + 9}%,.7)`; g.beginPath(); g.moveTo(-l * .6, 0); g.quadraticCurveTo(0, -w * 1.5, l * .6, 0); g.fill(); g.restore() } } }
})
const F = (g: CanvasRenderingContext2D, t: string, x: number, y: number, px: number, c: string, w = 240) => { g.fillStyle = c; g.font = `bold ${px}px "Helvetica Neue",Arial`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, y, w) }
export const drawBus = (g: CanvasRenderingContext2D, name: string) => { g.fillStyle = '#f4f3ee'; g.fillRect(0, 0, 192, 320); g.fillStyle = '#8a1026'; g.fillRect(0, 0, 192, 78); F(g, 'FERMATA', 96, 30, 30, '#fff', 180); F(g, 'BUS', 96, 60, 24, '#ffd9a0', 180); const w = name.split('/'); w.forEach((t, i) => F(g, t, 96, 112 + i * 30, 26, '#222', 178)); g.fillStyle = '#8a1026'; g.fillRect(12, 180, 168, 3); for (let i = 0; i < 6; i++) { g.fillStyle = '#999'; g.fillRect(20, 200 + i * 18, 110 + (i * 37) % 40, 6) } }
/** The white marble street plates of Rome */
export const drawPlate = (g: CanvasRenderingContext2D, name: string) => { const d = g.createLinearGradient(0, 0, 768, 288); d.addColorStop(0, '#f3efe6'); d.addColorStop(1, '#d9d1c1'); g.fillStyle = d; g.fillRect(0, 0, 768, 288); g.strokeStyle = 'rgba(120,110,95,.25)'; g.lineWidth = 3; for (let i = 0; i < 7; i++) { g.beginPath(); g.moveTo(i * 130 - 60, 0); g.bezierCurveTo(i * 130 + 40, 90, i * 110, 190, i * 130 + 60, 288); g.stroke() } g.strokeStyle = '#4a443a'; g.lineWidth = 5; g.strokeRect(16, 16, 736, 256); g.fillStyle = '#26221c'; g.textAlign = 'center'; g.textBaseline = 'middle'; const t = name.toUpperCase(), w = t.split(' '), cut = t.length > 17 ? Math.ceil(w.length / 2) : w.length, L = [w.slice(0, cut).join(' '), w.slice(cut).join(' ')].filter(Boolean); L.forEach((q, i) => { g.font = `600 ${L.length > 1 ? 82 : 92}px Optima,"Trajan Pro",serif`; g.fillText(q, 384, L.length > 1 ? 92 + i * 104 : 146, 690) }) }
