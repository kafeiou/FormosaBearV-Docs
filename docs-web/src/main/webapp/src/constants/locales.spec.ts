import { describe, expect, it } from 'vitest'
import { normalizeLocale, SUPPORTED_LOCALES } from './locales'

describe('locales normalization', () => {
  it('supports all 16 FormosaBearV locales', () => {
    expect(SUPPORTED_LOCALES).toHaveLength(16)
  })

  it('normalizes exact, hyphenated, and Chinese locale tags', () => {
    expect(normalizeLocale('zh-TW')).toBe('zh_TW')
    expect(normalizeLocale('zh-Hant')).toBe('zh_TW')
    expect(normalizeLocale('zh-CN')).toBe('zh_CN')
    expect(normalizeLocale('zh-Hans-CN')).toBe('zh_CN')
    expect(normalizeLocale('ja-JP')).toBe('ja')
    expect(normalizeLocale('vi-VN')).toBe('vi')
    expect(normalizeLocale('pt-BR')).toBe('pt_BR')
    expect(normalizeLocale('sq-AL')).toBe('sq_AL')
  })

  it('falls back to English for unknown locales', () => {
    expect(normalizeLocale('xx-UNKNOWN')).toBe('en')
    expect(normalizeLocale('')).toBe('en')
    expect(normalizeLocale(null)).toBe('en')
  })
})
