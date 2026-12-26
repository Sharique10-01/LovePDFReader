import { SOUND_FACTORIES, makeNoise, makeReverb, type Env, type SoundId, type Voice } from './sounds'

/** How loud each sound is at full volume, so they sit together at the same slider position */
export const BALANCE: Record<SoundId, number> = {
  // Measured: each sound brought to about -24 dB; tonal ones (birds, crickets, piano) a little lower, as they stand out more
  rain: 0.6,
  fire: 0.45,
  cafe: 1,
  forest: 2.4,
  ocean: 0.55,
  crickets: 1.6,
  piano: 2.2,
}

const FADE = 0.3 // time constant: about 1 s to fade in or out (BR-4.20)
const LOOKAHEAD = 1.2 // seconds of events scheduled ahead, so a slow tab doesn't leave gaps
const TICK_MS = 200

interface Live {
  bus: GainNode
  send: GainNode
  voice: Voice
  stopTimer?: number
}

/** Plays and mixes the ambient sounds. Must be started from a tap or click (browsers require it). */
export class AmbientEngine {
  private ctx: AudioContext | null = null
  private master!: GainNode
  private duckGain!: GainNode
  private reverb!: ConvolverNode
  private noise!: Env['noise']
  private live = new Map<SoundId, Live>()
  private timer: number | undefined
  private suspendTimer: number | undefined
  private ducked = false

  get started() {
    return !!this.ctx
  }

  /** Creates or wakes the audio. Call it from a user's tap. */
  start() {
    if (!this.ctx) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      const ctx = new Ctx()
      this.ctx = ctx
      this.noise = makeNoise(ctx)
      this.master = ctx.createGain()
      this.master.gain.value = 0.7
      this.duckGain = ctx.createGain()
      this.master.connect(this.duckGain).connect(ctx.destination)
      this.reverb = makeReverb(ctx)
      this.reverb.connect(this.master)
      this.timer = window.setInterval(() => this.tick(), TICK_MS)
    }
    if (!this.ducked && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {})
  }

  private tick() {
    const ctx = this.ctx
    if (!ctx || ctx.state !== 'running') return
    const now = ctx.currentTime
    for (const l of this.live.values()) l.voice.tick(now, now + LOOKAHEAD)
  }

  /** Sets one sound's level (0 turns it off, fading out). */
  set(id: SoundId, level: number) {
    const ctx = this.ctx
    if (!ctx) return
    const target = level * level * BALANCE[id]
    let l = this.live.get(id)
    if (target <= 0) {
      if (!l) return
      l.bus.gain.setTargetAtTime(0, ctx.currentTime, FADE)
      l.send.gain.setTargetAtTime(0, ctx.currentTime, FADE)
      window.clearTimeout(l.stopTimer)
      const cur = l
      cur.stopTimer = window.setTimeout(() => this.drop(id, cur), 2000)
      return
    }
    if (!l) {
      const bus = ctx.createGain()
      bus.gain.value = 0
      bus.connect(this.master)
      const send = ctx.createGain()
      send.gain.value = 0
      send.connect(this.reverb)
      const voice = SOUND_FACTORIES[id]({ ctx, out: bus, reverb: send, noise: this.noise })
      l = { bus, send, voice }
      this.live.set(id, l)
      voice.tick(ctx.currentTime, ctx.currentTime + LOOKAHEAD)
    }
    window.clearTimeout(l.stopTimer)
    l.bus.gain.setTargetAtTime(target, ctx.currentTime, FADE)
    l.send.gain.setTargetAtTime(target, ctx.currentTime, FADE)
  }

  private drop(id: SoundId, l: Live) {
    if (this.live.get(id) !== l) return
    this.live.delete(id)
    try {
      l.voice.stop()
    } catch {
      // already stopped
    }
    l.bus.disconnect()
    l.send.disconnect()
  }

  setMaster(v: number) {
    if (this.ctx) this.master.gain.setTargetAtTime(v * v, this.ctx.currentTime, 0.08)
  }

  /** Fades everything out (Pause, hidden tab) and back in, without changing the mix (BR-4.21). */
  setDucked(d: boolean) {
    this.ducked = d
    const ctx = this.ctx
    if (!ctx) return
    window.clearTimeout(this.suspendTimer)
    if (d) {
      this.duckGain.gain.setTargetAtTime(0, ctx.currentTime, FADE)
      // Rest the audio once it's silent, to save battery
      this.suspendTimer = window.setTimeout(() => ctx.suspend().catch(() => {}), 1800)
    } else {
      ctx.resume().catch(() => {})
      this.duckGain.gain.setTargetAtTime(1, ctx.currentTime, FADE)
    }
  }

  dispose() {
    window.clearInterval(this.timer)
    window.clearTimeout(this.suspendTimer)
    for (const l of this.live.values()) window.clearTimeout(l.stopTimer)
    this.live.clear()
    this.ctx?.close().catch(() => {})
    this.ctx = null
  }
}

/** Renders a few seconds of one sound without playing it (used to check the sounds). */
export async function renderSample(id: SoundId, seconds = 8, rate = 22050) {
  const ctx = new OfflineAudioContext(2, Math.floor(seconds * rate), rate)
  const out = ctx.createGain()
  out.gain.value = BALANCE[id] * 0.7
  out.connect(ctx.destination)
  const reverb = makeReverb(ctx)
  const send = ctx.createGain()
  send.gain.value = BALANCE[id] * 0.7
  send.connect(reverb).connect(ctx.destination)
  const voice = SOUND_FACTORIES[id]({ ctx, out, reverb: send, noise: makeNoise(ctx) })
  voice.tick(0, seconds)
  return ctx.startRendering()
}
