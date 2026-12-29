import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import Icon from '../components/Icon'
import { useAuth } from '../auth/AuthProvider'
import { downloadPdf, getDocument, getProgress, markOpened, saveProgress, type DocumentRow } from '../lib/documents'
import { closePdf, getToc, loadPdf, type PDFDocumentProxy, type TocItem } from '../lib/pdf'
import { usePreferences, type PageMode } from '../lib/preferences'
import { resolveTheme } from '../lib/themes'
import { createHighlights, deleteHighlight, listHighlights, updateHighlight } from '../lib/highlights'
import type { Highlight, HighlightColor } from '../lib/highlightColors'
import { createNote, deleteNote, listNotes, updateNote, type NotePatch } from '../lib/notes'
import { cardWidth, type NoteColor, type StickyNote } from '../lib/noteColors'
import StickyNotes, { type NoteFields, type NoteHandlers } from './StickyNotes'
import HighlightBar from './HighlightBar'
import NotebookPanel from './NotebookPanel'
import { highlightBox, hitHighlight, readSelection, type SelInfo } from './selection'
import PdfPage from './PdfPage'
import SoundsPanel from './SoundsPanel'
import { useAmbient } from './useAmbient'
import TocPanel from './TocPanel'
import SummariesPanel from './SummariesPanel'
import ThemePanel from './ThemePanel'
import { useReadingSession } from './useReadingSession'
import './reader.css'

type Fit = 'page' | 'width' | 'custom'
const GAP = 4 // px between pages in a spread (the "book spine")
const PHONE_MAX = 700 // below this width: phone layout (DS-8)
const MODE_CHOSEN_KEY = 'lpr.pageModeChosen'
const SWIPE_HINT_KEY = 'lpr.swipeHintShown'

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
const isDraft = (n: StickyNote) => n.id.startsWith('draft-')

interface Toast {
  text: string
  action?: { label: string; run: () => void }
}

/** Pages shown together. Double mode is laid out like a printed book: cover alone, then 2-3, 4-5... (BR-4.2) */
function spreadOf(page: number, mode: PageMode, numPages: number): number[] {
  if (mode === 'single' || page === 1) return [page]
  const first = page % 2 === 0 ? page : page - 1
  return first + 1 <= numPages ? [first, first + 1] : [first]
}

/** Flatten the table of contents into [{title, page}] sorted by page, for "which chapter am I in". */
function flattenToc(items: TocItem[], out: { title: string; page: number }[] = []) {
  for (const it of items) {
    if (it.page) out.push({ title: it.title, page: it.page })
    flattenToc(it.items, out)
  }
  return out
}

