import type { ReactNode } from 'react'
import { BrowserRouter, Navigate, NavLink, Outlet, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './auth/AuthProvider'
import { isConfigured } from './lib/supabase'
import LoginPage from './pages/LoginPage'
import LibraryPage from './pages/LibraryPage'
import AdminPage from './pages/AdminPage'
import ReaderPage from './reader/ReaderPage'

function RequireAuth({ adminOnly = false, children }: { adminOnly?: boolean; children: ReactNode }) {
  const { session, profile, loading } = useAuth()
  if (loading) return <div className="center muted">Loading…</div>
  if (!session) return <Navigate to="/login" replace />
  if (adminOnly && profile?.role !== 'admin') return <Navigate to="/" replace />
  return <>{children}</>
}

function Shell() {
  const { profile, signOut } = useAuth()
  return (
    <div className="shell">
      <header className="topbar">
        <span className="brand">LovePDFReader</span>
        <nav>
          <NavLink to="/" end>
            Library
          </NavLink>
          {profile?.role === 'admin' && <NavLink to="/admin">Admin</NavLink>}
        </nav>
        <div className="user">
          <span className="muted small">{profile?.full_name || profile?.email}</span>
          <button className="btn small" onClick={signOut}>
            Sign out
          </button>
        </div>
      </header>
      <main>
        <Outlet />
      </main>
    </div>
  )
}

function NotConfigured() {
  return (
    <div className="login-screen">
      <div className="card login-card">
        <h1 className="brand">LovePDFReader</h1>
        <p className="error">Supabase is not configured.</p>
        <p className="muted small">
          Copy <code>.env.example</code> to <code>.env</code>, fill in your project URL and publishable key, then restart{' '}
          <code>npm run dev</code>.
        </p>
      </div>
    </div>
  )
}

export default function App() {
  if (!isConfigured) return <NotConfigured />
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/read/:id"
            element={
              <RequireAuth>
                <ReaderPage />
              </RequireAuth>
            }
          />
          <Route
            element={
              <RequireAuth>
                <Shell />
              </RequireAuth>
            }
          >
            <Route index element={<LibraryPage />} />
            <Route
              path="admin"
              element={
                <RequireAuth adminOnly>
                  <AdminPage />
                </RequireAuth>
              }
            />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
