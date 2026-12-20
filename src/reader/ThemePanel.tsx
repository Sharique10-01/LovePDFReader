import { DEFAULT_CUSTOM, PRESET_THEMES, customToTheme, type CustomTheme, type Theme } from '../lib/themes'
import type { PageMode } from '../lib/preferences'

interface Props {
  themeId: string
  custom: CustomTheme | null
  pageMode: PageMode
  canDouble: boolean
  onTheme: (id: string) => void
  onCustom: (c: CustomTheme) => void
  onPageMode: (m: PageMode) => void
  onClose: () => void
}

function Swatch({ theme, selected, onClick }: { theme: Theme; selected: boolean; onClick: () => void }) {
  return (
    <button className={`swatch ${selected ? 'selected' : ''}`} onClick={onClick} title={theme.name}>
      <span className="swatch-bg" style={{ background: theme.background }}>
        <span
          className="swatch-page"
          style={{ background: theme.dark ? (theme.lift ?? '#111') : (theme.tint ?? '#fff') }}
        >
          <span style={{ background: theme.dark ? (theme.tint ?? '#eee') : '#555' }} />
          <span style={{ background: theme.dark ? (theme.tint ?? '#eee') : '#555' }} />
          <span style={{ background: theme.dark ? (theme.tint ?? '#eee') : '#555' }} />
        </span>
      </span>
      <span className="swatch-name">{theme.name}</span>
    </button>
  )
}

export default function ThemePanel({ themeId, custom, pageMode, canDouble, onTheme, onCustom, onPageMode, onClose }: Props) {
  const c = custom ?? DEFAULT_CUSTOM
  const setC = (patch: Partial<CustomTheme>) => {
    onCustom({ ...c, ...patch })
    onTheme('custom')
  }

  return (
    <aside className="side-panel right">
      <div className="panel-head">
        <h3>Reading settings</h3>
        <button className="icon-btn" onClick={onClose} aria-label="Close settings">
          ✕
        </button>
      </div>

      <div className="pad">
        <h4>Page layout</h4>
        <div className="segmented">
          <button className={pageMode === 'single' ? 'on' : ''} onClick={() => onPageMode('single')}>
            Single page
          </button>
          <button className={pageMode === 'double' ? 'on' : ''} disabled={!canDouble} onClick={() => onPageMode('double')}>
            Double page
          </button>
        </div>
        {!canDouble && <p className="muted small">Double page needs a wider screen.</p>}

        <h4>Lighting</h4>
        <div className="swatches">
          {PRESET_THEMES.map((t) => (
            <Swatch key={t.id} theme={t} selected={themeId === t.id} onClick={() => onTheme(t.id)} />
          ))}
          <Swatch theme={customToTheme(c)} selected={themeId === 'custom'} onClick={() => onTheme('custom')} />
        </div>

        <h4>Custom lighting</h4>
        <div className="custom-grid">
          <label>
            Page tint
            <input type="color" value={c.tint} onChange={(e) => setC({ tint: e.target.value })} />
          </label>
          <label>
            Background top
            <input type="color" value={c.bg1} onChange={(e) => setC({ bg1: e.target.value })} />
          </label>
          <label>
            Background bottom
            <input type="color" value={c.bg2} onChange={(e) => setC({ bg2: e.target.value })} />
          </label>
          <label className="check">
            <input type="checkbox" checked={c.dark} onChange={(e) => setC({ dark: e.target.checked })} />
            Dark page
          </label>
        </div>
        <label>
          Brightness {Math.round(c.brightness * 100)}%
          <input
            type="range"
            min={0.6}
            max={1.2}
            step={0.02}
            value={c.brightness}
            onChange={(e) => setC({ brightness: Number(e.target.value) })}
          />
        </label>
      </div>
    </aside>
  )
}
