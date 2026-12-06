// Locale- and unit-aware text formatting with no app state, shared by the
// glasses screens (through render-shared.ts) and the widget backend.

import type { Translator } from './i18n'
import type { TimeUnit } from './state'

export function windLabel(tr: Translator, deg: number): string {
  return tr.tArr('wind_dir')[Math.round(deg / 45) % 8]
}

export function unitLabel(tr: Translator, unit: string): string {
  return tr.t(`unit_value.${unit}`)
}

export function dayAndDate(tr: Translator, weekday: number, dayOfMonth: number): string {
  return `${tr.tArr('days_short')[weekday]} ${dayOfMonth}`
}

// Convert canonical 24h "HH:MM" to user-facing 12h "6:00 am" form. Lowercase
// am/pm with a space matches the rest of the app's lowercase aesthetic.
function to12h(tr: Translator, hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':')
  const h = Number(hStr)
  if (!Number.isFinite(h)) return hhmm
  const suffix = h >= 12 ? tr.t('pm') : tr.t('am')
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${h12}:${mStr} ${suffix}`
}

function to12hCompact(tr: Translator, hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':')
  const h = Number(hStr)
  if (!Number.isFinite(h)) return hhmm
  const suffix = h >= 12 ? tr.t('pm') : tr.t('am')
  const h12 = h % 12 === 0 ? 12 : h % 12
  // No space — "12 pm" overflows the 52px inner times column, "12pm" fits.
  // Open-Meteo hourly readings are always on the hour, so we drop ":00".
  if (mStr === '00') return `${h12}${suffix}`
  return `${h12}:${mStr}${suffix}`
}

// Display a canonical 24h "HH:MM" in the chosen format. Use compact=true for
// narrow columns (hourly grids, chart tick labels) where "6:00 PM" would wrap.
export function displayTime(tr: Translator, unit: TimeUnit, hhmm: string, compact = false): string {
  if (unit === '24h') return hhmm
  return compact ? to12hCompact(tr, hhmm) : to12h(tr, hhmm)
}
