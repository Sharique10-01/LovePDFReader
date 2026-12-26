import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import Icon from '../components/Icon'
import { HIGHLIGHT_COLORS, type HighlightColor } from '../lib/highlightColors'
import type { Box } from './selection'
import Pin from './Pin'

interface Props {
  /** new: text is selected. edit: an existing highlight was tapped. */
  mode: 'new' | 'edit'
  color?: HighlightColor
  comment?: string | null
  /** The highlighted text and its page, shown when editing (BR-5.7a) */
  text?: string
  page?: number
  isPhone: boolean
  /** Where the text is on screen now; asked again on scroll and resize. */
  getBox: () => Box | null
  onColor: (c: HighlightColor) => void
  onCopy: () => void
  onComment?: (text: string) => void
  onDelete?: () => void
  onClose: () => void
}

const TOOLBAR_H = 64 // keep the bar from sliding under the reader toolbar

/** The bar with the 4 highlighter colours (BR-5.6, BR-5.7). */
export default function HighlightBar(props: Props) {
  const { mode, color, comment, isPhone, getBox } = props
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(comment ?? '')

  // Desktop: float just above the text (or below it if there's no room). Phones: fixed at the bottom (CSS).
  useLayoutEffect(() => {
    if (isPhone) return
    const place = () => {
      const el = ref.current
      const box = getBox()
      if (!el || !box) return
      const w = el.offsetWidth
      const h = el.offsetHeight
      const center = (box.left + box.right) / 2
      const left = Math.min(Math.max(8, center - w / 2), window.innerWidth - w - 8)
      let top = box.top - h - 10
      if (top < TOOLBAR_H) top = Math.min(box.bottom + 10, window.innerHeight - h - 8)
      setPos({ left, top })
    }
    place()
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    return () => {
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
    }
  }, [isPhone, getBox, editing])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') props.onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const saveComment = () => {
    props.onComment?.(draft.trim())
    setEditing(false)
  }

  return (
    <div
      ref={ref}
      className={`hl-bar ${isPhone ? 'phone' : ''}`}
      style={isPhone ? undefined : { left: pos?.left ?? -9999, top: pos?.top ?? -9999 }}
      role="toolbar"
      aria-label={mode === 'new' ? 'Highlight the selected text' : 'Edit highlight'}
      // Keep the text selected while a button is pressed
      onMouseDown={(e) => {
        if ((e.target as HTMLElement).tagName !== 'TEXTAREA') e.preventDefault()
      }}
    >
      {mode === 'edit' && color && (
        <div className={`hl-detail hl-detail-${color}`}>
          <div className="hl-detail-head">
            <span className="hl-dot sm" style={{ background: HIGHLIGHT_COLORS.find((c) => c.id === color)!.swatch }} />
            <span className="hl-detail-label">{HIGHLIGHT_COLORS.find((c) => c.id === color)!.label}</span>
            {props.page != null && <span className="hl-detail-page">p. {props.page}</span>}
          </div>
          {props.text && <blockquote className="hl-detail-text">{props.text}</blockquote>}
          {comment && !editing && (
            <button className="hl-detail-comment" onClick={() => setEditing(true)} title="Edit comment">
              <Pin color={color} size={16} />
              <span>{comment}</span>
            </button>
          )}
        </div>
      )}

      <div className="hl-main">
        <div className="hl-colors">
          {HIGHLIGHT_COLORS.map((c) => (
            <button
              key={c.id}
              className={`hl-color ${color === c.id ? 'on' : ''}`}
              onClick={() => props.onColor(c.id)}
              aria-pressed={mode === 'edit' ? color === c.id : undefined}
              title={c.label}
            >
              <span className="hl-dot" style={{ background: c.swatch }}>
                {color === c.id && <Icon name="check" size={13} strokeWidth={3} />}
              </span>
              <span className="hl-label">{c.label}</span>
            </button>
          ))}
        </div>
        <span className="hl-sep" aria-hidden="true" />
        <div className="hl-actions">
          {mode === 'new' ? (
            <button className="hl-action" onClick={props.onCopy}>
              <Icon name="copy" size={18} />
              <span>Copy</span>
            </button>
          ) : (
            <>
              <button
                className={`hl-action ${editing ? 'on' : ''}`}
                onClick={() => {
                  setDraft(comment ?? '')
                  setEditing(!editing)
                }}
              >
                <Icon name="comment" size={18} />
                <span>{comment ? 'Note' : 'Comment'}</span>
              </button>
              <button className="hl-action danger" onClick={props.onDelete}>
                <Icon name="trash" size={18} />
                <span>Delete</span>
              </button>
            </>
          )}
        </div>
      </div>

      {editing && (
        <div className="hl-comment">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Why does this matter?"
            rows={3}
            maxLength={2000}
            autoFocus
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) saveComment()
              if (e.key === 'Escape') {
                e.stopPropagation()
                setEditing(false)
              }
            }}
          />
          <div className="hl-comment-actions">
            <button className="btn small" onClick={() => setEditing(false)}>
              Cancel
            </button>
            <button className="btn small primary" onClick={saveComment}>
              Save
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
