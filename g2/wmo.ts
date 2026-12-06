// WMO weather interpretation codes, as Open-Meteo reports them. Pure so the
// widget backend can describe conditions in the language of each request.

import type { Translator } from './i18n'

export type IconKey =
  | 'sun' | 'moon'
  | 'cloudSun' | 'cloudMoon'
  | 'cloud' | 'cloudFog' | 'cloudRain' | 'cloudSnow' | 'cloudLightning'

// Only clear/mainly-clear/partly-cloudy have day-vs-night variants. Rain,
// snow, fog, storm look the same at night so they reuse a single icon.
export function wmoToIconKey(wmoCode: number, isDay = true): IconKey {
  if (wmoCode === 0) return isDay ? 'sun' : 'moon'
  if (wmoCode <= 2) return isDay ? 'cloudSun' : 'cloudMoon'
  if (wmoCode === 3) return 'cloud'
  if (wmoCode === 45 || wmoCode === 48) return 'cloudFog'
  if (wmoCode >= 51 && wmoCode <= 67) return 'cloudRain'
  if (wmoCode >= 71 && wmoCode <= 77) return 'cloudSnow'
  if (wmoCode >= 80 && wmoCode <= 82) return 'cloudRain'
  if (wmoCode >= 85 && wmoCode <= 86) return 'cloudSnow'
  if (wmoCode >= 95) return 'cloudLightning'
  return 'cloud'
}

export function wmoDescription(tr: Translator, code: number): string {
  if (code === 0) return tr.t('wmo_long.clear')
  if (code === 1) return tr.t('wmo_long.mainly_clear')
  if (code === 2) return tr.t('wmo_long.partly_cloudy')
  if (code === 3) return tr.t('wmo_long.overcast')
  if (code === 45 || code === 48) return tr.t('wmo_long.foggy')
  if (code >= 51 && code <= 57) return tr.t('wmo_long.drizzle')
  if (code >= 61 && code <= 67) return tr.t('wmo_long.rain')
  if (code >= 71 && code <= 77) return tr.t('wmo_long.snow')
  if (code >= 80 && code <= 82) return tr.t('wmo_long.rain_showers')
  if (code >= 85 && code <= 86) return tr.t('wmo_long.snow_showers')
  if (code >= 95) return tr.t('wmo_long.thunderstorm')
  return tr.t('wmo_long.unknown')
}

export function wmoShort(tr: Translator, code: number): string {
  if (code === 0) return tr.t('wmo_short.clear')
  if (code === 1) return tr.t('wmo_short.mostly_clear')
  if (code === 2) return tr.t('wmo_short.partly_cloudy')
  if (code === 3) return tr.t('wmo_short.overcast')
  if (code === 45 || code === 48) return tr.t('wmo_short.foggy')
  if (code >= 51 && code <= 57) return tr.t('wmo_short.drizzle')
  if (code >= 61 && code <= 67) return tr.t('wmo_short.rain')
  if (code >= 71 && code <= 77) return tr.t('wmo_short.snow')
  if (code >= 80 && code <= 82) return tr.t('wmo_short.showers')
  if (code >= 85 && code <= 86) return tr.t('wmo_short.snow_showers')
  if (code === 95) return tr.t('wmo_short.thunderstorm')
  if (code >= 96) return tr.t('wmo_short.hail_storm')
  return ''
}
