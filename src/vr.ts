import * as THREE from 'three'
import { CODE, FOV, ICE, LETTERS, MARK, MARKS, WARP, find, gathered, leave, type Fit } from './link.ts'
import { Flow, STEPS, type Second } from './flow.ts'
import type { Post } from './post.ts'
/** The computer's side of the headset: draws both eyes, sends the picture to the phone and gets the movements of the head back. */
export class Vr {
  on = false; code = ''; state: 'off' | 'wait' | 'join' | 'on' | 'lost' | 'fail' = 'off'; head = new THREE.Quaternion(); private seq = -1; private pc: RTCPeerConnection | null = null; private talk: RTCDataChannel | null = null; private turn = 0; private track: MediaStreamTrack | null = null; private eyes = [-1, 1].map(() => new THREE.PerspectiveCamera(FOV, 1, .03, 2500)); private cv: HTMLCanvasElement; fit: Fit = { lens: 63, zoom: 1 }
  flow = new Flow(); /** the last step can put more dots in the middle; the phone has said it knows how to undo that */ bends = false; private knows = false; get warp() { return this.bends && this.knows ? WARP : 1 } /** widest eye this computer should draw */ most = 1920; private drawn = 0; private since = 0; private sender: RTCRtpSender | null = null; /** the size or the amount of detail has to change */ onFlow: (changed: boolean) => void = () => {}
  private limit() { const s = this.sender, q = s?.getParameters(); if (!q?.encodings?.[0]) return; q.encodings[0].maxBitrate = this.flow.rate * 1e6; q.encodings[0].maxFramerate = 60; q.degradationPreference = 'maintain-resolution' /* sizes are decided here, the browser must not blur it on its own */; void s!.setParameters(q).catch(() => {}) }
  private second(p: Omit<Second, 'drawn'>) { const now = performance.now(), t = (now - this.since) / 1000, drawn = this.drawn / t; this.since = now; this.drawn = 0; if (t > 3 || !this.on) return; if (this.busy()) return this.flow.skip(); const c = this.flow.second({ ...p, drawn }); if (c) { this.limit(); this.tune({}); this.keep() } this.onFlow(c) }
  /** smooth: more pictures a second instead of more dots */ get smooth() { return this.flow.want > 45 } set smooth(v) { const f = this.flow, n = v ? 52 : 40; if (n === f.want) return; f.want = n; if (!v) f.pc = Math.min(f.pc, 2); f.skip(); this.keep(); this.onFlow(true) }
  /** still loading: do not judge the speed now */ busy: () => boolean = () => false
  onChange: () => void = () => {}; /** a finger on the phone, or the button of the headset */ onTouch: (down: boolean) => void = () => {}
  constructor(cv: HTMLCanvasElement) { this.cv = cv; try { const s = JSON.parse(localStorage.getItem('panda-vr') || '{}'); if (CODE.test(s.code)) this.code = s.code; if (s.lens) this.fit = { lens: +s.lens, zoom: +s.zoom || 1, shift: +s.shift || 0 }; if (s.smooth) this.flow.want = 52; if (s.pc >= 0 && s.pc < STEPS.length) this.flow.pc = +s.pc } catch { /* first time */ } if (!this.code) { this.code = Array.from(crypto.getRandomValues(new Uint8Array(6)), v => LETTERS[v % LETTERS.length]).join(''); this.keep() } }
  private keep() { try { localStorage.setItem('panda-vr', JSON.stringify({ code: this.code, lens: this.fit.lens, zoom: this.fit.zoom, shift: this.fit.shift || 0, smooth: this.smooth, pc: this.flow.pc })) } catch { /* private window */ } }
  private set(s: Vr['state']) { if (s === this.state) return; this.state = s; const was = this.on; this.on = s === 'on'; if (was !== this.on || !was) this.onChange() }
  get address() { return new URL('./vr/#' + this.code, location.href.replace(/[?#].*$/, '')).href }
  tune(f: Partial<Fit>) { Object.assign(this.fit, f); this.keep(); if (this.talk?.readyState === 'open') this.talk.send(JSON.stringify({ ...this.fit, ...f, hold: this.flow.hold, warp: this.warp })) }
  /** Waits for a phone. Asks again by itself when the phone goes away. */
  async open() {
    if (this.pc && this.state !== 'fail') return; const my = ++this.turn, id = Math.random().toString(36).slice(2, 10); this.set(this.state === 'lost' ? 'lost' : 'wait')
    try {
      const p = this.pc = new RTCPeerConnection(ICE); this.track ||= this.cv.captureStream().getVideoTracks()[0]; this.track.contentHint = 'motion'; const t = p.addTransceiver(this.track, { direction: 'sendonly' }); const c = RTCRtpSender.getCapabilities?.('video')?.codecs; if (c) { const rank = (q: { mimeType: string; sdpFmtpLine?: string }) => !/h264/i.test(q.mimeType) ? 9 : (/profile-level-id=64/i.test(q.sdpFmtpLine || '') ? 0 : /profile-level-id=4d/i.test(q.sdpFmtpLine || '') ? 2 : 4) + +!/packetization-mode=1/.test(q.sdpFmtpLine || ''); t.setCodecPreferences?.([...c].sort((a, b) => rank(a) - rank(b))) }
      const h = p.createDataChannel('head', { ordered: false, maxRetransmits: 0 }); h.binaryType = 'arraybuffer'; h.onmessage = e => { const v = new Float32Array(e.data as ArrayBuffer); if (v.length !== 5 || !v.every(Number.isFinite) || this.seq >= 0 && (v[0] - this.seq & 1023) > 512) return; this.seq = v[0]; this.head.set(v[1], v[2], v[3], v[4]).normalize() }
      const k = this.talk = p.createDataChannel('talk'); k.onopen = () => this.tune({}); k.onmessage = e => { if (typeof e.data === 'string' && e.data.startsWith('sec:')) { const v = e.data.slice(4).split(',').map(Number); if (v.length === 5 && v.every(Number.isFinite)) this.second({ shown: v[0], late: v[1], decode: v[2], lost: v[3], screen: v[4] }); return } const m = /^lens:(\d\d)$/.exec(e.data); if (m) { this.tune({ lens: Math.max(50, Math.min(76, +m[1])) }); return } if (e.data === 'warp') { this.knows = true; this.tune({}); return } if (e.data === 'down' || e.data === 'up') this.onTouch(e.data === 'down') }
      p.onconnectionstatechange = () => { if (my !== this.turn) return; const s = p.connectionState; if (s === 'connected') { this.sender = t.sender; this.since = performance.now(); this.drawn = 0; this.limit(); this.set('on') } else if (s === 'failed' || s === 'closed' || s === 'disconnected') { setTimeout(() => { if (my === this.turn && p.connectionState !== 'connected') this.again() }, s === 'disconnected' ? 1500 : 0) } }
      await p.setLocalDescription(await p.createOffer()); await gathered(p); if (my !== this.turn) return; let sent = Date.now(); const note = () => ({ id, sdp: p.localDescription!.sdp }); await leave(this.code, 'pc', note())
      for (;;) { await new Promise(r => setTimeout(r, 900)); if (my !== this.turn) return; if (Date.now() - sent > 4e5) { sent = Date.now(); await leave(this.code, 'pc', note()) } const a = await find(this.code, 'phone').catch(() => null); if (a?.id !== id) continue; if (my !== this.turn) return
        // start with a sharp picture instead of climbing up to it
        this.set('join'); await p.setRemoteDescription({ type: 'answer', sdp: a.sdp.replace(/(a=fmtp:\d+ (?!apt)[^\r\n]*)/g, '$1;x-google-start-bitrate=20000;x-google-min-bitrate=2000;x-google-max-bitrate=50000') }); setTimeout(() => { if (my === this.turn && !this.on) this.again() }, 12000); return }
    } catch { if (my === this.turn) { this.shut(); this.state = 'wait'; this.set('fail') } }
  }
  private again() { this.shut(); this.set('lost'); void this.open() }
  private shut() { this.turn++; this.pc?.close(); this.pc = this.talk = null; this.knows = false; this.seq = -1; this.head.identity() }
  close() { this.shut(); this.set('off') }
  /** One picture for each eye, side by side */
  draw(r: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.PerspectiveCamera, post: Post) {
    this.drawn++;
    const w = r.domElement.width >> 1, h = r.domElement.height, side = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion), n = Math.max(0, this.seq), S = Math.round(Math.min(this.most, this.flow.draw)); r.setScissorTest(true)
    this.eyes.forEach((e, i) => { e.layers.mask = cam.layers.mask; e.far = cam.far; e.position.copy(cam.position).addScaledVector(side, i ? .0315 : -.0315); e.quaternion.copy(cam.quaternion); e.updateProjectionMatrix(); e.updateMatrixWorld(); r.setRenderTarget(null); r.setViewport(i * w, 0, w, h); r.setScissor(i * w, 0, w, h); if (post.on) post.render(r, scene, e, S, S, this.warp); else r.render(scene, e) })
    const was = r.getClearColor(new THREE.Color()), a = r.getClearAlpha(), q = Math.round(w * MARK); for (let i = 0; i < MARKS; i++) { r.setScissor(i * q, 0, q, q); r.setClearColor(i === 0 || i > 1 && n >> i - 2 & 1 ? 0xffffff : 0, 1); r.clear(true, false, false) } r.setClearColor(was, a); r.setScissorTest(false)
  }
}
