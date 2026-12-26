// Toolbar actions for the summary editor (BR-8.5), working on a textarea's text and selection.
export interface TextState {
  value: string
  start: number
  end: number
}

/** The whole lines the selection touches. */
function lineSpan({ value, start, end }: TextState) {
  const from = value.lastIndexOf('\n', start - 1) + 1
  let to = value.indexOf('\n', end > start && value[end - 1] === '\n' ? end - 1 : end)
  if (to === -1) to = value.length
  return { from, to }
}

function mapLines(s: TextState, fn: (lines: string[]) => string[]): TextState {
  const { from, to } = lineSpan(s)
  const lines = s.value.slice(from, to).split('\n')
  const out = fn(lines).join('\n')
  return { value: s.value.slice(0, from) + out + s.value.slice(to), start: from, end: from + out.length }
}

export function toggleHeading(s: TextState): TextState {
  return mapLines(s, (lines) => {
    const all = lines.every((l) => l.startsWith('## '))
    return lines.map((l) => (all ? l.slice(3) : l.startsWith('## ') ? l : `## ${l.replace(/^- /, '')}`))
  })
}

export function toggleBullets(s: TextState): TextState {
  return mapLines(s, (lines) => {
    const all = lines.filter((l) => l.trim()).every((l) => l.startsWith('- '))
    return lines.map((l) => (!l.trim() ? l : all ? l.slice(2) : l.startsWith('- ') ? l : `- ${l.replace(/^## /, '')}`))
  })
}

export function toggleBold({ value, start, end }: TextState): TextState {
  const sel = value.slice(start, end)
  // Already bold (markers just outside or inside the selection): remove them
  if (value.slice(start - 2, start) === '**' && value.slice(end, end + 2) === '**') {
    return { value: value.slice(0, start - 2) + sel + value.slice(end + 2), start: start - 2, end: end - 2 }
  }
  if (sel.length > 4 && sel.startsWith('**') && sel.endsWith('**')) {
    const inner = sel.slice(2, -2)
    return { value: value.slice(0, start) + inner + value.slice(end), start, end: start + inner.length }
  }
  const text = sel || 'bold text'
  return { value: value.slice(0, start) + `**${text}**` + value.slice(end), start: start + 2, end: start + 2 + text.length }
}
