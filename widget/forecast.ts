// The Open-Meteo request behind the widget and the parts of its answer the
// widget uses. Always metric: unit conversion happens per request afterwards,
// so one upstream response serves every user at the same coordinates.
//
// Times are local to the place (timezone=auto) and compared as strings, which
// works because Open-Meteo formats them all as "YYYY-MM-DDTHH:MM".

export type Hour = { time: string; temp: number; code: number; precipProb: number }

// Sunrise and sunset are full local times: a sunset after midnight carries
// the next day's date.
export type Day = { date: string; uvMax: number | null; sunrise: string; sunset: string }

export type Forecast = {
  now: {
    time: string; temp: number; feels: number; code: number; windKmh: number; windDir: number; isDay: boolean
    humidity: number; pressureHpa: number
  }
  hours: Hour[]
  days: Day[]
}

const CURRENT = [
  'temperature_2m', 'apparent_temperature', 'weather_code', 'wind_speed_10m', 'wind_direction_10m', 'is_day',
  'relative_humidity_2m', 'surface_pressure',
]
const HOURLY = ['temperature_2m', 'weather_code', 'precipitation_probability']
const DAILY = ['uv_index_max', 'sunrise', 'sunset']

export function forecastUrl(lat: string, lon: string): string {
  const params = new URLSearchParams({
    latitude: lat,
    longitude: lon,
    current: CURRENT.join(','),
    hourly: HOURLY.join(','),
    daily: DAILY.join(','),
    timezone: 'auto',
    // Two days so the next-hours table, the rain outlook and the next sunrise
    // run past midnight.
    forecast_days: '2',
  })
  return `https://api.open-meteo.com/v1/forecast?${params}`
}

function num(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`Forecast field ${field} is missing`)
  return value
}

function text(value: unknown, field: string): string {
  if (typeof value !== 'string') throw new Error(`Forecast field ${field} is missing`)
  return value
}

function list(value: unknown, field: string, length?: number): unknown[] {
  if (!Array.isArray(value) || (length !== undefined && value.length !== length)) {
    throw new Error(`Forecast series ${field} is missing or the wrong length`)
  }
  return value
}

export function parseForecast(json: unknown): Forecast {
  const data = json as { current?: Record<string, unknown>; hourly?: Record<string, unknown>; daily?: Record<string, unknown> }
  const c = data.current
  if (!c || typeof c.time !== 'string') throw new Error('Forecast has no current conditions')

  const h = data.hourly ?? {}
  const times = list(h.time, 'time')
  const temps = list(h.temperature_2m, 'temperature_2m', times.length)
  const codes = list(h.weather_code, 'weather_code', times.length)
  const probs = list(h.precipitation_probability, 'precipitation_probability', times.length)

  const d = data.daily ?? {}
  const dates = list(d.time, 'daily time')
  const uv = list(d.uv_index_max, 'uv_index_max', dates.length)
  const sunrises = list(d.sunrise, 'sunrise', dates.length)
  const sunsets = list(d.sunset, 'sunset', dates.length)

  return {
    now: {
      time: c.time,
      temp: num(c.temperature_2m, 'temperature_2m'),
      feels: num(c.apparent_temperature, 'apparent_temperature'),
      code: num(c.weather_code, 'weather_code'),
      windKmh: num(c.wind_speed_10m, 'wind_speed_10m'),
      windDir: num(c.wind_direction_10m, 'wind_direction_10m'),
      isDay: num(c.is_day, 'is_day') === 1,
      humidity: num(c.relative_humidity_2m, 'relative_humidity_2m'),
      pressureHpa: num(c.surface_pressure, 'surface_pressure'),
    },
    hours: times.map((time, i) => ({
      time: String(time),
      temp: num(temps[i], 'hourly temperature_2m'),
      code: num(codes[i], 'hourly weather_code'),
      // Open-Meteo has no probability for some models' later hours.
      precipProb: typeof probs[i] === 'number' ? probs[i] : 0,
    })),
    days: dates.map((date, i) => ({
      date: String(date),
      // A gap here should cost the UV figure, not the whole widget.
      uvMax: typeof uv[i] === 'number' ? uv[i] : null,
      sunrise: text(sunrises[i], 'sunrise'),
      sunset: text(sunsets[i], 'sunset'),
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

// Open-Meteo reports polar night and polar day alike as a sunrise and sunset
// at 00:00, which would otherwise read as a real sunset at midnight.
function isPolar(day: Day): boolean {
  return day.sunrise.endsWith('T00:00') && day.sunset.endsWith('T00:00')
}

export type SunEvent = { kind: 'rise' | 'set'; time: string }

// The next sunrise or sunset in the forecast, or null while the sun neither
// rises nor sets.
export function nextSunEvent(f: Forecast): SunEvent | null {
  for (const day of f.days) {
    if (isPolar(day)) continue
    if (day.sunrise > f.now.time) return { kind: 'rise', time: day.sunrise.slice(11, 16) }
    if (day.sunset > f.now.time) return { kind: 'set', time: day.sunset.slice(11, 16) }
  }
  return null
}
