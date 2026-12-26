/** Highlight colours and the notebook section each one feeds (BR-5.1). */
export type HighlightColor = 'red' | 'yellow' | 'green' | 'blue'

/** A box on the page, as fractions (0–1) of the page width and height, so it fits any zoom (BR-5.4). */
export interface HlRect {
  x: number
  y: number
  w: number
  h: number
}

export interface Highlight {
  id: string
  document_id: string
  color: HighlightColor
  text: string
  page: number
  rects: HlRect[]
  chapter: string | null
  comment: string | null
  created_at: string
  updated_at: string
}

export type NewHighlight = Pick<Highlight, 'document_id' | 'color' | 'text' | 'page' | 'rects' | 'chapter' | 'comment'>

export const HIGHLIGHT_COLORS: { id: HighlightColor; label: string; swatch: string }[] = [
  { id: 'red', label: 'Critical', swatch: '#ef4444' },
  { id: 'yellow', label: 'Do Not Forget', swatch: '#facc15' },
  { id: 'green', label: 'Something New', swatch: '#22c55e' },
  { id: 'blue', label: 'Remember This', swatch: '#3b82f6' },
]

export const colorLabel = (c: HighlightColor) => HIGHLIGHT_COLORS.find((x) => x.id === c)?.label ?? c
