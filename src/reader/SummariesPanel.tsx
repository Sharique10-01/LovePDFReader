import { useEffect, useMemo, useRef, useState } from 'react'
import Icon from '../components/Icon'
import Markdown from '../components/Markdown'
import type { TocItem } from '../lib/pdf'
import {
  CUSTOM_ORDER,
  createSummary,
  deleteSummary,
  listSummaries,
  edited,
  updateSummary,
  type Summary,
  type SummaryPatch,
} from '../lib/summaries'
import { toggleBold, toggleBullets, toggleHeading, type TextState } from '../lib/markdownEdit'

interface Props {
  documentId: string
  /** Open this summary straight away, e.g. when coming from the Notebook page */
  initialOpenId?: string | null
  onOpened?: (s: Summary) => void
  toc: TocItem[] | null
  numPages: number
  currentPage: number
  onGo: (page: number) => void
  onClose: () => void
  onToast: (text: string) => void
}

/** One line in the list: a chapter from the contents (written or not), or one the user added. */
interface Entry {
  key: string
  kind: 'chapter' | 'concept'
  title: string
  start: number | null
  end: number | null
  row: Summary | null
  /** Position in the book's contents, for chapters that come from it */
  tocIndex: number | null
}

const pagesLabel = (s: number | null, e: number | null) =>
  s == null ? null : e != null && e !== s ? `pp. ${s}–${e}` : `p. ${s}`

