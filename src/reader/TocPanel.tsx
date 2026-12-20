import type { TocItem } from '../lib/pdf'

interface Props {
  toc: TocItem[] | null
  currentPage: number
  onGo: (page: number) => void
  onClose: () => void
}

function TocList({ items, currentPage, onGo, depth }: { items: TocItem[]; currentPage: number; onGo: (p: number) => void; depth: number }) {
  return (
    <ul className="toc-list">
      {items.map((item, i) => (
        <li key={i}>
          <button
            className={`toc-item ${item.page === currentPage ? 'current' : ''}`}
            style={{ paddingLeft: 12 + depth * 14 }}
            disabled={item.page == null}
            onClick={() => item.page && onGo(item.page)}
          >
            <span>{item.title}</span>
            {item.page && <span className="muted small">{item.page}</span>}
          </button>
          {item.items.length > 0 && <TocList items={item.items} currentPage={currentPage} onGo={onGo} depth={depth + 1} />}
        </li>
      ))}
    </ul>
  )
}

export default function TocPanel({ toc, currentPage, onGo, onClose }: Props) {
  return (
    <aside className="side-panel left">
      <div className="panel-head">
        <h3>Contents</h3>
        <button className="icon-btn" onClick={onClose} aria-label="Close contents">
          ✕
        </button>
      </div>
      {toc === null ? (
        <p className="muted small pad">Loading…</p>
      ) : toc.length === 0 ? (
        <p className="muted small pad">This PDF has no table of contents. Use the page number box to jump.</p>
      ) : (
        <TocList items={toc} currentPage={currentPage} onGo={onGo} depth={0} />
      )}
    </aside>
  )
}
