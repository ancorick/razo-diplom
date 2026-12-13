import { useSyncExternalStore } from 'react'

/**
 * Colour theme preference: light, dark, or follow the OS.
 * The resolved theme lives in `<html data-theme>`; index.html sets it before
 * first paint with the same key, so there is no flash of the wrong theme.
 */
export type ThemePref = 'light' | 'dark' | 'system'

export const THEME_KEY = 'cvmatch:theme'
const THEME_COLOR = { light: '#0369a1', dark: '#111f2e' } as const

const hasWindow = typeof window !== 'undefined'
const media = hasWindow ? window.matchMedia('(prefers-color-scheme: dark)') : null
const listeners = new Set<() => void>()

function read(): ThemePref {
  try {
    const v = localStorage.getItem(THEME_KEY)
    return v === 'light' || v === 'dark' ? v : 'system'
  } catch {
    return 'system'
  }
}

let pref: ThemePref = hasWindow ? read() : 'system'

function apply() {
  if (!hasWindow) return
  const dark = pref === 'dark' || (pref === 'system' && !!media?.matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? THEME_COLOR.dark : THEME_COLOR.light)
}

function emit() {
  listeners.forEach((l) => l())
}

if (hasWindow) {
  apply()
  media?.addEventListener('change', () => {
    if (pref === 'system') apply()
  })
  // keep several open tabs in step
  window.addEventListener('storage', (e) => {
    if (e.key !== THEME_KEY) return
    pref = read()
    apply()
    emit()
  })
}

export function setThemePref(next: ThemePref) {
  pref = next
  try {
    if (next === 'system') localStorage.removeItem(THEME_KEY)
    else localStorage.setItem(THEME_KEY, next)
  } catch {
    // storage unavailable: the choice still applies for this visit
  }
  apply()
  emit()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useThemePref(): ThemePref {
  return useSyncExternalStore(subscribe, () => pref, () => 'system')
}
