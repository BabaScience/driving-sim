// The anonymous log of play: which lessons start and end, where drivers get stuck, what breaks. No names, no addresses, nothing kept on the player's computer; the visit number is random and forgotten when the page closes.
export type Fact = string | number | boolean | null
/** What the game is doing now, looked at a few times a second */
export interface Now { lesson: string | null; task: string; kmh: number; engine: boolean; stalled: boolean }
export type Post = (body: string, last: boolean) => Promise<number>
const STUCK = 45, EVERY = 30000
export class Play {
  id = Math.random().toString(36).slice(2, 10); on = true; queue: [number, string, Record<string, Fact>][] = []; sent = 0; private lesson = ''; private at = 0; private task = ''; private still = 0; private told = ''; private stalled = false; private stalls = 0; private slow = 0; private frames = 0; private errors = 0; private next = 0
  post: Post; clock: () => number; about: Record<string, Fact>
  constructor(post: Post, clock: () => number, about: Record<string, Fact> = {}) { this.post = post; this.clock = clock; this.about = about }
  add(kind: string, data: Record<string, Fact> = {}) { if (!this.on || this.sent + this.queue.length >= 300) return; this.queue.push([Math.round(this.clock() / 1000), kind, data]) }
  begin(lesson: string, data: Record<string, Fact> = {}) { if (this.lesson) this.end('restart'); this.lesson = lesson; this.at = this.clock(); this.still = this.stalls = this.slow = this.frames = 0; this.task = this.told = ''; this.stalled = false; this.add('begin', { lesson, ...data }) }
  /** How a drive ended: done, restart, left (went back and chose something else) or closed (closed the page) */
  end(how: string, data: Record<string, Fact> = {}) { if (!this.lesson) return; this.add('end', { lesson: this.lesson, how, secs: Math.round((this.clock() - this.at) / 1000), task: this.task, stalls: this.stalls, slow: this.frames > 200 ? Math.round(this.slow / this.frames * 100) : 0, ...data }); this.lesson = '' }
  error(text: string) { if (this.errors++ < 5) this.add('error', { text: text.replace(/https?:\/\/[^\s)]*\//g, '').slice(0, 300) }) }
  /** Call every frame while driving. ms: how long the frame took */
  tick(dt: number, ms: number, now: Now) {
    if (!this.lesson) return; this.frames++; if (ms > 40) this.slow++
    if (now.stalled && !this.stalled && ++this.stalls <= 12) this.add('stall', { task: now.task }); this.stalled = now.stalled
    if (now.task !== this.task) { this.task = now.task; this.still = 0 }
    this.still = now.kmh < 1 ? this.still + dt : 0
    if (this.still > STUCK && this.told !== this.task + '!') { this.told = this.task + '!'; this.add('stuck', { task: this.task, engine: now.engine }) }
  }
  /** Sends what is waiting: now and then, and at once when the page is being closed */
  async flush(last = false) {
    if (!this.on || !this.queue.length || !last && this.clock() < this.next) return; this.next = this.clock() + EVERY
    const e = this.queue.splice(0, 60); this.sent += e.length
    // 503: the log is switched off on the server. Do not ask again during this visit
    if (await this.post(JSON.stringify({ id: this.id, ...this.about, e }), last).catch(() => 0) === 503) { this.on = false; this.queue = [] }
  }
}
