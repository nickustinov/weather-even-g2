// Which place the Dashboard widget shows, and the settings the plugin saves
// for it (see widget/config.ts for how the Even app reads them).

import { coordinate, type WidgetConfig } from '../widget/config'
import { cityKey } from './city-key'
import type { Locale } from './i18n'
import type { City, UnitPrefs } from './state'

// The chosen city by key, else the first in the list. The GPS entry is only
// eligible once it has a fix; before that it is a placeholder at 0,0.
export function resolveWidgetCity(cities: City[], chosenKey: string, hasFix: boolean): City | null {
  const usable = cities.filter(c => c.kind !== 'current' || hasFix)
  return usable.find(c => cityKey(c) === chosenKey) ?? usable[0] ?? null
}

// Without a city the location is cleared: the Even app then shows the widget
// as needing setup instead of a forecast for a place the user removed.
export function widgetConfig(city: City | null, prefs: UnitPrefs, lang: Locale): WidgetConfig {
  return {
    lat: city ? coordinate(city.latitude) : '',
    lon: city ? coordinate(city.longitude) : '',
    place: city?.name ?? '',
    temp: prefs.temp,
    wind: prefs.wind,
    pressure: prefs.pressure,
    time: prefs.time,
    lang,
  }
}