function formatDuration(seconds: number) {
  if (seconds < 60) return `${seconds} sec`
  const m = Math.round(seconds / 60)
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`
}

export default function ReaderPage() {
  const { id } = useParams<{ id: string }>()
  const { profile } = useAuth()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const openedFromNotebook = useRef(searchParams.has('hl') || searchParams.has('note') || searchParams.has('summary'))
  // Opened from the Notebook page on a summary (?summary=<id>): show it in the Summaries panel (BR-7.10)
  const [summaryLink] = useState(() => searchParams.get('summary'))
  const { prefs, update, loaded: prefsLoaded } = usePreferences(profile?.id)
  // BR-4.3: the device's default page mode holds until Single or Double is tapped on this device.
  // Saving any other preference also saves page_mode, so a saved row alone doesn't mean the user chose it.
  const [modeChosen, setModeChosen] = useState(() => localStorage.getItem(MODE_CHOSEN_KEY) === '1')
  const choosePageMode = (m: PageMode) => {
    localStorage.setItem(MODE_CHOSEN_KEY, '1')
    setModeChosen(true)
    update({ page_mode: m })
  }

  const [doc, setDoc] = useState<DocumentRow | null>(null)
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loadingMsg, setLoadingMsg] = useState('Opening…')
  const [page, setPage] = useState(1)
  const [pageInput, setPageInput] = useState('1')
  const [toc, setToc] = useState<TocItem[] | null>(null)
  const [panel, setPanel] = useState<'toc' | 'notebook' | 'summaries' | 'settings' | 'sounds' | null>(() => (searchParams.has('summary') ? 'summaries' : null))
  // Phones open fit-to-width so text is as large as possible (DS-8)
  const [fit, setFit] = useState<Fit>(() => (window.innerWidth < PHONE_MAX ? 'width' : 'page'))
  const [customScale, setCustomScale] = useState(1)
  const [sizes, setSizes] = useState<{ w: number; h: number }[] | null>(null)
  const [viewer, setViewer] = useState({ w: 0, h: 0 })
  const [winW, setWinW] = useState(window.innerWidth)
  const [toast, setToast] = useState<Toast | null>(null)
  // Full window: only the book shows (BR-4.18)
  const [full, setFull] = useState(false)
  const [exitShown, setExitShown] = useState(false)

  const viewerRef = useRef<HTMLDivElement>(null)
  const restorePos = useRef<number | null>(null)
  const pageRef = useRef(page)
  pageRef.current = page

  const ready = !!pdf
  const numPages = pdf?.numPages ?? 0
  const session = useReadingSession(id, ready, page)
  // Ambient sounds (BR-4.20, BR-4.21)
  const ambient = useAmbient(prefs.sounds, prefsLoaded, (m) => update({ sounds: m }), session.paused)

  // ---------- Load document + resume position (BR-4.7) ----------
  useEffect(() => {
    if (!id) return
    let cancelled = false
    let loaded: PDFDocumentProxy | null = null
    ;(async () => {
      try {
        const d = await getDocument(id)
        if (cancelled) return
        setDoc(d)
        setLoadingMsg('Downloading…')
        const [buf, progress] = await Promise.all([downloadPdf(d), getProgress(id)])
        if (cancelled) return
        setLoadingMsg('Preparing pages…')
        loaded = await loadPdf(buf)
        if (cancelled) {
          closePdf(loaded)
          return
        }
        const start = progress ? clamp(progress.page, 1, loaded.numPages) : 1
        setPage(start)
        if (progress && (progress.page > 1 || progress.position > 0)) {
          restorePos.current = progress.position
          if (!openedFromNotebook.current) setToast({ text: `Welcome back! Resumed at page ${start}.` })
        }
        setPdf(loaded)
        markOpened(id)
        getToc(loaded)
          .then((t) => !cancelled && setToc(t))
          .catch(() => !cancelled && setToc([]))
      } catch (e) {
        if (!cancelled) setError((e as Error).message || 'Could not open this PDF.')
      }
    })()
    return () => {
      cancelled = true
      if (loaded) closePdf(loaded)
    }
  }, [id])

  // ---------- Sizes ----------
  const [coarsePointer, setCoarsePointer] = useState(() => window.matchMedia('(pointer: coarse)').matches)
  useEffect(() => {
    const mq = window.matchMedia('(pointer: coarse)')
    const onChange = () => setCoarsePointer(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  useEffect(() => {
    const onResize = () => setWinW(window.innerWidth)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  useLayoutEffect(() => {
    const el = viewerRef.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => setViewer({ w: entry.contentRect.width, h: entry.contentRect.height }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // ---------- Page mode (BR-4.1–4.3) ----------
  const isPhone = winW < PHONE_MAX
  // Upright tablets: Full window moves into the Lighting panel, as on phones, so the toolbar fits (BR-2.4)
  const fullInPanel = winW < 900
  const compactBar = winW < 1360 // tablets and small laptops: zoom moves from the toolbar into the Lighting panel
  const canDouble = !isPhone
  // BR-4.5b: phones and touch-screen tablets turn pages by swiping, so they have no Prev/Next buttons
  // and no room kept under the page for them; the page fills the reading area, centred
  const swipeOnly = isPhone || coarsePointer
  const pad = isPhone ? 8 : 24
  const padBottom = swipeOnly ? pad : 80 // room under the pages for the floating Prev/Next buttons
  const preferredMode: PageMode = modeChosen
    ? prefs.page_mode
    : winW >= 1000 && window.innerWidth > window.innerHeight
      ? 'double'
      : 'single'
  const mode: PageMode = canDouble ? preferredMode : 'single'

  const spread = useMemo(
    () => (pdf ? spreadOf(clamp(page, 1, numPages), mode, numPages) : []),
    [pdf, page, mode, numPages],
  )
  const spreadKey = spread.join('-')

  useEffect(() => {
    if (!pdf || !spread.length) return
    let cancelled = false
    Promise.all(spread.map((n) => pdf.getPage(n))).then((pages) => {
      if (cancelled) return
      setSizes(
        pages.map((p) => {
          const v = p.getViewport({ scale: 1 })
          return { w: v.width, h: v.height }
        }),
      )
    })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pdf, spreadKey])

  const scale = useMemo(() => {
    if (!sizes || sizes.length !== spread.length || !viewer.w) return 1
    const totalW = sizes.reduce((s, x) => s + x.w, 0) + GAP * (sizes.length - 1)
    const maxH = Math.max(...sizes.map((x) => x.h))
    const availW = Math.max(100, viewer.w - pad * 2)
    const availH = Math.max(100, viewer.h - pad - padBottom)
    if (fit === 'width') return availW / totalW
    if (fit === 'page') return Math.min(availW / totalW, availH / maxH)
    return customScale
  }, [sizes, spread.length, viewer, fit, customScale, pad, padBottom])

  const zoom = (factor: number) => {
    setCustomScale(clamp(scale * factor, 0.3, 5))
    setFit('custom')
  }

  // ---------- Navigation (BR-4.5) ----------
  const goTo = useCallback((p: number) => setPage(clamp(Math.round(p), 1, numPages || 1)), [numPages])

  const next = useCallback(() => {
    const last = spread[spread.length - 1]
    if (last < numPages) setPage(last + 1)
  }, [spread, numPages])

  const prev = useCallback(() => {
    const first = spread[0]
    if (first > 1) setPage(spreadOf(first - 1, mode, numPages)[0])
  }, [spread, mode, numPages])

  useEffect(() => setPageInput(String(spread[0] ?? 1)), [spread])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || session.paused) return
      if (e.key === 'ArrowRight' || e.key === 'PageDown') next()
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') prev()
      else if (e.key === 'f' || e.key === 'F') {
        if (!e.ctrlKey && !e.metaKey && !e.altKey) toggleFull()
      } else if (e.key === 'Escape' && full && !document.fullscreenElement) setFull(false)
      else if (e.key === 'Home') goTo(1)
      else if (e.key === 'End') goTo(numPages)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [next, prev, goTo, numPages, session.paused, full])

  // Swipe on touch screens. When the page is zoomed wider than the screen, a swipe first scrolls it;
  // once at its left or right edge, a further swipe that way turns the page (BR-4.5b)
  // scrollLeft at the start: a swipe that only scrolled to the edge doesn't also turn the page
  const touch = useRef<{ x: number; y: number; scrollLeft: number } | null>(null)
  const onTouchStart = (e: React.TouchEvent) => {
    const onNote = (e.target as Element).closest?.('.note-layer button, .note-card')
    touch.current =
      e.touches.length === 1 && !onNote
        ? { x: e.touches[0].clientX, y: e.touches[0].clientY, scrollLeft: viewerRef.current?.scrollLeft ?? 0 }
        : null
  }
  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touch.current
    touch.current = null
    const el = viewerRef.current
    if (!start || !el) return
    if (window.getSelection()?.toString()) return // selecting text, not swiping
    const dx = e.changedTouches[0].clientX - start.x
    const dy = e.changedTouches[0].clientY - start.y
    if (Math.abs(dx) <= 60 || Math.abs(dx) <= Math.abs(dy) * 1.5) return
    const atLeft = el.scrollLeft <= 2 && start.scrollLeft <= 2
    const atRight = el.scrollLeft >= el.scrollWidth - el.clientWidth - 2 && start.scrollLeft >= el.scrollWidth - el.clientWidth - 2
    if (dx < 0 && atRight) next()
    else if (dx > 0 && atLeft) prev()
  }

  // ---------- Progress saving (BR-4.6) ----------
  const saveTimer = useRef<number | undefined>(undefined)
  const saveNow = useCallback(() => {
    window.clearTimeout(saveTimer.current)
    if (!profile || !id || !pdf) return
    const el = viewerRef.current
    const range = el ? el.scrollHeight - el.clientHeight : 0
    const position = el && range > 0 ? clamp(el.scrollTop / range, 0, 1) : 0
    saveProgress(profile.id, id, pageRef.current, position)
  }, [profile, id, pdf])

  const scheduleSave = useCallback(() => {
    window.clearTimeout(saveTimer.current)
    saveTimer.current = window.setTimeout(saveNow, 1200)
  }, [saveNow])

  // New page: start at its top-left (unless resuming), then save
  useEffect(() => {
    if (!pdf) return
    if (restorePos.current == null && viewerRef.current) {
      viewerRef.current.scrollTop = 0
      viewerRef.current.scrollLeft = 0 // a zoomed page starts at the beginning of the line (BR-4.5b)
    }
    scheduleSave()
  }, [page, pdf, scheduleSave])

  // Restore the saved scroll position once the pages have their real size
  useEffect(() => {
    if (restorePos.current == null || !sizes || !viewer.w) return
    const pos = restorePos.current
    requestAnimationFrame(() => {
      const el = viewerRef.current
      if (el) el.scrollTop = pos * (el.scrollHeight - el.clientHeight)
      restorePos.current = null
    })
  }, [sizes, viewer.w, scale])

  useEffect(() => {
    const flush = () => saveNow()
    window.addEventListener('pagehide', flush)
    const onVis = () => document.visibilityState === 'hidden' && flush()
    document.addEventListener('visibilitychange', onVis)
    return () => {
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', onVis)
      flush()
    }
  }, [saveNow])

  useEffect(() => {
    if (!toast) return
    const t = window.setTimeout(() => setToast(null), 4000)
    return () => window.clearTimeout(t)
  }, [toast])

  // First book opened on a touch screen: say how to turn the page, after any other message (BR-4.5b)
  const toastRef = useRef(toast)
  useEffect(() => {
    toastRef.current = toast
  }, [toast])
  useEffect(() => {
    if (!pdf || !swipeOnly) return
    try {
      if (localStorage.getItem(SWIPE_HINT_KEY)) return
    } catch {
      return
    }
    let t: number
    const show = () => {
      if (toastRef.current) {
        t = window.setTimeout(show, 4200)
        return
      }
      setToast({ text: 'Swipe left or right to turn the page' })
      try {
        localStorage.setItem(SWIPE_HINT_KEY, '1')
      } catch {
        // private mode: the hint may show again next time
      }
    }
    t = window.setTimeout(show, 1200)
    return () => window.clearTimeout(t)
  }, [pdf, swipeOnly])

  // ---------- Full window (BR-4.18) ----------
  function toggleFull() {
    setFull((on) => {
      if (on) {
        if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {})
        return false
      }
      setPanel(null)
      // The browser's own full screen where it can (not on iPhone); the layout hides the bars either way
      document.documentElement.requestFullscreen?.().catch(() => {})
      return true
    })
  }
  // Leaving the browser's full screen (Esc, swipe) also leaves full window
  useEffect(() => {
    const onChange = () => !document.fullscreenElement && setFull(false)
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])
  // Show "Exit full window" briefly when the mouse moves or the top of the screen is tapped
  const exitTimer = useRef<number | undefined>(undefined)
  const revealExit = () => {
    setExitShown(true)
    window.clearTimeout(exitTimer.current)
    exitTimer.current = window.setTimeout(() => setExitShown(false), 2500)
  }
  useEffect(() => {
    if (!full) return
    const onMove = (e: MouseEvent) => e.movementX || e.movementY ? revealExit() : undefined
    const onTouch = (e: TouchEvent) => e.touches[0] && e.touches[0].clientY < 90 && revealExit()
    window.addEventListener('mousemove', onMove)
    window.addEventListener('touchstart', onTouch)
    revealExit()
    return () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('touchstart', onTouch)
      window.clearTimeout(exitTimer.current)
    }
  }, [full])

  // ---------- Pause (BR-4.8) ----------
  const onPause = async () => {
    saveNow()
    setPanel(null)
    await session.pause()
  }

  // ---------- Render ----------
  const theme = resolveTheme(prefs.theme, prefs.custom_theme)

  const flatToc = useMemo(() => (toc ? flattenToc(toc).sort((a, b) => a.page - b.page) : []), [toc])
  const first = spread[0] ?? 1
  const last = spread[spread.length - 1] ?? 1
  const chapter = useMemo(() => {
    let current: string | null = null
    for (const c of flatToc) {
      if (c.page <= first) current = c.title
      else break
    }
    return current
  }, [flatToc, first])

  const chapterFor = (p: number) => {
    let c: string | null = null
    for (const x of flatToc) {
      if (x.page <= p) c = x.title
      else break
    }
    return c
  }

  // ---------- Highlights (BR-5) ----------
  const [highlights, setHighlights] = useState<Highlight[]>([])
  const [sel, setSel] = useState<SelInfo | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const editingHl = highlights.find((h) => h.id === editingId) ?? null

  useEffect(() => {
    if (!id) return
    let cancelled = false
    listHighlights(id)
      .then((list) => {
        if (cancelled) return
        highlightsLoaded.current = true
        setHighlights(list)
      })
      .catch(() => !cancelled && setToast({ text: "Couldn't load your highlights. Reload to try again." }))
    return () => {
      cancelled = true
    }
  }, [id])

  // Show the colour bar once a selection settles: when the mouse is released, or on touch once the handles stop moving.
  useEffect(() => {
    const coarse = window.matchMedia('(pointer: coarse)').matches
    let timer: number | undefined
    let mouseDown = false
    const check = () => {
      const root = viewerRef.current
      const info = root ? readSelection(root) : null
      setSel(info)
      if (info) setEditingId(null)
    }
    const onChange = () => {
      window.clearTimeout(timer)
      if (!mouseDown) timer = window.setTimeout(check, coarse ? 450 : 120)
    }
    const onDown = (e: MouseEvent) => {
      if (e.button === 0 && !(e.target as Element).closest?.('.hl-bar, .note-layer')) mouseDown = true
    }
    const onUp = () => {
      if (!mouseDown) return
      mouseDown = false
      window.clearTimeout(timer)
      timer = window.setTimeout(check, 10)
    }
    document.addEventListener('selectionchange', onChange)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('mouseup', onUp)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('selectionchange', onChange)
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('mouseup', onUp)
    }
  }, [])

  // A new page closes the bar
  useEffect(() => {
    setSel(null)
    setEditingId(null)
    setEditingNoteId(null)
    setNotes((list) => (list.some(isDraft) ? list.filter((n) => !isDraft(n)) : list))
  }, [spreadKey])

  const clearSelection = () => {
    window.getSelection()?.removeAllRanges()
    setSel(null)
  }

  const toRow = (h: Highlight) => ({
    document_id: h.document_id,
    color: h.color,
    text: h.text,
    page: h.page,
    rects: h.rects,
    chapter: h.chapter,
    comment: h.comment,
  })

  // Saved straight away, shown before the server answers; removed again if saving fails (BR-5.8)
  const addHighlight = async (color: HighlightColor) => {
    if (!sel || !id) return
    const now = new Date().toISOString()
    const temp: Highlight[] = sel.parts.map((p, i) => ({
      id: `tmp-${Date.now()}-${i}`,
      document_id: id,
      color,
      text: p.text,
      page: p.page,
      rects: p.rects,
      chapter: chapterFor(p.page),
      comment: null,
      created_at: now,
      updated_at: now,
    }))
    const tempIds = new Set(temp.map((t) => t.id))
    clearSelection()
    setHighlights((list) => [...list, ...temp])
    try {
      const saved = await createHighlights(temp.map(toRow))
      setHighlights((list) => [...list.filter((h) => !tempIds.has(h.id)), ...saved])
    } catch {
      setHighlights((list) => list.filter((h) => !tempIds.has(h.id)))
      setToast({ text: "Couldn't save that highlight. Check your connection and try again." })
    }
  }

  const changeHighlight = async (h: Highlight, patch: Partial<Pick<Highlight, 'color' | 'comment'>>) => {
    setHighlights((list) => list.map((x) => (x.id === h.id ? { ...x, ...patch } : x)))
    try {
      await updateHighlight(h.id, patch)
    } catch {
      setHighlights((list) => list.map((x) => (x.id === h.id ? h : x)))
      setToast({ text: "Couldn't save that change. Try again." })
    }
  }

  const restoreHighlight = async (h: Highlight) => {
    try {
      const saved = await createHighlights([toRow(h)])
      setHighlights((list) => [...list, ...saved])
      setToast(null)
    } catch {
      setToast({ text: "Couldn't bring it back. Try again." })
    }
  }

  const removeHighlight = async (h: Highlight) => {
    setEditingId(null)
    setHighlights((list) => list.filter((x) => x.id !== h.id))
    try {
      await deleteHighlight(h.id)
      setToast({ text: 'Highlight deleted', action: { label: 'Undo', run: () => restoreHighlight(h) } })
    } catch {
      setHighlights((list) => [...list, h])
      setToast({ text: "Couldn't delete that highlight. Try again." })
    }
  }

  const copyText = (text: string) => {
    navigator.clipboard?.writeText(text).then(
      () => setToast({ text: 'Copied' }),
      () => setToast({ text: "Couldn't copy" }),
    )
    clearSelection()
  }

  // Tap or click a highlight to edit it (BR-5.7)
  const onViewerClick = (e: React.MouseEvent) => {
    const pageEl = (e.target as HTMLElement).closest<HTMLElement>('.pdf-page')
    if (noteMode) {
      if (pageEl) placeNote(pageEl, e.clientX, e.clientY)
      return
    }
    if (window.getSelection()?.toString()) return
    if (editingNoteId) return // finish the open note first
    const hit = pageEl ? hitHighlight(pageEl, e.clientX, e.clientY, highlights) : null
    setEditingId(hit && !hit.id.startsWith('tmp-') ? hit.id : null)
  }

  // Notebook: jump to a highlight, scroll it into view and flash it (BR-7.3)
  const [flashId, setFlashId] = useState<string | null>(null)
  const goToHighlight = (h: Highlight) => {
    goTo(h.page)
    setEditingId(null)
    if (flashId === h.id) {
      // Same one again: restart the flash
      setFlashId(null)
      window.setTimeout(() => setFlashId(h.id), 30)
    } else setFlashId(h.id)
    if (winW < 900) setPanel(null)
  }
  useEffect(() => {
    if (!flashId) return
    let tries = 0
    let clearTimer: number | undefined
    // The page may still be loading: wait for the highlight to appear, then centre it
    const poll = window.setInterval(() => {
      const el = viewerRef.current?.querySelector('.hl.flash, .note-wrap.flash .note-card')
      if (el || ++tries > 40) {
        window.clearInterval(poll)
        el?.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' })
        clearTimer = window.setTimeout(() => setFlashId(null), 2600)
      }
    }, 100)
    return () => {
      window.clearInterval(poll)
      window.clearTimeout(clearTimer)
    }
  }, [flashId])

  // Opened from the Notebook page (?hl=<id>): go straight to that highlight instead of the saved place
  const deepLinkId = searchParams.get('hl')
  const highlightsLoaded = useRef(false)
  useEffect(() => {
    if (!deepLinkId || !pdf || !highlightsLoaded.current) return
    const h = highlights.find((x) => x.id === deepLinkId)
    setSearchParams({}, { replace: true })
    if (!h) return
    restorePos.current = null
    setToast(null)
    goToHighlight(h)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deepLinkId, pdf, highlights])

  // ---------- Sticky notes (BRD 7) ----------
  const [notes, setNotes] = useState<StickyNote[]>([])
  const [noteMode, setNoteMode] = useState(false)
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null)
  const lastNoteColor = useRef<NoteColor>('orange')
  const notesLoaded = useRef(false)

  useEffect(() => {
    if (!id) return
    let cancelled = false
    listNotes(id)
      .then((list) => {
        if (cancelled) return
        notesLoaded.current = true
        setNotes(list)
      })
      .catch(() => !cancelled && setToast({ text: "Couldn't load your notes. Reload to try again." }))
    return () => {
      cancelled = true
    }
  }, [id])

  const startNoteMode = () => {
    if (noteMode) return setNoteMode(false)
    clearSelection()
    setEditingId(null)
    setPanel((p) => (isPhone ? null : p))
    setNoteMode(true)
  }

  // Esc leaves note mode
  useEffect(() => {
    if (!noteMode) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setNoteMode(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [noteMode])

  // A tap in note mode puts the pin there and opens an empty note beside it (BR-6.7)
  const placeNote = (pageEl: HTMLElement, x: number, y: number) => {
    if (!id) return
    const r = pageEl.getBoundingClientRect()
    const page = Number(pageEl.dataset.page)
    const ax = clamp((x - r.left) / r.width, 0, 1)
    const ay = clamp((y - r.top) / r.height, 0, 1)
    const w = cardWidth(r.width) / r.width
    const h = Math.min(250 / r.height, 0.9)
    const gap = 44 / r.width
    const gapY = 40 / r.height
    // Beside the pin, on whichever side has room; on narrow pages, below it (or above near the bottom)
    let nx: number
    let ny: number
    if (ax + gap + w <= 1 || ax - gap - w >= 0) {
      nx = ax + gap + w <= 1 ? ax + gap : ax - gap - w
      ny = clamp(ay - gapY, 0, 1 - h)
    } else {
      nx = clamp(ax - w / 2, 0, 1 - w)
      ny = ay + gapY + h <= 1 ? ay + gapY : Math.max(0, ay - gapY - h)
    }
    const now = new Date().toISOString()
    const draft: StickyNote = {
      id: `draft-${Date.now()}`,
      document_id: id,
      color: lastNoteColor.current,
      header: '',
      body: '',
      page,
      chapter: chapterFor(page),
      anchor: { x: ax, y: ay },
      note_pos: { x: nx, y: ny },
      folded: false,
      created_at: now,
      updated_at: now,
    }
    setNoteMode(false)
    setNotes((list) => [...list.filter((n) => !isDraft(n)), draft])
    setEditingNoteId(draft.id)
  }

  const patchLocal = (noteId: string, patch: Partial<StickyNote>) =>
    setNotes((list) => list.map((n) => (n.id === noteId ? { ...n, ...patch } : n)))

  // Optimistic change, undone if saving fails (BR-6.12)
  const changeNote = async (n: StickyNote, patch: NotePatch) => {
    patchLocal(n.id, patch)
    try {
      await updateNote(n.id, patch)
    } catch {
      setNotes((list) => list.map((x) => (x.id === n.id ? n : x)))
      setToast({ text: "Couldn't save that change to the note. Try again." })
    }
  }

  const toNoteRow = (n: StickyNote) => ({
    document_id: n.document_id,
    color: n.color,
    header: n.header,
    body: n.body,
    page: n.page,
    chapter: n.chapter ?? null,
    anchor: n.anchor,
    note_pos: n.note_pos,
    folded: n.folded,
  })

  const restoreNote = async (n: StickyNote) => {
    try {
      const saved = await createNote(toNoteRow(n))
      setNotes((list) => [...list, saved])
      setToast(null)
    } catch {
      setToast({ text: "Couldn't bring it back. Try again." })
    }
  }

  const noteHandlers: NoteHandlers = {
    onOpen: (n) => {
      setEditingId(null)
      changeNote(n, { folded: false })
    },
    onFold: (n) => changeNote(n, { folded: true }),
    onEdit: (n) => setEditingNoteId(n.id),
    onColor: (n, color) => {
      lastNoteColor.current = color
      changeNote(n, { color })
    },
    onMove: (n, pos) => (isDraft(n) ? patchLocal(n.id, { note_pos: pos }) : changeNote(n, { note_pos: pos })),
    onMovePin: (n, anchor) => (isDraft(n) ? patchLocal(n.id, { anchor }) : changeNote(n, { anchor })),
    onCancel: (n) => {
      setEditingNoteId(null)
      if (isDraft(n)) setNotes((list) => list.filter((x) => x.id !== n.id))
    },
    onSave: async (n: StickyNote, f: NoteFields) => {
      lastNoteColor.current = f.color
      setEditingNoteId(null)
      // Saving folds the note into its tab (BR-6.4)
      if (!isDraft(n)) return changeNote(n, { ...f, folded: true })
      const tmpId = `tmp-${Date.now()}`
      const pending = { ...n, ...f, id: tmpId, folded: true }
      setNotes((list) => list.map((x) => (x.id === n.id ? pending : x)))
      try {
        const saved = await createNote(toNoteRow(pending))
        setNotes((list) => list.map((x) => (x.id === tmpId ? saved : x)))
      } catch {
        // Keep what was typed: reopen it so Save can be tried again
        setNotes((list) => list.map((x) => (x.id === tmpId ? { ...pending, id: n.id, folded: false } : x)))
        setEditingNoteId(n.id)
        setToast({ text: "Couldn't save the note. Check your connection and press Save again." })
      }
    },
    onDelete: async (n) => {
      setEditingNoteId(null)
      setNotes((list) => list.filter((x) => x.id !== n.id))
      if (isDraft(n)) return
      try {
        await deleteNote(n.id)
        setToast({ text: 'Note deleted', action: { label: 'Undo', run: () => restoreNote(n) } })
      } catch {
        setNotes((list) => [...list, n])
        setToast({ text: "Couldn't delete that note. Try again." })
      }
    },
  }

  // Notebook: open a note at its page, unfold it and flash it (BR-7.4, BR-7.9)
  const goToNote = (n: StickyNote) => {
    goTo(n.page)
    setEditingId(null)
    if (n.folded) changeNote(n, { folded: false })
    if (flashId === n.id) {
      setFlashId(null)
      window.setTimeout(() => setFlashId(n.id), 30)
    } else setFlashId(n.id)
    if (winW < 900) setPanel(null)
  }

  // Opened from the Notebook page (?note=<id>)
  const noteLinkId = searchParams.get('note')
  useEffect(() => {
    if (!noteLinkId || !pdf || !notesLoaded.current) return
    const n = notes.find((x) => x.id === noteLinkId)
    setSearchParams({}, { replace: true })
    if (!n) return
    restorePos.current = null
    setToast(null)
    goToNote(n)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [noteLinkId, pdf, notes])

  const selBox = useCallback(
    () => (viewerRef.current ? readSelection(viewerRef.current)?.box : null) ?? sel?.box ?? null,
    [sel],
  )
  const editBox = useCallback(
    () => (viewerRef.current && editingHl ? highlightBox(viewerRef.current, editingHl) : null),
    [editingHl],
  )

  const askPage = () => {
    const v = window.prompt(`Go to page (1–${numPages}):`, String(first))
    const n = Number(v)
    if (v && Number.isFinite(n)) goTo(n)
  }

  if (error) {
    return (
      <div className="login-screen">
        <div className="card empty-state" style={{ maxWidth: 420 }}>
          <h3>Couldn't open this PDF</h3>
          <p className="muted">{error}</p>
          <Link className="btn" to="/" style={{ marginTop: 8 }}>
            <Icon name="chevronLeft" size={18} /> Back to library
          </Link>
        </div>
      </div>
    )
  }

  const pct = numPages ? Math.round((last / numPages) * 100) : 0
  const pageLabel = spread.length === 2 ? `${first}–${last}` : String(first)

  return (
    <div
      className={`reader ${theme.uiDark ? 'ui-dark' : ''} ${isPhone ? 'is-phone' : ''} ${sel || editingHl || editingNoteId ? 'hl-open' : ''} ${full ? 'full' : ''}`}
      style={{ background: theme.background }}
    >
      <header className="reader-bar">
        <div className="bar-left">
          <Link to="/" className="r-icon" title="Back to library" aria-label="Back to library">
            <Icon name="chevronLeft" size={22} />
          </Link>
          <div className="reader-heading">
            <div className="reader-title" title={doc?.title}>
              {doc?.title ?? ''}
            </div>
            {chapter && <div className="reader-chapter">{chapter}</div>}
          </div>
        </div>

        {!isPhone && (
          <div className="bar-center">
            <button className="r-icon" onClick={prev} disabled={!pdf || first <= 1} aria-label="Previous page">
              <Icon name="chevronLeft" size={18} />
            </button>
            <form
              className="page-box"
              onSubmit={(e) => {
                e.preventDefault()
                const n = Number(pageInput)
                if (Number.isFinite(n)) goTo(n)
              }}
            >
              <input
                value={pageInput}
                inputMode="numeric"
                aria-label="Page number"
                onChange={(e) => setPageInput(e.target.value.replace(/\D/g, ''))}
                onFocus={(e) => e.target.select()}
                onBlur={() => setPageInput(String(first))}
                style={{ width: `${Math.max(3, pageLabel.length + 1)}ch` }}
              />
              <span className="page-total">/ {numPages || '–'}</span>
            </form>
            <button className="r-icon" onClick={next} disabled={!pdf || last >= numPages} aria-label="Next page">
              <Icon name="chevronRight" size={18} />
            </button>
          </div>
        )}

        <div className="bar-right">
          {!isPhone && (
            <>
              {!compactBar && (
                <div className="zoom-group" role="group" aria-label="Zoom">
                  <button className="r-icon sm" onClick={() => zoom(1 / 1.2)} aria-label="Zoom out">
                    <Icon name="minus" size={16} />
                  </button>
                  <button
                    className="zoom-label"
                    onClick={() => setFit(fit === 'page' ? 'width' : 'page')}
                    title={fit === 'page' ? 'Fit page (click for fit width)' : 'Click to fit page'}
                  >
                    {Math.round(scale * 100)}%
                  </button>
                  <button className="r-icon sm" onClick={() => zoom(1.2)} aria-label="Zoom in">
                    <Icon name="plus" size={16} />
                  </button>
                </div>
              )}
              <div className="r-segmented" role="group" aria-label="Page layout">
                <button
                  className={mode === 'single' ? 'on' : ''}
                  aria-pressed={mode === 'single'}
                  onClick={() => choosePageMode('single')}
                >
                  Single
                </button>
                <button
                  className={mode === 'double' ? 'on' : ''}
                  aria-pressed={mode === 'double'}
                  onClick={() => choosePageMode('double')}
                >
                  Double
                </button>
              </div>
            </>
          )}
          <button
            className={`r-icon ${noteMode ? 'on' : ''}`}
            title="Add a sticky note"
            aria-label="Add note"
            aria-pressed={noteMode}
            onClick={startNoteMode}
            disabled={!pdf}
          >
            <Icon name="sticky" size={20} />
          </button>
          <button
            className={`r-icon ${panel === 'notebook' ? 'on' : ''}`}
            title="Notebook"
            aria-label="Notebook"
            aria-pressed={panel === 'notebook'}
            onClick={() => setPanel(panel === 'notebook' ? null : 'notebook')}
          >
            <Icon name="notebook" size={20} />
          </button>
          <button
            className={`r-icon ${panel === 'summaries' ? 'on' : ''}`}
            title="Summaries"
            aria-label="Summaries"
            aria-pressed={panel === 'summaries'}
            onClick={() => setPanel(panel === 'summaries' ? null : 'summaries')}
          >
            <Icon name="summary" size={20} />
          </button>
          <button
            className={`r-icon ${panel === 'toc' ? 'on' : ''}`}
            title="Contents"
            aria-label="Contents"
            aria-pressed={panel === 'toc'}
            onClick={() => setPanel(panel === 'toc' ? null : 'toc')}
          >
            <Icon name="list" size={20} />
          </button>
          <button
            className={`r-icon ${panel === 'sounds' ? 'on' : ''} ${ambient.playing ? 'playing' : ''} ${ambient.waiting ? 'waiting' : ''}`}
            title={ambient.playing ? 'Sounds (playing)' : 'Sounds'}
            aria-label="Sounds"
            aria-pressed={panel === 'sounds'}
            onClick={() => setPanel(panel === 'sounds' ? null : 'sounds')}
          >
            <Icon name="sound" size={20} />
          </button>
          <button
            className={`r-icon ${panel === 'settings' ? 'on' : ''}`}
            title="Lighting & layout"
            aria-label="Lighting and layout"
            aria-pressed={panel === 'settings'}
            onClick={() => setPanel(panel === 'settings' ? null : 'settings')}
          >
            <Icon name="sun" size={20} />
          </button>
          {!fullInPanel && (
            <button
              className="r-icon"
              title="Full window (F)"
              aria-label="Full window"
              onClick={toggleFull}
              disabled={!pdf}
            >
              <Icon name="expand" size={20} />
            </button>
          )}
          <button
            className="pause-btn"
            onClick={onPause}
            disabled={!pdf}
            title="Pause and save your place"
            aria-label="Pause"
          >
            <Icon name="pause" size={14} />
            <span className="pause-label">Pause</span>
          </button>
        </div>
      </header>

      <div className="reader-body">
        {panel === 'toc' && (
          <TocPanel
            toc={toc}
            currentPage={first}
            onGo={(p) => {
              goTo(p)
              if (winW < 900) setPanel(null)
            }}
            onClose={() => setPanel(null)}
          />
        )}

        <div className="viewer-wrap">
          <div
            className={`viewer ${noteMode ? 'note-mode' : ''}`}
            ref={viewerRef}
            onScroll={scheduleSave}
            onTouchStart={onTouchStart}
            onTouchEnd={onTouchEnd}
            onClick={onViewerClick}
          >
            {!pdf ? (
              <div className="reader-loading">
                <span className="spinner" aria-hidden="true" />
                {loadingMsg}
              </div>
            ) : (
              sizes &&
              sizes.length === spread.length && (
                <div
                  className={`spread ${spread.length === 2 ? 'two' : ''} ${swipeOnly ? 'centered' : ''}`}
                  style={{
                    gap: GAP,
                    padding: `${pad}px ${pad}px ${padBottom}px`,
                  }}
                >
                  {spread.map((n, i) => (
                    <PdfPage
                      key={n}
                      pdf={pdf}
                      pageNumber={n}
                      scale={scale}
                      theme={theme}
                      baseWidth={sizes[i].w}
                      baseHeight={sizes[i].h}
                      highlights={highlights.filter((h) => h.page === n)}
                      flashId={flashId}
                    >
                      <StickyNotes
                        notes={notes.filter((x) => x.page === n)}
                        pageW={Math.floor(sizes[i].w * scale)}
                        pageH={Math.floor(sizes[i].h * scale)}
                        editingId={editingNoteId}
                        flashId={flashId}
                        {...noteHandlers}
                      />
                    </PdfPage>
                  ))}
                </div>
              )
            )}
          </div>

          {noteMode && (
            <div className="note-hint" role="status">
              <Icon name="sticky" size={16} />
              <span>Tap the page where the note belongs</span>
              <button onClick={() => setNoteMode(false)}>Cancel</button>
            </div>
          )}

          {/* Floating page turners, always visible on laptops (BR-4.5a); phones and tablets swipe (BR-4.5b) */}
          {pdf && !swipeOnly && (
            <>
              <button
                className="float-nav prev"
                onClick={prev}
                disabled={first <= 1}
                aria-label="Previous page"
                title="Previous page"
              >
                <Icon name="chevronLeft" size={isPhone ? 22 : 18} strokeWidth={2.2} />
                <span>Prev</span>
              </button>
              <button
                className="float-nav next"
                onClick={next}
                disabled={last >= numPages}
                aria-label="Next page"
                title="Next page"
              >
                <span>Next</span>
                <Icon name="chevronRight" size={isPhone ? 22 : 18} strokeWidth={2.2} />
              </button>
            </>
          )}
        </div>

        {isPhone && panel && <div className="sheet-scrim" onClick={() => setPanel(null)} aria-hidden="true" />}

        {panel === 'notebook' && (
          <NotebookPanel
            documentId={id!}
            onToast={(text) => setToast({ text })}
            highlights={highlights}
            notes={notes}
            onGo={goToHighlight}
            onGoNote={goToNote}
            onClose={() => setPanel(null)}
          />
        )}

        {panel === 'summaries' && id && (
          <SummariesPanel
            documentId={id}
            initialOpenId={summaryLink}
            onOpened={(s) => {
              if (searchParams.has('summary')) setSearchParams({}, { replace: true })
              if (s.start_page) {
                restorePos.current = null
                goTo(s.start_page)
              }
            }}
            toc={toc}
            numPages={numPages}
            currentPage={first}
            onGo={(p) => {
              goTo(p)
              if (winW < 900) setPanel(null)
            }}
            onClose={() => setPanel(null)}
            onToast={(text) => setToast({ text })}
          />
        )}

        {panel === 'sounds' && (
          <SoundsPanel
            mix={ambient.mix}
            waiting={ambient.waiting}
            onResume={ambient.resume}
            onToggle={ambient.toggle}
            onVol={ambient.setVol}
            onMaster={ambient.setMaster}
            onStopAll={ambient.stopAll}
            onPreset={(p) => {
              // A preset also sets its lighting; turning it off leaves the lighting as it is
              if (ambient.applyPreset(p) === 'on') update({ theme: p.theme })
            }}
            onClose={() => setPanel(null)}
          />
        )}

        {panel === 'settings' && (
          <ThemePanel
            themeId={prefs.theme}
            custom={prefs.custom_theme}
            pageMode={mode}
            canDouble={canDouble}
            showZoom={compactBar}
            zoomLabel={`${Math.round(scale * 100)}%`}
            fit={fit}
            onZoomIn={() => zoom(1.2)}
            onZoomOut={() => zoom(1 / 1.2)}
            onFit={(f) => setFit(f)}
            onTheme={(t) => update({ theme: t })}
            onCustom={(c) => update({ custom_theme: c })}
            onPageMode={choosePageMode}
            onClose={() => setPanel(null)}
            onFull={fullInPanel ? toggleFull : undefined}
          />
        )}
      </div>

      {isPhone ? (
        <footer className="reader-foot">
          <div className="foot-row">
            <button className="foot-page" onClick={askPage} disabled={!pdf} aria-label="Go to page">
              Page {pageLabel} of {numPages || '–'}
            </button>
            <span>
              {pct}%{chapter ? ` · ${chapter}` : ''}
            </span>
          </div>
          <div className="meter" aria-hidden="true">
            <div style={{ width: `${pct}%` }} />
          </div>
        </footer>
      ) : (
        <div className="reader-progress" title={`${pct}% read`}>
          <div style={{ width: `${pct}%` }} />
        </div>
      )}

      {sel && !session.paused && (
        <HighlightBar
          mode="new"
          isPhone={isPhone}
          getBox={selBox}
          onColor={addHighlight}
          onCopy={() => copyText(sel.text)}
          onClose={clearSelection}
        />
      )}
      {editingHl && !sel && !session.paused && (
        <HighlightBar
          key={editingHl.id}
          mode="edit"
          color={editingHl.color}
          comment={editingHl.comment}
          text={editingHl.text}
          page={editingHl.page}
          isPhone={isPhone}
          getBox={editBox}
          onColor={(c) => changeHighlight(editingHl, { color: c })}
          onCopy={() => copyText(editingHl.text)}
          onComment={(t) => changeHighlight(editingHl, { comment: t || null })}
          onDelete={() => removeHighlight(editingHl)}
          onClose={() => setEditingId(null)}
        />
      )}

      {full && (
        <button className={`full-exit ${exitShown ? 'show' : ''}`} onClick={toggleFull} onFocus={revealExit}>
          <Icon name="shrink" size={16} /> Exit full window
        </button>
      )}

      {toast && (
        <div className={`toast ${sel || editingHl ? 'raised' : ''}`} role="status">
          {toast.text}
          {toast.action && (
            <button className="toast-action" onClick={toast.action.run}>
              {toast.action.label}
            </button>
          )}
        </div>
      )}

      {session.paused && (
        <div className="pause-overlay">
          <div className="pause-card" role="dialog" aria-modal="true" aria-labelledby="pause-title">
            <span className="pause-icon">
              <Icon name="pause" size={26} />
            </span>
            <h2 id="pause-title">Paused</h2>
            <p>
              Your place is saved at <strong>page {first}</strong>
              {chapter && <> in {chapter}</>}.
            </p>
            {session.lastSessionSeconds > 0 && (
              <p className="pause-stat">You read for {formatDuration(session.lastSessionSeconds)} this session.</p>
            )}
            <p className="muted small">Pick up here on any device, any time.</p>
            <div className="pause-actions">
              <button className="btn primary lg" onClick={session.resume} autoFocus>
                <Icon name="play" size={16} /> Resume reading
              </button>
              <button className="btn lg" onClick={() => navigate('/')}>
                Back to library
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
