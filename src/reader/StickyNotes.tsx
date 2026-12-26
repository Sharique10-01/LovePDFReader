import { useLayoutEffect, useRef, useState } from 'react'
import Icon from '../components/Icon'
import { NOTE_COLORS, cardWidth, noteColorLabel, type NoteColor, type NotePoint, type StickyNote } from '../lib/noteColors'
import DotPin from './DotPin'

export interface NoteFields {
  color: NoteColor
  header: string
  body: string
}

export interface NoteHandlers {
  onOpen: (n: StickyNote) => void
  onFold: (n: StickyNote) => void
  onEdit: (n: StickyNote) => void
  onSave: (n: StickyNote, f: NoteFields) => void
  onCancel: (n: StickyNote) => void
  onDelete: (n: StickyNote) => void
  onColor: (n: StickyNote, c: NoteColor) => void
  onMove: (n: StickyNote, pos: NotePoint) => void
  onMovePin: (n: StickyNote, anchor: NotePoint) => void
}

interface Props extends NoteHandlers {
  notes: StickyNote[]
  pageW: number
  pageH: number
  editingId: string | null
  /** A note to draw attention to, e.g. after opening it from the notebook */
  flashId?: string | null
}

const PIN_SIZE = 28
const MARGIN = 4

const isDraft = (n: StickyNote) => n.id.startsWith('draft-')
const busy = (n: StickyNote) => n.id.startsWith('tmp-')
const stop = (e: React.SyntheticEvent) => e.stopPropagation()

/**
 * Sticky notes on one page (BRD 7): a pin at the exact point, a folded tab beside it,
 * or an open card joined to the pin by a leader line.
 */
export default function StickyNotes({ notes, pageW, pageH, editingId, flashId, ...h }: Props) {
  // While a pin is being dragged, its note is drawn at the pointer (BR-6.11)
  const [pinDrag, setPinDrag] = useState<{ id: string; anchor: NotePoint } | null>(null)
  const dragFrom = useRef<{ x: number; y: number; pointer: number; moved: boolean; anchor?: NotePoint } | null>(null)

  if (!notes.length) return null

  const pinDown = (e: React.PointerEvent, n: StickyNote) => {
    if (busy(n) || e.button !== 0) return
    e.stopPropagation()
    dragFrom.current = { x: e.clientX, y: e.clientY, pointer: e.pointerId, moved: false }
    ;(e.currentTarget as Element).setPointerCapture(e.pointerId)
  }
  const pinMove = (e: React.PointerEvent, n: StickyNote) => {
    const d = dragFrom.current
    if (!d || d.pointer !== e.pointerId) return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    if (!d.moved && Math.hypot(dx, dy) < 5) return
    d.moved = true
    d.anchor = {
      x: Math.min(1, Math.max(0, n.anchor.x + dx / pageW)),
      y: Math.min(1, Math.max(0, n.anchor.y + dy / pageH)),
    }
    setPinDrag({ id: n.id, anchor: d.anchor })
  }
  const pinUp = (e: React.PointerEvent, n: StickyNote) => {
    const d = dragFrom.current
    if (!d || d.pointer !== e.pointerId) return
    dragFrom.current = null
    setPinDrag(null)
    if (d.moved && d.anchor) h.onMovePin(n, d.anchor)
    else if (e.type === 'pointerup' && n.folded && n.id !== editingId) h.onOpen(n) // a tap opens it
  }

  return (
    <div className="note-layer">
      {notes.map((orig) => {
        const n = pinDrag?.id === orig.id ? { ...orig, anchor: pinDrag.anchor } : orig
        const open = !n.folded || n.id === editingId
        const ax = n.anchor.x * pageW
        const ay = n.anchor.y * pageH
        return (
          <div key={n.id} className={`note-wrap ${flashId === n.id ? 'flash' : ''}`} data-note={n.id}>
            {open ? (
              <NoteCard key={n.id === editingId ? 'edit' : 'view'} note={n} pageW={pageW} pageH={pageH} editing={n.id === editingId} {...h} />
            ) : (
              <button
                className={`note-tab note-${n.color}`}
                // Always hangs to the left so the pin is on its top-right corner; narrower near the page edge
                style={{ left: ax, top: ay, maxWidth: Math.max(48, Math.min(132, ax + 5)) }}
                onClick={(e) => {
                  stop(e)
                  if (!busy(n)) h.onOpen(n)
                }}
                title="Open note"
              >
                {n.header || n.body || 'Note'}
              </button>
            )}
            {/* Folded: the pin itself marks the point. Open: the pin is on the card and a dot marks the point. */}
            <button
              className={`${open ? 'note-point' : 'note-pin'} note-${n.color} ${pinDrag?.id === n.id ? 'dragging' : ''}`}
              style={{ left: ax, top: ay }}
              title={open ? 'Drag to move the point' : 'Tap to open · drag to move the pin'}
              aria-label={
                open ? "Move the note's point" : `${noteColorLabel(n.color)} note${n.header ? `: ${n.header}` : ''}`
              }
              onPointerDown={(e) => pinDown(e, orig)}
              onPointerMove={(e) => pinMove(e, orig)}
              onPointerUp={(e) => pinUp(e, orig)}
              onPointerCancel={(e) => pinUp(e, orig)}
              onClick={(e) => {
                stop(e)
                // Keyboard (Enter/Space) has no pointer events: open it here
                if (e.detail === 0 && !busy(n) && n.folded && n.id !== editingId) h.onOpen(n)
              }}
            >
              {!open && <DotPin color={n.color} size={PIN_SIZE} />}
            </button>
          </div>
        )
      })}
    </div>
  )
}

