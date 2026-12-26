import type { TocItem } from '../lib/pdf'
import Icon from '../components/Icon'

interface Props {
  toc: TocItem[] | null
  currentPage: number
  onGo: (page: number) => void
  onClose: () => void
}

/** The chapter that contains the current page: the last entry starting on or before it. */
function currentEntry(items: TocItem[], page: number): TocItem | null {
  let found: TocItem | null = null
  const walk = (list: TocItem[]) => {
    for (const it of list) {
      if (it.page && it.page <= page && (!found || it.page >= (found.page ?? 0))) found = it
      walk(it.items)
    }
  }
  walk(items)
  return found
}

function TocList({
  items,
  current,
  onGo,
  depth,
}: {
  items: TocItem[]
  current: TocItem | null
  onGo: (p: number) => void
  depth: number
}) {
  return (
    <ul className="toc-list">
      {items.map((item, i) => (
        <li key={i}>
          <button
            className={`toc-item ${item === current ? 'current' : ''} ${depth === 0 ? 'top' : ''}`}
            style={{ paddingLeft: 16 + depth * 16 }}
            disabled={item.page == null}
            aria-current={item === current ? 'true' : undefined}
            onClick={() => item.page && onGo(item.page)}
          >
            <span className="toc-title">{item.title}</span>
            {item.page && <span className="toc-page">{item.page}</span>}
          </button>
          {item.items.length > 0 && <TocList items={item.items} current={current} onGo={onGo} depth={depth + 1} />}
        </li>
      ))}
    </ul>
  )
}

export default function TocPanel({ toc, currentPage, onGo, onClose }: Props) {
  const current = toc ? currentEntry(toc, currentPage) : null
  return (
    <aside className="side-panel left" aria-label="Contents">
      <div className="sheet-handle" aria-hidden="true" />
      <div className="panel-head">
        <h3>Contents</h3>
        <button className="icon-btn" onClick={onClose} aria-label="Close contents">
          <Icon name="close" size={20} />
        </button>
      </div>
      {toc === null ? (
        <p className="panel-note pad">Loading…</p>
      ) : toc.length === 0 ? (
        <p className="panel-note pad">This PDF has no table of contents. Tap the page number to jump to a page.</p>
      ) : (
        <TocList items={toc} current={current} onGo={onGo} depth={0} />
      )}
    </aside>
  )
}
