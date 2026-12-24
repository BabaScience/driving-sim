// What players tell us (the "Segnala" button). POST keeps one report; GET ?days=30 reads them, only with the owner's key (npm run reports). Nobody else can see them. Kept for 180 days, without names or addresses.
import { db, redis, say, allowed } from './log.js'
const DAYS = 180, MOST = 2000, SIZE = 4000, MOOD = ['like', 'bug', 'dislike'], KEYS = ['lesson', 'task', 'place', 'car', 'street', 'level', 'os', 'v', 'pad', 'night', 'rain', 'fps', 'gfx', 'gpu', 'x', 'z', 'yaw', 'from']
const fact = v => typeof v === 'string' ? v.slice(0, 120) : typeof v === 'number' && Number.isFinite(v) || typeof v === 'boolean' ? v : null, day = i => 'reports:' + new Date(Date.now() - i * 864e5).toISOString().slice(0, 10)
/** Keeps only what a report is meant to hold; null when it is something else */
export function report(text) {
  let b; try { b = JSON.parse(text) } catch { return null }
  if (!b || typeof b !== 'object' || !MOOD.includes(b.mood) || !/^[a-z0-9]{4,10}$/.test(b.id)) return null
  const note = typeof b.note === 'string' ? b.note.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, 600) : '', at = b.at && typeof b.at === 'object' && !Array.isArray(b.at) ? b.at : {}
  return { id: b.id, mood: b.mood, note, at: Object.fromEntries(KEYS.filter(k => k in at).map(k => [k, fact(at[k])])) }
}
export async function POST(request) {
  if (!db()) return say(503)
  const o = request.headers.get('origin'); if (!o || new URL(o).host !== request.headers.get('host')) return say(403)
  const text = await request.text(); if (text.length > SIZE) return say(413); const r = report(text); if (!r) return say(400)
  try { const k = day(0), [n] = await redis(['LLEN', k]); if (n >= MOST) return say(429); await redis(['RPUSH', k, JSON.stringify({ when: new Date().toISOString().slice(0, 16), ...r })], ['EXPIRE', k, DAYS * 86400]) } catch (e) { console.error(e.message); return say(502) }
  return say(204)
}
export async function GET(request) {
  if (!allowed(request)) return say(404); if (!db()) return say(503, { error: 'no database' })
  const n = Math.min(DAYS, Math.max(1, Math.round(+new URL(request.url, 'http://x').searchParams.get('days')) || 30))
  try { return say(200, (await redis(...Array.from({ length: n }, (_, i) => ['LRANGE', day(n - 1 - i), '0', '-1']))).flat().map(q => JSON.parse(q))) } catch (e) { return say(502, { error: e.message }) }
}
