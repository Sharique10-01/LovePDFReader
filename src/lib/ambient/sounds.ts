// The seven ambient sounds, generated in the browser with Web Audio (BR-4.19).
// Each sound is a steady bed (filtered noise) plus small events scheduled ahead of time
// (raindrops, crackles, waves, birdsong, chirps, clinks, piano notes).

export type SoundId = 'rain' | 'fire' | 'cafe' | 'forest' | 'ocean' | 'crickets' | 'piano'

export interface Env {
  ctx: BaseAudioContext
  /** The sound's own output (its volume is applied after this) */
  out: AudioNode
  /** Send to the shared room reverb */
  reverb: AudioNode
  noise: { white: AudioBuffer; pink: AudioBuffer; brown: AudioBuffer }
}

export interface Voice {
  /** Schedule this sound's events between two times (seconds on the audio clock) */
  tick(from: number, until: number): void
  /** Stop every looping source */
  stop(): void
}

const R = (a: number, b: number) => a + Math.random() * (b - a)
/** Waiting time for events that happen `rate` times a second on average */
const gap = (rate: number) => -Math.log(1 - Math.random()) / rate

// ---------- Building blocks ----------

export function makeNoise(ctx: BaseAudioContext) {
  const len = Math.floor(ctx.sampleRate * 6)
  const make = (kind: 'white' | 'pink' | 'brown') => {
    const buf = ctx.createBuffer(2, len, ctx.sampleRate)
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch)
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1
        if (kind === 'white') d[i] = w * 0.5
        else if (kind === 'pink') {
          // Paul Kellet's pink filter
          b0 = 0.99886 * b0 + w * 0.0555179
          b1 = 0.99332 * b1 + w * 0.0750759
          b2 = 0.969 * b2 + w * 0.153852
          b3 = 0.8665 * b3 + w * 0.3104856
          b4 = 0.55 * b4 + w * 0.5329522
          b5 = -0.7616 * b5 - w * 0.016898
          d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11
          b6 = w * 0.115926
        } else {
          last = (last + 0.02 * w) / 1.02
          d[i] = last * 3.5
        }
      }
      // Make the loop seamless: end where it starts
      const drift = d[len - 1] - d[0]
      for (let i = 0; i < len; i++) d[i] -= (drift * i) / (len - 1)
    }
    return buf
  }
  return { white: make('white'), pink: make('pink'), brown: make('brown') }
}

export function makeReverb(ctx: BaseAudioContext) {
  const len = Math.floor(ctx.sampleRate * 2.6)
  const buf = ctx.createBuffer(2, len, ctx.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch)
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4)
  }
  const c = ctx.createConvolver()
  c.buffer = buf
  return c
}

function filter(ctx: BaseAudioContext, type: BiquadFilterType, freq: number, Q = 0.707) {
  const f = ctx.createBiquadFilter()
  f.type = type
  f.frequency.value = freq
  f.Q.value = Q
  return f
}

function gainNode(ctx: BaseAudioContext, v: number) {
  const g = ctx.createGain()
  g.gain.value = v
  return g
}

function panner(ctx: BaseAudioContext, v: number) {
  const p = ctx.createStereoPanner()
  p.pan.value = v
  return p
}

function chain(...nodes: AudioNode[]) {
  for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1])
  return nodes[nodes.length - 1]
}

/** A looping noise source started at a random point */
function loop(env: Env, buf: AudioBuffer) {
  const s = env.ctx.createBufferSource()
  s.buffer = buf
  s.loop = true
  s.start(0, Math.random() * buf.duration)
  return s
}

/** A short burst of filtered noise: a raindrop, a crackle, a pop */
function burst(
  env: Env,
  at: number,
  o: { type: BiquadFilterType; freq: number; Q: number; peak: number; decay: number; pan: number; send?: number },
) {
  const { ctx } = env
  const s = ctx.createBufferSource()
  s.buffer = env.noise.white
  const g = ctx.createGain()
  g.gain.setValueAtTime(0, at)
  g.gain.linearRampToValueAtTime(o.peak, at + 0.0015)
  g.gain.setTargetAtTime(0, at + 0.0015, o.decay)
  const p = chain(s, filter(ctx, o.type, o.freq, o.Q), g, panner(ctx, o.pan))
  p.connect(env.out)
  if (o.send) p.connect(gainNode(ctx, o.send)).connect(env.reverb)
  s.start(at, Math.random() * (env.noise.white.duration - 1))
  s.stop(at + o.decay * 8 + 0.01)
}

