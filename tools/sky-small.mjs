// Makes the small sky for weak computers: half the width and height of sky.hdr, colours averaged. node tools/sky-small.mjs, then node tools/pack.mjs
import fs from 'node:fs'; import zlib from 'node:zlib'
const T = new URL('../public/tex/', import.meta.url).pathname; let b = fs.readFileSync(T + 'sky.hdr'); if (b[0] === 0x1f) b = zlib.gunzipSync(b)
let at = b.indexOf('\n\n') + 2; const end = b.indexOf('\n', at), [, H, W] = /-Y (\d+) \+X (\d+)/.exec(b.subarray(at, end).toString()).map(Number); at = end + 1
const px = new Float32Array(W * H * 3), row = new Uint8Array(W * 4)
for (let y = 0; y < H; y++) { if (b[at] !== 2 || b[at + 1] !== 2) throw new Error('row ' + y); at += 4; for (let c = 0; c < 4; c++) for (let x = 0; x < W;) { let n = b[at++]; if (n > 128) { n -= 128; row.fill(b[at++], c * W + x, c * W + x + n) } else { row.set(b.subarray(at, at + n), c * W + x); at += n } x += n }
  for (let x = 0; x < W; x++) { const f = row[3 * W + x] ? 2 ** (row[3 * W + x] - 136) : 0; for (let c = 0; c < 3; c++) px[(y * W + x) * 3 + c] = row[c * W + x] * f } }
const w = W / 2, h = H / 2, out = [Buffer.from(`#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${h} +X ${w}\n`)]
for (let y = 0; y < h; y++) { const r = new Uint8Array(w * 4); for (let x = 0; x < w; x++) { const v = [0, 1, 2].map(c => { let s = 0; for (const j of [0, 1]) for (const i of [0, 1]) s += px[((y * 2 + j) * W + x * 2 + i) * 3 + c]; return s / 4 }), m = Math.max(...v); if (m < 1e-32) continue; const e = Math.ceil(Math.log2(m) + 1e-9), f = 256 / 2 ** e; for (let c = 0; c < 3; c++) r[c * w + x] = Math.min(255, v[c] * f); r[3 * w + x] = e + 128 }
  out.push(Buffer.from([2, 2, w >> 8, w & 255])); for (let c = 0; c < 4; c++) for (let x = 0; x < w;) { const l = r.subarray(c * w, c * w + w); let n = 1; while (x + n < w && n < 127 && l[x + n] === l[x]) n++; if (n > 2) { out.push(Buffer.from([128 + n, l[x]])); x += n } else { let k = x; while (k < w && k - x < 128 && !(l[k] === l[k + 1] && l[k] === l[k + 2])) k++; if (k === x) k = x + 1; out.push(Buffer.from([k - x]), Buffer.from(l.subarray(x, k))); x = k } } }
fs.writeFileSync(T + 'sky_s.hdr', Buffer.concat(out)); console.log(w, h, Buffer.concat(out).length)
