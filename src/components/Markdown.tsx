import type { ReactNode } from 'react'

/** "**bold**" inside a line. */
function inline(text: string, key: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') && part.length > 4 ? (
      <strong key={`${key}-${i}`}>{part.slice(2, -2)}</strong>
    ) : (
      part
    ),
  )
}

/**
 * Shows the summary's simple Markdown formatted (BR-8.5): "## " headings, "- " bullet lists,
 * **bold**, and paragraphs. Builds elements directly, never HTML, so text is always safe.
 */
export default function Markdown({ text, className }: { text: string; className?: string }) {
  const blocks: ReactNode[] = []
  let bullets: string[] = []
  let para: string[] = []
  const flush = () => {
    const k = String(blocks.length)
    if (bullets.length) {
      blocks.push(
        <ul key={`u${k}`}>
          {bullets.map((b, i) => (
            <li key={i}>{inline(b, `${k}-${i}`)}</li>
          ))}
        </ul>,
      )
      bullets = []
    }
    if (para.length) {
      blocks.push(
        <p key={`p${k}`}>
          {para.map((l, i) => (
            <span key={i}>
              {i > 0 && <br />}
              {inline(l, `${k}-${i}`)}
            </span>
          ))}
        </p>,
      )
      para = []
    }
  }
  for (const raw of text.split('\n')) {
    const line = raw.trimEnd()
    if (line.startsWith('## ') || line.startsWith('# ')) {
      flush()
      blocks.push(<h4 key={`h${blocks.length}`}>{inline(line.replace(/^#+ /, ''), `h${blocks.length}`)}</h4>)
    } else if (/^[-*] /.test(line)) {
      if (para.length) {
        const keep = bullets
        bullets = []
        flush()
        bullets = keep
      }
      bullets.push(line.slice(2))
    } else if (!line.trim()) flush()
    else {
      if (bullets.length) {
        const keep = para
        para = []
        flush()
        para = keep
      }
      para.push(line)
    }
  }
  flush()
  return <div className={`md ${className ?? ''}`}>{blocks}</div>
}
