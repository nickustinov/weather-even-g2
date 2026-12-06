import { getTextWidth, measureTextWrap } from '@evenrealities/pretext'
import { describe, expect, it } from 'vitest'
import { SUPPORTED_LOCALES } from '../g2/i18n'
import type { PressureUnit, TimeUnit } from '../g2/state'
import { parseForecast, type Forecast } from './forecast'
import { encodeImage, encodeTiles, renderHeadline, renderStatIcons } from './headline'
import { fitWidth, HEADLINE_TILES, HOURS_ROWS, IMAGE_NAMES, STAT_COLUMNS, TEXT_NAMES, type TextName } from './layout'
import { widgetPayload, widgetText, type WidgetPrefs } from './payload'
import { SAMPLE_OPEN_METEO } from './sample'

const sample = parseForecast(SAMPLE_OPEN_METEO)
const prefs: WidgetPrefs = { place: 'Oslo', temp: 'C', wind: 'kmh', pressure: 'hPa', time: '24h', lang: 'en' }

describe('widgetText', () => {
  it('formats the sample afternoon', () => {
    expect(widgetText(sample, prefs)).toEqual({
      header: 'oslo  ·  rain',
      summary: '↑ 11°  ↓ 5°\nfeels 6°',
      statsLeft: '18 km/h sw\nset 15:15\n1005 hPa',
      statsRight: '80%\nuv 0\n87%',
      outlook: 'rain stops around 16:00',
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
    const text = widgetText(sample, { ...prefs, temp: 'F', wind: 'mph', pressure: 'inHg', time: '12h' })
    expect(text.summary).toBe('↑ 51°  ↓ 40°\nfeels 43°')
    expect(text.statsLeft).toBe('11 mph sw\nset 3:15pm\n29.68 inHg')
    expect(text.range).toBe('↑ 51°    ↓ 40°')
    expect(text.detail).toBe('feels 43°  ·  11 mph sw')
    expect(text.next).toBe('rain stops around 4:00 pm')
    expect(text.times.split('\n').slice(0, 2)).toEqual(['3pm', '4pm'])
  })

  it('names the turn ahead on a dry day', () => {
    const dry = { ...sample, now: { ...sample.now, code: 3 }, hours: sample.hours.map(h => ({ ...h, code: 3, precipProb: 0 })) }
    const text = widgetText(dry, prefs)
    expect(text.outlook).toBe('dry  ·  coldest 5° at 02:00')
    expect(text.next).toBe('dry for the next 12 hours')
    expect(text.statsRight.split('\n')[0]).toBe('0%')
  })

  it('shows tomorrow’s sunrise after dark', () => {
    const evening = { ...sample, now: { ...sample.now, time: '2026-12-06T19:40' } }
    expect(widgetText(evening, prefs).statsLeft.split('\n')[1]).toBe('rise 09:02')
  })

  it('marks what the forecast cannot say', () => {
    const polar = {
      ...sample,
      days: sample.days.map(d => ({ ...d, uvMax: null, sunrise: `${d.date}T00:00`, sunset: `${d.date}T00:00` })),
    }
    const text = widgetText(polar, prefs)
    expect(text.statsLeft.split('\n')[1]).toBe('–')
    expect(text.statsRight.split('\n')[1]).toBe('–')
  })

  it('writes in the requested language', () => {
    const text = widgetText(sample, { ...prefs, lang: 'de' })
    expect(text.next).toBe('regen endet gegen 16:00')
    expect(text.headerFull).toContain('so 6')
    expect(text.statsLeft.split('\n')[1]).toBe('unter 15:15')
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
  it('adds the headline tiles and stat icons to the text', async () => {
    const payload = await widgetPayload(sample, prefs)
    expect(Object.keys(payload).sort()).toEqual([...TEXT_NAMES, ...IMAGE_NAMES].sort())
    expect(HEADLINE_TILES.map(t => payload[t.name])).toEqual(await encodeTiles(renderHeadline(9, 61, true)))
    for (const c of STAT_COLUMNS) expect(payload[c.icons]).toBe(await encodeImage(renderStatIcons(c.rows)))
  })
})

// Every container has to show its text in the fixed firmware font without
// wrapping (or, for the outlook, in at most two lines), in every language.
describe('fits the layout', () => {
  const single: TextName[] = [
    'header', 'summary', 'statsLeft', 'statsRight', 'outlook',
    'headerFull', 'range', 'detail', 'times', 'temps', 'precip', 'conds',
  ]

  // Long values everywhere: 100% humidity, the record 1085 hPa, UV 11, and a
  // sunset at 23:58 ("11:58pm").
  function forecastWith(nowCode: number, hourCode: number, prob: number, temp: number, windKmh: number): Forecast {
    return {
      now: { ...sample.now, code: nowCode, temp, feels: temp, windKmh, humidity: 100, pressureHpa: 1085 },
      hours: sample.hours.map(h => ({ ...h, code: hourCode, precipProb: prob, temp })),
      days: sample.days.map(d => ({ ...d, uvMax: 11.4, sunrise: `${d.date}T10:58`, sunset: `${d.date}T23:58` })),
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
    ['dry and warming', { ...forecastWith(0, 0, 0, 20, 5), hours: sample.hours.map((h, i) => ({ ...h, code: 0, precipProb: 0, temp: 20 + i })) }],
    // 50 °C is 122 °F, about the hottest air temperature on record.
    ['thunder', forecastWith(96, 96, 100, 50, 150)],
  ]
  const timeUnits: TimeUnit[] = ['24h', '12h']
  const pressureUnits: PressureUnit[] = ['hPa', 'inHg', 'mmHg']

  for (const lang of SUPPORTED_LOCALES) {
    for (const time of timeUnits) {
      it.each(cases)(`${lang} ${time}: %s`, (_name, forecast) => {
        for (const pressure of pressureUnits) {
          const text = widgetText(forecast, { place: 'Saint-Rémy-de-Provence', temp: 'F', wind: 'kmh', pressure, time, lang })
          for (const name of single) {
            for (const line of text[name].split('\n')) {
              expect(getTextWidth(line), `${name}: ${line}`).toBeLessThanOrEqual(fitWidth(name))
            }
          }
          // Shortening is a safety net for these, not something any language needs.
          for (const name of ['summary', 'statsLeft', 'statsRight', 'outlook'] as const) {
            expect(text[name], name).not.toMatch(/\.\.\.$/m)
          }
          expect(text.times.split('\n')).toHaveLength(HOURS_ROWS)
          expect(measureTextWrap(text.next, fitWidth('next')).lineCount, text.next).toBeLessThanOrEqual(2)
          for (const name of TEXT_NAMES) {
            expect(new TextEncoder().encode(text[name]).length, name).toBeLessThanOrEqual(512)
          }
        }
      })
    }
  }
})
