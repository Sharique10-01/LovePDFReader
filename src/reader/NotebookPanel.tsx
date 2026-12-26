import { useMemo, useState } from 'react'
import Icon from '../components/Icon'
import Pin from './Pin'
import ExportMenu from '../components/ExportMenu'
import { HIGHLIGHT_COLORS, type Highlight } from '../lib/highlightColors'
import type { StickyNote } from '../lib/noteColors'
import { SECTIONS, hlSection, hlY, noteSection, noteY, type Section } from '../lib/notebookSections'

interface Props {
  documentId: string
  onToast: (text: string) => void
  highlights: Highlight[]
  notes: StickyNote[]
  onGo: (h: Highlight) => void
  onGoNote: (n: StickyNote) => void
  onClose: () => void
}

type Sort = 'page' | 'newest'
type Item = { kind: 'hl'; v: Highlight } | { kind: 'note'; v: StickyNote }

const sectionOf = (it: Item) => (it.kind === 'hl' ? hlSection(it.v) : noteSection(it.v))
const yOf = (it: Item) => (it.kind === 'hl' ? hlY(it.v) : noteY(it.v))

function sortList(list: Item[], sort: Sort) {
  return [...list].sort((a, b) =>
    sort === 'page' ? a.v.page - b.v.page || yOf(a) - yOf(b) : b.v.created_at.localeCompare(a.v.created_at),
  )
}

function HighlightEntry({ h, onGo }: { h: Highlight; onGo: (h: Highlight) => void }) {
  return (
    <li>
      <button className={`nb-entry nb-${h.color}`} onClick={() => onGo(h)}>
        <span className="nb-text">{h.text}</span>
        {h.comment && (
          <span className="nb-comment">
            <Pin color={h.color} size={16} />
            {h.comment}
          </span>
        )}
        <span className="nb-meta">
          p. {h.page}
          {h.chapter && <> · {h.chapter}</>}
        </span>
      </button>
    </li>
  )
}

function NoteEntry({ n, onGo }: { n: StickyNote; onGo: (n: StickyNote) => void }) {
  return (
    <li>
      <button className={`nb-entry nb-note nb-note-${n.color}`} onClick={() => onGo(n)}>
        {n.header && <span className="nb-note-head">{n.header}</span>}
        {n.body && <span className="nb-text">{n.body}</span>}
        <span className="nb-meta">
          p. {n.page}
          {n.chapter && <> · {n.chapter}</>}
        </span>
      </button>
    </li>
  )
}

function SectionDot({ s }: { s: Section }) {
  return <span className={`nb-chip-dot ${s.kind === 'note' ? 'square' : ''}`} style={{ background: s.swatch }} />
}

/** This book's highlights and sticky notes, grouped by notebook section (BR-7.1, BR-7.7, BR-7.9). */
export default function NotebookPanel({ documentId, onToast, highlights, notes, onGo, onGoNote, onClose }: Props) {
  const [filter, setFilter] = useState<string>('all')
  const [sort, setSort] = useState<Sort>('page')

  // Only what has been saved: not highlights still saving, nor notes being written
  const items = useMemo<Item[]>(
    () => [
      ...highlights.filter((h) => !h.id.startsWith('tmp-')).map((v) => ({ kind: 'hl' as const, v })),
      ...notes.filter((n) => !/^(tmp|draft)-/.test(n.id)).map((v) => ({ kind: 'note' as const, v })),
    ],
    [highlights, notes],
  )
  const counts = useMemo(() => {
    const c: Record<string, number> = {}
    for (const it of items) c[sectionOf(it)] = (c[sectionOf(it)] ?? 0) + 1
    return c
  }, [items])

  const sections = SECTIONS.filter((s) => filter === 'all' || s.id === filter)
    .map((s) => ({ ...s, items: sortList(items.filter((it) => sectionOf(it) === s.id), sort) }))
    .filter((s) => s.items.length > 0)
  const firstNote = sections.find((s) => s.kind === 'note')

  const chip = (s: Section) => (
    <button
      key={s.id}
      className={filter === s.id ? 'on' : ''}
      onClick={() => setFilter(s.id)}
      aria-pressed={filter === s.id}
      aria-label={`${s.label} ${s.kind === 'note' ? 'notes' : 'highlights'}`}
      disabled={!counts[s.id]}
    >
      <SectionDot s={s} />
      {s.label}
      <span className="nb-chip-n">{counts[s.id] ?? 0}</span>
    </button>
  )

  return (
    <aside className="side-panel right notebook" aria-label="Notebook">
      <div className="sheet-handle" aria-hidden="true" />
      <div className="panel-head">
        <h3>
          Notebook <span className="nb-count">{items.length}</span>
        </h3>
        <span className="nb-head-actions">
          <ExportMenu documentId={documentId} onMessage={onToast} className="align-right compact" />
        </span>
        <button className="icon-btn" onClick={onClose} aria-label="Close notebook">
          <Icon name="close" size={20} />
        </button>
      </div>

      {items.length === 0 ? (
        <div className="nb-empty">
          <div className="nb-empty-dots" aria-hidden="true">
            {HIGHLIGHT_COLORS.map((c) => (
              <span key={c.id} style={{ background: c.swatch }} />
            ))}
          </div>
          <h4>Nothing here yet</h4>
          <p>
            Select some text on a page and pick a colour, or tap the note button in the toolbar to pin a sticky note.
            Each one lands here, in its section.
          </p>
        </div>
      ) : (
        <>
          <div className="nb-tools">
            <div className="nb-chips" role="group" aria-label="Show section">
              <button className={filter === 'all' ? 'on' : ''} onClick={() => setFilter('all')} aria-pressed={filter === 'all'}>
                All
              </button>
              {SECTIONS.filter((s) => s.kind === 'hl').map(chip)}
              <span className="chip-break" aria-hidden="true" />
              <span className="nb-chip-group">Notes</span>
              {SECTIONS.filter((s) => s.kind === 'note').map(chip)}
            </div>
            <label className="nb-sort">
              Sort
              <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                <option value="page">By page</option>
                <option value="newest">Newest first</option>
              </select>
            </label>
          </div>

          <div className="nb-sections">
            {sections.map((s) => (
              <section key={s.id} className="nb-section">
                {s === firstNote && <div className="nb-group">Sticky notes</div>}
                <h4>
                  <SectionDot s={s} />
                  {s.label}
                  <span className="nb-section-n">{s.items.length}</span>
                </h4>
                <ul>
                  {s.items.map((it) =>
                    it.kind === 'hl' ? (
                      <HighlightEntry key={it.v.id} h={it.v} onGo={onGo} />
                    ) : (
                      <NoteEntry key={it.v.id} n={it.v} onGo={onGoNote} />
                    ),
                  )}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}
    </aside>
  )
}
