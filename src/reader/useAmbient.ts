import { useEffect, useRef, useState } from 'react'
import { AmbientEngine } from '../lib/ambient/engine'
import { DEFAULT_VOL, EMPTY_MIX, SOUNDS, anyOn, readMix, type SoundId, type SoundMix } from '../lib/ambient/mix'
import { presetMix, type MoodPreset } from '../lib/ambient/presets'

/**
 * Ambient sounds in the reader (BR-4.20, BR-4.21). Nothing plays until the user taps;
 * a mix restored from last time waits for a "Resume sounds" tap.
 */
export function useAmbient(saved: unknown, loaded: boolean, save: (m: SoundMix) => void, paused: boolean) {
  const engine = useRef<AmbientEngine | null>(null)
  const [mix, setMix] = useState<SoundMix>(EMPTY_MIX)
  const [started, setStarted] = useState(false)
  const restored = useRef(false)
  // The latest mix, so quick taps in a row build on each other
  const latest = useRef(mix)
  const startedNow = useRef(false)

  useEffect(() => {
    if (!loaded || restored.current) return
    restored.current = true
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (saved) {
      latest.current = readMix(saved)
      setMix(latest.current)
    }
  }, [loaded, saved])

  // Send the mix to the engine
  useEffect(() => {
    const e = engine.current
    if (!started || !e) return
    e.setMaster(mix.master)
    for (const s of SOUNDS) {
      const v = mix.sounds[s.id]
      e.set(s.id, v?.on ? v.vol : 0)
    }
  }, [mix, started])

  // Fade out on Pause and while the tab is hidden; back in afterwards
  useEffect(() => {
    const apply = () => engine.current?.setDucked(paused || document.hidden)
    apply()
    document.addEventListener('visibilitychange', apply)
    return () => document.removeEventListener('visibilitychange', apply)
  }, [paused, started])

  // Leaving the reader stops everything
  useEffect(() => () => engine.current?.dispose(), [])

  /** Every change comes from a tap, which is also what lets the browser play sound */
  const change = (next: SoundMix, persist = true) => {
    if (!engine.current) engine.current = new AmbientEngine()
    engine.current.start()
    startedNow.current = true
    setStarted(true)
    latest.current = next
    setMix(next)
    if (persist) save(next)
  }

  const setSound = (id: SoundId, patch: (cur: { on: boolean; vol: number }) => Partial<{ on: boolean; vol: number }>) => {
    const m = latest.current
    const cur = m.sounds[id] ?? { on: false, vol: DEFAULT_VOL }
    change({ ...m, preset: null, sounds: { ...m.sounds, [id]: { ...cur, ...patch(cur) } } })
  }

  const stopAll = () => {
    const sounds: SoundMix['sounds'] = {}
    const m = latest.current
    for (const [k, v] of Object.entries(m.sounds)) sounds[k as SoundId] = { ...v!, on: false }
    change({ ...m, preset: null, sounds })
  }

  return {
    mix,
    playing: started && anyOn(mix) && !paused,
    /** A mix from last time is ready but waits for a tap */
    waiting: !started && anyOn(mix),
    resume: () => change(latest.current, false),
    toggle: (id: SoundId) => setSound(id, (cur) => ({ on: !cur.on })),
    // Moving the slider of a sound that is off turns it on
    setVol: (id: SoundId, vol: number) => setSound(id, () => ({ vol, on: true })),
    setMaster: (master: number) => change({ ...latest.current, master }),
    stopAll,
    /**
     * A mood preset (BR-4.22). Tapping the active one again turns its sounds off,
     * unless it is a remembered preset still waiting for Play, which it then plays.
     * Returns 'on' when the preset's sounds (and so its theme) should be applied.
     */
    applyPreset: (p: MoodPreset): 'on' | 'off' | 'resumed' => {
      const m = latest.current
      if (m.preset === p.id && anyOn(m)) {
        if (!startedNow.current) {
          change(m, false)
          return 'resumed'
        }
        stopAll()
        return 'off'
      }
      change(presetMix(p, m))
      return 'on'
    },
  }
}