/** A sine tone with a quick attack and a soft decay (birds, chirps, clinks, piano partials) */
function tone(
  env: Env,
  dest: AudioNode,
  at: number,
  o: { freq: number; to?: number; dur: number; peak: number; attack?: number; decay: number },
) {
  const { ctx } = env
  const osc = ctx.createOscillator()
  osc.frequency.setValueAtTime(o.freq, at)
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, at + o.dur)
  const g = ctx.createGain()
  const a = o.attack ?? 0.008
  g.gain.setValueAtTime(0, at)
  g.gain.linearRampToValueAtTime(o.peak, at + a)
  g.gain.setTargetAtTime(0, at + a, o.decay)
  osc.connect(g).connect(dest)
  osc.start(at)
  osc.stop(at + a + o.decay * 7)
}

// ---------- The sounds ----------

function rain(env: Env): Voice {
  const { ctx } = env
  const hiss = loop(env, env.noise.pink)
  chain(hiss, filter(ctx, 'highpass', 450), filter(ctx, 'lowpass', 6000), gainNode(ctx, 0.5), env.out)
  const body = loop(env, env.noise.brown)
  chain(body, filter(ctx, 'lowpass', 650), gainNode(ctx, 0.45), env.out)
  let next = 0
  let nextPlop = 0
  return {
    tick(from, until) {
      next = Math.max(next, from)
      nextPlop = Math.max(nextPlop, from)
      while (next < until) {
        burst(env, next, { type: 'bandpass', freq: R(1500, 6000), Q: R(1.5, 5), peak: R(0.06, 0.28), decay: R(0.003, 0.01), pan: R(-0.9, 0.9) })
        next += gap(30)
      }
      // Heavier drops landing on leaves and the sill nearby
      while (nextPlop < until) {
        burst(env, nextPlop, { type: 'bandpass', freq: R(500, 1400), Q: R(3, 7), peak: R(0.25, 0.6), decay: R(0.008, 0.02), pan: R(-0.7, 0.7), send: 0.15 })
        nextPlop += gap(4)
      }
    },
    stop() {
      hiss.stop()
      body.stop()
    },
  }
}

function fire(env: Env): Voice {
  const { ctx } = env
  const rumbleGain = gainNode(ctx, 0.8)
  const rumble = loop(env, env.noise.brown)
  chain(rumble, filter(ctx, 'lowpass', 240), rumbleGain, env.out)
  const hissGain = gainNode(ctx, 0.05)
  const hiss = loop(env, env.noise.pink)
  chain(hiss, filter(ctx, 'bandpass', 1800, 0.6), hissGain, env.out)
  let next = 0
  let nextSwell = 0
  return {
    tick(from, until) {
      next = Math.max(next, from)
      nextSwell = Math.max(nextSwell, from)
      while (nextSwell < until) {
        const v = R(0.45, 1.05)
        rumbleGain.gain.setTargetAtTime(v, nextSwell, 0.18)
        hissGain.gain.setTargetAtTime(0.03 + v * 0.03, nextSwell, 0.25)
        nextSwell += R(0.15, 0.45)
      }
      while (next < until) {
        // A crackle is a few clicks close together
        const clicks = 1 + Math.floor(R(0, 4))
        const pan = R(-0.45, 0.45)
        for (let k = 0; k < clicks; k++) {
          burst(env, next + k * R(0.004, 0.018), {
            type: 'highpass', freq: R(1200, 3800), Q: 0.7, peak: R(0.12, 0.6), decay: R(0.0012, 0.004), pan,
          })
        }
        if (Math.random() < 0.07) {
          burst(env, next, { type: 'bandpass', freq: R(250, 800), Q: 1, peak: R(0.4, 0.8), decay: R(0.015, 0.035), pan, send: 0.2 })
        }
        next += gap(6)
      }
    },
    stop() {
      rumble.stop()
      hiss.stop()
    },
  }
}

function ocean(env: Env): Voice {
  const { ctx } = env
  const pan = panner(ctx, 0)
  pan.connect(env.out)
  const bodyLp = filter(ctx, 'lowpass', 450)
  const bodyGain = gainNode(ctx, 0.2)
  const body = loop(env, env.noise.brown)
  chain(body, bodyLp, bodyGain, pan)
  const washGain = gainNode(ctx, 0.02)
  const wash = loop(env, env.noise.pink)
  chain(wash, filter(ctx, 'highpass', 900), filter(ctx, 'lowpass', 5000), washGain, pan)
  let next = 0
  return {
    tick(from, until) {
      next = Math.max(next, from)
      while (next < until) {
        // One wave: it builds, breaks (a bright wash), and draws back
        const t = next
        const dur = R(6, 11)
        const rise = dur * R(0.35, 0.5)
        const peak = R(0.6, 1)
        bodyGain.gain.setTargetAtTime(peak, t, rise / 3)
        bodyGain.gain.setTargetAtTime(0.16, t + rise, (dur - rise) / 3)
        bodyLp.frequency.setTargetAtTime(R(1000, 1600), t, rise / 3)
        bodyLp.frequency.setTargetAtTime(420, t + rise, (dur - rise) / 3)
        washGain.gain.setTargetAtTime(peak * 0.32, t + rise * 0.85, 0.5)
        washGain.gain.setTargetAtTime(0.015, t + rise + 0.9, (dur - rise) / 2.5)
        pan.pan.setTargetAtTime(R(-0.35, 0.35), t, dur / 3)
        next = t + dur * R(0.75, 0.95)
      }
    },
    stop() {
      body.stop()
      wash.stop()
    },
  }
}

