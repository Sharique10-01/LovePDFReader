/**
 * Keeps two CSS variables up to date for the on-screen keyboard (BR-2.4):
 *   --kb   how much of the bottom of the screen the keyboard covers (0px when closed)
 *   --vvh  the height still visible above it
 * Bottom sheets and the phone highlight bar use them to stay above the keyboard.
 * Phone browsers overlay the keyboard instead of shrinking the page, so fixed
 * elements at bottom: 0 would otherwise sit underneath it.
 */
export function trackKeyboard() {
  const vv = window.visualViewport
  if (!vv) return
  const root = document.documentElement.style
  let frame = 0
  const apply = () => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => {
      const covered = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop))
      // Small differences come from browser bars, not the keyboard
      root.setProperty('--kb', `${covered > 80 ? covered : 0}px`)
      root.setProperty('--vvh', `${Math.round(vv.height)}px`)
    })
  }
  vv.addEventListener('resize', apply)
  vv.addEventListener('scroll', apply)
  apply()
}
