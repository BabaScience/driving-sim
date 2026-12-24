// "Segnala": the player tells us what is good and what is not. Only we can read it (api/report.js). If it cannot be sent now it waits in this browser and leaves the next time the game opens.
export type Mood = 'like' | 'bug' | 'dislike'
export type About = Record<string, string | number | boolean | null>
type Send = (body: string) => Promise<number>
export interface Store { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }
const KEY = 'reports', KEEP = 8
export class Reports {
  private send: Send; private store: Store; private id: string
  constructor(id: string, send: Send, store: Store) { this.id = id; this.send = send; this.store = store }
  get waiting(): string[] { try { const l = JSON.parse(this.store.getItem(KEY) || '[]'); return Array.isArray(l) ? l.filter(q => typeof q === 'string') : [] } catch { return [] } }
  private keep(l: string[]) { try { if (l.length) this.store.setItem(KEY, JSON.stringify(l.slice(-KEEP))); else this.store.removeItem(KEY); return true } catch { return !l.length } }
  /** sent, kept for later, or lost (this browser keeps nothing) */
  async add(mood: Mood, note: string, at: About): Promise<'sent' | 'kept' | 'lost'> { const b = JSON.stringify({ id: this.id, mood, note: note.trim().slice(0, 600), at }); if (await this.try(b) === 'ok') return 'sent'; return this.keep([...this.waiting, b]) ? 'kept' : 'lost' }
  /** A report the server will never take is dropped; anything else is tried again */
  private async try(b: string): Promise<'ok' | 'never' | 'later'> { const s = await this.send(b).catch(() => 0); return s === 204 ? 'ok' : s === 400 || s === 413 ? 'never' : 'later' }
  /** Sends what is still waiting from earlier visits */
  async flush() { const l = this.waiting; let sent = 0; for (const b of l) { const r = await this.try(b); if (r === 'later') break; if (r === 'ok') sent++; const rest = this.waiting; rest.splice(rest.indexOf(b), 1); this.keep(rest) } return sent }
}
const SAY: Record<Mood, [string, string]> = { like: ['Che cosa ti piace?', 'Per esempio: le strade sembrano vere.'], bug: ['Che cosa non ha funzionato?', 'Per esempio: l’auto è rimasta bloccata sul marciapiede.'], dislike: ['Che cosa cambieresti?', 'Per esempio: la frizione è troppo dura.'] }
/** The form. `about` tells what the player was doing when it was opened. */
export function form(r: Reports, about: () => About, close: () => void) {
  const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T, note = $<HTMLTextAreaElement>('repNote'), go = $<HTMLButtonElement>('repSend'), say = $('repSay'), moods = [...document.querySelectorAll<HTMLButtonElement>('#moods button')]; let mood: Mood | null = null, at: About = {}, busy = false
  const pick = (m: Mood | null) => { mood = m; for (const b of moods) b.setAttribute('aria-pressed', String(b.dataset.mood === m)); $('repMore').hidden = !m; if (m) { $('repAsk').textContent = SAY[m][0]; note.placeholder = SAY[m][1] } }
  for (const b of moods) b.onclick = () => { pick(b.dataset.mood as Mood); say.textContent = ''; note.focus() }
  go.onclick = async () => { if (!mood || busy) return; busy = go.disabled = true; say.textContent = 'Invio…'; const how = await r.add(mood, note.value, at); busy = go.disabled = false; if (how === 'lost') { say.textContent = 'Non riesco a inviarla ora. Riprova tra poco.'; return } note.value = ''; pick(null); $('repDone').hidden = false; $('repForm').hidden = true; $('repDoneT').textContent = how === 'sent' ? 'Grazie, la leggiamo.' : 'Grazie. Al momento non riesco a inviarla: resta salvata in questo browser e parte da sola la prossima volta che apri il gioco.'; $('repBack').focus() }
  $('repBack').onclick = close
  /** Call when the form opens */
  return () => { at = about(); pick(null); say.textContent = ''; $('repDone').hidden = true; $('repForm').hidden = false }
}
