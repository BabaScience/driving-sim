// Packs the big model and sky files with gzip, without any loss; the page unpacks them (src/net.ts, unpacked). Run it again after rebuilding people, cars or skies: node tools/pack.mjs
import fs from 'node:fs'; import zlib from 'node:zlib'
const P = new URL('../public/', import.meta.url).pathname; let a = 0, b = 0
for (const d of ['people', 'cars', 'tex']) for (const f of fs.readdirSync(P + d)) { if (!/\.(bin|hdr)$/.test(f)) continue; const p = `${P}${d}/${f}`, raw = fs.readFileSync(p); a += raw.length; if (raw[0] === 0x1f && raw[1] === 0x8b) { b += raw.length; continue } const z = zlib.gzipSync(raw, { level: 9 }); if (!zlib.gunzipSync(z).equals(raw)) throw new Error(p); fs.writeFileSync(p, z); b += z.length }
console.log(`${(a / 1e6).toFixed(1)} MB to ${(b / 1e6).toFixed(1)} MB`)
