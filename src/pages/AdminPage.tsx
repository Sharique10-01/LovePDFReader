import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth/AuthProvider'
import Icon from '../components/Icon'
import { MB, fmtMb, initials, timeAgo } from '../lib/format'

interface AdminUserRow {
  id: string
  email: string
  full_name: string | null
  role: 'admin' | 'reader'
  status: 'active' | 'disabled'
  storage_limit_bytes: number
  storage_used_bytes: number
  created_at: string
  last_sign_in_at: string | null
}

async function callAdmin(body: Record<string, unknown>): Promise<string | null> {
  const { error } = await supabase.functions.invoke('admin-users', { body })
  if (!error) return null
  if (error instanceof FunctionsHttpError) {
    try {
      const data = await error.context.json()
      return data.error ?? error.message
    } catch {
      return error.message
    }
  }
  return error.message
}

export default function AdminPage() {
  const { profile } = useAuth()
  const [users, setUsers] = useState<AdminUserRow[]>([])
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [showCreate, setShowCreate] = useState(false)

  const [email, setEmail] = useState('')
  const [fullName, setFullName] = useState('')
  const [password, setPassword] = useState('')
  const [limitMb, setLimitMb] = useState(200)

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('admin_list_users')
    if (error) setMessage({ kind: 'error', text: error.message })
    else setUsers(data as AdminUserRow[])
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const run = async (body: Record<string, unknown>, okText: string) => {
    setBusy(true)
    setMessage(null)
    const err = await callAdmin(body)
    setMessage(err ? { kind: 'error', text: err } : { kind: 'success', text: okText })
    setBusy(false)
    if (!err) await load()
    return !err
  }

  const onCreate = async (e: FormEvent) => {
    e.preventDefault()
    const ok = await run(
      { action: 'create', email: email.trim().toLowerCase(), fullName, password, storageLimitMb: limitMb },
      `User ${email} created. Share the email and temporary password with them.`,
    )
    if (ok) {
      setEmail('')
      setFullName('')
      setPassword('')
      setShowCreate(false)
    }
  }

  const resetPassword = (u: AdminUserRow) => {
    const pw = window.prompt(`New password for ${u.email} (min 8 characters):`)
    if (pw) run({ action: 'reset_password', userId: u.id, password: pw }, `Password reset for ${u.email}.`)
  }

  const toggleStatus = (u: AdminUserRow) => {
    const status = u.status === 'active' ? 'disabled' : 'active'
    run({ action: 'set_status', userId: u.id, status }, `${u.email} is now ${status}.`)
  }

  const changeLimit = async (u: AdminUserRow) => {
    const v = window.prompt(`Storage limit for ${u.email} in MB:`, String(Math.round(u.storage_limit_bytes / MB)))
    const n = Number(v)
    if (!v || !Number.isFinite(n) || n <= 0) return
    const { error } = await supabase.rpc('admin_set_storage_limit', { target: u.id, limit_mb: Math.round(n) })
    setMessage(error ? { kind: 'error', text: error.message } : { kind: 'success', text: `Limit updated for ${u.email}.` })
    load()
  }

  const deleteUser = (u: AdminUserRow) => {
    if (window.confirm(`Delete ${u.email} and ALL their PDFs and notes? This cannot be undone.`)) {
      run({ action: 'delete', userId: u.id }, `${u.email} deleted.`)
    }
  }

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Users</h1>
          <p>Create accounts and manage who can read.</p>
        </div>
        <button className="btn primary" onClick={() => setShowCreate(!showCreate)}>
          <Icon name={showCreate ? 'close' : 'plus'} size={18} />
          {showCreate ? 'Cancel' : 'New user'}
        </button>
      </div>

      {message && (
        <p className={`notice ${message.kind}`} role="status" style={{ margin: 0 }}>
          {message.text}
        </p>
      )}

      {showCreate && (
        <form className="card create-user" onSubmit={onCreate}>
          <h2>New user</h2>
          <div className="form-grid">
            <label className="field">
              Email
              <input
                type="email"
                autoCapitalize="none"
                autoCorrect="off"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </label>
            <label className="field">
              Name
              <input value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </label>
            <label className="field">
              Temporary password
              <input
                value={password}
                minLength={8}
                autoCapitalize="none"
                autoCorrect="off"
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </label>
            <label className="field">
              Storage limit (MB)
              <input type="number" min={1} value={limitMb} onChange={(e) => setLimitMb(Number(e.target.value))} />
            </label>
          </div>
          <div>
            <button className="btn primary" disabled={busy}>
              <Icon name="check" size={18} /> Create user
            </button>
          </div>
        </form>
      )}

      <div className="card user-list">
        <div className="list-head">
          <h2>All users</h2>
          <span className="muted small">{users.length}</span>
        </div>
        {users.map((u) => {
          const isMe = u.id === profile?.id
          const pct = Math.min(100, Math.round((u.storage_used_bytes / u.storage_limit_bytes) * 100))
          const seen = timeAgo(u.last_sign_in_at)
          return (
            <div className="user-row" key={u.id}>
              <div className="user-main">
                <span className="avatar">{initials(u.full_name, u.email)}</span>
                <div style={{ minWidth: 0 }}>
                  <strong>
                    {u.full_name || '—'} {isMe && <span className="muted small">(you)</span>}
                  </strong>
                  <span>{u.email}</span>
                </div>
              </div>
              <div className="user-meta">
                {u.role === 'admin' && <span className="pill role">Admin</span>}
                <span className={`pill ${u.status}`}>{u.status === 'active' ? 'Active' : 'Disabled'}</span>
                <div>
                  <div className="meter" title={`${pct}% used`}>
                    <div style={{ width: `${pct}%` }} />
                  </div>
                  <div style={{ marginTop: 4 }}>
                    {fmtMb(u.storage_used_bytes)} of {fmtMb(u.storage_limit_bytes)}
                  </div>
                </div>
                <span>{seen ? `Seen ${seen}` : 'Never signed in'}</span>
              </div>
              <div className="user-actions">
                <button className="btn small" disabled={busy} onClick={() => resetPassword(u)}>
                  <Icon name="key" size={15} /> Password
                </button>
                <button className="btn small" disabled={busy} onClick={() => changeLimit(u)}>
                  <Icon name="database" size={15} /> Limit
                </button>
                {!isMe && (
                  <>
                    <button className="btn small" disabled={busy} onClick={() => toggleStatus(u)}>
                      <Icon name={u.status === 'active' ? 'ban' : 'check'} size={15} />
                      {u.status === 'active' ? 'Disable' : 'Enable'}
                    </button>
                    <button className="btn small danger" disabled={busy} onClick={() => deleteUser(u)}>
                      <Icon name="trash" size={15} /> Delete
                    </button>
                  </>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
