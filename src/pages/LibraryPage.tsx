import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import Icon from '../components/Icon'
import { deleteDocument, listLibrary, renameDocument, uploadDocument, type LibraryItem } from '../lib/documents'
import { MB, timeAgo } from '../lib/format'
import './library.css'

type Sort = 'recent' | 'title' | 'progress'
const SORT_KEY = 'lpr.librarySort'

// Storage can be blocked (private browsing, embedded frames): never let that break the page
function readSort(): Sort {
  try {
    const v = localStorage.getItem(SORT_KEY)
    return v === 'title' || v === 'progress' ? v : 'recent'
  } catch {
    return 'recent'
  }
}
function saveSort(s: Sort) {
  try {
    localStorage.setItem(SORT_KEY, s)
  } catch {
    /* ignore */
  }
}

const progressOf = (d: LibraryItem) =>
  d.progress_page && d.page_count ? Math.min(100, Math.round((d.progress_page / d.page_count) * 100)) : 0

function metaLine(d: LibraryItem) {
  const pct = progressOf(d)
  if (pct >= 100) return 'Finished'
  if (pct > 0) return `${pct}% · Page ${d.progress_page} of ${d.page_count}`
  return `Not started · ${d.page_count ?? '?'} pages`
}

/** Per-book "more" menu with Rename and Delete (DS-7). */
function BookMenu({ onRename, onDelete, title }: { onRename: () => void; onDelete: () => void; title: string }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent | TouchEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', close)
    document.addEventListener('touchstart', close)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('touchstart', close)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div className="book-menu" ref={ref}>
      <button
        className="icon-btn"
        aria-label={`More options for ${title}`}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Icon name="more" size={20} />
      </button>
      {open && (
        <div className="menu" role="menu">
          <button
            role="menuitem"
            onClick={() => {
              setOpen(false)
              onRename()
            }}
          >
            <Icon name="edit" size={17} /> Rename
          </button>
          <button
            role="menuitem"
            className="danger-item"
            onClick={() => {
              setOpen(false)
              onDelete()
            }}
          >
            <Icon name="trash" size={17} /> Delete
          </button>
        </div>
      )}
    </div>
  )
}

function Cover({ item, size = 'grid' }: { item: LibraryItem; size?: 'grid' | 'hero' }) {
  const pct = progressOf(item)
  return (
    <div className={`cover ${size}`}>
      {item.thumbnail ? (
        <img src={item.thumbnail} alt="" loading="lazy" />
      ) : (
        <div className="cover-blank">
          <span>{item.title}</span>
        </div>
      )}
      {size === 'grid' && pct > 0 && (
        <div className="cover-progress" aria-hidden="true">
          <div style={{ width: `${pct}%` }} />
        </div>
      )}
    </div>
  )
}

