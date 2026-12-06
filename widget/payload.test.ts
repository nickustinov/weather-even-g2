import { getTextWidth, measureTextWrap } from '@evenrealities/pretext'
import { describe, expect, it } from 'vitest'
import { SUPPORTED_LOCALES } from '../g2/i18n'
import type { TimeUnit } from '../g2/state'
import { parseForecast, type Forecast } from './forecast'
import { headlineImages } from './headline'
import { fitWidth, HOURS_ROWS, IMAGE_NAMES, TEXT_NAMES, type TextName } from './layout'
import { widgetPayload, widgetText, type WidgetPrefs } from './payload'
import { SAMPLE_OPEN_METEO } from './sample'

const sample = parseForecast(SAMPLE_OPEN_METEO)
const prefs: WidgetPrefs = { place: 'Oslo', temp: 'C', wind: 'kmh', time: '24h', lang: 'en' }

describe('widgetText', () => {
  it('formats the sample afternoon', () => {
    expect(widgetText(sample, prefs)).toEqual({
      header: 'oslo  ·  rain',
      headerFull: 'oslo  ·  sun 6  ·  rain',
      range: '↑ 11°    ↓ 5°',
      detail: 'feels 6°  ·  18 km/h sw',
      next: 'rain stops around 16:00',
      times: '15:00\n16:00\n17:00\n18:00\n19:00\n20:00\n21:00',
      temps: '9°\n8°\n8°\n7°\n7°\n6°\n6°',
      precip: '70%\n25%\n15%\n10%\n5%\n5%\n5%',
      conds: 'rain\novercast\novercast\npartly cloudy\nmostly clear\nclear\nclear',
    })
  })

  it('converts units and uses the 12-hour clock', () => {
    const text = widgetText(sample, { ...prefs, temp: 'F', wind: 'mph', time: '12h' })
    expect(text.range).toBe('↑ 51°    ↓ 40°')
    expect(text.detail).toBe('feels 43°  ·  11 mph sw')
    expect(text.next).toBe('rain stops around 4:00 pm')
    expect(text.times.split('\n').slice(0, 2)).toEqual(['3pm', '4pm'])
  })

  it('writes in the requested language', () => {
    const text = widgetText(sample, { ...prefs, lang: 'de' })
    expect(text.next).toBe('regen endet gegen 16:00')
    expect(text.headerFull).toContain('so 6')
  })

  it('leaves the place out when there is none', () => {
    expect(widgetText(sample, { ...prefs, place: '' }).header).toBe('rain')
  })

  it('shortens a long place name to keep the condition visible', () => {
    const header = widgetText(sample, { ...prefs, place: 'Llanfairpwllgwyngyllgogerychwyrndrobwllllantysiliogogogoch' }).header
    expect(header).toMatch(/^llanfair.*\.\.\.  ·  rain$/)
    expect(getTextWidth(header)).toBeLessThanOrEqual(fitWidth('header'))
  })
})

describe('widgetPayload', () => {
  it('adds the headline tiles to the text', async () => {
    const payload = await widgetPayload(sample, prefs)
    expect(Object.keys(payload).sort()).toEqual([...TEXT_NAMES, ...IMAGE_NAMES].sort())
    expect(IMAGE_NAMES.map(n => payload[n])).toEqual(await headlineImages(9, 61, true))
  })
})

// Every container has to show its text in the fixed firmware font without
// wrapping (or, for the outlook, in at most two lines), in every language.
describe('fits the layout', () => {
  const single: TextName[] = ['header', 'headerFull', 'range', 'detail', 'times', 'temps', 'precip', 'conds']

  function forecastWith(nowCode: number, hourCode: number, prob: number, temp: number, windKmh: number): Forecast {
    return {
      now: { ...sample.now, code: nowCode, temp, feels: temp, windKmh },
      hours: sample.hours.map(h => ({ ...h, code: hourCode, precipProb: prob, temp })),
    }
  }

  const cases: [string, Forecast][] = [
    ['rain stops', forecastWith(63, 3, 5, 9, 18)],
    ['snow stops', forecastWith(73, 3, 5, -12, 18)],
    ['rain starts', forecastWith(3, 63, 90, 9, 18)],
    ['snow starts', forecastWith(3, 73, 90, -12, 18)],
    ['rain continues', forecastWith(95, 99, 100, 30, 120)],
    ['snow continues', forecastWith(86, 75, 100, -40, 150)],
    ['dry', forecastWith(2, 2, 0, -40, 5)],
    ['thunder', forecastWith(96, 96, 100, 134, 150)],
  ]
  const timeUnits: TimeUnit[] = ['24h', '12h']

  for (const lang of SUPPORTED_LOCALES) {
    for (const time of timeUnits) {
      it.each(cases)(`${lang} ${time}: %s`, (_name, forecast) => {
        const text = widgetText(forecast, { place: 'Saint-Rémy-de-Provence', temp: 'F', wind: 'kmh', time, lang })
        for (const name of single) {
          for (const line of text[name].split('\n')) {
            expect(getTextWidth(line), `${name}: ${line}`).toBeLessThanOrEqual(fitWidth(name))
          }
        }
        expect(text.times.split('\n')).toHaveLength(HOURS_ROWS)
        expect(measureTextWrap(text.next, fitWidth('next')).lineCount, text.next).toBeLessThanOrEqual(2)
        for (const name of TEXT_NAMES) {
          expect(new TextEncoder().encode(text[name]).length, name).toBeLessThanOrEqual(512)
        }
      })
    }
  }
})
