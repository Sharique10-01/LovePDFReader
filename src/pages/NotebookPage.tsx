import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Icon from '../components/Icon'
import { listAllHighlights, type NotebookItem } from '../lib/highlights'
import { listAllNotes, type NotebookNote } from '../lib/notes'
import { HIGHLIGHT_COLORS } from '../lib/highlightColors'
import { SECTIONS, hlSection, hlY, noteSection, noteY, plural, type Section } from '../lib/notebookSections'
import Pin from '../reader/Pin'
import './notebook.css'

type Sort = 'page' | 'newest'
type Item = { kind: 'hl'; v: NotebookItem } | { kind: 'note'; v: NotebookNote }

const norm = (s: string) => s.toLocaleLowerCase()
const sectionOf = (it: Item) => (it.kind === 'hl' ? hlSection(it.v) : noteSection(it.v))
const yOf = (it: Item) => (it.kind === 'hl' ? hlY(it.v) : noteY(it.v))
const textOf = (it: Item) =>
  it.kind === 'hl' ? [it.v.text, it.v.comment ?? ''] : [it.v.header, it.v.body]

function Dot({ s }: { s: Section }) {
  return <span className={`nbp-dot ${s.kind === 'note' ? 'square' : ''}`} style={{ background: s.swatch }} />
}

/** All highlights and sticky notes from every book, filtered and grouped by section (BR-7.8, BR-7.9). */
export default function NotebookPage() {
  const navigate = useNavigate()
  const [items, setItems] = useState<Item[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [book, setBook] = useState('all')
  const [chapter, setChapter] = useState('all')
  const [section, setSection] = useState('all')
  const [sort, setSort] = useState<Sort>('page')

  useEffect(() => {
    let cancelled = false
    Promise.all([listAllHighlights(), listAllNotes()])
      .then(([hls, notes]) => {
        if (cancelled) return
        setItems([
          ...hls.map((v) => ({ kind: 'hl' as const, v })),
          ...notes.map((v) => ({ kind: 'note' as const, v })),
        ])
      })
      .catch(() => !cancelled && setError("Couldn't load your notebook. Check your connection and reload."))
    return () => {
      cancelled = true
    }
  }, [])

  const books = useMemo(() => {
    const m = new Map<string, string>()
    for (const it of items ?? []) m.set(it.v.document_id, it.v.book_title)
    return [...m].map(([id, title]) => ({ id, title })).sort((a, b) => a.title.localeCompare(b.title))
  }, [items])

  const chapters = useMemo(() => {
    if (book === 'all') return []
    const m = new Map<string, number>()
    for (const { v } of items ?? []) {
      if (v.document_id === book && v.chapter) m.set(v.chapter, Math.min(m.get(v.chapter) ?? Infinity, v.page))
    }
    return [...m].sort((a, b) => a[1] - b[1]).map(([c]) => c)
  }, [items, book])

  // Everything except the section filter, so the chips can show how many of each there are
  const base = useMemo(() => {
    const q = norm(query.trim())
    return (items ?? []).filter(
      (it) =>
        (book === 'all' || it.v.document_id === book) &&
        (chapter === 'all' || it.v.chapter === chapter) &&
        (!q || textOf(it).some((t) => norm(t).includes(q))),
    )
  }, [items, query, book, chapter])

  const counts = useMemo(() => {
    const c: Record<string, number> = {}
    for (const it of base) c[sectionOf(it)] = (c[sectionOf(it)] ?? 0) + 1
    return c
  }, [base])

  const sections = SECTIONS.filter((s) => section === 'all' || s.id === section)
    .map((s) => ({
      ...s,
      items: base
        .filter((it) => sectionOf(it) === s.id)
        .sort((a, b) =>
          sort === 'newest'
            ? b.v.created_at.localeCompare(a.v.created_at)
            : a.v.book_title.localeCompare(b.v.book_title) || a.v.page - b.v.page || yOf(a) - yOf(b),
        ),
    }))
    .filter((s) => s.items.length > 0)
  const firstNote = sections.find((s) => s.kind === 'note')

  const filtered = query.trim() !== '' || book !== 'all' || chapter !== 'all' || section !== 'all'
  const clearFilters = () => {
    setQuery('')
    setBook('all')
    setChapter('all')
    setSection('all')
  }

  const nHl = items?.filter((it) => it.kind === 'hl').length ?? 0
  const nNotes = (items?.length ?? 0) - nHl
  const subtitle =
    items && items.length > 0
      ? `${[nHl && plural(nHl, 'highlight'), nNotes && plural(nNotes, 'note')].filter(Boolean).join(' and ')} across ${plural(books.length, 'book')}`
      : 'Everything you highlight or note, sorted into sections'

  const open = (it: Item) =>
    navigate(`/read/${it.v.document_id}?${it.kind === 'hl' ? 'hl' : 'note'}=${it.v.id}`)

  const chip = (s: Section) => (
    <button
      key={s.id}
      className={section === s.id ? 'on' : ''}
      onClick={() => setSection(section === s.id ? 'all' : s.id)}
      aria-pressed={section === s.id}
      aria-label={`${s.label} ${s.kind === 'note' ? 'notes' : 'highlights'}`}
    >
      <Dot s={s} />
      {s.label} <span className="nbp-n">{counts[s.id] ?? 0}</span>
    </button>
  )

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
            Open a book, select some text and pick a colour, or pin a sticky note on a page. Each one lands here, in its
            section.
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
                placeholder="Search highlights, comments and notes"
                aria-label="Search highlights, comments and notes"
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
            <button className={section === 'all' ? 'on' : ''} onClick={() => setSection('all')} aria-pressed={section === 'all'}>
              All <span className="nbp-n">{base.length}</span>
            </button>
            {SECTIONS.filter((s) => s.kind === 'hl').map(chip)}
            <span className="chip-break" aria-hidden="true" />
            <span className="nbp-chip-group">Notes</span>
            {SECTIONS.filter((s) => s.kind === 'note').map(chip)}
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
                  {s === firstNote && <div className="nbp-group">Sticky notes</div>}
                  <h2>
                    <Dot s={s} />
                    {s.label}
                    <span className="nbp-n">{s.items.length}</span>
                  </h2>
                  <ul className="nbp-list">
                    {s.items.map((it) => (
                      <li key={it.v.id}>
                        {it.kind === 'hl' ? (
                          <button className={`nbp-entry nbp-${it.v.color}`} onClick={() => open(it)}>
                            <span className="nbp-text">{it.v.text}</span>
                            {it.v.comment && (
                              <span className="nbp-comment">
                                <Pin color={it.v.color} size={16} />
                                {it.v.comment}
                              </span>
                            )}
                            <Meta it={it} />
                          </button>
                        ) : (
                          <button className={`nbp-entry nbp-note nbp-note-${it.v.color}`} onClick={() => open(it)}>
                            {it.v.header && <span className="nbp-note-head">{it.v.header}</span>}
                            {it.v.body && <span className="nbp-text">{it.v.body}</span>}
                            <Meta it={it} />
                          </button>
                        )}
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

function Meta({ it }: { it: Item }) {
  return (
    <span className="nbp-meta">
      <span className="nbp-book">{it.v.book_title}</span>
      <span>
        p. {it.v.page}
        {it.v.chapter && <> · {it.v.chapter}</>}
      </span>
    </span>
  )
}
