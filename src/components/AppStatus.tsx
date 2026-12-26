import { useEffect, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import Icon from './Icon'

/**
 * App-wide notices (BR-2.5): "You're offline", and "A new version is ready" with a Reload
 * button, so a new version never reloads the page by itself in the middle of reading.
 */
export default function AppStatus() {
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    // The browser checks on each open; long reading sessions also check every hour
    onRegisteredSW(_url, reg) {
      if (reg) setInterval(() => navigator.onLine && reg.update(), 60 * 60 * 1000)
    },
  })

  if (online && !needRefresh) return null
  return (
    <div className="app-notices">
      {!online && (
        <div className="app-offline" role="status">
          <Icon name="offline" size={16} />
          You're offline. Books and notes need internet.
        </div>
      )}
      {needRefresh && (
        <div className="app-update" role="status">
          <span>A new version is ready.</span>
          <button className="btn primary small" onClick={() => updateServiceWorker(true)}>
            Reload
          </button>
          <button className="icon-btn" aria-label="Later" onClick={() => setNeedRefresh(false)}>
            <Icon name="close" size={18} />
          </button>
        </div>
      )}
    </div>
  )
}
