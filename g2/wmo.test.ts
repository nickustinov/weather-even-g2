import { describe, expect, it } from 'vitest'
import { translator } from './i18n'
import { wmoDescription, wmoShort, wmoToIconKey } from './wmo'

const en = translator('en')

describe('wmoDescription', () => {
  it.each([
    [0, 'clear sky'], [1, 'mainly clear'], [2, 'partly cloudy'], [3, 'overcast'],
    [45, 'foggy'], [53, 'drizzle'], [63, 'rain'], [73, 'snow'],
    [81, 'rain showers'], [86, 'snow showers'], [95, 'thunderstorm'], [10, 'unknown'],
  ])('describes code %i as %s', (code, text) => {
    expect(wmoDescription(en, code)).toBe(text)
  })

  it('uses the given locale', () => {
    expect(wmoDescription(translator('de'), 63)).not.toBe('rain')
  })
})

describe('wmoShort', () => {
  it.each([
    [0, 'clear'], [1, 'mostly clear'], [3, 'overcast'], [80, 'showers'],
    [95, 'thunderstorm'], [99, 'hail storm'], [10, ''],
  ])('abbreviates code %i as "%s"', (code, text) => {
    expect(wmoShort(en, code)).toBe(text)
  })
})

describe('wmoToIconKey', () => {
  it('has day and night variants for clear and partly cloudy skies only', () => {
    expect(wmoToIconKey(0, true)).toBe('sun')
    expect(wmoToIconKey(0, false)).toBe('moon')
    expect(wmoToIconKey(2, false)).toBe('cloudMoon')
    expect(wmoToIconKey(61, false)).toBe('cloudRain')
  })

  it.each([
    [3, 'cloud'], [48, 'cloudFog'], [55, 'cloudRain'], [75, 'cloudSnow'],
    [82, 'cloudRain'], [85, 'cloudSnow'], [96, 'cloudLightning'], [10, 'cloud'],
  ])('maps code %i to %s', (code, key) => {
    expect(wmoToIconKey(code)).toBe(key)
  })
})
