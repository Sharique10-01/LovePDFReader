import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import Icon from '../components/Icon'
import Markdown from '../components/Markdown'
import { exportDate, isEmpty, loadBookNotebook, pagesText, type BookNotebook } from '../lib/exportNotebook'
import './print.css'

/** A print-ready revision sheet of one book's notebook (BR-9.5). */
export default function PrintSheet() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [nb, setNb] = useState<BookNotebook | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    if (!id) return
    let cancelled = false
    loadBookNotebook(id)
      .then((x) => {
        if (cancelled) return
        setNb(x)
        document.title = `${x.title}: revision sheet`
      })
      .catch(() => !cancelled && setError(true))
    return () => {
      cancelled = true
    }
  }, [id])

  const back = () => (window.history.length > 1 ? navigate(-1) : navigate('/notebook'))

  return (
    <div className="print-page">
      <div className="print-bar no-print">
        <button className="btn" onClick={back}>
          <Icon name="chevronLeft" size={18} /> Back
        </button>
        <button className="btn primary" onClick={() => window.print()} disabled={!nb}>
          Print or save as PDF
        </button>
      </div>

      {error ? (
        <p className="print-msg">Couldn't load this notebook. Check your connection and reload.</p>
      ) : !nb ? (
        <p className="print-msg">Preparing your revision sheet…</p>
      ) : (
        <article className="sheet">
          <header className="sheet-head">
            <p className="sheet-kicker">Revision sheet</p>
            <h1>{nb.title}</h1>
            <p className="sheet-date">Exported {exportDate(nb.exportedAt)}</p>
          </header>

          {isEmpty(nb) && <p className="print-msg">Nothing in this notebook yet.</p>}

          {nb.summaries.length > 0 && (
            <section className="sheet-sec">
              <h2>Summaries</h2>
              {nb.summaries.map((s) => (
                <div key={s.id} className="sheet-sum">
                  <h3>
                    {s.kind === 'concept' && <span className="sheet-tag">Concept</span>}
                    {s.title}
                    {s.start_page != null && <span className="sheet-pages">{pagesText(s.start_page, s.end_page)}</span>}
                  </h3>
                  <Markdown text={s.content} className="sheet-md" />
                </div>
              ))}
            </section>
          )}

          {nb.highlights.length > 0 && (
            <section className="sheet-sec">
              <h2>Highlights</h2>
              {nb.highlights.map((sec) => (
                <div key={sec.id} className="sheet-group">
                  <h3>
                    <span className="sheet-dot" style={{ background: sec.swatch }} />
                    {sec.label} <span className="sheet-count">{sec.items.length}</span>
                  </h3>
                  {sec.items.map((h) => (
                    <div key={h.id} className="sheet-item" style={{ borderColor: sec.swatch }}>
                      <blockquote>{h.text}</blockquote>
                      {h.comment && <p className="sheet-comment">{h.comment}</p>}
                      <p className="sheet-meta">
                        p. {h.page}
                        {h.chapter && <> · {h.chapter}</>}
                      </p>
                    </div>
                  ))}
                </div>
              ))}
            </section>
          )}

          {nb.notes.length > 0 && (
            <section className="sheet-sec">
              <h2>Sticky notes</h2>
              {nb.notes.map((sec) => (
                <div key={sec.id} className="sheet-group">
                  <h3>
                    <span className="sheet-dot square" style={{ background: sec.swatch }} />
                    {sec.label} <span className="sheet-count">{sec.items.length}</span>
                  </h3>
                  {sec.items.map((n) => (
                    <div key={n.id} className="sheet-item note" style={{ borderColor: sec.swatch }}>
                      <p className="sheet-note-head">{n.header || 'Note'}</p>
                      {n.body && <p className="sheet-note-body">{n.body}</p>}
                      <p className="sheet-meta">
                        p. {n.page}
                        {n.chapter && <> · {n.chapter}</>}
                      </p>
                    </div>
                  ))}
                </div>
              ))}
            </section>
          )}
        </article>
      )}
    </div>
  )
}
