import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'

interface Active {
  id: string | null
  startedAt: number
  startPage: number
}

/**
 * Tracks reading sessions (BR-4.8, BR-4.9). A session starts when reading starts and ends on
 * Pause, when the tab is hidden, or when the reader is closed.
 */
export function useReadingSession(documentId: string | undefined, ready: boolean, currentPage: number) {
  const active = useRef<Active | null>(null)
  const pageRef = useRef(currentPage)
  pageRef.current = currentPage
  const [paused, setPaused] = useState(false)
  const pausedRef = useRef(false)
  const [lastSessionSeconds, setLastSessionSeconds] = useState(0)

  const start = useCallback(async () => {
    if (!documentId || active.current) return
    const session: Active = { id: null, startedAt: Date.now(), startPage: pageRef.current }
    active.current = session
    const { data } = await supabase
      .from('reading_sessions')
      .insert({ document_id: documentId, start_page: session.startPage })
      .select('id')
      .single()
    session.id = data?.id ?? null
  }, [documentId])

  const end = useCallback(async () => {
    const session = active.current
    if (!session) return 0
    active.current = null
    const seconds = Math.round((Date.now() - session.startedAt) / 1000)
    if (session.id) {
      await supabase
        .from('reading_sessions')
        .update({ ended_at: new Date().toISOString(), duration_seconds: seconds, end_page: pageRef.current })
        .eq('id', session.id)
    }
    return seconds
  }, [])

  // Start when the document is ready; end when leaving
  useEffect(() => {
    if (!ready) return
    start()
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') end()
      else if (!pausedRef.current) start()
    }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', end)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', end)
      end()
    }
  }, [ready, start, end])

  const pause = useCallback(async () => {
    pausedRef.current = true
    setPaused(true)
    setLastSessionSeconds(await end())
  }, [end])

  const resume = useCallback(() => {
    pausedRef.current = false
    setPaused(false)
    start()
  }, [start])

  return { paused, pause, resume, lastSessionSeconds }
}