function NoteCard({
  note: n,
  pageW,
  pageH,
  editing,
  ...h
}: { note: StickyNote; pageW: number; pageH: number; editing: boolean } & NoteHandlers) {
  const ref = useRef<HTMLDivElement>(null)
  const [cardH, setCardH] = useState(160)
  const [drag, setDrag] = useState<{ dx: number; dy: number } | null>(null)
  const dragStart = useRef<{ x: number; y: number; id: number } | null>(null)
  const [draft, setDraft] = useState<NoteFields>({ color: n.color, header: n.header, body: n.body })

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => setCardH(el.offsetHeight))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const w = cardWidth(pageW)
  const place = (dx: number, dy: number) => ({
    left: Math.max(MARGIN, Math.min(n.note_pos.x * pageW + dx, pageW - w - MARGIN)),
    top: Math.max(MARGIN, Math.min(n.note_pos.y * pageH + dy, pageH - cardH - MARGIN)),
  })
  const { left, top } = place(drag?.dx ?? 0, drag?.dy ?? 0)

  // Leader line from the nearest edge of the card to the pin (BR-6.10)
  const ax = n.anchor.x * pageW
  const ay = n.anchor.y * pageH
  const lx = Math.max(left, Math.min(ax, left + w))
  const ly = Math.max(top, Math.min(ay, top + cardH))
  const showLine = Math.hypot(ax - lx, ay - ly) > 6

  // Drag by the top strip (BR-6.11)
  const onDown = (e: React.PointerEvent) => {
    if ((e.target as Element).closest('button') || busy(n)) return
    e.preventDefault()
    e.stopPropagation()
    dragStart.current = { x: e.clientX, y: e.clientY, id: e.pointerId }
    ;(e.currentTarget as Element).setPointerCapture(e.pointerId)
    setDrag({ dx: 0, dy: 0 })
  }
  const onMove = (e: React.PointerEvent) => {
    const s = dragStart.current
    if (!s || s.id !== e.pointerId) return
    setDrag({ dx: e.clientX - s.x, dy: e.clientY - s.y })
  }
  const onUp = (e: React.PointerEvent) => {
    const s = dragStart.current
    if (!s || s.id !== e.pointerId) return
    dragStart.current = null
    const dx = e.clientX - s.x
    const dy = e.clientY - s.y
    setDrag(null)
    if (Math.hypot(dx, dy) < 3) return
    const p = place(dx, dy)
    h.onMove(n, { x: p.left / pageW, y: p.top / pageH })
  }

  const empty = !draft.header.trim() && !draft.body.trim()
  const save = () => !empty && h.onSave(n, { ...draft, header: draft.header.trim(), body: draft.body.trim() })
  const color = editing ? draft.color : n.color

  return (
    <>
      {showLine && (
        <svg className="note-line" width={pageW} height={pageH} aria-hidden="true">
          <line x1={lx} y1={ly} x2={ax} y2={ay} className={`stroke-${color}`} />
        </svg>
      )}
      {/* The pin pierces the card's top-right corner (BR-6.10) */}
      <span className="note-pin on-card" style={{ left: left + w - 15, top: top + 10 }} aria-hidden="true">
        <DotPin color={color} size={PIN_SIZE} />
      </span>
      <div
        ref={ref}
        className={`note-card note-${color} ${drag ? 'dragging' : ''} ${editing ? 'editing' : ''}`}
        style={{ left, top, width: w }}
        role="dialog"
        aria-label={editing ? 'Edit note' : `Note: ${n.header || 'untitled'}`}
        onClick={stop}
        onMouseDown={stop}
        onTouchStart={stop}
        onKeyDown={(e) => {
          if (!editing) return
          if (e.key === 'Escape') {
            e.stopPropagation()
            h.onCancel(n)
          } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault()
            save()
          }
        }}
      >
        <div
          className="note-grip"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          title="Drag to move"
        >
          <span className="note-grip-dots" aria-hidden="true" />
          <span className="note-section">{noteColorLabel(color)}</span>
          {!editing && (
            <button className="note-icon" onClick={() => h.onFold(n)} title="Fold note" aria-label="Fold note">
              <Icon name="fold" size={15} />
            </button>
          )}
        </div>

        {editing ? (
          <div className="note-form">
            <div className="note-colors" role="group" aria-label="Note colour">
              {NOTE_COLORS.map((c) => (
                <button
                  key={c.id}
                  className={`note-swatch ${draft.color === c.id ? 'on' : ''}`}
                  style={{ background: c.swatch }}
                  title={c.label}
                  aria-label={c.label}
                  aria-pressed={draft.color === c.id}
                  onClick={() => setDraft((d) => ({ ...d, color: c.id }))}
                />
              ))}
            </div>
            <input
              className="note-input note-title"
              placeholder="Heading"
              value={draft.header}
              maxLength={120}
              autoFocus
              onChange={(e) => setDraft((d) => ({ ...d, header: e.target.value }))}
            />
            <textarea
              className="note-input note-text"
              placeholder="Write your note…"
              rows={4}
              value={draft.body}
              onChange={(e) => setDraft((d) => ({ ...d, body: e.target.value }))}
            />
            <div className="note-buttons">
              {!isDraft(n) && (
                <button className="note-btn danger" onClick={() => h.onDelete(n)}>
                  Delete
                </button>
              )}
              <span className="note-spacer" />
              <button className="note-btn" onClick={() => h.onCancel(n)}>
                Cancel
              </button>
              <button className="note-btn primary" onClick={save} disabled={empty}>
                Save
              </button>
            </div>
          </div>
        ) : (
          <div className="note-view">
            {n.header && <h4 className="note-header">{n.header}</h4>}
            {n.body && <p className="note-body">{n.body}</p>}
            <div className="note-buttons">
              <div className="note-colors small" role="group" aria-label="Note colour">
                {NOTE_COLORS.map((c) => (
                  <button
                    key={c.id}
                    className={`note-swatch ${n.color === c.id ? 'on' : ''}`}
                    style={{ background: c.swatch }}
                    title={c.label}
                    aria-label={c.label}
                    aria-pressed={n.color === c.id}
                    onClick={() => !busy(n) && c.id !== n.color && h.onColor(n, c.id)}
                  />
                ))}
              </div>
              <span className="note-spacer" />
              <button className="note-btn" onClick={() => !busy(n) && h.onEdit(n)}>
                Edit
              </button>
              <button className="note-btn danger" onClick={() => !busy(n) && h.onDelete(n)}>
                Delete
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  )
}
