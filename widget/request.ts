import type { Locale } from '../g2/i18n'
import type { PressureUnit, TempUnit, TimeUnit, WindUnit } from '../g2/state'
import { CONFIG_FIELDS, coordinate } from './config'
import type { WidgetPrefs } from './payload'

export type WidgetQuery =
  | { ok: true; lat: string; lon: string; prefs: WidgetPrefs }
  | { ok: false; error: string }

const MAX_PLACE = 100

function coord(raw: string | null, limit: number): string | null {
  if (!raw) return null
  const value = Number(raw)
  return Number.isFinite(value) && Math.abs(value) <= limit ? coordinate(value) : null
}

function choice<T extends string>(params: URLSearchParams, name: 'temp' | 'wind' | 'pressure' | 'time' | 'lang'): T | null {
  const value = params.get(name)
  return value !== null && CONFIG_FIELDS[name].enum?.includes(value) ? (value as T) : null
}

export function parseWidgetQuery(params: URLSearchParams): WidgetQuery {
  const lat = coord(params.get('lat'), 90)
  const lon = coord(params.get('lon'), 180)
  const temp = choice<TempUnit>(params, 'temp')
  const wind = choice<WindUnit>(params, 'wind')
  const pressure = choice<PressureUnit>(params, 'pressure')
  const time = choice<TimeUnit>(params, 'time')
  const lang = choice<Locale>(params, 'lang')
  if (lat === null || lon === null) return { ok: false, error: 'lat and lon must be valid coordinates' }
  if (!temp || !wind || !pressure || !time || !lang) {
    return { ok: false, error: 'temp, wind, pressure, time and lang must be supported values' }
  }
  const place = (params.get('place') ?? '').slice(0, MAX_PLACE)
  return { ok: true, lat, lon, prefs: { place, temp, wind, pressure, time, lang } }
}
