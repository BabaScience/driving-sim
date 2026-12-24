// The launch list. It opens only when a database is connected AND the owner has set CONTACT_NAME and CONTACT_EMAIL in Vercel: a list of emails must say who keeps it. Read it with npm run list (key in .env).
import { createHash } from 'node:crypto'
import { db, redis, say, allowed } from './log.js'
const KEEP = 365 * 86400, MOST = 20000
const keyOf = email => 'join:' + createHash('sha256').update(email.trim().toLowerCase()).digest('hex').slice(0, 32)
const owner = () => { const { CONTACT_NAME: name, CONTACT_EMAIL: contact } = process.env; return db() && name && contact ? { name, contact } : null }
const STAGE = ['Studio la teoria', 'Ho il foglio rosa', 'Ho già la patente', 'Cerco per mio figlio o mia figlia'], FEAR = ['Frizione e partenze', 'Traffico', 'Parcheggi', 'L’esame']
/** The entry to keep, or null when it is not a real sign-up */
export function entry(text) { let b; try { b = JSON.parse(text) } catch { return null } if (!b || b.yes !== true || typeof b.email !== 'string') return null; const email = b.email.trim().toLowerCase(); if (email.length > 120 || !/^[^\s@<>"']+@[^\s@<>"']+\.[a-z]{2,}$/.test(email)) return null; return { email, from: /^[a-z0-9.-]{1,40}$/i.test(b.from) ? b.from : '', ...(STAGE.includes(b.stage) ? { stage: b.stage } : {}), ...(FEAR.includes(b.fear) ? { fear: b.fear } : {}) } }
export async function GET(request) {
  if (request.headers.get('authorization')) { if (!allowed(request)) return say(404); if (!db()) return say(503); try { const keys = []; let at = '0'; do { const [[next, some]] = await redis(['SCAN', at, 'MATCH', 'join:*', 'COUNT', '1000']); keys.push(...some); at = String(next) } while (at !== '0'); return say(200, keys.length ? await redis(...keys.map(k => ['HGETALL', k])) : []) } catch (e) { return say(502, { error: e.message }) } }
  const o = owner(); return say(200, o ? { open: true, ...o } : { open: false }) }
/** Someone asked to be taken off the list: npm run list -- --remove their@email */
export async function DELETE(request) { if (!allowed(request)) return say(404); if (!db()) return say(503); const email = (await request.text()).slice(0, 200); try { const [n] = await redis(['DEL', keyOf(email)]); return say(200, { removed: n }) } catch (e) { return say(502, { error: e.message }) } }
export async function POST(request) {
  if (!owner()) return say(503); const o = request.headers.get('origin'); if (!o || new URL(o).host !== request.headers.get('host')) return say(403); const text = await request.text(); if (text.length > 1000) return say(413); const e = entry(text); if (!e) return say(400)
  const key = keyOf(e.email), day = 'joins:' + new Date().toISOString().slice(0, 10)
  try { const [n] = await redis(['INCR', day], ['EXPIRE', day, 172800]); if (n > MOST) return say(429); await redis(['HSETNX', key, 'at', new Date().toISOString()], ['HSET', key, ...Object.entries(e).flat()], ['EXPIRE', key, KEEP]) } catch (x) { console.error(x.message); return say(502) }
  return say(204) }
