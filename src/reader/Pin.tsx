import type { HighlightColor } from '../lib/highlightColors'
import type { NoteColor } from '../lib/noteColors'

export type PinColor = HighlightColor | NoteColor

/** Head colour and a darker rim for each highlighter and sticky note colour. */
const PIN_COLORS: Record<PinColor, { head: string; rim: string }> = {
  red: { head: '#ef4444', rim: '#b91c1c' },
  yellow: { head: '#facc15', rim: '#b8860b' },
  green: { head: '#22c55e', rim: '#15803d' },
  blue: { head: '#3b82f6', rim: '#1d4ed8' },
  orange: { head: '#f97316', rim: '#c2410c' },
}

/** In the 24×24 drawing, the needle tip is here, so callers can put the tip on a point. */
export const PIN_TIP = { x: 3.5, y: 20.5 }

/** A pushpin like 📌 in a highlight's or note's colour. */
export default function Pin({ color, size = 18 }: { color: PinColor; size?: number }) {
  const c = PIN_COLORS[color]
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="pin-svg">
      {/* needle */}
      <path d="M10.5 13.5 3.5 20.5" stroke="#6b7280" strokeWidth="1.8" strokeLinecap="round" />
      {/* body: the classic pushpin, tilted */}
      <g transform="rotate(45 14 10)">
        <path
          d="M10 3.5h8a1 1 0 0 1 0 2h-1.2l.7 5.2c1.6.6 2.7 1.7 3 3.1.1.4-.2.7-.6.7H8.1c-.4 0-.7-.3-.6-.7.3-1.4 1.4-2.5 3-3.1l.7-5.2H10a1 1 0 0 1 0-2z"
          fill={c.head}
          stroke={c.rim}
          strokeWidth="1.1"
          strokeLinejoin="round"
        />
        <path d="M12.6 6.2 12.1 10" stroke="#fff" strokeOpacity=".55" strokeWidth="1.2" strokeLinecap="round" />
      </g>
    </svg>
  )
}
