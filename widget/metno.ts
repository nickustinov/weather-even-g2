// MET Norway Locationforecast 2.0 backend adapter.
//
// Free, global, CC BY 4.0, no API key, 20 req/s limit (vs Open-Meteo's shared
// 10k/day free quota). MET Norway returns UTC timestamps without sun times, so
// local time conversion uses offline tz-lookup and sunrise/sunset use suncalc.

import tzlookup from '@photostructure/tz-lookup'
import SunCalc from 'suncalc'
import type { Day, Forecast, Hour } from './forecast'

export const METNO_USER_AGENT = 'WeatherEvenG2/2.4.5 (https://github.com/nickustinov/weather-even-g2)'

export function metnoUrl(lat: string, lon: string): string {
  const params = new URLSearchParams({ lat, lon })
  return `https://api.met.no/weatherapi/locationforecast/2.0/complete?${params}`
}

type MetNoDetails = {
  air_temperature?: number
  apparent_air_temperature?: number
  air_pressure_at_sea_level?: number
  cloud_area_fraction?: number
  relative_humidity?: number
  ultraviolet_index_clear_sky?: number
  wind_from_direction?: number
  wind_speed?: number
}

type MetNoPeriod = {
  summary?: { symbol_code?: string }
  details?: {
    precipitation_amount?: number
    probability_of_precipitation?: number
  }
}

type MetNoEntry = {
  time?: string
  data?: {
    instant?: { details?: MetNoDetails }
    next_1_hours?: MetNoPeriod
    next_6_hours?: MetNoPeriod
  }
}

function num(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`MET Norway field ${field} is missing`)
  return value
}

export function symbolToWmo(symbolCode: string | undefined, cloudCover?: number): number {
  if (symbolCode) {
    const base = symbolCode.replace(/_(day|night|polartwilight)$/, '')
    if (base === 'clearsky') return 0
    if (base === 'fair') return 1
    if (base === 'partlycloudy') return 2
    if (base === 'cloudy') return 3
    if (base === 'fog') return 45
    if (base.includes('thunder')) return 95
    if (base === 'heavysnowshowers') return 86
    if (base.includes('snowshowers')) return 85
    if (base === 'lightsnow') return 71
    if (base === 'heavysnow') return 75
    if (base.includes('snow')) return 73
    if (base.includes('sleetshowers')) return 80
    if (base.includes('sleet')) return 66
    if (base === 'lightrainshowers') return 80
    if (base === 'heavyrainshowers') return 82
    if (base.includes('rainshowers')) return 81
    if (base === 'lightrain') return 61
    if (base === 'heavyrain') return 65
    if (base.includes('rain')) return 63
  }
  if (typeof cloudCover === 'number' && Number.isFinite(cloudCover)) {
    if (cloudCover < 15) return 0
    if (cloudCover < 45) return 1
    if (cloudCover < 85) return 2
  }
  return 3
}

// MET Norway provides probability_of_precipitation in the Nordic area and
// precipitation_amount (mm) globally. Outside the Nordics we derive a
// conservative probability from the forecast amount and symbol so the rain
// stat and outlook (which threshold at 50%) still work worldwide.
export function precipProbability(details: MetNoPeriod['details'], code: number): number {
  const prob = details?.probability_of_precipitation
  if (typeof prob === 'number' && Number.isFinite(prob)) {
    return Math.round(Math.max(0, Math.min(100, prob)))
  }
  const amount = typeof details?.precipitation_amount === 'number' && Number.isFinite(details.precipitation_amount)
    ? details.precipitation_amount
    : 0
  if (amount >= 2.0) return 90
  if (amount >= 0.5) return 75
  if (amount >= 0.1) return 60
  if (amount > 0 || code >= 51) return 50
  return 0
}

function resolveTimezone(lat: number, lon: number): string {
  try {
    const tz = tzlookup(lat, lon)
    // Verify the runtime accepts the IANA name (falls back to UTC if not).
    new Intl.DateTimeFormat('en-CA', { timeZone: tz })
    return tz
  } catch {
    return 'UTC'
  }
}

function makeLocalFormatter(timeZone: string): (date: Date) => string {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
  return (date: Date) => {
    const parts = fmt.formatToParts(date)
    const get = (type: string) => parts.find(p => p.type === type)?.value ?? '00'
    const hour = get('hour') === '24' ? '00' : get('hour')
    return `${get('year')}-${get('month')}-${get('day')}T${hour}:${get('minute')}`
  }
}

function addDays(isoDate: string, delta: number): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  const next = new Date(Date.UTC(y, m - 1, d + delta))
  return next.toISOString().slice(0, 10)
}

