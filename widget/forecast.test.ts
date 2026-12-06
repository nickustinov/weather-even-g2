import { describe, expect, it } from 'vitest'
import { forecastUrl, hoursAfterNow, nextSunEvent, parseForecast, todayRange, type Day } from './forecast'
import { SAMPLE_OPEN_METEO } from './sample'

describe('forecastUrl', () => {
  it('asks for metric current, hourly and daily data in the place’s own time zone', () => {
    const url = new URL(forecastUrl('51.51', '-0.13'))
    expect(url.origin + url.pathname).toBe('https://api.open-meteo.com/v1/forecast')
    expect(url.searchParams.get('latitude')).toBe('51.51')
    expect(url.searchParams.get('longitude')).toBe('-0.13')
    expect(url.searchParams.get('timezone')).toBe('auto')
    expect(url.searchParams.get('forecast_days')).toBe('2')
    expect(url.searchParams.get('temperature_unit')).toBeNull()
    expect(url.searchParams.get('daily')).toBe('uv_index_max,sunrise,sunset')
  })

  // Open-Meteo bills every 10 variables as one call; the card's stats take
  // the request to 14, so each refresh costs 1.4 calls.
  it('stays within 1.5 calls', () => {
    const url = new URL(forecastUrl('0', '0'))
    const vars = ['current', 'hourly', 'daily'].flatMap(k => url.searchParams.get(k)?.split(',') ?? [])
    expect(vars.length).toBeLessThanOrEqual(15)
  })
})

describe('parseForecast', () => {
  const f = parseForecast(SAMPLE_OPEN_METEO)

  it('reads the current conditions', () => {
    expect(f.now).toEqual({
      time: '2026-12-06T14:15', temp: 9.4, feels: 6.2, code: 61, windKmh: 17.6, windDir: 224, isDay: true,
      humidity: 87, pressureHpa: 1005.4,
    })
  })

  it('reads every day', () => {
    expect(f.days).toEqual([
      { date: '2026-12-06', uvMax: 0.45, sunrise: '2026-12-06T09:00', sunset: '2026-12-06T15:15' },
      { date: '2026-12-07', uvMax: 0.4, sunrise: '2026-12-07T09:02', sunset: '2026-12-07T15:14' },
    ])
  })

  it('reads a missing UV index as unknown', () => {
    const daily = { ...SAMPLE_OPEN_METEO.daily, uv_index_max: [null, 0.4] }
    expect(parseForecast({ ...SAMPLE_OPEN_METEO, daily }).days[0].uvMax).toBeNull()
  })

  it('rejects a response without sun times', () => {
    const daily = { ...SAMPLE_OPEN_METEO.daily, sunset: [null, null] }
    expect(() => parseForecast({ ...SAMPLE_OPEN_METEO, daily })).toThrow()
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

describe('nextSunEvent', () => {
  const f = parseForecast(SAMPLE_OPEN_METEO)
  const at = (time: string, days: Day[] = f.days) => nextSunEvent({ ...f, now: { ...f.now, time }, days })
  const day = (date: string, sunrise: string, sunset: string): Day => ({ date, uvMax: 0, sunrise, sunset })

  it('names today’s sunrise before dawn', () => {
    expect(at('2026-12-06T07:30')).toEqual({ kind: 'rise', time: '09:00' })
  })

  it('names today’s sunset during the day', () => {
    expect(at('2026-12-06T14:15')).toEqual({ kind: 'set', time: '15:15' })
  })

  it('names tomorrow’s sunrise after dark', () => {
    expect(at('2026-12-06T18:00')).toEqual({ kind: 'rise', time: '09:02' })
  })

  it('follows a sunset that falls after midnight', () => {
    const days = [day('2026-06-20', '2026-06-20T02:20', '2026-06-21T00:08'), day('2026-06-21', '2026-06-21T02:19', '2026-06-22T00:08')]
    expect(at('2026-06-20T23:30', days)).toEqual({ kind: 'set', time: '00:08' })
  })

  // Open-Meteo marks both with 00:00 (checked for Longyearbyen and McMurdo,
  // December 2026), which would otherwise read as a real sunset at midnight.
  it('has none in polar night', () => {
    const days = [day('2026-12-06', '2026-12-06T00:00', '2026-12-06T00:00'), day('2026-12-07', '2026-12-07T00:00', '2026-12-07T00:00')]
    expect(at('2026-12-06T16:15', days)).toBeNull()
  })

  it('has none in polar day', () => {
    const days = [day('2026-12-07', '2026-12-07T00:00', '2026-12-08T00:00'), day('2026-12-08', '2026-12-08T00:00', '2026-12-09T00:00')]
    expect(at('2026-12-07T04:15', days)).toBeNull()
  })

  it('finds the first sunrise after the polar night ends', () => {
    const days = [day('2027-01-15', '2027-01-15T00:00', '2027-01-15T00:00'), day('2027-01-16', '2027-01-16T11:52', '2027-01-16T12:31')]
    expect(at('2027-01-15T13:00', days)).toEqual({ kind: 'rise', time: '11:52' })
  })
})

describe('hoursAfterNow', () => {
  it('starts at the next full hour', () => {
    const hours = hoursAfterNow(parseForecast(SAMPLE_OPEN_METEO))
    expect(hours[0].time).toBe('2026-12-06T15:00')
    expect(hours).toHaveLength(48 - 15)
  })
})
