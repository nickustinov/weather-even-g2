// The Open-Meteo request behind the widget and the parts of its answer the
// widget uses. Always metric: unit conversion happens per request afterwards,
// so one upstream response serves every user at the same coordinates.
//
// Times are local to the place (timezone=auto) and compared as strings, which
// works because Open-Meteo formats them all as "YYYY-MM-DDTHH:MM".

export type Hour = { time: string; temp: number; code: number; precipProb: number }

export type Forecast = {
  now: { time: string; temp: number; feels: number; code: number; windKmh: number; windDir: number; isDay: boolean }
  hours: Hour[]
}

const CURRENT = ['temperature_2m', 'apparent_temperature', 'weather_code', 'wind_speed_10m', 'wind_direction_10m', 'is_day']
const HOURLY = ['temperature_2m', 'weather_code', 'precipitation_probability']

export function forecastUrl(lat: string, lon: string): string {
  const params = new URLSearchParams({
    latitude: lat,
    longitude: lon,
    current: CURRENT.join(','),
    hourly: HOURLY.join(','),
    timezone: 'auto',
    // Two days so the next-hours table and the rain outlook run past midnight.
    forecast_days: '2',
  })
  return `https://api.open-meteo.com/v1/forecast?${params}`
}

function num(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`Forecast field ${field} is missing`)
  return value
}

function list(value: unknown, field: string, length?: number): unknown[] {
  if (!Array.isArray(value) || (length !== undefined && value.length !== length)) {
    throw new Error(`Forecast series ${field} is missing or the wrong length`)
  }
  return value
}

export function parseForecast(json: unknown): Forecast {
  const data = json as { current?: Record<string, unknown>; hourly?: Record<string, unknown> }
  const c = data.current
  if (!c || typeof c.time !== 'string') throw new Error('Forecast has no current conditions')

  const h = data.hourly ?? {}
  const times = list(h.time, 'time')
  const temps = list(h.temperature_2m, 'temperature_2m', times.length)
  const codes = list(h.weather_code, 'weather_code', times.length)
  const probs = list(h.precipitation_probability, 'precipitation_probability', times.length)

  return {
    now: {
      time: c.time,
      temp: num(c.temperature_2m, 'temperature_2m'),
      feels: num(c.apparent_temperature, 'apparent_temperature'),
      code: num(c.weather_code, 'weather_code'),
      windKmh: num(c.wind_speed_10m, 'wind_speed_10m'),
      windDir: num(c.wind_direction_10m, 'wind_direction_10m'),
      isDay: num(c.is_day, 'is_day') === 1,
    },
    hours: times.map((time, i) => ({
      time: String(time),
      temp: num(temps[i], 'hourly temperature_2m'),
      code: num(codes[i], 'hourly weather_code'),
      // Open-Meteo has no probability for some models' later hours.
      precipProb: typeof probs[i] === 'number' ? probs[i] : 0,
    })),
  }
}

export function todayRange(f: Forecast): { max: number; min: number } {
  const date = f.now.time.slice(0, 10)
  const temps = f.hours.filter(h => h.time.startsWith(date)).map(h => h.temp)
  if (temps.length === 0) throw new Error(`Forecast has no hours for ${date}`)
  return { max: Math.max(...temps), min: Math.min(...temps) }
}

export function hoursAfterNow(f: Forecast): Hour[] {
  return f.hours.filter(h => h.time > f.now.time)
}
