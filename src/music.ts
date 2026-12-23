export interface Track { name: string; url: string; live: boolean; file?: Blob }
/** Live Italian stations that stream over plain https */
const RADIO: Track[] = [['Radio 105', 'https://icecast.unitedradio.it/Radio105.mp3'], ['Virgin Radio', 'https://icy.unitedradio.it/Virgin.mp3'], ['Monte Carlo', 'https://icy.unitedradio.it/RMC.aac'], ['Radio Subasio', 'https://icy.unitedradio.it/Subasio.mp3'], ['Radio Sportiva', 'https://sportiva.inmystream.it/stream/sportiva'], ['Italo Disco', 'https://italo-disco.stream.laut.fm/italo-disco'], ['Roma Lounge', 'https://cafe-roma-lounge.stream.laut.fm/cafe-roma-lounge']].map(([name, url]) => ({ name, url, live: true }))
/** The car stereo: your own songs (kept in this browser only) and live radio. */
export class Music {
  songs: Track[] = []; source: 'radio' | 'usb' = 'radio'; i = { radio: 0, usb: 0 }; on = false; volume = .5; duck = 1; status = ''; onChange: () => void = () => {}; private el = new Audio(); private playing: Track | null = null; private db: IDBDatabase | null = null; private level = 0; private fails = 0
  constructor() {
    this.el.preload = 'none'; this.el.addEventListener('ended', () => this.skip(1)); this.el.addEventListener('playing', () => { this.status = ''; this.fails = 0 }); this.el.addEventListener('waiting', () => { this.status = 'Sintonia…' })
    this.el.addEventListener('error', () => { if (!this.playing) return; this.status = 'Nessun segnale'; if (this.playing.live && this.fails++ < 3) { this.playing = null; setTimeout(() => { if (this.on && this.source === 'radio') this.skip(1) }, 1200) } })
    try { const q = indexedDB.open('panda-music', 1); q.onupgradeneeded = () => q.result.createObjectStore('songs', { autoIncrement: true }); q.onsuccess = () => { this.db = q.result; const g = this.db.transaction('songs').objectStore('songs').getAll(); g.onsuccess = () => { this.songs = [...(g.result as { name: string; file: Blob }[]).map(s => this.song(s.name, s.file)), ...this.songs]; if (this.songs.length) this.source = 'usb'; this.onChange() } } } catch { /* songs then last until the page closes */ }
  }
  private song(name: string, file: Blob): Track { return { name, file, url: URL.createObjectURL(file), live: false } }
  get list() { return this.source === 'usb' ? this.songs : RADIO }
  get now(): Track | undefined { return this.list[this.i[this.source]] }
  add(files: Iterable<File>) { let n = 0; for (const f of files) { if (!f.type.startsWith('audio/') && !/\.(mp3|m4a|aac|wav|flac|ogg|opus)$/i.test(f.name)) continue; const name = f.name.replace(/\.[^.]+$/, ''); this.songs.push(this.song(name, f)); n++; try { this.db?.transaction('songs', 'readwrite').objectStore('songs').add({ name, file: f }) } catch { /* storage full */ } } if (n) { this.source = 'usb'; this.i.usb = this.songs.length - n; this.playing = null } this.onChange(); return n }
  clear() { for (const s of this.songs) URL.revokeObjectURL(s.url); this.songs = []; this.i.usb = 0; this.source = 'radio'; this.playing = null; this.db?.transaction('songs', 'readwrite').objectStore('songs').clear(); this.onChange() }
  skip(d: number) { const n = this.list.length; if (n) this.i[this.source] = (this.i[this.source] + d + n) % n; this.onChange() }
  swap() { this.source = this.source === 'usb' ? 'radio' : 'usb'; this.status = ''; this.onChange() }
  update(dt: number, on: boolean, volume: number, paused: boolean, master: number) {
    this.on = on; const want = on && !paused ? this.now || null : null; this.level += (volume ** 1.6 * this.duck * Math.min(1, master * 1.3) - this.level) * Math.min(1, dt * 5); this.el.volume = Math.max(0, Math.min(1, this.level))
    if (want === this.playing) return; const old = this.playing; this.playing = want; if (!want) { this.el.pause(); if (old?.live) { this.el.removeAttribute('src'); this.el.load() } this.held = old && !old.live ? old : null; return }
    if (this.held !== want) this.el.src = want.url; this.held = null; this.status = want.live ? 'Sintonia…' : ''; this.el.play().catch(e => { if ((e as Error).name === 'NotAllowedError') this.status = 'Clicca la radio' })
  }
  private held: Track | null = null
  get line1() { return this.source === 'usb' ? this.now?.name || 'NESSUN BRANO' : this.now!.name }
  get line2() { return this.status || (this.source === 'usb' ? this.songs.length ? `USB  ${this.i.usb + 1}/${this.songs.length}` : 'Aggiungili dal menu' : 'RADIO IN DIRETTA') }
}
