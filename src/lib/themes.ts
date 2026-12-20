// Reading lighting themes (BRD 5.3). Colored tints are blended over the page so text stays sharp.

export interface CustomTheme {
  tint: string // page tint (multiply)
  bg1: string // background gradient start
  bg2: string // background gradient end
  brightness: number // 0.6 .. 1.2
  dark: boolean // dark page (inverted) with tinted text
}

export interface Theme {
  id: string
  name: string
  tint: string | null // multiply over the page: colors the paper (or the text on dark pages)
  lift: string | null // screen over the page: lifts pure black to a soft dark color
  dark: boolean
  brightness: number
  background: string
  uiDark: boolean // light or dark toolbars
}

export const PRESET_THEMES: Theme[] = [
  { id: 'original', name: 'Original', tint: null, lift: null, dark: false, brightness: 1, background: 'linear-gradient(160deg, #e9e5dd, #d8d2c6)', uiDark: false },
  { id: 'paper', name: 'Paper / Sepia', tint: '#f3e2bf', lift: null, dark: false, brightness: 1, background: 'linear-gradient(160deg, #e8d9bd, #cdb38a)', uiDark: false },
  { id: 'night', name: 'Warm Night Light', tint: '#ffc98f', lift: null, dark: false, brightness: 0.88, background: 'linear-gradient(160deg, #3a2516, #1d130c)', uiDark: true },
  { id: 'study', name: 'Study Focus', tint: '#dcefe7', lift: null, dark: false, brightness: 1, background: 'linear-gradient(160deg, #cfe7e0, #a9cbdc)', uiDark: false },
  { id: 'midnight', name: 'Midnight', tint: '#ffd9a8', lift: '#1b2130', dark: true, brightness: 0.95, background: 'linear-gradient(160deg, #141a28, #080b12)', uiDark: true },
  { id: 'dusk', name: 'Dusk', tint: '#f8ddd4', lift: null, dark: false, brightness: 0.97, background: 'linear-gradient(160deg, #3b2a5c, #9c5b7f 55%, #f0a986)', uiDark: true },
  { id: 'forest', name: 'Forest', tint: '#e6eed2', lift: null, dark: false, brightness: 0.97, background: 'linear-gradient(160deg, #1f3d2f, #4f7a4c)', uiDark: true },
  { id: 'ocean', name: 'Ocean', tint: '#dde9f4', lift: null, dark: false, brightness: 0.98, background: 'linear-gradient(160deg, #0f2f4a, #3c7fa3)', uiDark: true },
]

export const DEFAULT_CUSTOM: CustomTheme = {
  tint: '#f5e6c8',
  bg1: '#5b4a7a',
  bg2: '#d98c6f',
  brightness: 1,
  dark: false,
}

function isDarkColor(hex: string) {
  const n = parseInt(hex.replace('#', ''), 16)
  const r = (n >> 16) & 255
  const g = (n >> 8) & 255
  const b = n & 255
  return 0.299 * r + 0.587 * g + 0.114 * b < 128
}

export function customToTheme(c: CustomTheme): Theme {
  return {
    id: 'custom',
    name: 'Custom',
    tint: c.tint,
    lift: c.dark ? '#1a1d26' : null,
    dark: c.dark,
    brightness: c.brightness,
    background: `linear-gradient(160deg, ${c.bg1}, ${c.bg2})`,
    uiDark: isDarkColor(c.bg1),
  }
}

export function resolveTheme(id: string, custom: CustomTheme | null): Theme {
  if (id === 'custom') return customToTheme(custom ?? DEFAULT_CUSTOM)
  return PRESET_THEMES.find((t) => t.id === id) ?? PRESET_THEMES[1]
}

/** CSS filter applied to the page canvas. */
export function pageFilter(t: Theme) {
  const parts = []
  if (t.dark) parts.push('invert(1) hue-rotate(180deg)')
  if (t.brightness !== 1) parts.push(`brightness(${t.brightness})`)
  return parts.length ? parts.join(' ') : undefined
}