export default function LibraryPage() {
  const { profile } = useAuth()
  const [items, setItems] = useState<LibraryItem[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [uploading, setUploading] = useState<string[]>([])
  const [dragging, setDragging] = useState(false)
  const [sort, setSort] = useState<Sort>(readSort)
  const fileInput = useRef<HTMLInputElement>(null)
  const dragDepth = useRef(0)

  const load = useCallback(async () => {
    try {
      setItems(await listLibrary())
    } catch (e) {
      setError((e as Error).message)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const changeSort = (s: Sort) => {
    setSort(s)
    saveSort(s)
  }

  const upload = async (files: FileList | File[]) => {
    if (!profile) return
    setError(null)
    const list = Array.from(files)
    setUploading(list.map((f) => f.name))
    for (const file of list) {
      try {
        await uploadDocument(file, profile.id)
      } catch (e) {
        setError((e as Error).message)
      }
      setUploading((u) => u.slice(1))
    }
    setUploading([])
    load()
  }

  const onRename = async (item: LibraryItem) => {
    const title = window.prompt('Rename PDF:', item.title)?.trim()
    if (!title || title === item.title) return
    await renameDocument(item.id, title).catch((e) => setError(e.message))
    load()
  }

  const onDelete = async (item: LibraryItem) => {
    if (!window.confirm(`Delete "${item.title}" and all its highlights and notes? This cannot be undone.`)) return
    await deleteDocument(item).catch((e) => setError(e.message))
    load()
  }

  // "Continue reading": most recently opened book that isn't finished
  const current = useMemo(
    () => items?.find((d) => d.last_opened_at && progressOf(d) < 100) ?? null,
    [items],
  )

  const sorted = useMemo(() => {
    if (!items) return null
    const list = [...items]
    if (sort === 'title') list.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }))
    else if (sort === 'progress') list.sort((a, b) => progressOf(b) - progressOf(a))
    return list // 'recent' already comes sorted from the server
  }, [items, sort])

  const used = items?.reduce((sum, d) => sum + d.size_bytes, 0) ?? 0
  const limit = profile?.storage_limit_bytes ?? 0
  const count = items?.length ?? 0

  const pickFiles = () => fileInput.current?.click()

  return (
    <div
      className="page library"
      onDragEnter={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return
        dragDepth.current++
        setDragging(true)
      }}
      onDragOver={(e) => e.preventDefault()}
      onDragLeave={() => {
        dragDepth.current = Math.max(0, dragDepth.current - 1)
        if (dragDepth.current === 0) setDragging(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        dragDepth.current = 0
        setDragging(false)
        if (e.dataTransfer.files.length) upload(e.dataTransfer.files)
      }}
    >
      <input
        ref={fileInput}
        type="file"
        accept="application/pdf,.pdf"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files?.length) upload(e.target.files)
          e.target.value = ''
        }}
      />

      {current && (
        <section className="continue" aria-labelledby="continue-label">
          <h2 id="continue-label" className="section-label">
            Continue reading
          </h2>
          <Link to={`/read/${current.id}`} className="continue-card">
            <Cover item={current} size="hero" />
            <div className="continue-info">
              <div className="continue-title">{current.title}</div>
              <div className="continue-sub">
                Page {current.progress_page ?? 1} of {current.page_count ?? '?'}
              </div>
              <div className="continue-bar">
                <div className="meter">
                  <div style={{ width: `${progressOf(current)}%` }} />
                </div>
                <span>{progressOf(current)}%</span>
              </div>
              <div className="continue-when">Last read {timeAgo(current.last_opened_at)}</div>
            </div>
            <span className="btn primary lg continue-btn">
              <Icon name="play" size={16} /> <span className="continue-btn-label">Resume reading</span>
            </span>
          </Link>
        </section>
      )}

      <section className="shelf" aria-labelledby="library-title">
        <div className="shelf-head">
          <div className="shelf-title">
            <h1 id="library-title">{current ? 'Your library' : 'Library'}</h1>
            {items !== null && (
              <span className="muted">
                {count} {count === 1 ? 'book' : 'books'} · {(used / MB).toFixed(used < 10 * MB ? 1 : 0)} MB of{' '}
                {Math.round(limit / MB)} MB
              </span>
            )}
          </div>
          <div className="segmented" role="group" aria-label="Sort books">
            {(['recent', 'title', 'progress'] as Sort[]).map((s) => (
              <button key={s} className={sort === s ? 'on' : ''} aria-pressed={sort === s} onClick={() => changeSort(s)}>
                {s === 'recent' ? 'Recent' : s === 'title' ? 'Title' : 'Progress'}
              </button>
            ))}
          </div>
          <button className="btn dark upload-btn" onClick={pickFiles} disabled={uploading.length > 0}>
            <Icon name="plus" size={18} strokeWidth={2.4} />
            <span className="upload-label">Upload PDF</span>
          </button>
        </div>

        {error && (
          <p className="notice error" role="alert" style={{ margin: 0 }}>
            {error}
          </p>
        )}

        {sorted === null ? (
          <div className="book-grid" aria-busy="true">
            {Array.from({ length: 6 }, (_, i) => (
              <div className="book" key={i}>
                <div className="cover skeleton" />
                <div className="skeleton-line" />
                <div className="skeleton-line short" />
              </div>
            ))}
          </div>
        ) : sorted.length === 0 && uploading.length === 0 ? (
          <div className="card empty-state empty-shelf">
            <span className="empty-icon">
              <Icon name="shelf" size={30} />
            </span>
            <h3>Your shelf is empty</h3>
            <p className="muted">Upload a PDF, or drag one onto this page, to start reading.</p>
            <button className="btn primary lg" onClick={pickFiles} style={{ marginTop: 8 }}>
              <Icon name="upload" size={18} /> Upload your first PDF
            </button>
          </div>
        ) : (
          <div className="book-grid">
            {uploading.map((name) => (
              <div className="book" key={`up-${name}`} aria-live="polite">
                <div className="cover uploading">
                  <span className="spinner" aria-hidden="true" />
                  <span>Uploading…</span>
                </div>
                <div className="book-title">{name.replace(/\.pdf$/i, '')}</div>
              </div>
            ))}
            {sorted.map((item) => (
              <div className="book" key={item.id}>
                <Link to={`/read/${item.id}`} className="cover-link" aria-label={`Open ${item.title}`}>
                  <Cover item={item} />
                </Link>
                <div className="book-row">
                  <div className="book-info">
                    <Link to={`/read/${item.id}`} className="book-title">
                      {item.title}
                    </Link>
                    <span className="book-meta">{metaLine(item)}</span>
                  </div>
                  <BookMenu title={item.title} onRename={() => onRename(item)} onDelete={() => onDelete(item)} />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {dragging && (
        <div className="drop-overlay" aria-hidden="true">
          <div>
            <Icon name="upload" size={34} />
            <strong>Drop PDFs to upload</strong>
          </div>
        </div>
      )}
    </div>
  )
}
