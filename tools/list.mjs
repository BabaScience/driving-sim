// The launch list: npm run list, or npm run list -- --remove someone@example.com when a person asks to be taken off. Needs LOG_KEY in .env.
import fs from 'node:fs'
const key = /LOG_KEY=(\w+)/.exec(fs.readFileSync(new URL('../.env', import.meta.url), 'utf8'))[1], i = process.argv.indexOf('--remove'), url = 'https://driving-sim-beryl.vercel.app/api/join', headers = { authorization: 'Bearer ' + key }
const r = await fetch(url, i > 0 ? { method: 'DELETE', headers, body: process.argv[i + 1] || '' } : { headers }); if (r.status === 503) { console.log('The list is off: no database is connected to the site yet.'); process.exit(2) } if (!r.ok) throw new Error(String(r.status)); const l = await r.json()
if (i > 0) console.log(l.removed ? 'Removed.' : 'That address is not on the list.')
else { console.log(`${l.length} people`); for (const q of l) { const o = Array.isArray(q) ? Object.fromEntries(q.flatMap((v, j) => j % 2 ? [] : [[v, q[j + 1]]])) : q; console.log([o.at?.slice(0, 10), o.email, o.stage, o.fear, o.from].filter(Boolean).join('  ')) } }
