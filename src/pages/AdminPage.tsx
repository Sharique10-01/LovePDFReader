import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth/AuthProvider'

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

const MB = 1048576
const fmtMb = (bytes: number) => `${(bytes / MB).toFixed(bytes < 10 * MB ? 1 : 0)} MB`
const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleString() : 'Never')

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
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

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
    setMessage(err ? { kind: 'error', text: err } : { kind: 'ok', text: okText })
    setBusy(false)
    if (!err) await load()
    return !err
  }

  const onCreate = async (e: FormEvent) => {
    e.preventDefault()
    const ok = await run(
      { action: 'create', email, fullName, password, storageLimitMb: limitMb },
      `User ${email} created. Share the email and temporary password with them.`,
    )
    if (ok) {
      setEmail('')
      setFullName('')
      setPassword('')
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
    setMessage(error ? { kind: 'error', text: error.message } : { kind: 'ok', text: `Limit updated for ${u.email}.` })
    load()
  }

  const deleteUser = (u: AdminUserRow) => {
    if (window.confirm(`Delete ${u.email} and ALL their PDFs and notes? This cannot be undone.`)) {
      run({ action: 'delete', userId: u.id }, `${u.email} deleted.`)
    }
  }

  return (
    <div className="page">
      <h2>Admin: users</h2>

      {message && <p className={message.kind === 'ok' ? 'success' : 'error'}>{message.text}</p>}

      <form className="card create-user" onSubmit={onCreate}>
        <h3>Create user</h3>
        <div className="form-grid">
          <label>
            Email
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </label>
          <label>
            Name
            <input value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </label>
          <label>
            Temporary password
            <input value={password} minLength={8} onChange={(e) => setPassword(e.target.value)} required />
          </label>
          <label>
            Storage limit (MB)
            <input type="number" min={1} value={limitMb} onChange={(e) => setLimitMb(Number(e.target.value))} />
          </label>
        </div>
        <button className="btn primary" disabled={busy}>
          Create user
        </button>
      </form>

      <div className="card table-wrap">
        <table>
          <thead>
            <tr>
              <th>User</th>
              <th>Role</th>
              <th>Status</th>
              <th>Storage</th>
              <th>Last login</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => {
              const isMe = u.id === profile?.id
              return (
                <tr key={u.id}>
                  <td>
                    <strong>{u.full_name || '—'}</strong>
                    <div className="muted small">{u.email}</div>
                  </td>
                  <td>{u.role}</td>
                  <td>
                    <span className={`pill ${u.status}`}>{u.status}</span>
                  </td>
                  <td>
                    {fmtMb(u.storage_used_bytes)} / {fmtMb(u.storage_limit_bytes)}
                  </td>
                  <td className="small">{fmtDate(u.last_sign_in_at)}</td>
                  <td className="actions">
                    <button className="btn small" disabled={busy} onClick={() => resetPassword(u)}>
                      Reset password
                    </button>
                    <button className="btn small" disabled={busy} onClick={() => changeLimit(u)}>
                      Limit
                    </button>
                    {!isMe && (
                      <>
                        <button className="btn small" disabled={busy} onClick={() => toggleStatus(u)}>
                          {u.status === 'active' ? 'Disable' : 'Enable'}
                        </button>
                        <button className="btn small danger" disabled={busy} onClick={() => deleteUser(u)}>
                          Delete
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
