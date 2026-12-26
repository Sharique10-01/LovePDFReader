import { useEffect, useRef } from 'react'
import type { Theme } from '../lib/themes'

export interface Rect {
  left: number
  top: number
  width: number
  height: number
}

/**
 * One page turn in double-page mode (BR-4.10): a plain sheet of paper swings over the spine.
 * It shows no page content, so it starts the moment Next or Previous is pressed.
 */
export interface FlipState {
  id: number
  dir: 'next' | 'prev'
  /** Where the sheet starts: the right-hand page for Next, the left-hand page for Previous */
  rect: Rect
}

export const FLIP_MS = 650

export default function PageFlip({ flip, theme, onDone }: { flip: FlipState; theme: Theme; onDone: () => void }) {
  const done = useRef(onDone)
  useEffect(() => {
    done.current = onDone
  })
  // Safety net in case the animation's end event never arrives
  useEffect(() => {
    const t = window.setTimeout(() => done.current(), FLIP_MS + 200)
    return () => window.clearTimeout(t)
  }, [flip.id])

  const paper = theme.dark ? '#2b2b31' : '#fffdf8'
  const face = (side: 'front' | 'back') => (
    <div className={`flip-face ${side}`} style={{ background: paper }}>
      {theme.tint && !theme.dark && <div className="flip-tint" style={{ background: theme.tint }} />}
      <div className="flip-light" />
    </div>
  )
  const { left, top, width, height } = flip.rect
  return (
    <div className={`page-flip ${flip.dir}`} aria-hidden="true">
      <div key={`c${flip.id}`} className="flip-cast" style={{ left, top, width, height }} />
      <div
        key={flip.id}
        className="flip-leaf"
        style={{ left, top, width, height }}
        onAnimationEnd={(e) => e.target === e.currentTarget && done.current()}
      >
        {face('front')}
        {face('back')}
      </div>
    </div>
  )
}
