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

export interface DocumentLanguageOption {
  key: string
  label: string
}

export const ACCEPTED_LANGUAGES: DocumentLanguageOption[] = [
  { key: 'chi_tra', label: '繁體中文' },
  { key: 'chi_sim', label: '简体中文' },
  { key: 'eng', label: 'English' },
  { key: 'jpn', label: '日本語' },
  { key: 'vie', label: 'Tiếng Việt' },
  { key: 'fra', label: 'Français' },
  { key: 'ita', label: 'Italiano' },
  { key: 'deu', label: 'Deutsch' },
  { key: 'spa', label: 'Español' },
  { key: 'por', label: 'Português' },
  { key: 'pol', label: 'Polski' },
  { key: 'rus', label: 'русский' },
  { key: 'ukr', label: 'українська' },
  { key: 'ara', label: 'العربية' },
  { key: 'hin', label: 'हिन्दी' },
  { key: 'tha', label: 'ภาษาไทย' },
  { key: 'kor', label: '한국어' },
  { key: 'nld', label: 'Nederlands' },
  { key: 'tur', label: 'Türkçe' },
  { key: 'heb', label: 'עברית' },
  { key: 'hun', label: 'Magyar' },
  { key: 'fin', label: 'Suomi' },
  { key: 'swe', label: 'Svenska' },
  { key: 'lav', label: 'Latviešu' },
  { key: 'dan', label: 'Dansk' },
  { key: 'nor', label: 'Norsk' },
  { key: 'ces', label: 'Czech' },
  { key: 'sqi', label: 'Shqip' },
  { key: 'srp', label: 'Српски' },
  { key: 'srp_latn', label: 'Srpski (Latin)' },
]

export function getLanguageLabel(key?: string | null): string {
  if (!key) return ''
  const matched = ACCEPTED_LANGUAGES.find((l) => l.key === key)
  return matched ? matched.label : key
}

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
