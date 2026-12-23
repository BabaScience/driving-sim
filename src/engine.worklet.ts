import { EngineVoice, type VoiceIn } from './enginevoice.ts'
declare const sampleRate: number; declare class AudioWorkletProcessor { port: MessagePort } declare function registerProcessor(n: string, c: unknown): void
/** Output 1 is the engine (dulled by the closed car), output 2 the horn. */
registerProcessor('panda-engine', class extends AudioWorkletProcessor {
  v = new EngineVoice(sampleRate); p: VoiceIn = { rpm: 0, throttle: 0, on: 0, crank: 0, horn: 0, mesh: 0, whine: 0 }
  constructor() { super(); this.port.onmessage = e => { if (e.data.car) this.v = new EngineVoice(sampleRate, e.data.car); else this.p = e.data } }
  process(_: unknown, o: Float32Array[][]) { const a = o[0][0], h = o[1][0]; for (let i = 0; i < a.length; i++) { a[i] = this.v.run(this.p); h[i] = this.v.horn.run(this.p.horn) } return true }
})
