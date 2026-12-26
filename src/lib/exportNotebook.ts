// Export one book's notebook (BRD 10): as a Markdown file, or as data for the printable revision sheet.
import { getDocument } from './documents'
import { listHighlights } from './highlights'
import { listNotes } from './notes'
import { listSummaries, type Summary } from './summaries'
import { HIGHLIGHT_COLORS, type Highlight } from './highlightColors'
import { NOTE_COLORS, type StickyNote } from './noteColors'

export interface BookNotebook {
  title: string
  exportedAt: Date
  /** Written summaries: chapters in book order, then concepts */
  summaries: Summary[]
  /** Highlights by section, in page order; empty sections left out (BR-9.3) */
  highlights: { id: string; label: string; swatch: string; items: Highlight[] }[]
  notes: { id: string; label: string; swatch: string; items: StickyNote[] }[]
}

const byPlace = (a: { page: number }, b: { page: number }, ya: number, yb: number) => a.page - b.page || ya - yb

export async function loadBookNotebook(documentId: string): Promise<BookNotebook> {
  const [doc, hls, notes, sums] = await Promise.all([
    getDocument(documentId),
    listHighlights(documentId),
    listNotes(documentId),
    listSummaries(documentId),
  ])
  const written = sums.filter((s) => s.content.trim())
  const chapters = written
    .filter((s) => s.kind === 'chapter')
    .sort((a, b) => (a.start_page ?? Infinity) - (b.start_page ?? Infinity) || a.sort_order - b.sort_order)
  const concepts = written.filter((s) => s.kind === 'concept').sort((a, b) => a.sort_order - b.sort_order)
  return {
    title: doc.title,
    exportedAt: new Date(),
    summaries: [...chapters, ...concepts],
    highlights: HIGHLIGHT_COLORS.map((c) => ({
      ...c,
      items: hls.filter((h) => h.color === c.id).sort((a, b) => byPlace(a, b, a.rects[0]?.y ?? 0, b.rects[0]?.y ?? 0)),
    })).filter((s) => s.items.length),
    notes: NOTE_COLORS.map((c) => ({
      ...c,
      items: notes.filter((n) => n.color === c.id).sort((a, b) => byPlace(a, b, a.anchor.y, b.anchor.y)),
    })).filter((s) => s.items.length),
  }
}

export const isEmpty = (nb: BookNotebook) => !nb.summaries.length && !nb.highlights.length && !nb.notes.length

export const pagesText = (s: number | null, e: number | null) =>
  s == null ? '' : e != null && e !== s ? `pp. ${s}–${e}` : `p. ${s}`

export const exportDate = (d: Date) => d.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })

/** Lines of a quote, each starting with "> ". */
const quote = (text: string) =>
  text
    .split('\n')
    .map((l) => `> ${l}`.trimEnd())
    .join('\n')

/** The whole notebook as Markdown (BR-9.4). */
export function toMarkdown(nb: BookNotebook): string {
  const out: string[] = [`# ${nb.title}: notebook`, '', `Exported ${exportDate(nb.exportedAt)} from LovePDFReader.`, '']
  if (nb.summaries.length) {
    out.push('## Summaries', '')
    for (const s of nb.summaries) {
      const pages = pagesText(s.start_page, s.end_page)
      out.push(`### ${s.kind === 'concept' ? 'Concept: ' : ''}${s.title}${pages ? ` (${pages})` : ''}`, '')
      // The summary's own headings sit one level below its title
      out.push(s.content.trim().replace(/^#{1,3} /gm, '#### '), '')
    }
  }
  if (nb.highlights.length) {
    out.push('## Highlights', '')
    for (const sec of nb.highlights) {
      out.push(`### ${sec.label}`, '')
      for (const h of sec.items) {
        out.push(quote(h.text), '', `p. ${h.page}${h.chapter ? ` · ${h.chapter}` : ''}`)
        if (h.comment) out.push('', `**Comment:** ${h.comment}`)
        out.push('')
      }
    }
  }
  if (nb.notes.length) {
    out.push('## Sticky notes', '')
    for (const sec of nb.notes) {
      out.push(`### ${sec.label}`, '')
      for (const n of sec.items) {
        out.push(`**${n.header || 'Note'}** (p. ${n.page}${n.chapter ? ` · ${n.chapter}` : ''})`)
        if (n.body) out.push('', n.body)
        out.push('')
      }
    }
  }
  if (isEmpty(nb)) out.push('_Nothing in this notebook yet._', '')
  return out.join('\n').replace(/\n{3,}/g, '\n\n')
}

/** A file name that works on every system. */
export const safeFileName = (name: string) => name.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'notebook'

export function downloadText(fileName: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.append(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
