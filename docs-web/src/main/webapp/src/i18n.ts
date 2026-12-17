import { createI18n } from 'vue-i18n'
import en from './locale/en.json'
import { normalizeLocale } from './constants/locales'

type LocaleMessages = Record<string, unknown>

const localeLoaders: Record<string, () => Promise<{ default: LocaleMessages }>> = {
  de: () => import('./locale/de.json'),
  el: () => import('./locale/el.json'),
  es: () => import('./locale/es.json'),
  fr: () => import('./locale/fr.json'),
  it: () => import('./locale/it.json'),
  ja: () => import('./locale/ja.json'),
  pl: () => import('./locale/pl.json'),
  pt: () => import('./locale/pt.json'),
  pt_BR: () => import('./locale/pt_BR.json'),
  ru: () => import('./locale/ru.json'),
  sq_AL: () => import('./locale/sq_AL.json'),
  sr: () => import('./locale/sr.json'),
  vi: () => import('./locale/vi.json'),
  zh_CN: () => import('./locale/zh_CN.json'),
  zh_TW: () => import('./locale/zh_TW.json'),
}

const loadedLocales = new Set<string>(['en'])
const localeListeners = new Set<(locale: string) => void>()

export const i18n = createI18n({
  legacy: false,
  locale: 'en',
  fallbackLocale: 'en',
  messages: {
    en,
  },
  missingWarn: false,
  fallbackWarn: false,
})

export function onLocaleChange(listener: (locale: string) => void): () => void {
  localeListeners.add(listener)
  return () => {
    localeListeners.delete(listener)
  }
}

export function getActiveLocale(): string {
  return String(i18n.global.locale.value || 'en')
}

export async function setLocale(rawLocale: string, persist = true): Promise<string> {
  const code = normalizeLocale(rawLocale)
  if (!loadedLocales.has(code) && localeLoaders[code]) {
    const mod = await localeLoaders[code]()
    i18n.global.setLocaleMessage(code, mod.default as typeof en)
    loadedLocales.add(code)
  }
  i18n.global.locale.value = code as 'en'
  if (typeof document !== 'undefined') {
    document.documentElement.lang = code.replace('_', '-')
  }
  if (persist) {
    try {
      localStorage.setItem('overrideLang', code)
    } catch {
      // Ignore storage errors
    }
  }
  localeListeners.forEach((fn) => fn(code))
  return code
}
