import { useAuth } from '../auth/AuthProvider'
import Icon from '../components/Icon'
import { MB, initials } from '../lib/format'

// Account screen, reached from the phone tab bar (DS-5). On desktop the same actions live in the avatar menu.
export default function AccountPage() {
  const { profile, signOut } = useAuth()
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
      <button className="btn lg block danger" onClick={signOut}>
        <Icon name="logout" size={18} /> Sign out
      </button>
      <p className="muted small" style={{ textAlign: 'center', margin: 0 }}>
        Need a new password? Ask your admin to reset it.
      </p>
    </div>
  )
}
