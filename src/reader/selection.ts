import type { Highlight, HlRect } from '../lib/highlightColors'
import { PIN_TIP } from './Pin'

export interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

/** The selected text on one page, with its boxes as page fractions. */
export interface SelPart {
  page: number
  text: string
  rects: HlRect[]
}

export interface SelInfo {
  parts: SelPart[]
  text: string
  /** Where the selection is on screen, to place the colour bar. */
  box: Box
}

const round = (n: number) => Math.round(n * 100000) / 100000

/** Join the many small boxes of a selection into one band per line, so colours don't stack up. */
function mergeRects(rects: HlRect[]): HlRect[] {
  const sorted = [...rects].sort((a, b) => a.y - b.y || a.x - b.x)
  const lines: HlRect[] = []
  for (const r of sorted) {
    const line = lines.find((l) => {
      const overlap = Math.min(l.y + l.h, r.y + r.h) - Math.max(l.y, r.y)
      return overlap > 0.5 * Math.min(l.h, r.h) && r.x <= l.x + l.w + 0.015 && r.x + r.w >= l.x - 0.015
    })
    if (line) {
      const x2 = Math.max(line.x + line.w, r.x + r.w)
      const y2 = Math.max(line.y + line.h, r.y + r.h)
      line.x = Math.min(line.x, r.x)
      line.y = Math.min(line.y, r.y)
      line.w = x2 - line.x
      line.h = y2 - line.y
    } else lines.push({ ...r })
  }
  return lines.map((l) => ({ x: round(l.x), y: round(l.y), w: round(l.w), h: round(l.h) }))
}

/**
 * Read the current text selection inside the pages under `root`.
 * A selection across two pages (double-page view) becomes one part per page.
 */
export function readSelection(root: HTMLElement): SelInfo | null {
  const sel = window.getSelection()
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null
  const range = sel.getRangeAt(0)
  if (!root.contains(range.commonAncestorContainer)) return null

  const parts: SelPart[] = []
  let box: Box | null = null
  for (const pageEl of root.querySelectorAll<HTMLElement>('.pdf-page')) {
    const layer = pageEl.querySelector('.textLayer')
    if (!layer || !range.intersectsNode(layer)) continue
    const sub = document.createRange()
    sub.selectNodeContents(layer)
    if (range.compareBoundaryPoints(Range.START_TO_START, sub) > 0) sub.setStart(range.startContainer, range.startOffset)
    if (range.compareBoundaryPoints(Range.END_TO_END, sub) < 0) sub.setEnd(range.endContainer, range.endOffset)
    const text = sub.toString().replace(/\s+/g, ' ').trim()
    if (!text) continue

    const pr = pageEl.getBoundingClientRect()
    const rects: HlRect[] = []
    for (const r of sub.getClientRects()) {
      // Skip empty boxes and the big invisible "end of content" block pdf.js adds
      if (r.width < 1 || r.height < 1 || r.height > pr.height * 0.08) continue
      const left = Math.max(r.left, pr.left)
      const right = Math.min(r.right, pr.right)
      const top = Math.max(r.top, pr.top)
      const bottom = Math.min(r.bottom, pr.bottom)
      if (right <= left || bottom <= top) continue
      rects.push({
        x: (left - pr.left) / pr.width,
        y: (top - pr.top) / pr.height,
        w: (right - left) / pr.width,
        h: (bottom - top) / pr.height,
      })
      box = box
        ? {
            left: Math.min(box.left, left),
            top: Math.min(box.top, top),
            right: Math.max(box.right, right),
            bottom: Math.max(box.bottom, bottom),
          }
        : { left, top, right, bottom }
    }
    if (rects.length) parts.push({ page: Number(pageEl.dataset.page), text, rects: mergeRects(rects) })
  }
  if (!parts.length || !box) return null
  return { parts, text: parts.map((p) => p.text).join(' '), box }
}

/** Where a saved highlight is on screen right now (null if its page isn't shown). */
export function highlightBox(root: HTMLElement, h: Highlight): Box | null {
  const pageEl = root.querySelector<HTMLElement>(`.pdf-page[data-page="${h.page}"]`)
  if (!pageEl || !h.rects.length) return null
  const pr = pageEl.getBoundingClientRect()
  const xs = h.rects.map((r) => r.x)
  const ys = h.rects.map((r) => r.y)
  return {
    left: pr.left + Math.min(...xs) * pr.width,
    right: pr.left + Math.max(...h.rects.map((r) => r.x + r.w)) * pr.width,
    top: pr.top + Math.min(...ys) * pr.height,
    bottom: pr.top + Math.max(...h.rects.map((r) => r.y + r.h)) * pr.height,
  }
}

/** Where a commented highlight's pin goes: needle tip at the end of its first line. */
export function pinAnchor(h: Highlight) {
  const r = h.rects[0]
  return { x: r.x + r.w, y: r.y + r.h * 0.35 }
}

const PIN_PX = 20

/** The highlight under a click or tap, if any (the newest wins when they overlap). Its pin counts too. */
export function hitHighlight(pageEl: HTMLElement, clientX: number, clientY: number, list: Highlight[]) {
  const page = Number(pageEl.dataset.page)
  const pr = pageEl.getBoundingClientRect()
  const x = (clientX - pr.left) / pr.width
  const y = (clientY - pr.top) / pr.height
  const slack = 0.004
  for (let i = list.length - 1; i >= 0; i--) {
    const h = list[i]
    if (h.page !== page) continue
    if (h.comment && h.rects.length) {
      // The pin sits up and to the right of its tip; give it a generous touch area
      const a = pinAnchor(h)
      const px = (clientX - pr.left) - a.x * pr.width
      const py = (clientY - pr.top) - a.y * pr.height
      const tipX = (PIN_TIP.x / 24) * PIN_PX
      const tipY = (PIN_TIP.y / 24) * PIN_PX
      if (px >= -tipX - 6 && px <= PIN_PX - tipX + 6 && py >= -tipY - 6 && py <= PIN_PX - tipY + 4) return h
    }
    if (h.rects.some((r) => x >= r.x - slack && x <= r.x + r.w + slack && y >= r.y - slack && y <= r.y + r.h + slack))
      return h
  }
  return null
}
