// The one-line outlook under the widget's headline: when rain or snow stops or
// starts. It is always a clock time, never "in 20 min", because the glasses
// keep showing the last content whenever the Even app stops refreshing it.

import type { Hour } from './forecast'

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