function forest(env: Env): Voice {
  const { ctx } = env
  const windGain = gainNode(ctx, 0.22)
  const wind = loop(env, env.noise.pink)
  chain(wind, filter(ctx, 'bandpass', 480, 0.45), windGain, env.out)
  const leafGain = gainNode(ctx, 0.012)
  const leaves = loop(env, env.noise.white)
  chain(leaves, filter(ctx, 'highpass', 4200), leafGain, env.out)
  let nextGust = 0
  let nextBird = 0
  const bird = (t: number) => {
    const p = panner(ctx, R(-0.85, 0.85))
    const level = R(0.6, 1.6)
    const dry = gainNode(ctx, 1)
    dry.connect(p).connect(env.out)
    p.connect(gainNode(ctx, 0.35)).connect(env.reverb)
    const kind = Math.floor(R(0, 3))
    if (kind === 0) {
      // Rising whistles
      const f = R(2200, 3200)
      const n = 2 + Math.floor(R(0, 4))
      for (let k = 0; k < n; k++) tone(env, dry, t + k * 0.22, { freq: f, to: f * R(1.3, 1.6), dur: 0.13, peak: 0.12 * level, decay: 0.04 })
    } else if (kind === 1) {
      // A quick trill
      const f = R(3800, 5000)
      const n = 6 + Math.floor(R(0, 7))
      for (let k = 0; k < n; k++) tone(env, dry, t + k * 0.055, { freq: f, to: f * 0.85, dur: 0.035, peak: 0.08 * level, attack: 0.004, decay: 0.012 })
    } else {
      // Two falling notes, like a call and answer
      const f = R(2500, 3500)
      tone(env, dry, t, { freq: f, to: f * 0.97, dur: 0.2, peak: 0.1 * level, attack: 0.02, decay: 0.06 })
      tone(env, dry, t + 0.28, { freq: f * 0.8, to: f * 0.76, dur: 0.24, peak: 0.1 * level, attack: 0.02, decay: 0.07 })
    }
  }
  return {
    tick(from, until) {
      nextGust = Math.max(nextGust, from)
      nextBird = Math.max(nextBird, from + 0.5)
      while (nextGust < until) {
        const v = R(0.1, 0.34)
        windGain.gain.setTargetAtTime(v, nextGust, 1.1)
        leafGain.gain.setTargetAtTime(v * 0.07, nextGust, 0.8)
        nextGust += R(1.2, 2.5)
      }
      while (nextBird < until) {
        bird(nextBird)
        nextBird += R(1, 3.5)
      }
    },
    stop() {
      wind.stop()
      leaves.stop()
    },
  }
}

function crickets(env: Env): Voice {
  const { ctx } = env
  const air = loop(env, env.noise.brown)
  chain(air, filter(ctx, 'lowpass', 320), gainNode(ctx, 0.12), env.out)
  const bugs = Array.from({ length: 3 }, () => {
    const osc = ctx.createOscillator()
    osc.frequency.value = R(4300, 5200)
    const g = gainNode(ctx, 0)
    chain(osc, g, panner(ctx, R(-0.8, 0.8)), env.out)
    osc.start()
    return { osc, g, period: R(0.45, 0.8), pulses: 2 + Math.floor(R(0, 3)), level: R(0.35, 1), next: R(0, 0.8) }
  })
  return {
    tick(from, until) {
      for (const b of bugs) {
        b.next = Math.max(b.next, from)
        while (b.next < until) {
          for (let k = 0; k < b.pulses; k++) {
            const t = b.next + k * 0.032
            b.g.gain.setValueAtTime(0, t)
            b.g.gain.linearRampToValueAtTime(0.06 * b.level, t + 0.005)
            b.g.gain.linearRampToValueAtTime(0, t + 0.02)
          }
          // Now and then a cricket rests for a few seconds
          b.next += Math.random() < 0.04 ? R(2, 4) : b.period * R(0.96, 1.04)
        }
      }
    },
    stop() {
      air.stop()
      for (const b of bugs) b.osc.stop()
    },
  }
}

