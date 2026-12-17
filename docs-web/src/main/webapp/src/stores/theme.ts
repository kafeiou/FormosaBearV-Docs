import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { fetchThemeInfo, type ThemeInfo } from '@/api/app'

const DARK_MODE_KEY = 'fbv-dark-mode'
const FONT_SIZE_KEY = 'formosaFontSize'
const MIN_FONT_SIZE = 12
const MAX_FONT_SIZE = 22
const DEFAULT_FONT_SIZE = 14

export const useThemeStore = defineStore('theme', () => {
  const isDark = ref(false)
  const appName = ref('FormosaBearV')
  const brandColor = ref('')
  const fontSize = ref(DEFAULT_FONT_SIZE)

  const fontScalePercent = computed(() => Math.round((fontSize.value / DEFAULT_FONT_SIZE) * 100))

  function applyDarkClass(dark: boolean) {
    isDark.value = dark
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark-mode', dark)
      document.documentElement.style.colorScheme = dark ? 'dark' : 'light'
    }
    try {
      localStorage.setItem(DARK_MODE_KEY, dark ? 'true' : 'false')
    } catch {
      // Ignore storage errors
    }
  }

  function applyFontSize(sizePx: number) {
    let parsed = Number.isFinite(sizePx) ? Math.round(sizePx) : DEFAULT_FONT_SIZE
    if (parsed < MIN_FONT_SIZE) parsed = MIN_FONT_SIZE
    if (parsed > MAX_FONT_SIZE) parsed = MAX_FONT_SIZE
    fontSize.value = parsed
    if (typeof document !== 'undefined') {
      document.documentElement.style.setProperty('--app-font-size', `${parsed}px`)
      document.documentElement.style.fontSize = `${parsed}px`
      document.body.style.fontSize = `${parsed}px`
    }
    try {
      localStorage.setItem(FONT_SIZE_KEY, String(parsed))
    } catch {
      // Ignore storage errors
    }
  }

  function changeFontSize(delta: number) {
    applyFontSize(fontSize.value + delta)
  }

  function resetFontSize() {
    applyFontSize(DEFAULT_FONT_SIZE)
  }

  function initTheme() {
    let savedDark = false
    let savedFont = DEFAULT_FONT_SIZE
    try {
      savedDark = localStorage.getItem(DARK_MODE_KEY) === 'true'
      const rawFont = localStorage.getItem(FONT_SIZE_KEY)
      if (rawFont) {
        const parsed = parseInt(rawFont, 10)
        if (!Number.isNaN(parsed)) savedFont = parsed
      }
    } catch {
      // Ignore storage errors
    }
    applyDarkClass(savedDark)
    applyFontSize(savedFont)
  }

  function toggleDarkMode() {
    applyDarkClass(!isDark.value)
  }

  async function loadBranding() {
    try {
      const theme: ThemeInfo = await fetchThemeInfo()
      if (theme?.name && theme.name.trim()) {
        appName.value = theme.name.trim()
        if (typeof document !== 'undefined') {
          document.title = appName.value
        }
      }
      if (theme?.color) {
        brandColor.value = theme.color
      }
    } catch {
      // Fallback to default FormosaBearV branding
    }
  }

  return {
    isDark,
    appName,
    brandColor,
    fontSize,
    fontScalePercent,
    MIN_FONT_SIZE,
    MAX_FONT_SIZE,
    initTheme,
    applyDarkClass,
    applyFontSize,
    changeFontSize,
    resetFontSize,
    toggleDarkMode,
    loadBranding,
  }
})
