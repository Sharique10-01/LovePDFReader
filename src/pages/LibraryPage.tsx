import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { deleteDocument, listLibrary, renameDocument, uploadDocument, type LibraryItem } from '../lib/documents'

const MB = 1048576

function timeAgo(iso: string | null) {
  if (!iso) return 'Not opened yet'
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (mins < 1) return 'Opened just now'
  if (mins < 60) return `Opened ${mins} min ago`
  const hrs = Math.round(mins / 60)
  if (hrs < 24) return `Opened ${hrs} h ago`
  const days = Math.round(hrs / 24)
  if (days < 30) return `Opened ${days} d ago`
  return `Opened ${new Date(iso).toLocaleDateString()}`
}

export default function LibraryPage() {
  const { profile } = useAuth()
  const [items, setItems] = useState<LibraryItem[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [uploading, setUploading] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)

  const load = useCallback(async () => {
    try {
      setItems(await listLibrary())
    } catch (e) {
      setError((e as Error).message)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const upload = async (files: FileList | File[]) => {
    if (!profile) return
    setError(null)
    for (const file of Array.from(files)) {
      setUploading(file.name)
      try {
        await uploadDocument(file, profile.id)
      } catch (e) {
        setError((e as Error).message)
      }
    }
    setUploading(null)
    load()
  }

  const onRename = async (item: LibraryItem) => {
    const title = window.prompt('Rename PDF:', item.title)?.trim()
    if (!title || title === item.title) return
    await renameDocument(item.id, title).catch((e) => setError(e.message))
    load()
  }

  const onDelete = async (item: LibraryItem) => {
    if (!window.confirm(`Delete "${item.title}" and all its highlights and notes? This cannot be undone.`)) return
    await deleteDocument(item).catch((e) => setError(e.message))
    load()
  }

  const used = items?.reduce((sum, d) => sum + d.size_bytes, 0) ?? 0
  const limit = profile?.storage_limit_bytes ?? 0

  return (
    <div
      className={`page library ${dragging ? 'dragging' : ''}`}
      onDragOver={(e) => {
        e.preventDefault()
        setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault()
        setDragging(false)
        if (e.dataTransfer.files.length) upload(e.dataTransfer.files)
      }}
    >
      <div className="library-head">
        <div>
          <h2>Your library</h2>
          <p className="muted small">
            {(used / MB).toFixed(1)} MB of {Math.round(limit / MB)} MB used
          </p>
        </div>
        <button className="btn primary" disabled={!!uploading} onClick={() => fileInput.current?.click()}>
          {uploading ? `Uploading ${uploading}…` : '+ Upload PDF'}
        </button>
        <input
          ref={fileInput}
          type="file"
          accept="application/pdf,.pdf"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files?.length) upload(e.target.files)
            e.target.value = ''
          }}
        />
      </div>

      {error && <p className="error">{error}</p>}

      {items === null ? (
        <p className="muted">Loading…</p>
      ) : items.length === 0 ? (
        <div className="card empty-state">
          <h3>No PDFs yet</h3>
          <p className="muted">Upload a PDF or drag one here to start reading.</p>
        </div>
      ) : (
        <div className="book-grid">
          {items.map((item) => {
            const pct =
              item.progress_page && item.page_count ? Math.round((item.progress_page / item.page_count) * 100) : 0
            return (
              <div className="book" key={item.id}>
                <Link to={`/read/${item.id}`} className="cover" title={`Open ${item.title}`}>
                  {item.thumbnail ? <img src={item.thumbnail} alt="" /> : <div className="cover-blank">PDF</div>}
                  {pct > 0 && (
                    <div className="progress">
                      <div style={{ width: `${pct}%` }} />
                    </div>
                  )}
                </Link>
                <div className="book-info">
                  <Link to={`/read/${item.id}`} className="book-title">
                    {item.title}
                  </Link>
                  <div className="muted small">
                    {pct > 0 ? `${pct}% · page ${item.progress_page} of ${item.page_count}` : `${item.page_count ?? '?'} pages`}
                  </div>
                  <div className="muted small">{timeAgo(item.last_opened_at)}</div>
                  <div className="book-actions">
                    <button className="btn small" onClick={() => onRename(item)}>
                      Rename
                    </button>
                    <button className="btn small danger" onClick={() => onDelete(item)}>
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
