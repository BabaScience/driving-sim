// Downloads the 2023 aerial photo of the area (Regione Lazio geoportal, AGEA) as 16 tiles of 440 m, 25 cm per pixel.
// The photo is only measured by build-aerial.mjs. It is never copied into the game.
import fs from 'node:fs'
const la = 41.92285, lo = 12.5733, kx = 111320 * Math.cos(la * Math.PI / 180), ky = 110574
await Promise.all(Array.from({ length: 16 }, async (_, i) => { const x = -880 + (i % 4) * 440, z = -880 + (i >> 2) * 440, f = new URL(`../data/ortho/${i % 4}_${i >> 2}.jpg`, import.meta.url); if (fs.existsSync(f)) return
  const b = [lo + x / kx, la - (z + 440) / ky, lo + (x + 440) / kx, la - z / ky].join(','), r = await fetch(`https://geoportale.regione.lazio.it/geoserver/ows?service=WMS&version=1.1.1&request=GetMap&layers=geonode:2023_AGEA_25833_COG&styles=&srs=EPSG:4326&bbox=${b}&width=1760&height=1760&format=image/jpeg`, { headers: { 'user-agent': 'map-build-script' }, signal: AbortSignal.timeout(80000) }); fs.writeFileSync(f, Buffer.from(await r.arrayBuffer())) }))
