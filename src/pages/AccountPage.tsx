import { useAuth } from '../auth/AuthProvider'
import Icon from '../components/Icon'
import { MB, initials } from '../lib/format'
import { useInstall, type InstallState } from '../lib/install'

// Account screen, reached from the phone tab bar (DS-5). On desktop the same actions live in the avatar menu.
export default function AccountPage() {
  const { profile, signOut } = useAuth()
  const { state, install } = useInstall()
  return (
    <div className="page" style={{ maxWidth: 560 }}>
      <div className="page-head">
        <h1>Account</h1>
      </div>
      <div className="card account-card">
        <span className="avatar">{initials(profile?.full_name, profile?.email)}</span>
        <strong>{profile?.full_name || 'Reader'}</strong>
        <span className="muted">{profile?.email}</span>
        <span className="pill role" style={{ marginTop: 8 }}>
          {profile?.role === 'admin' ? 'Admin' : 'Reader'}
        </span>
      </div>
      <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <Icon name="database" size={20} style={{ color: 'var(--muted)' }} />
        <span style={{ flex: 1 }}>Storage limit</span>
        <strong>{Math.round((profile?.storage_limit_bytes ?? 0) / MB)} MB</strong>
      </div>
      <InstallCard state={state} onInstall={install} />
      <button className="btn lg block danger" onClick={signOut}>
        <Icon name="logout" size={18} /> Sign out
      </button>
      <p className="muted small" style={{ textAlign: 'center', margin: 0 }}>
        Need a new password? Ask your admin to reset it.
      </p>
      <p className="muted small" style={{ textAlign: 'center', margin: 0 }}>
        LovePDFReader {__APP_VERSION__}
      </p>
    </div>
  )
}

/** Install app (BR-2.5): the browser's prompt where there is one, the steps on iPhone and iPad. */
function InstallCard({ state, onInstall }: { state: InstallState; onInstall: () => void }) {
  if (state === 'unavailable') return null
  return (
    <div className="card install-card">
      <div className="install-head">
        <img src="/icons/icon-192.png" alt="" />
        <div>
          <strong>{state === 'installed' ? 'App installed' : 'Install the app'}</strong>
          <span className="muted small">
            {state === 'installed'
              ? 'LovePDFReader is on this device and opens in its own window.'
              : 'Open LovePDFReader from your home screen, in its own window, like any other app.'}
          </span>
        </div>
      </div>
      {state === 'prompt' && (
        <button className="btn primary block" onClick={onInstall}>
          <Icon name="download" size={18} /> Install app
        </button>
      )}
      {state === 'ios' && (
        <ol>
          <li>
            Open this page in <strong>Safari</strong>.
          </li>
          <li>
            Tap <strong>Share</strong> <Icon name="share" size={16} className="inline-icon" /> at the bottom (on iPad, at the
            top).
          </li>
          <li>
            Choose <strong>Add to Home Screen</strong>, then <strong>Add</strong>.
          </li>
        </ol>
      )}
    </div>
  )
}
