// The notebook's sections (BR-7.1): four highlighter colours, then three sticky note colours.
import { HIGHLIGHT_COLORS, type Highlight } from './highlightColors'
import { NOTE_COLORS, type StickyNote } from './noteColors'

export type SectionKind = 'hl' | 'note' | 'sum'

export interface Section {
  /** e.g. "hl-red" or "note-orange" */
  id: string
  kind: SectionKind
  label: string
  swatch: string
}

export const SECTIONS: Section[] = [
  ...HIGHLIGHT_COLORS.map((c) => ({ id: `hl-${c.id}`, kind: 'hl' as const, label: c.label, swatch: c.swatch })),
  ...NOTE_COLORS.map((c) => ({ id: `note-${c.id}`, kind: 'note' as const, label: c.label, swatch: c.swatch })),
]

export const hlSection = (h: Pick<Highlight, 'color'>) => `hl-${h.color}`
export const noteSection = (n: Pick<StickyNote, 'color'>) => `note-${n.color}`

/** Top-to-bottom position of an item on its page, for sorting by page. */
export const hlY = (h: Highlight) => h.rects[0]?.y ?? 0
export const noteY = (n: StickyNote) => n.anchor.y

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/** The Notebook page's last section: the user's written summaries (BR-7.10). */
export const SUMMARY_SECTION: Section = { id: 'summaries', kind: 'sum', label: 'Summaries', swatch: '#4f46e5' }
