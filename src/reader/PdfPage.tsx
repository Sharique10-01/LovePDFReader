import { useEffect, useRef } from 'react'
import { pdfjs, type PDFDocumentProxy } from '../lib/pdf'
import { pageFilter, type Theme } from '../lib/themes'

interface Props {
  pdf: PDFDocumentProxy
  pageNumber: number
  scale: number
  theme: Theme
  /** Page size at scale 1, so the box has the right size before rendering finishes */
  baseWidth: number
  baseHeight: number
}

/**
 * One PDF page: canvas (the picture), theme tint overlays, and a transparent text layer
 * on top so text can be selected (needed for highlighting in Phase 2).
 */
export default function PdfPage({ pdf, pageNumber, scale, theme, baseWidth, baseHeight }: Props) {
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
      <div ref={textRef} className="textLayer" />
    </div>
  )
}
