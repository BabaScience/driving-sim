/** Everything about being an app: install, play without internet, new versions, full screen. */
interface InstallEvent extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> }
const alone = () => matchMedia('(display-mode: standalone), (display-mode: fullscreen), (display-mode: window-controls-overlay)').matches && !document.fullscreenElement || !!(navigator as { standalone?: boolean }).standalone
export class App {
  private ask: InstallEvent | null = null; private fresh: ServiceWorker | null = null; installed = alone(); offline = false; onChange: () => void = () => {}; onRefused: () => void = () => {}
  constructor() {
    addEventListener('beforeinstallprompt', e => { e.preventDefault(); this.ask = e as InstallEvent; this.onChange() })
    addEventListener('appinstalled', () => { this.ask = null; this.installed = true; this.onChange() })
    document.addEventListener('fullscreenchange', () => this.onChange())
  }
  /** Shows the browser's own install question. False: this browser has none, so explain the steps instead. */
  async install() { const a = this.ask; if (!a) return false; await a.prompt(); if ((await a.userChoice).outcome === 'accepted') { this.ask = null; void navigator.storage?.persist?.() } this.onChange(); return true }
  get full() { return !!document.fullscreenElement }
  async toggleFull() {
    try { if (this.full) await document.exitFullscreen(); else { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); await (navigator as { keyboard?: { lock?(k: string[]): Promise<void> } }).keyboard?.lock?.(['Escape']) /* Esc keeps opening the menu; hold it to leave */ } } catch { this.onRefused() }
  }
  get update() { return !!this.fresh }
  applyUpdate() { this.fresh?.postMessage('now') }
  /** Keeps a copy of the game on this computer. Called once the game has started, so it never slows the first load. */
  async keep() {
    if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return
    try {
      const had = !!navigator.serviceWorker.controller, r = await navigator.serviceWorker.register('./sw.js'), see = () => { if (r.waiting && r.active) this.fresh = r.waiting; this.offline = !!r.active; this.onChange() }
      const watch = (w: ServiceWorker | null) => w?.addEventListener('statechange', see); watch(r.installing); r.addEventListener('updatefound', () => watch(r.installing)); see()
      if (had) navigator.serviceWorker.addEventListener('controllerchange', () => location.reload())
    } catch (e) { console.warn('No offline copy', e) }
  }
}
