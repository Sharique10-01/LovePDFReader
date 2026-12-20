import * as pdfjs from 'pdfjs-dist'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

export type { PDFDocumentProxy }
export { pdfjs }

const tasks = new WeakMap<PDFDocumentProxy, ReturnType<typeof pdfjs.getDocument>>()

export async function loadPdf(data: ArrayBuffer): Promise<PDFDocumentProxy> {
  // pdf.js takes ownership of the buffer, so give it a copy
  const task = pdfjs.getDocument({ data: new Uint8Array(data.slice(0)) })
  const pdf = await task.promise
  tasks.set(pdf, task)
  return pdf
}

/** Free the memory and worker used by a loaded PDF. */
export function closePdf(pdf: PDFDocumentProxy) {
  tasks.get(pdf)?.destroy()
  tasks.delete(pdf)
}

/** Render page 1 to a small JPEG data URL for the library cover (BR-3.3). */
export async function renderThumbnail(pdf: PDFDocumentProxy, width = 240): Promise<string> {
  const page = await pdf.getPage(1)
  const base = page.getViewport({ scale: 1 })
  const viewport = page.getViewport({ scale: width / base.width })
  const canvas = document.createElement('canvas')
  canvas.width = Math.floor(viewport.width)
  canvas.height = Math.floor(viewport.height)
  await page.render({ canvas, viewport }).promise
  return canvas.toDataURL('image/jpeg', 0.75)
}

export interface TocItem {
  title: string
  page: number | null
  items: TocItem[]
}

/** Table of contents from the PDF outline, with destinations resolved to page numbers (BR-4.5). */
export async function getToc(pdf: PDFDocumentProxy): Promise<TocItem[]> {
  const outline = await pdf.getOutline()
  if (!outline) return []

  type OutlineNode = { title: string; dest: string | unknown[] | null; items: OutlineNode[] }

  const resolve = async (dest: OutlineNode['dest']): Promise<number | null> => {
    try {
      const explicit = typeof dest === 'string' ? await pdf.getDestination(dest) : dest
      if (!explicit || !explicit[0]) return null
      const ref = explicit[0]
      const index = typeof ref === 'number' ? ref : await pdf.getPageIndex(ref as Parameters<typeof pdf.getPageIndex>[0])
      return index + 1
    } catch {
      return null
    }
  }

  const walk = async (nodes: OutlineNode[]): Promise<TocItem[]> =>
    Promise.all(
      nodes.map(async (n) => ({ title: n.title, page: await resolve(n.dest), items: await walk(n.items ?? []) })),
    )

  return walk(outline as unknown as OutlineNode[])
}
