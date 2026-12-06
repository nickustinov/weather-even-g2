/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest'
import en from './locales/en.json'
import { isLocale, SUPPORTED_LOCALES, translator } from './i18n'

describe('translator', () => {
  it('translates into the requested locale regardless of the active one', () => {
    expect(translator('de').t('glasses.stat_feels')).toBe('gef')
    expect(translator('en').t('glasses.stat_feels')).toBe('feels')
  })

  it('substitutes parameters', () => {
    expect(translator('en').t('glasses.daylight_left', { value: '1h 40m' })).toBe('1h 40m daylight left')
  })

  it('falls back to English for a missing key, then to the key itself', () => {
    expect(translator('de').t('no.such.key')).toBe('no.such.key')
  })

  it('returns arrays', () => {
    expect(translator('en').tArr('days_short')[0]).toBe('sun')
    expect(translator('ru').tArr('wind_dir')).toHaveLength(8)
  })
})

describe('isLocale', () => {
  it('accepts supported locales only', () => {
    expect(isLocale('ja')).toBe(true)
    expect(isLocale('xx')).toBe(false)
  })
})

// The widget is rendered on the server for whichever language the user picked,
// so a key missing from one locale would silently show English on the glasses.
describe('widget strings', () => {
  type Dict = { widget?: Record<string, string>; browser?: Record<string, string> }
  const files = import.meta.glob<Dict>('./locales/*.json', { eager: true, import: 'default' })
  const widgetKeys = Object.keys(en.widget)
  const browserKeys = ['widget', 'widget_hint']

  it('covers every supported locale', () => {
    expect(Object.keys(files)).toHaveLength(SUPPORTED_LOCALES.length)
  })

  it.each(Object.entries(files))('%s has every widget and widget-settings string', (_path, dict) => {
    for (const key of widgetKeys) expect(dict.widget?.[key], `widget.${key}`).toBeTruthy()
    for (const key of browserKeys) expect(dict.browser?.[key], `browser.${key}`).toBeTruthy()
  })
})
