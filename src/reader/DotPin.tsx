import type { NoteColor } from '../lib/noteColors'

const DOT_COLORS: Record<NoteColor, { head: string; rim: string; light: string }> = {
  orange: { head: '#f97316', rim: '#c2410c', light: '#fed7aa' },
  green: { head: '#22c55e', rim: '#15803d', light: '#bbf7d0' },
  yellow: { head: '#facc15', rim: '#a16207', light: '#fef9c3' },
}

/** In the 28×28 drawing the needle's tip is here, so callers can put it on the note's point. */
export const DOT_TIP = { x: 4, y: 24 }

/** A round-headed pin, tilted so its needle shows, stuck into the page at its point (BR-6.9). */
export default function DotPin({ color, size = 28 }: { color: NoteColor; size?: number }) {
  const c = DOT_COLORS[color]
  const id = `dot-${color}`
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true">
      <defs>
        <radialGradient id={id} cx="36%" cy="32%" r="72%">
          <stop offset="0" stopColor={c.light} />
          <stop offset="0.45" stopColor={c.head} />
          <stop offset="1" stopColor={c.rim} />
        </radialGradient>
        <linearGradient id="dot-needle" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#6b7280" />
          <stop offset="1" stopColor="#d1d5db" />
        </linearGradient>
      </defs>
      {/* needle: from the tip up to under the head */}
      <path d="M4 24 15.5 12.5" stroke="url(#dot-needle)" strokeWidth="1.9" strokeLinecap="round" />
      {/* head */}
      <circle cx="18" cy="10" r="7.5" fill={`url(#${id})`} stroke={c.rim} strokeWidth="0.9" />
      <ellipse cx="15.6" cy="7.2" rx="2.6" ry="1.7" fill="#fff" opacity="0.6" transform="rotate(-30 15.6 7.2)" />
    </svg>
  )
}
