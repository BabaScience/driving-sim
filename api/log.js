// The play log on the server. POST adds a few anonymous events (src/play.ts); GET ?day=2026-12-24 reads a day, only with the key in .env. Kept for 60 days. Addresses of players are never read or stored.
import { createHash, timingSafeEqual } from 'node:crypto'
/** SHA-256 of the reading key. The key itself is only in .env on the owner's computer */
const KEY = '24598066667572341785f8c6bd9f370233d24200768e6e827e62a23254518668', DAYS = 60, MOST = 20000, SIZE = 12000
export const db = () => { const e = process.env, url = e.KV_REST_API_URL || e.UPSTASH_REDIS_REST_URL, token = e.KV_REST_API_TOKEN || e.UPSTASH_REDIS_REST_TOKEN; return url && token ? { url, token } : null }
export async function redis(...commands) { const { url, token } = db(), r = await fetch(url + '/pipeline', { method: 'POST', headers: { Authorization: 'Bearer ' + token }, body: JSON.stringify(commands) }); if (!r.ok) throw new Error('database ' + r.status); return (await r.json()).map(q => { if (q.error) throw new Error(q.error); return q.result }) }
export const say = (status, body = null) => new Response(body && JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })
const word = (v, n) => typeof v === 'string' ? v.slice(0, n) : '', fact = v => typeof v === 'string' ? v.slice(0, 300) : typeof v === 'number' && Number.isFinite(v) || typeof v === 'boolean' ? v : null
/** True when the request carries the owner's key */
export const allowed = request => timingSafeEqual(createHash('sha256').update((request.headers.get('authorization') || '').replace(/^Bearer /, '')).digest(), Buffer.from(KEY, 'hex'))
/** Keeps only what the log is meant to hold; null when it is something else */
export function clean(text) {
  let b; try { b = JSON.parse(text) } catch { return null }
  if (!b || typeof b !== 'object' || !/^[a-z0-9]{4,10}$/.test(b.id) || !Array.isArray(b.e) || !b.e.length || b.e.length > 60) return null
  const e = []; for (const q of b.e) { if (!Array.isArray(q) || !Number.isFinite(q[0]) || !/^[a-z]{2,12}$/.test(q[1]) || !q[2] || typeof q[2] !== 'object') return null; e.push([Math.round(q[0]), q[1], Object.fromEntries(Object.entries(q[2]).slice(0, 14).map(([k, v]) => [k.slice(0, 16), fact(v)]))]) }
  return { id: b.id, v: word(b.v, 20), pad: b.pad === true, os: word(b.os, 12), e }
}
export async function POST(request) {
  if (!db()) return say(503)
  const o = request.headers.get('origin'); if (o && new URL(o).host !== request.headers.get('host')) return say(403)
  const text = await request.text(); if (text.length > SIZE) return say(413); const b = clean(text); if (!b) return say(400)
  const now = new Date(), day = 'plays:' + now.toISOString().slice(0, 10)
  try { const [n] = await redis(['LLEN', day]); if (n >= MOST) return say(429); await redis(['RPUSH', day, JSON.stringify({ at: now.toISOString().slice(11, 16), ...b })], ['EXPIRE', day, DAYS * 86400]) } catch (e) { console.error(e.message); return say(502) }
  return say(204)
}
export async function GET(request) {
  if (!allowed(request)) return say(404)
  if (!db()) return say(503, { error: 'no database' }); const day = new URL(request.url, 'http://x').searchParams.get('day') || new Date().toISOString().slice(0, 10); if (!/^\d{4}-\d\d-\d\d$/.test(day)) return say(400)
  try { const [l] = await redis(['LRANGE', 'plays:' + day, '0', '-1']); return say(200, l.map(q => JSON.parse(q))) } catch (e) { return say(502, { error: e.message }) }
}
