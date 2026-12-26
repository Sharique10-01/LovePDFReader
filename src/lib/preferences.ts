import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from './supabase'
import type { CustomTheme } from './themes'
import type { SoundMix } from './ambient/mix'

export type PageMode = 'single' | 'double'

export interface Preferences {
  theme: string
  custom_theme: CustomTheme | null
  page_mode: PageMode
  /** Ambient sound mix (BR-4.21); the column already exists in user_preferences */
  sounds: SoundMix | null
}

const DEFAULTS: Preferences = { theme: 'paper', custom_theme: null, page_mode: 'single', sounds: null }

/** Loads and saves the user's reading preferences (theme, page mode, sounds), synced across devices (BR-4.13). */
export function usePreferences(userId: string | undefined) {
  const [prefs, setPrefs] = useState<Preferences>(DEFAULTS)
  const [loaded, setLoaded] = useState(false)
  const [hasSaved, setHasSaved] = useState(false) // false = user never chose; use device-based defaults
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => {
    if (!userId) return
    supabase
      .from('user_preferences')
      .select('theme, custom_theme, page_mode, sounds')
      .eq('user_id', userId)
      .maybeSingle()
      .then(({ data }) => {
        if (data) {
          setPrefs({ ...DEFAULTS, ...(data as Preferences) })
          setHasSaved(true)
        }
        setLoaded(true)
      })
  }, [userId])

  const latest = useRef(prefs)
  latest.current = prefs

  const update = useCallback(
    (patch: Partial<Preferences>) => {
      const next = { ...latest.current, ...patch }
      latest.current = next
      setPrefs(next)
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => {
        if (!userId) return
        supabase
          .from('user_preferences')
          .upsert({ user_id: userId, ...latest.current, updated_at: new Date().toISOString() })
          .then(() => setHasSaved(true))
      }, 600)
    },
    [userId],
  )

  return { prefs, update, loaded, hasSaved }
}
