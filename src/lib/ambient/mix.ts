import type { SoundId } from './sounds'

export type { SoundId }

/** Which sounds are on and how loud: saved in the user's preferences (BR-4.21). */
export interface SoundMix {
  master: number
  sounds: Partial<Record<SoundId, { on: boolean; vol: number }>>
  /** The mood preset this mix came from, if it hasn't been changed since (Stage 5B) */
  preset: string | null
}

export const SOUNDS: { id: SoundId; label: string; hint: string }[] = [
  { id: 'rain', label: 'Rain', hint: 'Steady rain on the window' },
  { id: 'fire', label: 'Fireplace', hint: 'A crackling fire' },
  { id: 'cafe', label: 'Café', hint: 'Murmur and cups' },
  { id: 'forest', label: 'Forest', hint: 'Wind and birdsong' },
  { id: 'ocean', label: 'Ocean', hint: 'Slow waves' },
  { id: 'crickets', label: 'Night crickets', hint: 'A summer night' },
  { id: 'piano', label: 'Soft piano', hint: 'Gentle, slow notes' },
]

export const DEFAULT_VOL = 0.6

export const EMPTY_MIX: SoundMix = { master: 0.7, sounds: {}, preset: null }

export const anyOn = (m: SoundMix) => SOUNDS.some((s) => m.sounds[s.id]?.on)

/** Reads a saved mix safely, whatever shape it was stored in. */
export function readMix(raw: unknown): SoundMix {
  if (!raw || typeof raw !== 'object') return EMPTY_MIX
  const r = raw as Partial<SoundMix>
  const clamp = (v: unknown, d: number) => (typeof v === 'number' && v >= 0 && v <= 1 ? v : d)
  const sounds: SoundMix['sounds'] = {}
  for (const s of SOUNDS) {
    const v = r.sounds?.[s.id]
    if (v) sounds[s.id] = { on: !!v.on, vol: clamp(v.vol, DEFAULT_VOL) }
  }
  return { master: clamp(r.master, EMPTY_MIX.master), sounds, preset: typeof r.preset === 'string' ? r.preset : null }
}
