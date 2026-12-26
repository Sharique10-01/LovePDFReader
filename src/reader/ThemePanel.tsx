import { DEFAULT_CUSTOM, PRESET_THEMES, customToTheme, type CustomTheme, type Theme } from '../lib/themes'
import type { PageMode } from '../lib/preferences'
import Icon from '../components/Icon'

type Fit = 'page' | 'width' | 'custom'

interface Props {
  themeId: string
  custom: CustomTheme | null
  pageMode: PageMode
  canDouble: boolean
  showZoom: boolean
  zoomLabel: string
  fit: Fit
  onZoomIn: () => void
  onZoomOut: () => void
  onFit: (f: 'page' | 'width') => void
  onTheme: (id: string) => void
  onCustom: (c: CustomTheme) => void
  onPageMode: (m: PageMode) => void
  onClose: () => void
  /** On phones Full window lives here instead of in the toolbar */
  onFull?: () => void
}

/** What the paper and ink look like in a theme, for the swatch preview. */
function swatchColors(t: Theme) {
  if (t.dark) return { page: t.lift ?? '#1b202c', ink: t.tint ?? '#e7ddcc' }
  return { page: t.tint ?? '#ffffff', ink: '#3f3a33' }
}

function Swatch({ theme, selected, onClick }: { theme: Theme; selected: boolean; onClick: () => void }) {
  const { page, ink } = swatchColors(theme)
  return (
    <button className={`swatch ${selected ? 'selected' : ''}`} onClick={onClick} aria-pressed={selected}>
      <span className="swatch-bg" style={{ background: theme.background }}>
        <span className="swatch-page" style={{ background: page }}>
          <span style={{ background: ink }} />
          <span style={{ background: ink }} />
          <span style={{ background: ink, width: '60%' }} />
        </span>
        {selected && (
          <span className="swatch-check">
            <Icon name="check" size={12} strokeWidth={3} />
          </span>
        )}
      </span>
      <span className="swatch-name">{theme.name}</span>
    </button>
  )
}

export default function ThemePanel(props: Props) {
  const { themeId, custom, pageMode, canDouble, showZoom, zoomLabel, fit } = props
  const c = custom ?? DEFAULT_CUSTOM
  const setC = (patch: Partial<CustomTheme>) => {
    props.onCustom({ ...c, ...patch })
    props.onTheme('custom')
  }

  return (
    <aside className="side-panel right" aria-label="Lighting and layout">
      <div className="sheet-handle" aria-hidden="true" />
      <div className="panel-head">
        <h3>Lighting</h3>
        <button className="icon-btn" onClick={props.onClose} aria-label="Close settings">
          <Icon name="close" size={20} />
        </button>
      </div>

      <div className="panel-body">
        <div className="swatches">
          {PRESET_THEMES.map((t) => (
            <Swatch key={t.id} theme={t} selected={themeId === t.id} onClick={() => props.onTheme(t.id)} />
          ))}
          <Swatch theme={customToTheme(c)} selected={themeId === 'custom'} onClick={() => props.onTheme('custom')} />
        </div>

        <section className="panel-section">
          <h4>Custom lighting</h4>
          <div className="custom-grid">
            <label className="color-field">
              <input type="color" value={c.tint} onChange={(e) => setC({ tint: e.target.value })} />
              Page tint
            </label>
            <label className="color-field">
              <input type="color" value={c.bg1} onChange={(e) => setC({ bg1: e.target.value })} />
              Top colour
            </label>
            <label className="color-field">
              <input type="color" value={c.bg2} onChange={(e) => setC({ bg2: e.target.value })} />
              Bottom colour
            </label>
            <label className="check-field">
              <input type="checkbox" checked={c.dark} onChange={(e) => setC({ dark: e.target.checked })} />
              Dark page
            </label>
          </div>
          <label className="range-field">
            <span>
              Brightness <strong>{Math.round(c.brightness * 100)}%</strong>
            </span>
            <input
              type="range"
              min={0.6}
              max={1.2}
              step={0.02}
              value={c.brightness}
              onChange={(e) => setC({ brightness: Number(e.target.value) })}
            />
          </label>
        </section>

        {showZoom && (
          <section className="panel-section">
            <h4>Zoom</h4>
            <div className="zoom-row">
              <button className="btn" onClick={props.onZoomOut} aria-label="Zoom out">
                <Icon name="minus" size={18} />
              </button>
              <span className="zoom-value">{zoomLabel}</span>
              <button className="btn" onClick={props.onZoomIn} aria-label="Zoom in">
                <Icon name="plus" size={18} />
              </button>
            </div>
            <div className="p-segmented">
              <button className={fit === 'width' ? 'on' : ''} onClick={() => props.onFit('width')}>
                Fit width
              </button>
              <button className={fit === 'page' ? 'on' : ''} onClick={() => props.onFit('page')}>
                Fit page
              </button>
            </div>
          </section>
        )}

        {canDouble && (
          <section className="panel-section">
            <h4>Page layout</h4>
            <div className="p-segmented">
              <button className={pageMode === 'single' ? 'on' : ''} onClick={() => props.onPageMode('single')}>
                Single page
              </button>
              <button className={pageMode === 'double' ? 'on' : ''} onClick={() => props.onPageMode('double')}>
                Double page
              </button>
            </div>
          </section>
        )}

        {props.onFull && (
          <section className="panel-section">
            <h4>View</h4>
            <button className="btn" onClick={props.onFull}>
              <Icon name="expand" size={18} /> Full window
            </button>
          </section>
        )}

        <p className="panel-note">Your lighting and layout follow you to every device.</p>
      </div>
    </aside>
  )
}
