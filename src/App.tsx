import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { BrowserRouter, Link, Navigate, NavLink, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { AuthProvider, useAuth } from './auth/AuthProvider'
import { isConfigured } from './lib/supabase'
import Icon, { LogoMark } from './components/Icon'
import { initials } from './lib/format'
import { useInstall } from './lib/install'
import LoginPage from './pages/LoginPage'
import LibraryPage from './pages/LibraryPage'
import AdminPage from './pages/AdminPage'
import AccountPage from './pages/AccountPage'
import NotebookPage from './pages/NotebookPage'
// The reader and the print sheet carry the PDF engine and the summary editor; they load
// only when opened, so the library and sign-in load faster (BR-2.6)
const ReaderPage = lazy(() => import('./reader/ReaderPage'))
const PrintSheet = lazy(() => import('./pages/PrintSheet'))
import AppStatus from './components/AppStatus'

function RequireAuth({ adminOnly = false, children }: { adminOnly?: boolean; children: ReactNode }) {
  const { session, profile, loading } = useAuth()
  if (loading) return <div className="center muted">Loading…</div>
  if (!session) return <Navigate to="/login" replace />
  if (adminOnly && profile?.role !== 'admin') return <Navigate to="/" replace />
  return <>{children}</>
}

function AccountMenu() {
  const { profile, signOut } = useAuth()
  const { state: installState, install } = useInstall()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const location = useLocation()

  useEffect(() => setOpen(false), [location.pathname])
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div className="account" ref={ref}>
      <button className="avatar" aria-label="Account menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        {initials(profile?.full_name, profile?.email)}
      </button>
      {open && (
        <div className="menu" role="menu">
          <div className="menu-head">
            <strong>{profile?.full_name || 'Reader'}</strong>
            <span>{profile?.email}</span>
          </div>
          {/* Desktop Chrome and Edge (BR-2.5); phones use the Account tab */}
          {installState === 'prompt' && (
            <button role="menuitem" onClick={install}>
              <Icon name="download" size={18} /> Install app
            </button>
          )}
          <button role="menuitem" onClick={signOut}>
            <Icon name="logout" size={18} /> Sign out
          </button>
        </div>
      )}
    </div>
  )
}

function Shell() {
  const { profile } = useAuth()
  const isAdmin = profile?.role === 'admin'
  return (
    <div className="shell">
      <header className="topbar">
        <div className="topbar-inner">
          <Link to="/" className="brand-link">
            <LogoMark size={32} />
            <span className="wordmark">LovePDFReader</span>
          </Link>
          <nav className="top-tabs" aria-label="Main">
            <NavLink to="/" end>
              Library
            </NavLink>
            <NavLink to="/notebook">Notebook</NavLink>
            {isAdmin && <NavLink to="/admin">Admin</NavLink>}
          </nav>
          <AccountMenu />
        </div>
      </header>

      <main>
        <Outlet />
      </main>

      {/* Phone bottom tab bar (DS-5) */}
      <nav className="tabbar" aria-label="Main">
        <NavLink to="/" end>
          <Icon name="book" size={24} />
          Library
        </NavLink>
        <NavLink to="/notebook">
          <Icon name="notebook" size={24} />
          Notebook
        </NavLink>
        {isAdmin && (
          <NavLink to="/admin">
            <Icon name="shield" size={24} />
            Admin
          </NavLink>
        )}
        <NavLink to="/account">
          <Icon name="user" size={24} />
          Account
        </NavLink>
      </nav>
    </div>
  )
}

function NotConfigured() {
  return (
    <div className="login-screen">
      <div className="login-card">
        <div className="login-hero">
          <LogoMark size={56} />
          <h1>LovePDFReader</h1>
          <p className="error">Supabase is not configured.</p>
        </div>
        <p className="login-foot">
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
      <AppStatus />
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/read/:id"
            element={
              <RequireAuth>
                <Suspense fallback={<div className="center muted">Opening the book…</div>}>
                  <ReaderPage />
                </Suspense>
              </RequireAuth>
            }
          />
          <Route
            path="/print/:id"
            element={
              <RequireAuth>
                <Suspense fallback={<div className="center muted">Preparing the revision sheet…</div>}>
                  <PrintSheet />
                </Suspense>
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
            <Route path="notebook" element={<NotebookPage />} />
            <Route path="account" element={<AccountPage />} />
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
