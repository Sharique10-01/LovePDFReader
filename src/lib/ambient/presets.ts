import type { SoundId, SoundMix } from './mix'

/** Mood presets: a sound mix and a lighting theme in one tap (BR-4.22). */
export interface MoodPreset {
  id: string
  name: string
  hint: string
  icon: 'flame' | 'cup' | 'tree' | 'wave'
  theme: string
  sounds: Partial<Record<SoundId, number>>
}

export const MOOD_PRESETS: MoodPreset[] = [
  { id: 'cozy', name: 'Novel – Cozy', hint: 'Fireplace and soft rain', icon: 'flame', theme: 'night', sounds: { fire: 0.65, rain: 0.35 } },
  { id: 'focus', name: 'Study – Focus', hint: 'Rain and café murmur', icon: 'cup', theme: 'study', sounds: { rain: 0.5, cafe: 0.45 } },
  { id: 'mystic', name: 'Fantasy – Mystic', hint: 'Forest, crickets, piano', icon: 'tree', theme: 'dusk', sounds: { forest: 0.5, crickets: 0.45, piano: 0.55 } },
  // Forest is the only sound with wind in it, so a quiet Forest is the sea breeze
  { id: 'seaside', name: 'Seaside', hint: 'Ocean and a little wind', icon: 'wave', theme: 'ocean', sounds: { ocean: 0.7, forest: 0.25 } },
]

export const presetName = (id: string | null) => MOOD_PRESETS.find((p) => p.id === id)?.name ?? null

/**
 * The mix a preset makes: its sounds on at its levels, every other sound off.
 * Sounds that were on before keep their volume, so turning them back on later sounds the same.
 */
export function presetMix(p: MoodPreset, from: SoundMix): SoundMix {
  const sounds: SoundMix['sounds'] = {}
  for (const [k, v] of Object.entries(from.sounds)) sounds[k as SoundId] = { ...v!, on: false }
  for (const [k, vol] of Object.entries(p.sounds)) sounds[k as SoundId] = { on: true, vol: vol! }
  return { master: from.master, sounds, preset: p.id }
}
