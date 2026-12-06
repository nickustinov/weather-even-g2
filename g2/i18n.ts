import en from './locales/en.json'
import ru from './locales/ru.json'
import fr from './locales/fr.json'
import de from './locales/de.json'
import it from './locales/it.json'
import es from './locales/es.json'
import pt from './locales/pt.json'
import nl from './locales/nl.json'
import ko from './locales/ko.json'
import ja from './locales/ja.json'
import zh from './locales/zh.json'

// Order by speaker population so the most-likely choice is at the top of the
// browser dropdown.
export type Locale = 'en' | 'zh' | 'es' | 'fr' | 'pt' | 'ru' | 'de' | 'ja' | 'ko' | 'it' | 'nl'
export const SUPPORTED_LOCALES: Locale[] = ['en', 'zh', 'es', 'fr', 'pt', 'ru', 'de', 'ja', 'ko', 'it', 'nl']
export const LOCALE_LABELS: Record<Locale, string> = {
  en: 'English',
  zh: '简体中文',
  es: 'Español',
  fr: 'Français',
  pt: 'Português',
  ru: 'Русский',
  de: 'Deutsch',
  ja: '日本語',
  ko: '한국어',
  it: 'Italiano',
  nl: 'Nederlands',
}

type Dict = Record<string, unknown>
const dictionaries: Record<Locale, Dict> = {
  en: en as Dict,
  ru: ru as Dict,
  fr: fr as Dict,
  de: de as Dict,
  it: it as Dict,
  es: es as Dict,
  pt: pt as Dict,
  nl: nl as Dict,
  ko: ko as Dict,
  ja: ja as Dict,
  zh: zh as Dict,
}

let currentLocale: Locale = 'en'
const listeners: Array<(locale: Locale) => void> = []

export function getLocale(): Locale {
  return currentLocale
}

export function setLocaleSync(locale: Locale): boolean {
  if (!isLocale(locale)) return false
  if (currentLocale === locale) return false
  currentLocale = locale
  for (const cb of listeners) cb(locale)
  return true
}

export function onLocaleChange(cb: (locale: Locale) => void): void {
  listeners.push(cb)
}

export function detectBrowserLocale(): Locale {
  const lang = (typeof navigator !== 'undefined' && navigator.language) || 'en'
  const base = lang.split('-')[0].toLowerCase()
  return isLocale(base) ? base : 'en'
}

export function isLocale(value: string): value is Locale {
  return (SUPPORTED_LOCALES as string[]).includes(value)
}

function lookup(dict: Dict, key: string): unknown {
  const parts = key.split('.')
  let val: unknown = dict
  for (const p of parts) {
    if (val === null || typeof val !== 'object') return undefined
    val = (val as Dict)[p]
  }
  return val
}

// Strings for one fixed locale. The widget backend formats each request in the
// language it names, so it cannot go through the app's single active locale.
export type Translator = {
  t: (key: string, params?: Record<string, string | number>) => string
  tArr: (key: string) => string[]
}

function translate(locale: Locale, key: string, params?: Record<string, string | number>): string {
  let val = lookup(dictionaries[locale], key)
  if (typeof val !== 'string') val = lookup(dictionaries.en, key)
  if (typeof val !== 'string') return key
  if (!params) return val
  return val.replace(/\{(\w+)\}/g, (_, k) => {
    const v = params[k]
    return v === undefined ? `{${k}}` : String(v)
  })
}

function translateArr(locale: Locale, key: string): string[] {
  const val = lookup(dictionaries[locale], key)
  if (Array.isArray(val)) return val as string[]
  const fb = lookup(dictionaries.en, key)
  return Array.isArray(fb) ? (fb as string[]) : []
}

const translators = new Map<Locale, Translator>()

export function translator(locale: Locale): Translator {
  let tr = translators.get(locale)
  if (!tr) {
    tr = {
      t: (key, params) => translate(locale, key, params),
      tArr: (key) => translateArr(locale, key),
    }
    translators.set(locale, tr)
  }
  return tr
}

// The app's own strings follow the locale picked in settings.
export function activeTranslator(): Translator {
  return translator(currentLocale)
}

export function t(key: string, params?: Record<string, string | number>): string {
  return translate(currentLocale, key, params)
}

export function tArr(key: string): string[] {
  return translateArr(currentLocale, key)
}
