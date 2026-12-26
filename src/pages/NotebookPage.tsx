import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Icon from '../components/Icon'
import { listAllHighlights, type NotebookItem } from '../lib/highlights'
import { listAllNotes, type NotebookNote } from '../lib/notes'
import { edited, listAllSummaries, type NotebookSummary } from '../lib/summaries'
import { HIGHLIGHT_COLORS } from '../lib/highlightColors'
import { SECTIONS, SUMMARY_SECTION, hlSection, hlY, noteSection, noteY, plural, type Section } from '../lib/notebookSections'
import Pin from '../reader/Pin'
import ExportMenu from '../components/ExportMenu'
import './notebook.css'

type Sort = 'page' | 'newest'
type Item = { kind: 'hl'; v: NotebookItem } | { kind: 'note'; v: NotebookNote } | { kind: 'sum'; v: NotebookSummary }

const ALL_SECTIONS = [...SECTIONS, SUMMARY_SECTION]

const norm = (s: string) => s.toLocaleLowerCase()
const sectionOf = (it: Item) => (it.kind === 'hl' ? hlSection(it.v) : it.kind === 'note' ? noteSection(it.v) : SUMMARY_SECTION.id)
const yOf = (it: Item) => (it.kind === 'hl' ? hlY(it.v) : it.kind === 'note' ? noteY(it.v) : 0)
const textOf = (it: Item) =>
  it.kind === 'hl' ? [it.v.text, it.v.comment ?? ''] : it.kind === 'note' ? [it.v.header, it.v.body] : [it.v.title, it.v.content]
/** A chapter summary belongs to its own chapter; concepts to none (BR-7.10). */
const chapterOf = (it: Item) => (it.kind === 'sum' ? (it.v.kind === 'chapter' ? it.v.title : null) : it.v.chapter ?? null)
const pageOf = (it: Item) => (it.kind === 'sum' ? it.v.start_page ?? Infinity : it.v.page)
const dateOf = (it: Item) => (it.kind === 'sum' ? it.v.updated_at : it.v.created_at)
/** Summary text without its formatting marks, for the entry preview. */
const plain = (md: string) =>
  md
    .split('\n')
    .map((l) => l.replace(/^(#+|-|\*) /, '').replace(/\*\*/g, '').trim())
    .filter(Boolean)
    .join(' · ')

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
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    Promise.all([listAllHighlights(), listAllNotes(), listAllSummaries()])
      .then(([hls, notes, sums]) => {
        if (cancelled) return
        setItems([
          ...hls.map((v) => ({ kind: 'hl' as const, v })),
          ...notes.map((v) => ({ kind: 'note' as const, v })),
          ...sums.filter((v) => v.content.trim()).map((v) => ({ kind: 'sum' as const, v })),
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
    for (const it of items ?? []) {
      const c = chapterOf(it)
      if (it.v.document_id === book && c) m.set(c, Math.min(m.get(c) ?? Infinity, pageOf(it)))
    }
    return [...m].sort((a, b) => a[1] - b[1]).map(([c]) => c)
  }, [items, book])

  // Everything except the section filter, so the chips can show how many of each there are
  const base = useMemo(() => {
    const q = norm(query.trim())
    return (items ?? []).filter(
      (it) =>
        (book === 'all' || it.v.document_id === book) &&
        (chapter === 'all' || chapterOf(it) === chapter) &&
        (!q || textOf(it).some((t) => norm(t).includes(q))),
    )
  }, [items, query, book, chapter])

  const counts = useMemo(() => {
    const c: Record<string, number> = {}
    for (const it of base) c[sectionOf(it)] = (c[sectionOf(it)] ?? 0) + 1
    return c
  }, [base])

  const sections = ALL_SECTIONS.filter((s) => section === 'all' || s.id === section)
    .map((s) => ({
      ...s,
      items: base
        .filter((it) => sectionOf(it) === s.id)
        .sort((a, b) =>
          sort === 'newest'
            ? dateOf(b).localeCompare(dateOf(a))
            : a.v.book_title.localeCompare(b.v.book_title) || pageOf(a) - pageOf(b) || yOf(a) - yOf(b),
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

  const count = (k: Item['kind']) => items?.filter((it) => it.kind === k).length ?? 0
  const parts = [
    count('hl') && plural(count('hl'), 'highlight'),
    count('note') && plural(count('note'), 'note'),
    count('sum') && plural(count('sum'), 'summary').replace('summarys', 'summaries'),
  ].filter(Boolean) as string[]
  const subtitle =
    items && items.length > 0
      ? `${parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0]} across ${plural(books.length, 'book')}`
      : 'Everything you highlight or note, sorted into sections'

  const open = (it: Item) =>
    navigate(`/read/${it.v.document_id}?${it.kind === 'hl' ? 'hl' : it.kind === 'note' ? 'note' : 'summary'}=${it.v.id}`)

  const chip = (s: Section) => (
    <button
      key={s.id}
      className={section === s.id ? 'on' : ''}
      onClick={() => setSection(section === s.id ? 'all' : s.id)}
      aria-pressed={section === s.id}
      aria-label={s.kind === 'sum' ? s.label : `${s.label} ${s.kind === 'note' ? 'notes' : 'highlights'}`}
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
        {items && items.length > 0 && (
          <ExportMenu documentId={book === 'all' ? null : book} onMessage={setMessage} className="align-right" />
        )}
      </div>
      {message && (
        <div className="notice nbp-message" role="status">
          {message}
          <button className="icon-btn" onClick={() => setMessage(null)} aria-label="Dismiss">
            <Icon name="close" size={16} />
          </button>
        </div>
      )}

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
                placeholder="Search highlights, notes and summaries"
                aria-label="Search highlights, notes and summaries"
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
            <span className="nbp-chip-sep" aria-hidden="true" />
            {chip(SUMMARY_SECTION)}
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
                  {s.kind !== 'sum' && (
                  <h2>
                    <Dot s={s} />
                    {s.label}
                    <span className="nbp-n">{s.items.length}</span>
                  </h2>
                  )}
                  {s.kind === 'sum' && (
                    <div className="nbp-group nbp-group-row">
                      Summaries <span className="nbp-n">{s.items.length}</span>
                    </div>
                  )}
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
                        ) : it.kind === 'sum' ? (
                          <button className="nbp-entry nbp-sum" onClick={() => open(it)}>
                            <span className="nbp-sum-top">
                              <span className="nbp-note-head">{it.v.title}</span>
                              <span className="nbp-sum-kind">{it.v.kind === 'concept' ? 'Concept' : 'Chapter'}</span>
                            </span>
                            <span className="nbp-text">{plain(it.v.content)}</span>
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
  if (it.kind === 'sum') {
    const { start_page: a, end_page: b } = it.v
    const pages = a == null ? null : b != null && b !== a ? `pp. ${a}–${b}` : `p. ${a}`
    return (
      <span className="nbp-meta">
        <span className="nbp-book">{it.v.book_title}</span>
        <span>{[pages, `Edited ${edited(it.v.updated_at)}`].filter(Boolean).join(' · ')}</span>
      </span>
    )
  }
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
