import { defineConfig, type Plugin } from 'vite'
import { appendFileSync, readdirSync, statSync } from 'node:fs'
// Development only: the page reports which controllers the browser can see, into pad.log in this folder.
const padLog: Plugin = { name: 'pad-log', apply: 'serve', configureServer(s) { s.middlewares.use('/__pad', (req, res) => { let b = ''; req.on('data', d => { if (b.length < 4000) b += d }); req.on('end', () => { appendFileSync('pad.log', `${new Date().toISOString().slice(11, 19)} ${b.replace(/\n/g, ' ')}\n`); res.end('ok') }) }) } }
// How much the page has to download (maps, skies, people, cars), for the loading percentage. Pictures are loaded another way and are not counted.
const BYTES = (readdirSync('public', { recursive: true }) as string[]).filter(f => /\.(json|bin|hdr)$/.test(f)).reduce((a, f) => a + statSync('public/' + f).size, 0)
export default defineConfig({ base: './', define: { __BYTES__: BYTES }, plugins: [padLog], server: { host: '127.0.0.1', watch: { ignored: ['**/pad.log'] } }, build: { chunkSizeWarningLimit: 1500 } })
