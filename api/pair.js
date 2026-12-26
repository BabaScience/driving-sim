// Lets the phone in the headset find the computer: each side leaves its connection details under a short code, for ten minutes at most. The picture itself goes straight from the computer to the phone and never passes here.
const mem = globalThis.__pair ||= new Map(), LIFE = 600
const cache = () => globalThis[Symbol.for('@vercel/request-context')]?.get?.()?.cache
const say = (status, body = null, kind = 'text/plain') => new Response(body, { status, headers: { 'Content-Type': kind, 'Cache-Control': 'no-store', 'X-Store': cache() ? 'shared' : 'memory' } })
const CODE = /^[A-Z2-9]{6}$/, SIDE = /^(pc|phone)$/
export async function GET(request) { const q = new URL(request.url).searchParams, c = q.get('c') || '', s = q.get('s') || ''; if (!CODE.test(c) || !SIDE.test(s)) return say(400); const k = `pair-${c}-${s}`, h = cache(); let v; if (h) v = await h.get(k); else { const e = mem.get(k); v = e && e.t > Date.now() ? e.v : null } return typeof v === 'string' ? say(200, v, 'application/json') : say(204) }
export async function POST(request) {
  const o = request.headers.get('origin'); if (!o || new URL(o).host !== request.headers.get('host')) return say(403); const q = new URL(request.url).searchParams, c = q.get('c') || '', s = q.get('s') || ''; if (!CODE.test(c) || !SIDE.test(s)) return say(400)
  const v = await request.text(); if (v.length > 16000) return say(413); try { const b = JSON.parse(v); if (typeof b.id !== 'string' || typeof b.sdp !== 'string' || !b.sdp.startsWith('v=0')) return say(400) } catch { return say(400) }
  const k = `pair-${c}-${s}`, h = cache(); if (h) await h.set(k, v, { ttl: LIFE }); else { for (const [n, e] of mem) if (e.t < Date.now()) mem.delete(n); if (mem.size > 500) return say(503); mem.set(k, { v, t: Date.now() + LIFE * 1000 }) } return say(200) }
