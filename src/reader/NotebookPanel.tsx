import { useMemo, useState } from 'react'
import Icon from '../components/Icon'
import Pin from './Pin'
import { HIGHLIGHT_COLORS, type Highlight, type HighlightColor } from '../lib/highlightColors'

interface Props {
  highlights: Highlight[]
  onGo: (h: Highlight) => void
  onClose: () => void
}

type Sort = 'page' | 'newest'

function sortList(list: Highlight[], sort: Sort) {
  return [...list].sort((a, b) =>
    sort === 'page'
      ? a.page - b.page || (a.rects[0]?.y ?? 0) - (b.rects[0]?.y ?? 0)
      : b.created_at.localeCompare(a.created_at),
  )
}

function Entry({ h, onGo }: { h: Highlight; onGo: (h: Highlight) => void }) {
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

/** This book's highlights, grouped by notebook section (BR-7.1, BR-7.7). */
export default function NotebookPanel({ highlights, onGo, onClose }: Props) {
  const [filter, setFilter] = useState<HighlightColor | 'all'>('all')
  const [sort, setSort] = useState<Sort>('page')

  const saved = useMemo(() => highlights.filter((h) => !h.id.startsWith('tmp-')), [highlights])
  const counts = useMemo(() => {
    const c: Record<string, number> = {}
    for (const h of saved) c[h.color] = (c[h.color] ?? 0) + 1
    return c
  }, [saved])

  const sections = HIGHLIGHT_COLORS.filter((c) => filter === 'all' || c.id === filter)
    .map((c) => ({ ...c, items: sortList(saved.filter((h) => h.color === c.id), sort) }))
    .filter((s) => s.items.length > 0)

  return (
    <aside className="side-panel right notebook" aria-label="Notebook">
      <div className="sheet-handle" aria-hidden="true" />
      <div className="panel-head">
        <h3>
          Notebook <span className="nb-count">{saved.length}</span>
        </h3>
        <button className="icon-btn" onClick={onClose} aria-label="Close notebook">
          <Icon name="close" size={20} />
        </button>
      </div>

      {saved.length === 0 ? (
        <div className="nb-empty">
          <div className="nb-empty-dots" aria-hidden="true">
            {HIGHLIGHT_COLORS.map((c) => (
              <span key={c.id} style={{ background: c.swatch }} />
            ))}
          </div>
          <h4>No highlights yet</h4>
          <p>Select some text on a page, then pick a colour. It lands here, in its section.</p>
        </div>
      ) : (
        <>
          <div className="nb-tools">
            <div className="nb-chips" role="group" aria-label="Show section">
              <button className={filter === 'all' ? 'on' : ''} onClick={() => setFilter('all')} aria-pressed={filter === 'all'}>
                All
              </button>
              {HIGHLIGHT_COLORS.map((c) => (
                <button
                  key={c.id}
                  className={filter === c.id ? 'on' : ''}
                  onClick={() => setFilter(c.id)}
                  aria-pressed={filter === c.id}
                  disabled={!counts[c.id]}
                >
                  <span className="nb-chip-dot" style={{ background: c.swatch }} />
                  {c.label}
                  <span className="nb-chip-n">{counts[c.id] ?? 0}</span>
                </button>
              ))}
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
                <h4>
                  <span className="nb-chip-dot" style={{ background: s.swatch }} />
                  {s.label}
                  <span className="nb-section-n">{s.items.length}</span>
                </h4>
                <ul>
                  {s.items.map((h) => (
                    <Entry key={h.id} h={h} onGo={onGo} />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}
    </aside>
  )
}
