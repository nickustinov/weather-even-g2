// The one-line outlook at the bottom of the widget: when rain or snow stops or
// starts, or on a dry day the warmest or coldest hour ahead. It is always a
// clock time, never "in 20 min", because the glasses keep showing the last
// content whenever the Even app stops refreshing it.

import type { Forecast, Hour } from './forecast'

export type Precip = 'rain' | 'snow'

export type NextChange =
  | { kind: 'stops' | 'starts'; precip: Precip; time: string }
  | { kind: 'continues'; precip: Precip; hours: number }
  | { kind: 'dry'; hours: number }

export const HORIZON_HOURS = 12

// An hour only counts as wet when precipitation is the likelier outcome, so a
// stray drizzle code at 20% does not announce rain.
const WET_PROBABILITY = 50

export function precipitationOf(code: number): Precip | null {
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow'
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95) return 'rain'
  return null
}

function wet(h: Hour): Precip | null {
  return h.precipProb >= WET_PROBABILITY ? precipitationOf(h.code) : null
}

const clock = (h: Hour) => h.time.slice(11, 16)

export function nextChange(nowCode: number, upcoming: Hour[]): NextChange {
  const window = upcoming.slice(0, HORIZON_HOURS)
  const now = precipitationOf(nowCode)

  if (now) {
    const dry = window.find(h => !wet(h))
    return dry
      ? { kind: 'stops', precip: now, time: clock(dry) }
      : { kind: 'continues', precip: now, hours: window.length }
  }

  const first = window.find(h => wet(h))
  if (!first) return { kind: 'dry', hours: window.length }
  return { kind: 'starts', precip: wet(first)!, time: clock(first) }
}

// The highest chance of rain or snow from the current hour to the end of the
// horizon: the window the outlook describes.
export function precipChance(f: Forecast): number {
  const currentHour = `${f.now.time.slice(0, 13)}:00`
  const window = f.hours.filter(h => h.time >= currentHour).slice(0, HORIZON_HOURS + 1)
  return Math.max(0, ...window.map(h => h.precipProb))
}

// The temperature extreme ahead that differs more from now: the day's warmth
// still to come, or the night's low.
export function temperatureTurn(nowTemp: number, ahead: Hour[]): { kind: 'warmest' | 'coldest'; temp: number; time: string } {
  const temps = ahead.map(h => h.temp)
  const max = Math.max(...temps)
  const min = Math.min(...temps)
  const kind = max - nowTemp >= nowTemp - min ? 'warmest' : 'coldest'
  const temp = kind === 'warmest' ? max : min
  const at = ahead.find(h => h.temp === temp)!
  return { kind, temp, time: clock(at) }
}
