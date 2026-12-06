// The settings the plugin saves for the widget. The Even app reads them from
// the plugin's SDK local storage (the manifest's `config`), checks them, and
// passes them to the backend as query parameters of the same names.

import { SUPPORTED_LOCALES, type Locale } from '../g2/i18n'
import type { PressureUnit, TempUnit, TimeUnit, WindUnit } from '../g2/state'

export type WidgetConfig = {
  lat: string
  lon: string
  place: string
  temp: TempUnit
  wind: WindUnit
  pressure: PressureUnit
  time: TimeUnit
  lang: Locale
}

type Field = { key: string; required: boolean; enum?: readonly string[] }

export const CONFIG_FIELDS: Record<keyof WidgetConfig, Field> = {
  lat: { key: 'widget:lat', required: true },
  lon: { key: 'widget:lon', required: true },
  // Optional: a GPS fix that could not be named still has a forecast.
  place: { key: 'widget:place', required: false },
  temp: { key: 'widget:temp', required: true, enum: ['C', 'F'] satisfies TempUnit[] },
  wind: { key: 'widget:wind', required: true, enum: ['kmh', 'mph', 'ms'] satisfies WindUnit[] },
  pressure: { key: 'widget:pressure', required: true, enum: ['hPa', 'inHg', 'mmHg'] satisfies PressureUnit[] },
  time: { key: 'widget:time', required: true, enum: ['24h', '12h'] satisfies TimeUnit[] },
  lang: { key: 'widget:lang', required: true, enum: SUPPORTED_LOCALES },
}

export const CONFIG_NAMES = Object.keys(CONFIG_FIELDS) as (keyof WidgetConfig)[]

// Coordinates are sent rounded to about a kilometre: enough for a forecast,
// less precise than the phone's fix, and identical for everyone who picked
// the same saved city, so the backend's upstream cache is shared.
export function coordinate(value: number): string {
  return value.toFixed(2)
}
