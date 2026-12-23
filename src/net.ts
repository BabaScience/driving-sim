import { ImageLoader } from 'three'
/** Downloads that survive a bad connection: a file that breaks, or sends nothing for a while, is asked for again. */
export const net = { bytes: 0, retrying: 0, onChange: () => {} }
export const WAITS = [500, 1000, 2000, 4000, 8000]
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
type Fetch = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
/** Reads the whole file before handing it over, so a connection that drops half way is noticed here. */
export function sturdy(real: Fetch, waits = WAITS, quiet = 15000): Fetch {
  return async (input, init) => {
    for (let k = 0; ; k++) { const stop = new AbortController(); let got = 0, timer = setTimeout(() => stop.abort(), quiet); const alive = () => { clearTimeout(timer); timer = setTimeout(() => stop.abort(), quiet) }
      try {
        const r = await real(input instanceof Request ? input.clone() : input, { ...init, signal: stop.signal }); if (r.status >= 500 || r.status === 429 || r.status === 408) throw new Error(`${r.url} ${r.status}`); if (!r.ok || !r.body) return r
        const parts: BlobPart[] = [], read = r.body.getReader(); for (;;) { const { done, value } = await read.read(); if (done) break; alive(); parts.push(value as BlobPart); got += value.length; net.bytes += value.length; net.onChange() }
        return new Response(new Blob(parts), { status: r.status, headers: { 'Content-Type': r.headers.get('Content-Type') || '' } })
      } catch (e) { net.bytes -= got; if (k >= waits.length) throw e; net.retrying++; net.onChange(); await sleep(waits[k]); net.retrying-- }
      finally { clearTimeout(timer) } } }
}
/** The content of a file packed by tools/pack.mjs; one that is not packed comes back as it is */
export async function unpacked(r: Response) { const b = await r.arrayBuffer(), h = new Uint8Array(b, 0, Math.min(2, b.byteLength)); return h[0] === 0x1f && h[1] === 0x8b ? new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b }
/** Call once, before anything loads. Only the game's own files go through it; the radio and other sites do not. */
export function makeSturdy() {
  const real = window.fetch.bind(window), tough = sturdy(real)
  window.fetch = (input, init) => { const u = new URL(input instanceof Request ? input.url : String(input), location.href), m = init?.method || (input instanceof Request ? input.method : 'GET'); return u.origin === location.origin && u.protocol !== 'blob:' && m === 'GET' ? tough(input, init) : real(input, init) }
  const load = ImageLoader.prototype.load
  ImageLoader.prototype.load = function (url, onLoad, onProgress, onError) { const go = (k: number): HTMLImageElement => load.call(this, k ? `${url}?r=${k}` : url, onLoad, onProgress, e => { if (k >= WAITS.length) onError?.(e); else { net.retrying++; net.onChange(); setTimeout(() => { net.retrying--; go(k + 1) }, WAITS[k]) } }); return go(0) }
}
