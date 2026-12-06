import { describe, expect, it } from 'vitest'
import { forecastUrl, hoursAfterNow, parseForecast, todayRange } from './forecast'
import { SAMPLE_OPEN_METEO } from './sample'

describe('forecastUrl', () => {
  it('asks for metric current and hourly data in the place’s own time zone', () => {
    const url = new URL(forecastUrl('51.51', '-0.13'))
    expect(url.origin + url.pathname).toBe('https://api.open-meteo.com/v1/forecast')
    expect(url.searchParams.get('latitude')).toBe('51.51')
    expect(url.searchParams.get('longitude')).toBe('-0.13')
    expect(url.searchParams.get('timezone')).toBe('auto')
    expect(url.searchParams.get('forecast_days')).toBe('2')
    expect(url.searchParams.get('temperature_unit')).toBeNull()
  })

  // Open-Meteo bills a request with more than 10 variables as several calls.
  it('stays within 10 variables', () => {
    const url = new URL(forecastUrl('0', '0'))
    const vars = ['current', 'hourly', 'daily'].flatMap(k => url.searchParams.get(k)?.split(',') ?? [])
    expect(vars.length).toBeLessThanOrEqual(10)
  })
})

describe('parseForecast', () => {
  const f = parseForecast(SAMPLE_OPEN_METEO)

  it('reads the current conditions', () => {
    expect(f.now).toEqual({
      time: '2026-12-06T14:15', temp: 9.4, feels: 6.2, code: 61, windKmh: 17.6, windDir: 224, isDay: true,
    })
  })

  it('reads every hour', () => {
    expect(f.hours).toHaveLength(48)
    expect(f.hours[15]).toEqual({ time: '2026-12-06T15:00', temp: 9.1, code: 61, precipProb: 70 })
  })

  it('rejects a response without current conditions', () => {
    expect(() => parseForecast({ hourly: SAMPLE_OPEN_METEO.hourly })).toThrow()
  })

  it('rejects hourly arrays of different lengths', () => {
    const broken = { ...SAMPLE_OPEN_METEO, hourly: { ...SAMPLE_OPEN_METEO.hourly, weather_code: [1] } }
    expect(() => parseForecast(broken)).toThrow()
  })
})

describe('todayRange', () => {
  it('spans the hours of the current local date only', () => {
    expect(todayRange(parseForecast(SAMPLE_OPEN_METEO))).toEqual({ max: 10.6, min: 4.6 })
  })

  it('fails rather than invent a range when today has no hours', () => {
    const f = parseForecast(SAMPLE_OPEN_METEO)
    expect(() => todayRange({ ...f, hours: f.hours.slice(24) })).toThrow()
  })
})

describe('hoursAfterNow', () => {
  it('starts at the next full hour', () => {
    const hours = hoursAfterNow(parseForecast(SAMPLE_OPEN_METEO))
    expect(hours[0].time).toBe('2026-12-06T15:00')
    expect(hours).toHaveLength(48 - 15)
  })
})
