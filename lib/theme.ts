// Applies Light/Dark: the "dark" class (Tailwind) and the browser / phone status-bar colour (theme-color).
export const THEME_DARK = '#111827' // = header colour in dark mode
export const THEME_LIGHT = '#ffffff'

export function applyTheme(dark: boolean) {
  try {
    document.documentElement.classList.toggle('dark', dark)
    let meta = document.querySelector('meta[name="theme-color"]') as HTMLMetaElement | null
    if (!meta) { meta = document.createElement('meta'); meta.name = 'theme-color'; document.head.appendChild(meta) }
    meta.content = dark ? THEME_DARK : THEME_LIGHT
  } catch {}
}
