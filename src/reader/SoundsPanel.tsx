import Icon from '../components/Icon'
import { DEFAULT_VOL, SOUNDS, anyOn, type SoundId, type SoundMix } from '../lib/ambient/mix'
import { MOOD_PRESETS, presetName, type MoodPreset } from '../lib/ambient/presets'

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
  onPreset: (p: MoodPreset) => void
  onClose: () => void
}

/** Ambient sounds: mood presets, then each sound to mix by hand (BR-4.20, BR-4.22). */
export default function SoundsPanel({
  mix,
  waiting,
  onResume,
  onToggle,
  onVol,
  onMaster,
  onStopAll,
  onPreset,
  onClose,
}: Props) {
  const playing = anyOn(mix)
  const active = playing ? mix.preset : null
  const mixName = playing ? (presetName(mix.preset) ?? 'Custom') : null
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

        <section className="snd-moods" aria-label="Moods">
          <h4 className="snd-head">Moods</h4>
          <div className="snd-presets">
            {MOOD_PRESETS.map((p) => (
              <button
                key={p.id}
                className={`snd-preset ${active === p.id ? 'on' : ''}`}
                aria-pressed={active === p.id}
                onClick={() => onPreset(p)}
                title={
                  active === p.id
                    ? waiting
                      ? `Play ${p.name}`
                      : `Turn off ${p.name}`
                    : `${p.name}: sounds and lighting`
                }
              >
                <span className="snd-icon">
                  <Icon name={p.icon} size={18} />
                </span>
                <strong>{p.name}</strong>
                <small>{p.hint}</small>
              </button>
            ))}
          </div>
        </section>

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

        <section aria-label="Your mix">
          <h4 className="snd-head">
            Your mix
            {mixName && <span className={`snd-mixname ${mix.preset ? '' : 'custom'}`}>{mixName}</span>}
          </h4>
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
        </section>

        <p className="panel-note">
          A mood sets the sounds and the lighting together; tap it again to turn its sounds off. Turn on as many sounds
          as you like and mix them. The sounds are made by the app as you listen, so they never loop. They fade out when
          you pause and stop when you leave the book.
        </p>
      </div>
    </aside>
  )
}
