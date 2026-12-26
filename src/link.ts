// What the computer and the phone in the headset share: finding each other by a code, and the shape of the picture between them.
export const ICE: RTCConfiguration = { iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }] }
export interface Note { id: string; sdp: string }
const at = (code: string, side: 'pc' | 'phone') => new URL(`${import.meta.env.BASE_URL === './' ? new URL(location.pathname.endsWith('/vr/') || location.pathname.endsWith('/vr/index.html') ? '../' : './', location.href).pathname : '/'}api/pair?c=${code}&s=${side}`, location.origin)
export async function leave(code: string, side: 'pc' | 'phone', n: Note) { for (let k = 0; ; k++) try { const r = await fetch(at(code, side), { method: 'POST', body: JSON.stringify(n) }); if (!r.ok) throw new Error('pair ' + r.status); return } catch (e) { if (k > 4) throw e; await new Promise(r => setTimeout(r, 400 * (k + 1))) } }
export async function find(code: string, side: 'pc' | 'phone'): Promise<Note | null> { const r = await fetch(at(code, side), { cache: 'no-store' }); if (r.status === 204) return null; if (!r.ok) throw new Error('pair ' + r.status); return r.json() }
/** Waits for the addresses of this machine, not longer than two seconds */
export const gathered = (p: RTCPeerConnection) => new Promise<void>(r => { if (p.iceGatheringState === 'complete') return r(); const t = setTimeout(r, 2000); p.addEventListener('icegatheringstatechange', () => { if (p.iceGatheringState === 'complete') { clearTimeout(t); r() } }) })
export const CODE = /^[A-Z2-9]{6}$/, LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
/** Each eye is a square this wide, in degrees. More than the lens shows, so the phone can turn the picture with your head before a new one arrives. */
export const FOV = 106
/** The lenses of a cheap headset show little. The picture holds this much more of the world than its natural size, and the head turns the view by as much more: things stay still when you look around, and a small turn is enough. */
export const WIDE = 1.35
/** Head angle to view angle, both in radians: grows by w up to `to`, then slower, so that `end` stays `end` */
export const reach = (a: number, w: number, to = Math.PI / 2, end = Math.PI) => { const b = Math.abs(a); return b <= to ? a * w : Math.sign(a) * (to * w + (b - to) * (end - to * w) / (end - to)) }
/** Every picture carries the number of the head position it was drawn for, as light and dark squares in the corner: ten of them, after one light and one dark */
/** Pixels sit closer together in the middle of each eye, where the lens shows them largest: position 0 to 1 from the middle in the sent picture, c, shows the place c * (WARP + (1 - WARP) * c * c) */
export const WARP = .55
export const MARKS = 12, MARK = 1 / 64
/** What the phone is told: distance between the lenses in mm, size of the picture, recentre */
export interface Fit { lens: number; zoom: number; /** picture moved sideways, in mm */ shift?: number; centre?: number; /** how much more of the world than its natural size */ wide?: number; /** 1: undo the coloured edges of the lenses */ tint?: number }