/** First words of the summary, without its formatting marks. */
const snippet = (md: string) =>
  md
    .split('\n')
    .map((l) => l.replace(/^(#+|-|\*) /, '').replace(/\*\*/g, '').trim())
    .filter(Boolean)
    .join(' · ')

const written = (e: Entry) => !!e.row && e.row.content.trim() !== ''

/** The user's chapter and concept summaries for this book (BRD 9, BR-8.6). */
export default function SummariesPanel({ documentId, initialOpenId, onOpened, toc, numPages, currentPage, onGo, onClose, onToast }: Props) {
  const [rows, setRows] = useState<Summary[] | null>(null)
  const [error, setError] = useState(false)
  const [openKey, setOpenKey] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)

  useEffect(() => {
    let cancelled = false
    listSummaries(documentId)
      .then((r) => !cancelled && setRows(r))
      .catch(() => !cancelled && setError(true))
    return () => {
      cancelled = true
    }
  }, [documentId])

  const { chapters, concepts } = useMemo(() => {
    const list = rows ?? []
    const top = (toc ?? []).filter((t) => t.page)
    const fromToc: Entry[] = top.map((t, i) => {
      const row = list.find((r) => r.kind === 'chapter' && r.sort_order === i) ?? null
      const nextPage = top[i + 1]?.page
      return {
        key: `toc-${i}`,
        kind: 'chapter',
        title: row?.title ?? t.title,
        start: row ? row.start_page : t.page,
        end: row ? row.end_page : nextPage ? Math.max(t.page!, nextPage - 1) : numPages || null,
        row,
        tocIndex: i,
      }
    })
    const own = (kind: Entry['kind']): Entry[] =>
      list
        .filter((r) => r.kind === kind && (kind === 'concept' || r.sort_order >= CUSTOM_ORDER || r.sort_order >= top.length))
        .map((r) => ({ key: r.id, kind, title: r.title, start: r.start_page, end: r.end_page, row: r, tocIndex: null }))
    const chapters = [...fromToc, ...own('chapter')].sort(
      (a, b) => (a.start ?? Infinity) - (b.start ?? Infinity) || (a.tocIndex ?? 1e9) - (b.tocIndex ?? 1e9),
    )
    return { chapters, concepts: own('concept') }
  }, [rows, toc, numPages])

  // Coming from the Notebook page: open that summary once everything is loaded
  const opened = useRef(false)
  useEffect(() => {
    if (opened.current || !initialOpenId || !rows || toc === null) return
    opened.current = true
    const row = rows.find((r) => r.id === initialOpenId)
    if (!row) return
    const tocCount = toc.filter((t) => t.page).length
    setOpenKey(row.kind === 'chapter' && row.sort_order < tocCount ? `toc-${row.sort_order}` : row.id)
    onOpened?.(row)
  }, [initialOpenId, rows, toc, onOpened])

  const current = useMemo(() => {
    let found: Entry | null = null
    for (const c of chapters) if (c.start != null && c.start <= currentPage && (c.end ?? Infinity) >= currentPage) found = c
    return found
  }, [chapters, currentPage])

  const all = [...chapters, ...concepts]
  const open = all.find((e) => e.key === openKey) ?? null
  const nWritten = all.filter(written).length

  const upsertRow = (r: Summary) => setRows((list) => [...(list ?? []).filter((x) => x.id !== r.id), r])
  const dropRow = (id: string) => setRows((list) => (list ?? []).filter((x) => x.id !== id))

  const add = async (title: string, kind: Entry['kind']) => {
    const order = Math.max(CUSTOM_ORDER - 1, ...(rows ?? []).map((r) => r.sort_order)) + 1
    try {
      const row = await createSummary({
        document_id: documentId,
        kind,
        title,
        start_page: kind === 'chapter' ? currentPage : null,
        end_page: null,
        content: '',
        sort_order: order,
      })
      upsertRow(row)
      setAdding(false)
      setOpenKey(row.id)
    } catch {
      onToast(`Couldn't add that ${kind}. Check your connection and try again.`)
    }
  }

  return (
    <aside className="side-panel right summaries" aria-label="Summaries">
      <div className="sheet-handle" aria-hidden="true" />
      {open ? (
        <SummaryEditor
          key={open.key}
          entry={open}
          documentId={documentId}
          numPages={numPages}
          onSaved={upsertRow}
          onRemoved={(id) => {
            dropRow(id)
            if (open.tocIndex == null) setOpenKey(null)
          }}
          onBack={() => setOpenKey(null)}
          onClose={onClose}
          onGo={onGo}
          onToast={onToast}
        />
      ) : (
        <>
          <div className="panel-head">
            <h3>
              Summaries {rows && all.length > 0 && <span className="nb-count">{`${nWritten}/${all.length}`}</span>}
            </h3>
            <button className="icon-btn" onClick={onClose} aria-label="Close summaries">
              <Icon name="close" size={20} />
            </button>
          </div>

          {error ? (
            <p className="sm-msg">Couldn't load your summaries. Check your connection and reopen this panel.</p>
          ) : rows === null || toc === null ? (
            <p className="sm-msg">Loading…</p>
          ) : (
            <div className="sm-body">
              {adding ? (
                <AddForm onAdd={add} onCancel={() => setAdding(false)} />
              ) : (
                <button className="sm-add" onClick={() => setAdding(true)}>
                  <Icon name="plus" size={16} /> Add chapter or concept
                </button>
              )}

              {all.length === 0 && (
                <div className="nb-empty">
                  <h4>No chapters yet</h4>
                  <p>This book has no contents to start from. Add a chapter or a concept, then write about it in your own words.</p>
                </div>
              )}

              {chapters.length > 0 && <List title="Chapters" items={chapters} current={current} onOpen={setOpenKey} />}
              {concepts.length > 0 && <List title="Concepts" items={concepts} current={null} onOpen={setOpenKey} />}
            </div>
          )}
        </>
      )}
    </aside>
  )
}

function List({
  title,
  items,
  current,
  onOpen,
}: {
  title: string
  items: Entry[]
  current: Entry | null
  onOpen: (key: string) => void
}) {
  return (
    <section className="sm-group">
      <h4 className="sm-group-title">{title}</h4>
      <ul>
        {items.map((e) => {
          const isWritten = written(e)
          const pages = pagesLabel(e.start, e.end)
          return (
            <li key={e.key}>
              <button className={`sm-item ${isWritten ? 'written' : ''}`} onClick={() => onOpen(e.key)}>
                <span className="sm-item-top">
                  <span className="sm-item-title">{e.title}</span>
                  {e === current && <span className="sm-here">You're here</span>}
                </span>
                {isWritten && <span className="sm-snippet">{snippet(e.row!.content)}</span>}
                <span className="sm-meta">
                  {[pages, isWritten ? `Edited ${edited(e.row!.updated_at)}` : 'Not written'].filter(Boolean).join(' · ')}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function AddForm({ onAdd, onCancel }: { onAdd: (title: string, kind: Entry['kind']) => Promise<void>; onCancel: () => void }) {
  const [title, setTitle] = useState('')
  const [kind, setKind] = useState<Entry['kind']>('concept')
  const [busy, setBusy] = useState(false)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim() || busy) return
    setBusy(true)
    await onAdd(title.trim(), kind)
    setBusy(false)
  }
  return (
    <form className="sm-addform" onSubmit={submit} onKeyDown={(e) => e.key === 'Escape' && onCancel()}>
      <div className="r-segmented sm-kind" role="group" aria-label="Kind">
        {(['concept', 'chapter'] as const).map((k) => (
          <button key={k} type="button" className={kind === k ? 'on' : ''} aria-pressed={kind === k} onClick={() => setKind(k)}>
            {k === 'concept' ? 'Concept' : 'Chapter'}
          </button>
        ))}
      </div>
      <input
        className="sm-input"
        placeholder={kind === 'concept' ? 'Concept name, e.g. Working memory' : 'Chapter name'}
        value={title}
        maxLength={140}
        autoFocus
        onChange={(e) => setTitle(e.target.value)}
        aria-label="Name"
      />
      <div className="sm-row-end">
        <button type="button" className="btn small" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn primary small" disabled={!title.trim() || busy}>
          Add
        </button>
      </div>
    </form>
  )
}

type Status = 'idle' | 'saving' | 'saved' | 'error'

function SummaryEditor({
  entry,
  documentId,
  numPages,
  onSaved,
  onRemoved,
  onBack,
  onClose,
  onGo,
  onToast,
}: {
  entry: Entry
  documentId: string
  numPages: number
  onSaved: (r: Summary) => void
  onRemoved: (id: string) => void
  onBack: () => void
  onClose: () => void
  onGo: (page: number) => void
  onToast: (text: string) => void
}) {
  const [title, setTitle] = useState(entry.title)
  const [start, setStart] = useState(entry.start == null ? '' : String(entry.start))
  const [end, setEnd] = useState(entry.end == null ? '' : String(entry.end))
  const [content, setContent] = useState(entry.row?.content ?? '')
  const [mode, setMode] = useState<'view' | 'edit'>(entry.row?.content.trim() ? 'view' : 'edit')
  const [status, setStatus] = useState<Status>('idle')
  const [updatedAt, setUpdatedAt] = useState(entry.row?.updated_at ?? null)
  const [confirming, setConfirming] = useState(false)
  const textRef = useRef<HTMLTextAreaElement>(null)

  // Latest values and the saved row, for saving from timers and on leaving
  const row = useRef<Summary | null>(entry.row)
  const latest = useRef({ title, start, end, content })
  latest.current = { title, start, end, content }
  const dirty = useRef(false)
  const inFlight = useRef<Promise<void> | null>(null)
  const timer = useRef<number | undefined>(undefined)

  const toPage = (v: string) => {
    const n = Math.round(Number(v))
    return v.trim() && Number.isFinite(n) ? Math.min(Math.max(1, n), numPages || n) : null
  }

  const save = async (): Promise<void> => {
    if (inFlight.current) {
      await inFlight.current
      if (!dirty.current) return
    }
    if (!dirty.current) return
    dirty.current = false
    const v = latest.current
    const s = toPage(v.start)
    const e = toPage(v.end)
    const patch: SummaryPatch = {
      title: v.title.trim() || row.current?.title || entry.title,
      start_page: s,
      end_page: s != null && e != null && e < s ? s : e,
      content: v.content,
    }
    setStatus('saving')
    const run = (async () => {
      try {
        if (row.current) {
          const at = await updateSummary(row.current.id, patch)
          row.current = { ...row.current, ...patch, updated_at: at }
        } else {
          row.current = await createSummary({
            document_id: documentId,
            kind: entry.kind,
            sort_order: entry.tocIndex ?? CUSTOM_ORDER,
            title: patch.title!,
            start_page: patch.start_page ?? null,
            end_page: patch.end_page ?? null,
            content: patch.content ?? '',
          })
        }
        onSaved(row.current)
        setUpdatedAt(row.current.updated_at)
        setStatus(dirty.current ? 'saving' : 'saved')
      } catch {
        dirty.current = true
        setStatus('error')
        window.clearTimeout(timer.current)
        timer.current = window.setTimeout(() => void save(), 3000) // keep trying (BR-8.6)
      }
    })()
    inFlight.current = run
    await run
    inFlight.current = null
  }

  const change = <T,>(set: (v: T) => void) => (v: T) => {
    set(v)
    dirty.current = true
    setStatus((st) => (st === 'error' ? st : 'idle'))
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => void save(), 800)
  }
  const onTitle = change(setTitle)
  const onStart = change(setStart)
  const onEnd = change(setEnd)
  const onContent = change(setContent)

  // Leaving the editor (back, close, page change) saves what's left
  useEffect(
    () => () => {
      window.clearTimeout(timer.current)
      if (dirty.current) void save()
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  const leave = (then: () => void) => {
    window.clearTimeout(timer.current)
    if (dirty.current) void save()
    then()
  }

  const format = (fn: (s: TextState) => TextState) => {
    const ta = textRef.current
    if (!ta) return
    const r = fn({ value: content, start: ta.selectionStart, end: ta.selectionEnd })
    onContent(r.value)
    window.setTimeout(() => {
      ta.focus()
      ta.setSelectionRange(r.start, r.end)
    }, 0)
  }

  const remove = async () => {
    setConfirming(false)
    window.clearTimeout(timer.current)
    dirty.current = false
    const r = row.current
    if (!r) {
      onBack()
      return
    }
    try {
      await deleteSummary(r.id)
      row.current = null
      onRemoved(r.id)
      if (entry.tocIndex != null) {
        // A contents chapter stays, just empty again
        setContent('')
        setTitle(entry.tocIndex != null ? entry.title : title)
        setUpdatedAt(null)
        setStatus('idle')
        setMode('edit')
      }
      onToast(entry.tocIndex != null ? 'Summary cleared' : `${entry.kind === 'concept' ? 'Concept' : 'Chapter'} removed`)
    } catch {
      onToast("Couldn't remove it. Try again.")
    }
  }

  const s = toPage(start)
  const statusText =
    status === 'saving' ? 'Saving…' : status === 'saved' ? 'Saved' : status === 'error' ? "Couldn't save, retrying…" : ''
  const canRemove = !!row.current || entry.tocIndex == null

  return (
    <div className="sm-editor">
      <div className="panel-head sm-head">
        <button className="sm-back" onClick={() => leave(onBack)}>
          <Icon name="chevronLeft" size={18} /> Summaries
        </button>
        <span className={`sm-status ${status}`} role="status">
          {statusText}
        </span>
        <button className="icon-btn" onClick={() => leave(onClose)} aria-label="Close summaries">
          <Icon name="close" size={20} />
        </button>
      </div>

      <div className="sm-editor-body">
        <span className="sm-kind-label">{entry.kind === 'concept' ? 'Concept' : 'Chapter'}</span>
        {mode === 'edit' ? (
          <input
            className="sm-input sm-title-input"
            value={title}
            onChange={(e) => onTitle(e.target.value)}
            maxLength={140}
            aria-label="Title"
          />
        ) : (
          <h2 className="sm-title">{title}</h2>
        )}

        <div className="sm-pages">
          {mode === 'edit' ? (
            <>
              <label>
                Pages
                <input
                  className="sm-input sm-page"
                  inputMode="numeric"
                  value={start}
                  placeholder="from"
                  onChange={(e) => onStart(e.target.value.replace(/\D/g, ''))}
                  aria-label="First page"
                />
              </label>
              <span>–</span>
              <input
                className="sm-input sm-page"
                inputMode="numeric"
                value={end}
                placeholder="to"
                onChange={(e) => onEnd(e.target.value.replace(/\D/g, ''))}
                aria-label="Last page"
              />
            </>
          ) : (
            pagesLabel(s, toPage(end)) && <span className="sm-meta">{pagesLabel(s, toPage(end))}</span>
          )}
          {s != null && (
            <button className="sm-link" onClick={() => onGo(s)}>
              Go to page {s}
            </button>
          )}
        </div>
        {updatedAt && <span className="sm-meta">Edited {edited(updatedAt)}</span>}

        {mode === 'edit' ? (
          <>
            <div className="sm-toolbar" role="toolbar" aria-label="Formatting">
              <button onMouseDown={(e) => e.preventDefault()} onClick={() => format(toggleHeading)} title="Heading">
                <span className="sm-tb-h">H</span> Heading
              </button>
              <button onMouseDown={(e) => e.preventDefault()} onClick={() => format(toggleBold)} title="Bold (Ctrl+B)">
                <strong>B</strong> Bold
              </button>
              <button onMouseDown={(e) => e.preventDefault()} onClick={() => format(toggleBullets)} title="Bullet list">
                <span className="sm-tb-dot">•</span> List
              </button>
            </div>
            <textarea
              ref={textRef}
              className="sm-input sm-text"
              value={content}
              placeholder={'Write the key ideas in your own words.\n\n## A heading\n- a point\n- **an important** point'}
              onChange={(e) => onContent(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
                  e.preventDefault()
                  format(toggleBold)
                } else if (e.key === 'Escape' && content.trim()) {
                  e.preventDefault()
                  setMode('view')
                }
              }}
              autoFocus={!entry.row?.content.trim()}
              aria-label="Summary"
            />
          </>
        ) : (
          <Markdown text={content} className="sm-md" />
        )}

        <div className="sm-actions">
          {confirming ? (
            <span className="sm-confirm">
              {entry.tocIndex != null ? 'Clear this summary?' : 'Remove this and its summary?'}
              <button className="btn small danger" onClick={remove}>
                {entry.tocIndex != null ? 'Clear' : 'Remove'}
              </button>
              <button className="btn small" onClick={() => setConfirming(false)}>
                Keep
              </button>
            </span>
          ) : (
            <>
              {canRemove && (
                <button className="sm-link danger" onClick={() => setConfirming(true)}>
                  <Icon name="trash" size={15} /> {entry.tocIndex != null ? 'Clear' : 'Remove'}
                </button>
              )}
              <span className="sm-spacer" />
              {mode === 'edit' ? (
                <button
                  className="btn primary small"
                  onClick={() => {
                    window.clearTimeout(timer.current)
                    void save()
                    setMode('view')
                  }}
                  disabled={!content.trim()}
                >
                  Done
                </button>
              ) : (
                <button className="btn small" onClick={() => setMode('edit')}>
                  <Icon name="edit" size={15} /> Edit
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
