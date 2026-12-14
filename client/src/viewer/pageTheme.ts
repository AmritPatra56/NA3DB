import { useEffect, useState } from 'react'

/**
 * Whether the page is dark, worked out the same way its stylesheet does.
 *
 * NA3DB's theme switch writes data-theme on <html> and leaves it off for
 * "auto", where the device decides (public/style.css). The viewer cannot
 * read a CSS variable for this: what it needs is a boolean, to colour the
 * WebGL scene and to tell Moorhen's own UI which way round it is.
 */
export function pageIsDark(): boolean {
  if (typeof document === 'undefined') return false
  const asked = document.documentElement.dataset.theme
  if (asked === 'dark') return true
  if (asked === 'light') return false
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

/** The same, kept current: the switch is a page away from this component. */
export function usePageIsDark(): boolean {
  const [dark, setDark] = useState(pageIsDark)

  useEffect(() => {
    const follow = () => setDark(pageIsDark())
    // The attribute changes when the reader uses the switch; the media
    // query changes when the device does and the switch is on auto.
    const watcher = new MutationObserver(follow)
    watcher.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    media.addEventListener('change', follow)
    follow()
    return () => {
      watcher.disconnect()
      media.removeEventListener('change', follow)
    }
  }, [])

  return dark
}

/**
 * The scene's background, as Moorhen wants it: four channels, 0 to 1.
 *
 * The dark one is the page's own --bg-primary, so the pane does not read as
 * a lighter or darker panel sitting on the page. The light one is white
 * rather than the page's near-white, because the ribbon is white and a
 * white-on-white ribbon is only shading -- which is how it has always
 * looked, and not something to change while adding a dark mode.
 */
export const SCENE_BACKGROUND = {
  dark: [0x11 / 255, 0x16 / 255, 0x1d / 255, 1] as [number, number, number, number],
  light: [1, 1, 1, 1] as [number, number, number, number]
}
