// Keeps the game on the computer. FILES (path to content hash) and ROMA (hash of the whole map) are filled in by vite.config.ts at build time.
// The map of Rome is too big to take along at once: each square is kept from the first visit on.
const FILES = __FILES__, ROMA = '__ROMA__', NAME = 'scuola-guida', MAP = 'scuola-guida-roma', key = p => new URL('./' + p + '?h=' + FILES[p], self.registration.scope).href, wait = ms => new Promise(r => setTimeout(r, ms))
async function store() {
  const c = await caches.open(NAME), have = new Set((await c.keys()).map(r => r.url)), todo = Object.keys(FILES).filter(p => !have.has(key(p)))
  const one = async p => { for (let k = 0; ; k++) try { const r = await fetch(new URL('./' + p, self.registration.scope), { cache: 'no-cache' }); if (!r.ok) throw new Error(p + ' ' + r.status); await c.put(key(p), r); return } catch (e) { if (k > 4) throw e; await wait(800 * 2 ** k) } }
  // files that made it are kept, so a broken download carries on next time
  await Promise.all([0, 1, 2, 3].map(async () => { for (let p; (p = todo.shift());) await one(p) }))
}
self.addEventListener('install', e => e.waitUntil(store()))
self.addEventListener('activate', e => e.waitUntil((async () => { const c = await caches.open(NAME), good = new Set(Object.keys(FILES).map(key)); for (const r of await c.keys()) if (!good.has(r.url)) await c.delete(r); const m = await caches.open(MAP); for (const r of await m.keys()) if (!r.url.endsWith('?h=' + ROMA)) await m.delete(r); await self.clients.claim() })()))
self.addEventListener('message', e => { if (e.data === 'now') self.skipWaiting() })
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), base = new URL(self.registration.scope).pathname; if (e.request.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith(base)) return
  const p = decodeURIComponent(u.pathname.slice(base.length)) || 'index.html'
  if (/^roma\/.*\.bin$/.test(p)) { e.respondWith((async () => { const c = await caches.open(MAP), k = u.origin + u.pathname + '?h=' + ROMA, had = await c.match(k); if (had) return had; const r = await fetch(e.request); if (r.ok) e.waitUntil(c.put(k, r.clone()).catch(() => {})); return r })()); return }
  if (!(p in FILES)) return
  e.respondWith(caches.open(NAME).then(c => c.match(key(p))).then(r => r || fetch(e.request)))
})
