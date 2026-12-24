// Reads an OpenStreetMap .pbf file (no outside tools) and keeps what lies in a box: nodes with tags, ways, and area relations.
import fs from 'node:fs'; import zlib from 'node:zlib'
class R { // protobuf reader
  constructor(b, p = 0, e = b.length) { this.b = b; this.p = p; this.e = e }
  v() { let r = 0, m = 1, c; do { c = this.b[this.p++]; r += (c & 127) * m; m *= 128 } while (c & 128); return r }
  s() { const n = this.v(); return n % 2 ? -(n + 1) / 2 : n / 2 }
  sub() { const n = this.v(), q = new R(this.b, this.p, this.p + n); this.p += n; return q }
  str() { const n = this.v(), s = this.b.toString('utf8', this.p, this.p + n); this.p += n; return s }
  skip(w) { if (w === 0) this.v(); else if (w === 1) this.p += 8; else if (w === 2) { const n = this.v(); this.p += n } else if (w === 5) this.p += 4 }
  *f() { while (this.p < this.e) { const k = this.v(); yield [Math.floor(k / 8), k & 7] } }
  list(signed) { const q = this.sub(), o = []; while (q.p < q.e) o.push(signed ? q.s() : q.v()); return o }
}
export function read(file, [w, s, e, n], keepNode, keepRel = null) {
  const fd = fs.openSync(file, 'r'), size = fs.fstatSync(fd).size, nodes = new Map(), tagged = [], ways = new Map(), rels = []; let at = 0, blocks = 0
  const get = (n) => { const b = Buffer.allocUnsafe(n); fs.readSync(fd, b, 0, n, at); at += n; return b }
  while (at < size) {
    const hl = get(4).readUInt32BE(0), h = new R(get(hl)); let type = '', len = 0; for (const [f, t] of h.f()) f === 1 ? type = h.str() : f === 3 ? len = h.v() : h.skip(t)
    const blob = new R(get(len)); let raw = null; for (const [f, t] of blob.f()) { if (f === 3) { const q = blob.sub(); raw = zlib.inflateSync(q.b.subarray(q.p, q.e)) } else if (f === 1) { const q = blob.sub(); raw = q.b.subarray(q.p, q.e) } else blob.skip(t) } if (type !== 'OSMData') continue; blocks++
    const B = new R(raw), S = []; let gran = 100, la0 = 0, lo0 = 0; const groups = []; for (const [f, t] of B.f()) { if (f === 1) { const q = B.sub(); for (const [g, u] of q.f()) g === 1 ? S.push(q.str()) : q.skip(u) } else if (f === 2) groups.push(B.sub()); else if (f === 17) gran = B.v(); else if (f === 19) la0 = B.v(); else if (f === 20) lo0 = B.v(); else B.skip(t) }
    for (const G of groups) for (const [f, t] of G.f()) {
      if (f === 2) { const D = G.sub(); let ids = [], la = [], lo = [], kv = []; for (const [g, u] of D.f()) g === 1 ? ids = D.list(1) : g === 8 ? la = D.list(1) : g === 9 ? lo = D.list(1) : g === 10 ? kv = D.list(0) : D.skip(u)
        let i0 = 0, a = 0, o = 0, k = 0; for (let i = 0; i < ids.length; i++) { i0 += ids[i]; a += la[i]; o += lo[i]; const k0 = k; if (kv.length) { while (kv[k]) k += 2; k++ } const lat = (la0 + gran * a) * 1e-9, lon = (lo0 + gran * o) * 1e-9; if (lat < s || lat > n || lon < w || lon > e) continue; nodes.set(i0, [lon, lat]); if (k - k0 > 1) { const T = {}; for (let j = k0; j < k - 1; j += 2) T[S[kv[j]]] = S[kv[j + 1]]; if (keepNode(T)) tagged.push({ id: i0, lon, lat, t: T }) } } }
      else if (f === 3) { const W = G.sub(); let id = 0, K = [], V = [], N = []; for (const [g, u] of W.f()) g === 1 ? id = W.v() : g === 2 ? K = W.list(0) : g === 3 ? V = W.list(0) : g === 8 ? N = W.list(1) : W.skip(u); let c = 0, any = false; for (let i = 0; i < N.length; i++) { c += N[i]; N[i] = c; if (!any && nodes.has(c)) any = true } if (!any) continue; const T = {}; K.forEach((q, i) => T[S[q]] = S[V[i]]); ways.set(id, { id, n: N, t: T }) }
      else if (f === 4) { const L = G.sub(); let id = 0, K = [], V = [], ro = [], m = [], ty = []; for (const [g, u] of L.f()) g === 1 ? id = L.v() : g === 2 ? K = L.list(0) : g === 3 ? V = L.list(0) : g === 8 ? ro = L.list(0) : g === 9 ? m = L.list(1) : g === 10 ? ty = L.list(0) : L.skip(u); const T = {}; K.forEach((q, i) => T[S[q]] = S[V[i]]); if (keepRel ? !keepRel(T) : T.type !== 'multipolygon') continue; let c = 0; const M = []; m.forEach((q, i) => { c += q; if (keepRel) M.push([c, S[ro[i]], ty[i]]); else if (ty[i] === 1) M.push([c, S[ro[i]]]) }); if (M.some(q => ways.has(q[0]))) rels.push({ id, t: T, m: M }) }
      else G.skip(t) } }
  fs.closeSync(fd); return { nodes, tagged, ways, rels, blocks }
}
/** Joins the outer ways of an area end to end */
export function rings(r, ways) { const parts = r.m.filter(m => m[1] !== 'inner').map(m => ways.get(m[0])?.n).filter(Boolean).map(a => [...a]), out = []
  while (parts.length) { let q = parts.shift(), go = true; while (go && q[0] !== q.at(-1)) { go = false; for (let i = 0; i < parts.length; i++) { const p = parts[i]; if (p[0] === q.at(-1)) q = q.concat(p.slice(1)); else if (p.at(-1) === q.at(-1)) q = q.concat(p.reverse().slice(1)); else continue; parts.splice(i, 1); go = true; break } } if (q.length > 3 && q[0] === q.at(-1)) out.push(q) } return out }
