import { describe, expect, it } from 'vitest'
import { hoursAfterNow, nextSunEvent, todayRange } from './forecast'
import { metnoUrl, parseMetNorway, precipProbability, symbolToWmo } from './metno'

function makeSample(opts: { includeProb?: boolean; startUtc?: string } = {}) {
  const start = Date.parse(opts.startUtc ?? '2026-12-13T12:00:00Z')
  const timeseries = Array.from({ length: 48 }, (_, i) => {
    const time = new Date(start + i * 3_600_000).toISOString().replace('.000Z', 'Z')
    const rain = i >= 1 && i <= 3
    return {
      time,
      data: {
        instant: {
          details: {
            air_temperature: 5 + (i % 6),
            apparent_air_temperature: 3 + (i % 6),
            air_pressure_at_sea_level: 1012.4,
            cloud_area_fraction: rain ? 95 : 20,
            relative_humidity: 78,
            ultraviolet_index_clear_sky: i === 0 ? 1.8 : 0.4,
            wind_from_direction: 210,
            wind_speed: 5.0,
          },
        },
        next_1_hours: {
          summary: { symbol_code: rain ? 'rain' : 'fair_day' },
          details: {
            precipitation_amount: rain ? 1.2 : 0.0,
            ...(opts.includeProb ? { probability_of_precipitation: rain ? 80 : 5 } : {}),
          },
        },
      },
    }
  })
  return { properties: { timeseries } }
}

describe('metnoUrl', () => {
  it('builds the Locationforecast 2.0 complete URL', () => {
    const url = new URL(metnoUrl('59.9', '10.8'))
    expect(url.origin + url.pathname).toBe('https://api.met.no/weatherapi/locationforecast/2.0/complete')
    expect(url.searchParams.get('lat')).toBe('59.9')
    expect(url.searchParams.get('lon')).toBe('10.8')
  })
})

describe('symbolToWmo', () => {
  it('maps clear, cloud, fog, rain, snow and thunder symbols', () => {
    expect(symbolToWmo('clearsky_day')).toBe(0)
    expect(symbolToWmo('fair_night')).toBe(1)
    expect(symbolToWmo('partlycloudy_polartwilight')).toBe(2)
    expect(symbolToWmo('cloudy')).toBe(3)
    expect(symbolToWmo('fog')).toBe(45)
    expect(symbolToWmo('lightrain')).toBe(61)
    expect(symbolToWmo('rain')).toBe(63)
    expect(symbolToWmo('heavyrain')).toBe(65)
    expect(symbolToWmo('rainshowers_day')).toBe(81)
    expect(symbolToWmo('lightsnow')).toBe(71)
    expect(symbolToWmo('snow')).toBe(73)
    expect(symbolToWmo('snowshowers_night')).toBe(85)
    expect(symbolToWmo('rainandthunder')).toBe(95)
    expect(symbolToWmo('heavysnowshowersandthunder_day')).toBe(95)
  })

  it('falls back to cloud cover when no symbol is present', () => {
    expect(symbolToWmo(undefined, 5)).toBe(0)
    expect(symbolToWmo(undefined, 30)).toBe(1)
    expect(symbolToWmo(undefined, 70)).toBe(2)
    expect(symbolToWmo(undefined, 95)).toBe(3)
  })
})

describe('precipProbability', () => {
  it('uses MET Norway probability when present', () => {
    expect(precipProbability({ probability_of_precipitation: 74.6, precipitation_amount: 0 }, 3)).toBe(75)
  })

  it('estimates probability globally from precipitation amount and code', () => {
    expect(precipProbability({ precipitation_amount: 0 }, 0)).toBe(0)
    expect(precipProbability({ precipitation_amount: 0.2 }, 61)).toBe(60)
    expect(precipProbability({ precipitation_amount: 1.0 }, 63)).toBe(75)
    expect(precipProbability({ precipitation_amount: 3.5 }, 65)).toBe(90)
    expect(precipProbability({ precipitation_amount: 0 }, 61)).toBe(50)
  })
})

describe('parseMetNorway', () => {
  it('parses current conditions, local times, wind km/h, UV and sun times', () => {
    const nowUtc = new Date('2026-12-13T12:15:00Z')
    const f = parseMetNorway(makeSample({ includeProb: true }), 59.91, 10.75, nowUtc)

    expect(f.now.time).toBe('2026-12-13T13:15') // Europe/Oslo (UTC+1 in Dec)
    expect(f.now.temp).toBe(5)
    expect(f.now.feels).toBe(3)
    expect(f.now.code).toBe(1)
    expect(f.now.windKmh).toBe(18) // 5 m/s * 3.6
    expect(f.now.windDir).toBe(210)
    expect(f.now.humidity).toBe(78)
    expect(f.now.pressureHpa).toBe(1012.4)
    expect(f.now.isDay).toBe(true)

    expect(f.hours).toHaveLength(48)
    expect(f.hours[0].time).toBe('2026-12-13T13:00')
    expect(f.hours[1].precipProb).toBe(80)
    expect(hoursAfterNow(f)[0].time).toBe('2026-12-13T14:00')
    expect(todayRange(f)).toEqual({ max: 10, min: 5 })

    expect(f.days).toHaveLength(2)
    expect(f.days[0].date).toBe('2026-12-13')
    expect(f.days[0].uvMax).toBe(1.8)
    expect(nextSunEvent(f)?.kind).toBe('set')
  })

  it('works globally without probability_of_precipitation (e.g. US Pacific time)', () => {
    const nowUtc = new Date('2026-12-13T20:15:00Z') // 12:15 in America/Los_Angeles
    const f = parseMetNorway(makeSample({ includeProb: false, startUtc: '2026-12-13T20:00:00Z' }), 33.78, -117.99, nowUtc)

    expect(f.now.time).toBe('2026-12-13T12:15')
    expect(f.now.isDay).toBe(true)
    expect(f.hours[0].precipProb).toBe(0)
    expect(f.hours[1].precipProb).toBe(75) // 1.2 mm rain
    expect(f.days[0].sunrise).toMatch(/^2026-12-13T06:/)
    expect(f.days[0].sunset).toMatch(/^2026-12-13T16:/)
  })

  it('handles polar night cleanly without inventing midnight sunrise/sunset', () => {
    const nowUtc = new Date('2026-12-13T12:00:00Z')
    const f = parseMetNorway(makeSample({ includeProb: true }), 78.22, 15.63, nowUtc) // Longyearbyen

    expect(f.now.isDay).toBe(false)
    expect(f.days[0].sunrise).toBe('2026-12-13T00:00')
    expect(f.days[0].sunset).toBe('2026-12-13T00:00')
    expect(nextSunEvent(f)).toBeNull()
  })

  it('rejects empty responses', () => {
    expect(() => parseMetNorway({}, 0, 0)).toThrow()
  })
})
