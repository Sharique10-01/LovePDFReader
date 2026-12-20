import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import {
  downloadPdf,
  getDocument,
  getProgress,
  markOpened,
  saveProgress,
  type DocumentRow,
} from '../lib/documents'
import { closePdf, getToc, loadPdf, type PDFDocumentProxy, type TocItem } from '../lib/pdf'
import { usePreferences, type PageMode } from '../lib/preferences'
import { resolveTheme } from '../lib/themes'
import PdfPage from './PdfPage'
import TocPanel from './TocPanel'
import ThemePanel from './ThemePanel'
import { useReadingSession } from './useReadingSession'
import './reader.css'

type Fit = 'page' | 'width' | 'custom'
const GAP = 4 // px between pages in a spread (the "book spine")
const PAD = 24

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

/** Pages shown together. Double mode is laid out like a printed book: cover alone, then 2-3, 4-5... (BR-4.2) */
function spreadOf(page: number, mode: PageMode, numPages: number): number[] {
  if (mode === 'single' || page === 1) return [page]
  const first = page % 2 === 0 ? page : page - 1
  return first + 1 <= numPages ? [first, first + 1] : [first]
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
  const { prefs, update, hasSaved } = usePreferences(profile?.id)

  const [doc, setDoc] = useState<DocumentRow | null>(null)
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loadingMsg, setLoadingMsg] = useState('Opening…')
  const [page, setPage] = useState(1)
  const [pageInput, setPageInput] = useState('1')
  const [toc, setToc] = useState<TocItem[] | null>(null)
  const [panel, setPanel] = useState<'toc' | 'settings' | null>(null)
  const [fit, setFit] = useState<Fit>('page')
  const [customScale, setCustomScale] = useState(1)
  const [sizes, setSizes] = useState<{ w: number; h: number }[] | null>(null)
  const [viewer, setViewer] = useState({ w: 0, h: 0 })
  const [winW, setWinW] = useState(window.innerWidth)
  const [toast, setToast] = useState<string | null>(null)

  const viewerRef = useRef<HTMLDivElement>(null)
  const restorePos = useRef<number | null>(null)
  const pageRef = useRef(page)
  pageRef.current = page

  const ready = !!pdf
  const numPages = pdf?.numPages ?? 0
  const session = useReadingSession(id, ready, page)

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
          setToast(`Welcome back! Resumed at page ${start}.`)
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
  const canDouble = winW >= 700
  const preferredMode: PageMode = hasSaved
    ? prefs.page_mode
    : winW >= 1000 && window.innerWidth > window.innerHeight
      ? 'double'
      : 'single'
  const mode: PageMode = canDouble ? preferredMode : 'single'

  const spread = useMemo(() => (pdf ? spreadOf(clamp(page, 1, numPages), mode, numPages) : []), [pdf, page, mode, numPages])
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
    const availW = Math.max(100, viewer.w - PAD * 2)
    const availH = Math.max(100, viewer.h - PAD * 2)
    if (fit === 'width') return availW / totalW
    if (fit === 'page') return Math.min(availW / totalW, availH / maxH)
    return customScale
  }, [sizes, spread.length, viewer, fit, customScale])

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
      else if (e.key === 'Home') goTo(1)
      else if (e.key === 'End') goTo(numPages)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [next, prev, goTo, numPages, session.paused])

  // Swipe on touch screens (only when the page isn't zoomed wider than the screen)
  const touch = useRef<{ x: number; y: number } | null>(null)
  const onTouchStart = (e: React.TouchEvent) => {
    touch.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null
  }
  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touch.current
    touch.current = null
    const el = viewerRef.current
    if (!start || !el || el.scrollWidth > el.clientWidth + 2) return
    if (window.getSelection()?.toString()) return // selecting text, not swiping
    const dx = e.changedTouches[0].clientX - start.x
    const dy = e.changedTouches[0].clientY - start.y
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      if (dx < 0) next()
      else prev()
    }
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

  // New page: scroll to top (unless resuming), then save
  useEffect(() => {
    if (!pdf) return
    if (restorePos.current == null && viewerRef.current) viewerRef.current.scrollTop = 0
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

  // ---------- Pause (BR-4.8) ----------
  const onPause = async () => {
    saveNow()
    setPanel(null)
    await session.pause()
  }

  // ---------- Render ----------
  const theme = resolveTheme(prefs.theme, prefs.custom_theme)

  if (error) {
    return (
      <div className="center">
        <div className="card empty-state">
          <h3>Couldn't open this PDF</h3>
          <p className="muted">{error}</p>
          <Link className="btn" to="/">
            Back to library
          </Link>
        </div>
      </div>
    )
  }

  const pct = numPages ? Math.round((spread[spread.length - 1] / numPages) * 100) : 0

  return (
    <div className={`reader ${theme.uiDark ? 'ui-dark' : ''}`} style={{ background: theme.background }}>
      <header className="reader-bar">
        <div className="bar-group">
          <Link to="/" className="icon-btn" title="Back to library" aria-label="Back to library">
            ←
          </Link>
          <button
            className={`icon-btn ${panel === 'toc' ? 'on' : ''}`}
            title="Contents"
            aria-label="Contents"
            onClick={() => setPanel(panel === 'toc' ? null : 'toc')}
          >
            ☰
          </button>
          <span className="reader-title" title={doc?.title}>
            {doc?.title ?? ''}
          </span>
        </div>

        <div className="bar-group">
          <button className="icon-btn" onClick={prev} disabled={!pdf || spread[0] <= 1} aria-label="Previous page">
            ‹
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
              onBlur={() => setPageInput(String(spread[0] ?? 1))}
            />
            <span className="muted">/ {numPages || '–'}</span>
          </form>
          <button
            className="icon-btn"
            onClick={next}
            disabled={!pdf || spread[spread.length - 1] >= numPages}
            aria-label="Next page"
          >
            ›
          </button>
        </div>

        <div className="bar-group">
          <div className="zoom-group">
            <button className="icon-btn" onClick={() => zoom(1 / 1.2)} aria-label="Zoom out">
              −
            </button>
            <span className="zoom-label">{Math.round(scale * 100)}%</span>
            <button className="icon-btn" onClick={() => zoom(1.2)} aria-label="Zoom in">
              +
            </button>
            <button className={`text-btn ${fit === 'page' ? 'on' : ''}`} onClick={() => setFit('page')}>
              Fit page
            </button>
            <button className={`text-btn ${fit === 'width' ? 'on' : ''}`} onClick={() => setFit('width')}>
              Fit width
            </button>
          </div>
          {canDouble && (
            <button
              className="text-btn"
              title="Switch page layout"
              onClick={() => update({ page_mode: mode === 'single' ? 'double' : 'single' })}
            >
              {mode === 'single' ? '▯ Single' : '▯▯ Double'}
            </button>
          )}
          <button
            className={`icon-btn ${panel === 'settings' ? 'on' : ''}`}
            title="Lighting & layout"
            aria-label="Lighting and layout"
            onClick={() => setPanel(panel === 'settings' ? null : 'settings')}
          >
            ◐
          </button>
          <button className="pause-btn" onClick={onPause} disabled={!pdf} title="Pause and save your place">
            ⏸ Pause
          </button>
        </div>
      </header>

      <div className="reader-body">
        {panel === 'toc' && (
          <TocPanel
            toc={toc}
            currentPage={spread[0] ?? 1}
            onGo={(p) => {
              goTo(p)
              if (winW < 900) setPanel(null)
            }}
            onClose={() => setPanel(null)}
          />
        )}

        <div className="viewer-wrap">
        <div
          className="viewer"
          ref={viewerRef}
          onScroll={scheduleSave}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
        >
          {!pdf ? (
            <div className="center reader-loading">{loadingMsg}</div>
          ) : (
            sizes &&
            sizes.length === spread.length && (
              <div className={`spread ${spread.length === 2 ? 'two' : ''}`} style={{ gap: GAP, padding: PAD }}>
                {spread.map((n, i) => (
                  <PdfPage
                    key={n}
                    pdf={pdf}
                    pageNumber={n}
                    scale={scale}
                    theme={theme}
                    baseWidth={sizes[i].w}
                    baseHeight={sizes[i].h}
                  />
                ))}
              </div>
            )
          )}
        </div>

          {/* Floating page turners, always visible (BR-4.5a) */}
          {pdf && (
            <>
              <button
                className="float-nav prev"
                onClick={prev}
                disabled={spread[0] <= 1}
                aria-label="Previous page"
                title="Previous page"
              >
                ‹ <span>Prev</span>
              </button>
              <button
                className="float-nav next"
                onClick={next}
                disabled={spread[spread.length - 1] >= numPages}
                aria-label="Next page"
                title="Next page"
              >
                <span>Next</span> ›
              </button>
            </>
          )}
        </div>

        {panel === 'settings' && (
          <ThemePanel
            themeId={prefs.theme}
            custom={prefs.custom_theme}
            pageMode={mode}
            canDouble={canDouble}
            onTheme={(t) => update({ theme: t })}
            onCustom={(c) => update({ custom_theme: c })}
            onPageMode={(m) => update({ page_mode: m })}
            onClose={() => setPanel(null)}
          />
        )}
      </div>

      <div className="reader-progress" title={`${pct}% read`}>
        <div style={{ width: `${pct}%` }} />
      </div>

      {toast && <div className="toast">{toast}</div>}

      {session.paused && (
        <div className="pause-overlay">
          <div className="card pause-card">
            <div className="pause-icon">⏸</div>
            <h2>Paused</h2>
            <p className="muted">
              Your place is saved at <strong>page {spread[0]}</strong>
              {session.lastSessionSeconds > 0 && <> · you read for {formatDuration(session.lastSessionSeconds)}</>}.
            </p>
            <p className="muted small">Pick up here on any device, any time.</p>
            <div className="pause-actions">
              <button className="btn primary" onClick={session.resume}>
                Resume reading
              </button>
              <button className="btn" onClick={() => navigate('/')}>
                Back to library
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
