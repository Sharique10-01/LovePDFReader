import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Icon from './Icon'
import { downloadText, loadBookNotebook, safeFileName, toMarkdown } from '../lib/exportNotebook'

interface Props {
  /** The book to export; null shows the button with a hint instead (BR-9.2) */
  documentId: string | null
  onMessage?: (text: string) => void
  className?: string
}

/** "Export" with two choices: a Markdown file, or the printable revision sheet (BRD 10). */
export default function ExportMenu({ documentId, onMessage, className }: Props) {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const markdown = async () => {
    if (!documentId) return
    setBusy(true)
    try {
      const nb = await loadBookNotebook(documentId)
      downloadText(`${safeFileName(nb.title)} – notebook.md`, toMarkdown(nb))
      setOpen(false)
      onMessage?.('Notebook downloaded as Markdown')
    } catch {
      onMessage?.("Couldn't export the notebook. Check your connection and try again.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={`export-menu ${className ?? ''}`} ref={ref}>
      <button
        className="btn export-btn"
        onClick={() => setOpen(!open)}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <Icon name="upload" size={16} /> Export
      </button>
      {open && (
        <div className="export-pop" role="menu">
          {documentId ? (
            <>
              <button role="menuitem" onClick={markdown} disabled={busy}>
                <strong>{busy ? 'Preparing…' : 'Markdown file'}</strong>
                <span>For notes apps like Obsidian or Notion</span>
              </button>
              <button role="menuitem" onClick={() => navigate(`/print/${documentId}`)}>
                <strong>Revision sheet</strong>
                <span>A clean page to print or save as PDF</span>
              </button>
            </>
          ) : (
            <p className="export-hint">Pick a book to export its notebook.</p>
          )}
        </div>
      )}
    </div>
  )
}
