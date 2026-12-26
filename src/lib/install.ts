import { useSyncExternalStore } from 'react'

/**
 * Installing the app (BR-2.5). Chrome and Edge offer an install prompt event, which fires
 * once, early, so it is caught at start-up and kept until the user taps Install app.
 * iPhone and iPad have no prompt: the Account page shows the Share > Add to Home Screen steps.
 */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferred: InstallPromptEvent | null = null
let installedNow = false
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

export function watchInstall() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault() // keep it for our own button instead of the browser's mini bar
    deferred = e as InstallPromptEvent
    notify()
  })
  window.addEventListener('appinstalled', () => {
    deferred = null
    installedNow = true
    notify()
  })
}

const standalone = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true

const isIOS = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  // iPadOS reports itself as a Mac with a touch screen
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

export type InstallState = 'installed' | 'prompt' | 'ios' | 'unavailable'

const read = (): InstallState => {
  if (installedNow || standalone()) return 'installed'
  if (deferred) return 'prompt'
  if (isIOS()) return 'ios'
  return 'unavailable'
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function useInstall() {
  const state = useSyncExternalStore(subscribe, read)
  const install = async () => {
    if (!deferred) return
    const ev = deferred
    await ev.prompt()
    await ev.userChoice
    deferred = null // a prompt can be used only once
    notify()
  }
  return { state, install }
}
