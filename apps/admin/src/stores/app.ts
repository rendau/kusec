import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { useOsTheme } from 'naive-ui'

const WIDTH_STORAGE_KEY = 'kusec_admin_sidebar_width'
const THEME_STORAGE_KEY = 'kusec_admin_theme_mode'

export const SIDEBAR_MIN_WIDTH = 220
export const SIDEBAR_MAX_WIDTH = 440
const SIDEBAR_DEFAULT_WIDTH = 272

export type ThemeMode = 'system' | 'light' | 'dark'

function readStoredWidth(): number {
  const raw = Number(localStorage.getItem(WIDTH_STORAGE_KEY))
  if (Number.isFinite(raw) && raw >= SIDEBAR_MIN_WIDTH && raw <= SIDEBAR_MAX_WIDTH) {
    return raw
  }
  return SIDEBAR_DEFAULT_WIDTH
}

function readStoredThemeMode(): ThemeMode {
  const raw = localStorage.getItem(THEME_STORAGE_KEY)
  if (raw === 'light' || raw === 'dark' || raw === 'system') return raw
  return 'system'
}

/**
 * Global application UI state (theme preference, sidebar geometry, global
 * secret value masking and command palette visibility).
 */
export const useAppStore = defineStore('app', () => {
  const osTheme = useOsTheme()
  const themeMode = ref<ThemeMode>(readStoredThemeMode())
  const sidebarCollapsed = ref(false)
  const sidebarWidth = ref(readStoredWidth())

  /** Secrets are masked by default to avoid shoulder-surfing / screen-share leaks. */
  const secretsRevealed = ref(false)
  const commandPaletteOpen = ref(false)

  const isDark = computed<boolean>(() => {
    if (themeMode.value === 'dark') return true
    if (themeMode.value === 'light') return false
    return osTheme.value === 'dark'
  })

  function setThemeMode(mode: ThemeMode): void {
    themeMode.value = mode
    localStorage.setItem(THEME_STORAGE_KEY, mode)
  }

  function cycleThemeMode(): void {
    const order: ThemeMode[] = ['system', 'dark', 'light']
    const next = order[(order.indexOf(themeMode.value) + 1) % order.length] ?? 'system'
    setThemeMode(next)
  }

  function toggleSidebar(): void {
    sidebarCollapsed.value = !sidebarCollapsed.value
  }

  function setSidebarWidth(width: number): void {
    const clamped = Math.min(
      SIDEBAR_MAX_WIDTH,
      Math.max(SIDEBAR_MIN_WIDTH, Math.round(width)),
    )
    sidebarWidth.value = clamped
    localStorage.setItem(WIDTH_STORAGE_KEY, String(clamped))
  }

  function toggleSecretsRevealed(): void {
    secretsRevealed.value = !secretsRevealed.value
  }

  function openCommandPalette(): void {
    commandPaletteOpen.value = true
  }

  function closeCommandPalette(): void {
    commandPaletteOpen.value = false
  }

  return {
    themeMode,
    isDark,
    sidebarCollapsed,
    sidebarWidth,
    secretsRevealed,
    commandPaletteOpen,
    setThemeMode,
    cycleThemeMode,
    toggleSidebar,
    setSidebarWidth,
    toggleSecretsRevealed,
    openCommandPalette,
    closeCommandPalette,
  }
})
