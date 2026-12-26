import { useEffect, useRef, type ReactNode } from 'react'
import { pdfjs, type PDFDocumentProxy } from '../lib/pdf'
import { pageFilter, type Theme } from '../lib/themes'
import type { Highlight } from '../lib/highlightColors'
import Pin from './Pin'
import { pinAnchor } from './selection'

interface Props {
  pdf: PDFDocumentProxy
  pageNumber: number
  scale: number
  theme: Theme
  /** Page size at scale 1, so the box has the right size before rendering finishes */
  baseWidth: number
  baseHeight: number
  /** This page's highlights (BR-5.4) */
  highlights?: Highlight[]
  /** A highlight to flash briefly, e.g. after jumping to it from the notebook */
  flashId?: string | null
  /** Drawn on top of the text layer, e.g. sticky notes */
  children?: ReactNode
}

/**
 * One PDF page: canvas (the picture), theme tint overlays, and a transparent text layer
 * on top so text can be selected, with highlights drawn as colour bands underneath it.
 */
const PIN_SIZE = 20

export default function PdfPage({ pdf, pageNumber, scale, theme, baseWidth, baseHeight, highlights, flashId, children }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const textRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let cancelled = false
    let renderTask: ReturnType<Awaited<ReturnType<PDFDocumentProxy['getPage']>>['render']> | undefined
    let textLayer: InstanceType<typeof pdfjs.TextLayer> | undefined

    ;(async () => {
      const page = await pdf.getPage(pageNumber)
      if (cancelled) return
      const viewport = page.getViewport({ scale })

      // Render off-screen first, then swap in, so the page doesn't flash blank on zoom.
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5)
      const off = document.createElement('canvas')
      off.width = Math.floor(viewport.width * dpr)
      off.height = Math.floor(viewport.height * dpr)
      renderTask = page.render({
        canvas: off,
        viewport,
        transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
      })
      try {
        await renderTask.promise
      } catch {
        return // cancelled
      }
      if (cancelled || !canvasRef.current) return
      const canvas = canvasRef.current
      canvas.width = off.width
      canvas.height = off.height
      canvas.getContext('2d')!.drawImage(off, 0, 0)

      const container = textRef.current
      if (!container) return
      container.replaceChildren()
      container.style.setProperty('--total-scale-factor', String(scale))
      textLayer = new pdfjs.TextLayer({ textContentSource: page.streamTextContent(), container, viewport })
      try {
        await textLayer.render()
      } catch {
        return
      }
      const end = document.createElement('div')
      end.className = 'endOfContent'
      container.append(end)
    })()

    return () => {
      cancelled = true
      renderTask?.cancel()
      textLayer?.cancel()
    }
  }, [pdf, pageNumber, scale])

  const style = { width: Math.floor(baseWidth * scale), height: Math.floor(baseHeight * scale) }

  return (
    <div className="pdf-page" style={style} data-page={pageNumber}>
      <canvas ref={canvasRef} style={{ width: '100%', height: '100%', filter: pageFilter(theme) }} />
      {theme.tint && <div className="tint" style={{ background: theme.tint, mixBlendMode: 'multiply' }} />}
      {theme.lift && <div className="tint" style={{ background: theme.lift, mixBlendMode: 'screen' }} />}
      {highlights && highlights.length > 0 && (
        <div className={`hl-layer ${theme.dark ? 'dark' : ''}`} aria-hidden="true">
          {highlights.map((h) =>
            h.rects.map((r, i) => (
              <div
                key={`${h.id}-${i}`}
                className={`hl hl-${h.color} ${flashId === h.id ? 'flash' : ''}`}
                style={{ left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%` }}
              />
            )),
          )}
          {highlights
            .filter((h) => h.comment && h.rects.length) // pin only when there's a comment (BR-5.7)
            .map((h) => {
              const a = pinAnchor(h)
              return (
                <span key={`${h.id}-c`} className="hl-pin" style={{ left: `${a.x * 100}%`, top: `${a.y * 100}%` }}>
                  <Pin color={h.color} size={PIN_SIZE} />
                </span>
              )
            })}
        </div>
      )}
      <div ref={textRef} className="textLayer" />
      {children}
    </div>
  )
}