function cafe(env: Env): Voice {
  const { ctx } = env
  const room = loop(env, env.noise.brown)
  chain(room, filter(ctx, 'lowpass', 260), gainNode(ctx, 0.3), env.out)
  const babbleOut = filter(ctx, 'lowpass', 2400)
  babbleOut.connect(env.out)
  babbleOut.connect(gainNode(ctx, 0.3)).connect(env.reverb)
  // Distant voices: noise plus a low buzz, shaped by moving "vowel" filters, switched on and off in syllables
  const voices = Array.from({ length: 4 }, () => {
    const src = loop(env, env.noise.pink)
    const buzz = ctx.createOscillator()
    buzz.type = 'sawtooth'
    buzz.frequency.value = R(95, 220)
    buzz.start()
    const mix = gainNode(ctx, 1)
    src.connect(mix)
    buzz.connect(gainNode(ctx, 0.05)).connect(mix)
    const f1 = filter(ctx, 'bandpass', R(400, 800), 3)
    const f2 = filter(ctx, 'bandpass', R(1100, 1900), 4)
    const g = gainNode(ctx, 0)
    mix.connect(f1).connect(g)
    mix.connect(f2).connect(g)
    chain(g, panner(ctx, R(-0.7, 0.7)), babbleOut)
    return { src, buzz, f1, f2, g, next: R(0, 1), level: R(0.4, 1) }
  })
  let nextClink = 0
  return {
    tick(from, until) {
      for (const v of voices) {
        v.next = Math.max(v.next, from)
        while (v.next < until) {
          const t = v.next
          const on = Math.random() > 0.22
          v.g.gain.setTargetAtTime(on ? R(0.35, 1) * v.level * 0.55 : 0, t, 0.03)
          v.f1.frequency.setTargetAtTime(R(350, 850), t, 0.04)
          v.f2.frequency.setTargetAtTime(R(1000, 2100), t, 0.04)
          v.buzz.frequency.setTargetAtTime(v.buzz.frequency.value * R(0.9, 1.1), t, 0.08)
          // Pauses between sentences
          v.next += Math.random() < 0.05 ? R(0.6, 2) : R(0.08, 0.22)
          if (v.next - t > 0.5) v.g.gain.setTargetAtTime(0, t + 0.2, 0.05)
        }
      }
      nextClink = Math.max(nextClink, from + 1)
      while (nextClink < until) {
        const clink = (t: number) => {
          const p = panner(ctx, R(-0.7, 0.7))
          p.connect(env.out)
          p.connect(gainNode(ctx, 0.45)).connect(env.reverb)
          const f = R(2600, 4200)
          const peak = R(0.03, 0.08)
          tone(env, p, t, { freq: f, dur: 0.3, peak, attack: 0.002, decay: 0.12 })
          tone(env, p, t, { freq: f * 2.76, dur: 0.2, peak: peak * 0.5, attack: 0.002, decay: 0.05 })
          tone(env, p, t, { freq: f * 5.4, dur: 0.1, peak: peak * 0.25, attack: 0.002, decay: 0.025 })
        }
        clink(nextClink)
        if (Math.random() < 0.3) clink(nextClink + R(0.1, 0.22))
        nextClink += R(2, 7)
      }
    },
    stop() {
      room.stop()
      for (const v of voices) {
        v.src.stop()
        v.buzz.stop()
      }
    },
  }
}

function piano(env: Env): Voice {
  const { ctx } = env
  const soft = filter(ctx, 'lowpass', 2600)
  soft.connect(gainNode(ctx, 0.7)).connect(env.out)
  soft.connect(gainNode(ctx, 0.55)).connect(env.reverb)
  // A minor pentatonic, low to high
  const SCALE = [57, 60, 62, 64, 67, 69, 72, 74, 76, 79, 81]
  const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12)
  let last = 5
  const note = (t: number, midi: number, vel: number) => {
    const f = hz(midi)
    const amps = [1, 0.42, 0.22, 0.11, 0.05, 0.025]
    amps.forEach((a, i) => {
      const n = i + 1
      tone(env, soft, t, { freq: f * n * Math.sqrt(1 + 0.0004 * n * n), dur: 4, peak: a * vel, attack: 0.005, decay: 1.6 / Math.sqrt(n) })
    })
  }
  let next = 0
  return {
    tick(from, until) {
      next = Math.max(next, from + 0.3)
      while (next < until) {
        // A gentle walk through the scale, mostly by small steps
        last = Math.min(SCALE.length - 1, Math.max(0, last + Math.round(R(-2.4, 2.4))))
        const vel = R(0.05, 0.09)
        note(next, SCALE[last], vel)
        if (Math.random() < 0.3) note(next + R(0, 0.04), SCALE[Math.max(0, last - 2)] - 12, vel * 0.7)
        next += Math.random() < 0.25 ? R(2.8, 4.2) : R(0.9, 2)
      }
    },
    stop() {},
  }
}

export const SOUND_FACTORIES: Record<SoundId, (env: Env) => Voice> = {
  rain,
  fire,
  cafe,
  forest,
  ocean,
  crickets,
  piano,
}