function sunTimesForDate(date: string, lat: number, lon: number, formatLocal: (d: Date) => string): { sunrise: string; sunset: string } {
  const [y, m, d] = date.split('-').map(Number)
  // Approximate local solar noon in UTC so suncalc picks the solar cycle for
  // this exact calendar date even near the International Date Line.
  const noonUtc = new Date(Date.UTC(y, m - 1, d, 12, 0, 0) - (lon / 15) * 3_600_000)
  const times = SunCalc.getTimes(noonUtc, lat, lon)
  if (!Number.isFinite(times.sunrise.getTime()) || !Number.isFinite(times.sunset.getTime())) {
    return { sunrise: `${date}T00:00`, sunset: `${date}T00:00` }
  }
  return {
    sunrise: formatLocal(times.sunrise),
    sunset: formatLocal(times.sunset),
  }
}

export function parseMetNorway(json: unknown, lat: number, lon: number, nowUtc: Date = new Date()): Forecast {
  const data = json as { properties?: { timeseries?: unknown } }
  const series = data?.properties?.timeseries
  if (!Array.isArray(series) || series.length === 0) {
    throw new Error('MET Norway response has no timeseries')
  }

  const entries = series as MetNoEntry[]
  const tz = resolveTimezone(lat, lon)
  const formatLocal = makeLocalFormatter(tz)

  // Pick the latest entry at or before nowUtc, or the first entry if all are ahead.
  const nowMs = nowUtc.getTime()
  let currentIndex = 0
  for (let i = 0; i < entries.length; i++) {
    const t = typeof entries[i].time === 'string' ? Date.parse(entries[i].time!) : NaN
    if (Number.isFinite(t) && t <= nowMs) currentIndex = i
    else if (Number.isFinite(t) && t > nowMs) break
  }

  const currentEntry = entries[currentIndex]
  const currentDetails = currentEntry.data?.instant?.details
  if (!currentDetails) throw new Error('MET Norway current instant details missing')

  const currentPeriod = currentEntry.data?.next_1_hours ?? currentEntry.data?.next_6_hours
  const temp = num(currentDetails.air_temperature, 'air_temperature')
  const feels = typeof currentDetails.apparent_air_temperature === 'number' && Number.isFinite(currentDetails.apparent_air_temperature)
    ? currentDetails.apparent_air_temperature
    : temp
  const code = symbolToWmo(currentPeriod?.summary?.symbol_code, currentDetails.cloud_area_fraction)
  const isDay = SunCalc.getPosition(nowUtc, lat, lon).altitude > 0
  const nowTime = formatLocal(nowUtc)

  const hours: Hour[] = []
  const uvByDate = new Map<string, number>()

  for (const entry of entries) {
    if (typeof entry.time !== 'string') continue
    const ms = Date.parse(entry.time)
    if (!Number.isFinite(ms)) continue
    const details = entry.data?.instant?.details
    if (!details) continue
    const localTime = formatLocal(new Date(ms))
    const localDate = localTime.slice(0, 10)

    if (typeof details.ultraviolet_index_clear_sky === 'number' && Number.isFinite(details.ultraviolet_index_clear_sky)) {
      const prev = uvByDate.get(localDate)
      if (prev === undefined || details.ultraviolet_index_clear_sky > prev) {
        uvByDate.set(localDate, details.ultraviolet_index_clear_sky)
      }
    }

    // Keep hourly entries (next_1_hours covers ~50–65 hours ahead).
    const period = entry.data?.next_1_hours
    if (!period && hours.length >= 24) continue
    const fallbackPeriod = period ?? entry.data?.next_6_hours
    if (typeof details.air_temperature !== 'number' || !Number.isFinite(details.air_temperature)) continue
    const hourCode = symbolToWmo(fallbackPeriod?.summary?.symbol_code, details.cloud_area_fraction)
    hours.push({
      time: localTime,
      temp: details.air_temperature,
      code: hourCode,
      precipProb: precipProbability(fallbackPeriod?.details, hourCode),
    })
  }

  const todayDate = nowTime.slice(0, 10)
  if (!hours.some(h => h.time.startsWith(todayDate))) {
    hours.unshift({
      time: nowTime,
      temp,
      code,
      precipProb: precipProbability(currentPeriod?.details, code),
    })
  }

  const days: Day[] = [todayDate, addDays(todayDate, 1)].map((date) => ({
    date,
    uvMax: uvByDate.get(date) ?? null,
    ...sunTimesForDate(date, lat, lon, formatLocal),
  }))

  return {
    now: {
      time: nowTime,
      temp,
      feels,
      code,
      windKmh: num(currentDetails.wind_speed, 'wind_speed') * 3.6,
      windDir: num(currentDetails.wind_from_direction, 'wind_from_direction'),
      isDay,
      humidity: num(currentDetails.relative_humidity, 'relative_humidity'),
      pressureHpa: num(currentDetails.air_pressure_at_sea_level, 'air_pressure_at_sea_level'),
    },
    hours,
    days,
  }
}
