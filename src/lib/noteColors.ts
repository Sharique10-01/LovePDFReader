// Sticky note colours and their notebook sections (BRD 7, BR-6.1)
export type NoteColor = 'orange' | 'green' | 'yellow'

/** A point on the page, normalized 0–1 so it holds at any zoom. */
export interface NotePoint {
  x: number
  y: number
}

export interface StickyNote {
  id: string
  document_id: string
  color: NoteColor
  header: string
  body: string
  page: number
  /** Chapter the note was placed in, from the table of contents (null before migration 0004) */
  chapter?: string | null
  /** Where the pin goes in */
  anchor: NotePoint
  /** Top-left corner of the open card */
  note_pos: NotePoint
  folded: boolean
  created_at: string
  updated_at: string
}

export type NewStickyNote = Pick<StickyNote, 'document_id' | 'color' | 'header' | 'body' | 'page' | 'chapter' | 'anchor' | 'note_pos' | 'folded'>

export const NOTE_COLORS: { id: NoteColor; label: string; swatch: string }[] = [
  { id: 'orange', label: 'Critical', swatch: '#f97316' },
  { id: 'green', label: 'New & Important', swatch: '#22c55e' },
  { id: 'yellow', label: 'Do Not Forget', swatch: '#facc15' },
]

export const noteColorLabel = (c: NoteColor) => NOTE_COLORS.find((x) => x.id === c)!.label

/** Width of an open note card on a page this wide, in px (it always fits inside the page). */
export const cardWidth = (pageW: number) => Math.min(248, pageW - 8)
