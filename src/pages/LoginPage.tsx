import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import Icon, { LogoMark } from '../components/Icon'

// Sign in (DS-6)
export default function LoginPage() {
  const { session, signIn } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (session) return <Navigate to="/" replace />

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const err = await signIn(email.trim().toLowerCase(), password)
    setError(err === 'Invalid login credentials' ? 'Wrong email or password. Please try again.' : err)
    setBusy(false)
  }

  return (
    <div className="login-screen">
      <div className="login-card">
        <div className="login-hero">
          <LogoMark size={60} />
          <h1>Welcome back</h1>
          <p>Sign in to continue reading.</p>
        </div>

        <form className="login-form" onSubmit={onSubmit}>
          <label className="field">
            Email
            <input
              type="email"
              autoComplete="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </label>
          <label className="field">
            Password
            <span className="input-wrap">
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <button
                type="button"
                className="icon-btn"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
                onClick={() => setShowPassword(!showPassword)}
              >
                <Icon name={showPassword ? 'eyeOff' : 'eye'} />
              </button>
            </span>
          </label>

          {error && (
            <p className="notice error" role="alert" style={{ margin: 0 }}>
              {error}
            </p>
          )}

          <button className="btn primary lg block" disabled={busy} style={{ marginTop: 6 }}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <p className="login-foot">
          Accounts are created by your admin.
          <br />
          Forgot your password? Ask your admin to reset it.
        </p>
      </div>
    </div>
  )
}
