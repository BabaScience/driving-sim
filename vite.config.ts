import { defineConfig, type Plugin } from 'vite'
import { appendFileSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'
// Development only: the page reports which controllers the browser can see, into pad.log in this folder.
const padLog: Plugin = { name: 'pad-log', apply: 'serve', configureServer(s) { s.middlewares.use('/__pad', (req, res) => { let b = ''; req.on('data', d => { if (b.length < 4000) b += d }); req.on('end', () => { appendFileSync('pad.log', `${new Date().toISOString().slice(11, 19)} ${b.replace(/\n/g, ' ')}\n`); res.end('ok') }) }) } }
// sw.js lists every file with a hash of its content, so a new version downloads only what changed.
const offline: Plugin = { name: 'offline', apply: 'build', enforce: 'post', generateBundle: { order: 'post', handler(_, bundle) { const F: Record<string, string> = {}, h = (b: string | Uint8Array) => createHash('sha256').update(b).digest('hex').slice(0, 12); for (const f of (readdirSync('public', { recursive: true }) as string[]).map(f => f.replaceAll('\\', '/'))) if (statSync('public/' + f).isFile() && !/^\.|\/\.|share\.jpg$/.test(f)) F[f] = h(readFileSync('public/' + f)); for (const [n, b] of Object.entries(bundle)) F[n] = h(b.type === 'chunk' ? b.code : b.source); this.emitFile({ type: 'asset', fileName: 'sw.js', source: readFileSync('tools/sw.js', 'utf8').replace('__FILES__', JSON.stringify(F)) }) } } }
// How much the page has to download (maps, skies, people, cars), for the loading percentage. Pictures are loaded another way and are not counted.
const BYTES = (readdirSync('public', { recursive: true }) as string[]).filter(f => /\.(json|bin|hdr)$/.test(f)).reduce((a, f) => a + statSync('public/' + f).size, 0)
export default defineConfig({ base: './', define: { __BYTES__: BYTES }, plugins: [padLog, offline], server: { host: '127.0.0.1', watch: { ignored: ['**/pad.log'] } }, build: { chunkSizeWarningLimit: 1500 } })
