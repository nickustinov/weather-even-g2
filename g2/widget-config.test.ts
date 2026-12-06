import { describe, expect, it } from 'vitest'
import { CURRENT_KEY } from './city-key'
import type { City, UnitPrefs } from './state'
import { DEFAULT_UNIT_PREFS } from './state'
import { resolveWidgetCity, widgetConfig } from './widget-config'

const gps: City = { kind: 'current', name: 'Islington', admin1: 'England', country: 'UK', latitude: 51.538, longitude: -0.1031 }
const placeholder: City = { kind: 'current', name: '', admin1: '', country: '', latitude: 0, longitude: 0 }
const oslo: City = { name: 'Oslo', admin1: 'Oslo', country: 'Norway', latitude: 59.91273, longitude: 10.74609 }
const rome: City = { name: 'Rome', admin1: 'Lazio', country: 'Italy', latitude: 41.89193, longitude: 12.51133 }

describe('resolveWidgetCity', () => {
  it('uses the chosen city', () => {
    expect(resolveWidgetCity([gps, oslo, rome], '41.8919,12.5113', true)).toBe(rome)
    expect(resolveWidgetCity([oslo, gps], CURRENT_KEY, true)).toBe(gps)
  })

  it('falls back to the first city when nothing or something stale is chosen', () => {
    expect(resolveWidgetCity([oslo, rome], '', true)).toBe(oslo)
    expect(resolveWidgetCity([oslo, rome], '1.0000,2.0000', true)).toBe(oslo)
  })

  it('skips the current-location entry until it has a fix', () => {
    expect(resolveWidgetCity([placeholder, oslo], CURRENT_KEY, false)).toBe(oslo)
    expect(resolveWidgetCity([placeholder], '', false)).toBeNull()
  })
})

describe('widgetConfig', () => {
  const prefs: UnitPrefs = { ...DEFAULT_UNIT_PREFS, temp: 'F', wind: 'mph', pressure: 'inHg', time: '12h' }

  it('describes the city with rounded coordinates, the units and the language', () => {
    expect(widgetConfig(oslo, prefs, 'nl')).toEqual({
      lat: '59.91', lon: '10.75', place: 'Oslo', temp: 'F', wind: 'mph', pressure: 'inHg', time: '12h', lang: 'nl',
    })
  })

  it('clears the location when there is no city, so the widget asks for setup', () => {
    expect(widgetConfig(null, prefs, 'en')).toMatchObject({ lat: '', lon: '', place: '' })
  })
})
