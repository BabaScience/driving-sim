/** Draws a QR code for a short address: version 4, level L, up to 78 letters */
export function qr(text: string): boolean[][] {
  const N = 33, D = 80, C = 20, b = new TextEncoder().encode(text); if (b.length > 78) throw new Error('too long')
  const bits: number[] = [], add = (v: number, n: number) => { for (let i = n - 1; i >= 0; i--) bits.push(v >> i & 1) }; add(4, 4); add(b.length, 8); for (const x of b) add(x, 8); add(0, Math.min(4, D * 8 - bits.length)); while (bits.length % 8) bits.push(0)
  const data: number[] = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2)); for (let i = 0; data.length < D; i++) data.push(i & 1 ? 0x11 : 0xec)
  // error correction, Reed-Solomon over GF(256)
  const E: number[] = [], L: number[] = []; for (let i = 0, x = 1; i < 255; i++) { E[i] = x; L[x] = i; x <<= 1; if (x > 255) x ^= 0x11d } const mul = (a: number, c: number) => a && c ? E[(L[a] + L[c]) % 255] : 0
  let g = [1]; for (let i = 0; i < C; i++) { const n = [...g, 0]; for (let j = 0; j < g.length; j++) n[j + 1] ^= mul(g[j], E[i]); g = n } const r = [...data, ...Array(C).fill(0)]; for (let i = 0; i < D; i++) { const k = r[i]; if (k) for (let j = 0; j < g.length; j++) r[i + j] ^= mul(g[j], k) }
  const all = [...data, ...r.slice(D)].flatMap(v => Array.from({ length: 8 }, (_, i) => v >> 7 - i & 1)); while (all.length < 807) all.push(0)
  const m: (boolean | null)[][] = Array.from({ length: N }, () => Array(N).fill(null)), set = (x: number, y: number, v: boolean) => { if (x >= 0 && y >= 0 && x < N && y < N) m[y][x] = v }
  for (const [X, Y] of [[0, 0], [N - 7, 0], [0, N - 7]]) for (let y = -1; y < 8; y++) for (let x = -1; x < 8; x++) { const d = Math.max(Math.abs(x - 3), Math.abs(y - 3)); set(X + x, Y + y, d !== 2 && d < 4) }
  for (let i = 8; i < N - 8; i++) { m[6][i] = m[i][6] = !(i & 1) } for (let y = -2; y < 3; y++) for (let x = -2; x < 3; x++) set(26 + x, 26 + y, Math.max(Math.abs(x), Math.abs(y)) !== 1)
  const F = 0x77c4 /* level L, pattern 0 */, f = (i: number) => !!(F >> i & 1); for (let i = 0; i < 15; i++) { if (i < 6) m[i][8] = f(i); else if (i < 8) m[i + 1][8] = f(i); else m[N - 15 + i][8] = f(i); if (i < 8) m[8][N - 1 - i] = f(i); else if (i < 9) m[8][15 - i] = f(i); else m[8][14 - i] = f(i) } m[N - 8][8] = true
  let k = 0, up = true; for (let x = N - 1; x > 0; x -= 2) { if (x === 6) x--; for (let j = 0; j < N; j++) { const y = up ? N - 1 - j : j; for (const c of [x, x - 1]) if (m[y][c] === null) m[y][c] = !!all[k++] !== ((y + c) % 2 === 0) } up = !up }
  return m as boolean[][]
}
export function drawQr(c: HTMLCanvasElement, text: string) { const m = qr(text), k = 8, n = m.length + 8; c.width = c.height = n * k; const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#1b0e15'; m.forEach((r, y) => r.forEach((v, x) => { if (v) g.fillRect((x + 4) * k, (y + 4) * k, k, k) })) }
