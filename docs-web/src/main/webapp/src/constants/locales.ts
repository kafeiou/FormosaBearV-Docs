export interface SupportedLocale {
  code: string
  label: string
  docLang: string
}

export const SUPPORTED_LOCALES: SupportedLocale[] = [
  { code: 'zh_TW', label: '繁體中文 (Traditional Chinese)', docLang: 'chi_tra' },
  { code: 'zh_CN', label: '简体中文 (Simplified Chinese)', docLang: 'chi_sim' },
  { code: 'en', label: 'English', docLang: 'eng' },
  { code: 'ja', label: '日本語 (Japanese)', docLang: 'jpn' },
  { code: 'vi', label: 'Tiếng Việt (Vietnamese)', docLang: 'vie' },
  { code: 'de', label: 'Deutsch (German)', docLang: 'deu' },
  { code: 'fr', label: 'Français (French)', docLang: 'fra' },
  { code: 'es', label: 'Español (Spanish)', docLang: 'spa' },
  { code: 'it', label: 'Italiano (Italian)', docLang: 'ita' },
  { code: 'pt', label: 'Português (Portuguese)', docLang: 'por' },
  { code: 'pt_BR', label: 'Português do Brasil', docLang: 'por' },
  { code: 'pl', label: 'Polski (Polish)', docLang: 'pol' },
  { code: 'ru', label: 'Русский (Russian)', docLang: 'rus' },
  { code: 'el', label: 'Ελληνικά (Greek)', docLang: 'ell' },
  { code: 'sq_AL', label: 'Shqip (Albanian)', docLang: 'sqi' },
  { code: 'sr', label: 'Srpski (Serbian)', docLang: 'srp' },
]

export const SUPPORTED_LOCALE_CODES = SUPPORTED_LOCALES.map((l) => l.code)

export function normalizeLocale(raw?: string | null): string {
  if (!raw || !raw.trim()) return 'en'
  const cleaned = raw.trim().replace(/-/g, '_')
  const exact = SUPPORTED_LOCALES.find((l) => l.code === cleaned)
  if (exact) return exact.code

  const lower = cleaned.toLowerCase()
  const ci = SUPPORTED_LOCALES.find((l) => l.code.toLowerCase() === lower)
  if (ci) return ci.code

  if (lower.startsWith('zh')) {
    return lower.includes('cn') || lower.includes('hans') || lower.includes('sg') ? 'zh_CN' : 'zh_TW'
  }
  const prefix = lower.split('_')[0]
  const byPrefix = SUPPORTED_LOCALES.find((l) => l.code.toLowerCase() === prefix)
  return byPrefix ? byPrefix.code : 'en'
}

export function detectInitialLocale(): string {
  try {
    const saved = localStorage.getItem('overrideLang')
    if (saved) return normalizeLocale(saved)
  } catch {
    // Ignore storage errors in restricted environments
  }
  if (typeof navigator !== 'undefined' && navigator.language) {
    return normalizeLocale(navigator.language)
  }
  return 'en'
}
