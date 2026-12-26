import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Icon from '../components/Icon'
import { listAllHighlights, type NotebookItem } from '../lib/highlights'
import { HIGHLIGHT_COLORS, type HighlightColor } from '../lib/highlightColors'
import Pin from '../reader/Pin'
import './notebook.css'

type Sort = 'page' | 'newest'

const norm = (s: string) => s.toLocaleLowerCase()

/** All highlights from every book, filtered and grouped by section (BR-7.8). */
export default function NotebookPage() {
  const navigate = useNavigate()
  const [items, setItems] = useState<NotebookItem[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [book, setBook] = useState('all')
  const [chapter, setChapter] = useState('all')
  const [color, setColor] = useState<HighlightColor | 'all'>('all')
  const [sort, setSort] = useState<Sort>('page')

  useEffect(() => {
    let cancelled = false
    listAllHighlights()
      .then((list) => !cancelled && setItems(list))
      .catch(() => !cancelled && setError("Couldn't load your notebook. Check your connection and reload."))
    return () => {
      cancelled = true
    }
  }, [])

  const books = useMemo(() => {
    const m = new Map<string, string>()
    for (const h of items ?? []) m.set(h.document_id, h.book_title)
    return [...m].map(([id, title]) => ({ id, title })).sort((a, b) => a.title.localeCompare(b.title))
  }, [items])

  const chapters = useMemo(() => {
    if (book === 'all') return []
    const m = new Map<string, number>()
    for (const h of items ?? []) {
      if (h.document_id === book && h.chapter) m.set(h.chapter, Math.min(m.get(h.chapter) ?? Infinity, h.page))
    }
    return [...m].sort((a, b) => a[1] - b[1]).map(([c]) => c)
  }, [items, book])

  // Everything except the colour filter, so the chips can show how many of each there are
  const base = useMemo(() => {
    const q = norm(query.trim())
    return (items ?? []).filter(
      (h) =>
        (book === 'all' || h.document_id === book) &&
        (chapter === 'all' || h.chapter === chapter) &&
        (!q || norm(h.text).includes(q) || (h.comment && norm(h.comment).includes(q))),
    )
  }, [items, query, book, chapter])

  const counts = useMemo(() => {
    const c: Record<string, number> = {}
    for (const h of base) c[h.color] = (c[h.color] ?? 0) + 1
    return c
  }, [base])

  const sections = HIGHLIGHT_COLORS.filter((c) => color === 'all' || c.id === color)
    .map((c) => ({
      ...c,
      items: base
        .filter((h) => h.color === c.id)
        .sort((a, b) =>
          sort === 'newest'
            ? b.created_at.localeCompare(a.created_at)
            : a.book_title.localeCompare(b.book_title) || a.page - b.page || (a.rects[0]?.y ?? 0) - (b.rects[0]?.y ?? 0),
        ),
    }))
    .filter((s) => s.items.length > 0)

  const filtered = query.trim() !== '' || book !== 'all' || chapter !== 'all' || color !== 'all'
  const clearFilters = () => {
    setQuery('')
    setBook('all')
    setChapter('all')
    setColor('all')
  }

  const subtitle =
    items && items.length > 0
      ? `${items.length} highlight${items.length === 1 ? '' : 's'} across ${books.length} book${books.length === 1 ? '' : 's'}`
      : 'Everything you highlight, sorted into sections'

  return (
    <div className="page notebook-page">
      <div className="page-head">
        <div>
          <h1>Notebook</h1>
          <p>{subtitle}</p>
        </div>
      </div>

      {error ? (
        <div className="notice error">{error}</div>
      ) : items === null ? (
        <div className="nbp-list" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="nbp-skeleton" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="empty-state nbp-empty">
          <div className="nbp-dots" aria-hidden="true">
            {HIGHLIGHT_COLORS.map((c) => (
              <span key={c.id} style={{ background: c.swatch }} />
            ))}
          </div>
          <h3>Your notebook is empty</h3>
          <p className="muted">
            Open a book, select some text and pick a colour. Each highlight lands here, in its section.
          </p>
          <Link className="btn primary" to="/" style={{ marginTop: 8 }}>
            Go to library
          </Link>
        </div>
      ) : (
        <>
          <div className="nbp-tools">
            <label className="input-wrap nbp-search">
              <Icon name="search" size={18} />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search highlights and comments"
                aria-label="Search highlights and comments"
              />
              {query && (
                <button className="icon-btn" onClick={() => setQuery('')} aria-label="Clear search">
                  <Icon name="close" size={16} />
                </button>
              )}
            </label>
            <select
              className="nbp-select"
              value={book}
              onChange={(e) => {
                setBook(e.target.value)
                setChapter('all')
              }}
              aria-label="Book"
            >
              <option value="all">All books</option>
              {books.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.title}
                </option>
              ))}
            </select>
            {book !== 'all' && chapters.length > 0 && (
              <select
                className="nbp-select"
                value={chapter}
                onChange={(e) => setChapter(e.target.value)}
                aria-label="Chapter"
              >
                <option value="all">All chapters</option>
                {chapters.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            )}
            <select
              className="nbp-select"
              value={sort}
              onChange={(e) => setSort(e.target.value as Sort)}
              aria-label="Sort"
            >
              <option value="page">By book and page</option>
              <option value="newest">Newest first</option>
            </select>
          </div>

          <div className="nbp-chips" role="group" aria-label="Show section">
            <button className={color === 'all' ? 'on' : ''} onClick={() => setColor('all')} aria-pressed={color === 'all'}>
              All <span className="nbp-n">{base.length}</span>
            </button>
            {HIGHLIGHT_COLORS.map((c) => (
              <button
                key={c.id}
                className={color === c.id ? 'on' : ''}
                onClick={() => setColor(color === c.id ? 'all' : c.id)}
                aria-pressed={color === c.id}
              >
                <span className="nbp-dot" style={{ background: c.swatch }} />
                {c.label} <span className="nbp-n">{counts[c.id] ?? 0}</span>
              </button>
            ))}
          </div>

          {sections.length === 0 ? (
            <div className="empty-state">
              <h3>Nothing matches</h3>
              <p className="muted">Try another word, or clear the filters.</p>
              {filtered && (
                <button className="btn" onClick={clearFilters} style={{ marginTop: 8 }}>
                  Clear filters
                </button>
              )}
            </div>
          ) : (
            <div className="nbp-sections">
              {sections.map((s) => (
                <section key={s.id} className="nbp-section">
                  <h2>
                    <span className="nbp-dot" style={{ background: s.swatch }} />
                    {s.label}
                    <span className="nbp-n">{s.items.length}</span>
                  </h2>
                  <ul className="nbp-list">
                    {s.items.map((h) => (
                      <li key={h.id}>
                        <button
                          className={`nbp-entry nbp-${h.color}`}
                          onClick={() => navigate(`/read/${h.document_id}?hl=${h.id}`)}
                        >
                          <span className="nbp-text">{h.text}</span>
                          {h.comment && (
                            <span className="nbp-comment">
                              <Pin color={h.color} size={16} />
                              {h.comment}
                            </span>
                          )}
                          <span className="nbp-meta">
                            <span className="nbp-book">{h.book_title}</span>
                            <span>
                              p. {h.page}
                              {h.chapter && <> · {h.chapter}</>}
                            </span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}
