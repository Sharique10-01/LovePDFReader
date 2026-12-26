// Helpers for summaries that don't need the database.

/** Sort orders from here up belong to chapters and concepts the user added. */
export const CUSTOM_ORDER = 1000

/** "5 min ago", "yesterday", "12 Dec": when a summary was last edited (BR-8.4). */
const DAY = 86400e3
export function edited(iso: string) {
  const ms = Date.now() - new Date(iso).getTime()
  if (ms < 60e3) return 'just now'
  if (ms < 3600e3) return `${Math.floor(ms / 60e3)} min ago`
  if (ms < DAY) return `${Math.floor(ms / 3600e3)} h ago`
  if (ms < 2 * DAY) return 'yesterday'
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: ms > 300 * DAY ? 'numeric' : undefined })
}
