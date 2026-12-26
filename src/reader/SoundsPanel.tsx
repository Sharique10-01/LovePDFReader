import Icon from '../components/Icon'
import { DEFAULT_VOL, SOUNDS, anyOn, type SoundId, type SoundMix } from '../lib/ambient/mix'

const ICONS: Record<SoundId, Parameters<typeof Icon>[0]['name']> = {
  rain: 'rain',
  fire: 'flame',
  cafe: 'cup',
  forest: 'tree',
  ocean: 'wave',
  crickets: 'moon',
  piano: 'music',
}

interface Props {
  mix: SoundMix
  waiting: boolean
  onResume: () => void
  onToggle: (id: SoundId) => void
  onVol: (id: SoundId, v: number) => void
  onMaster: (v: number) => void
  onStopAll: () => void
  onClose: () => void
}

/** Ambient sounds: turn sounds on, mix them, set the volume (BR-4.20). */
export default function SoundsPanel({ mix, waiting, onResume, onToggle, onVol, onMaster, onStopAll, onClose }: Props) {
  const playing = anyOn(mix)
  return (
    <aside className="side-panel right sounds" aria-label="Sounds">
      <div className="sheet-handle" aria-hidden="true" />
      <div className="panel-head">
        <h3>Sounds</h3>
        <button className="icon-btn" onClick={onClose} aria-label="Close sounds">
          <Icon name="close" size={20} />
        </button>
      </div>

      <div className="panel-body">
        {waiting && (
          <div className="snd-resume">
            <span>Your sounds from last time are ready.</span>
            <button className="btn primary small" onClick={onResume}>
              Play
            </button>
          </div>
        )}

        <div className="snd-master">
          <label className="range-field">
            <span>
              Volume <strong>{Math.round(mix.master * 100)}%</strong>
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={mix.master}
              aria-label="Master volume"
              onChange={(e) => onMaster(Number(e.target.value))}
            />
          </label>
          <button className="btn small" onClick={onStopAll} disabled={!playing}>
            Stop all
          </button>
        </div>

        <ul className="snd-list">
          {SOUNDS.map((s) => {
            const v = mix.sounds[s.id]
            const on = !!v?.on
            const vol = v?.vol ?? DEFAULT_VOL
            return (
              <li key={s.id} className={`snd-row ${on ? 'on' : ''}`}>
                <button
                  className="snd-toggle"
                  role="switch"
                  aria-checked={on}
                  aria-label={s.label}
                  onClick={() => onToggle(s.id)}
                >
                  <span className="snd-icon">
                    <Icon name={ICONS[s.id]} size={20} />
                  </span>
                  <span className="snd-text">
                    <strong>{s.label}</strong>
                    <small>{on && waiting ? 'Waiting for Play' : s.hint}</small>
                  </span>
                  <span className="snd-switch" aria-hidden="true" />
                </button>
                <input
                  className="snd-vol"
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={vol}
                  aria-label={`${s.label} volume`}
                  onChange={(e) => onVol(s.id, Number(e.target.value))}
                  style={{ ['--v' as string]: `${vol * 100}%` }}
                />
              </li>
            )
          })}
        </ul>

        <p className="panel-note">
          Turn on as many as you like and mix them. The sounds are made by the app as you listen, so they never loop.
          They fade out when you pause and stop when you leave the book.
        </p>
      </div>
    </aside>
  )
}
