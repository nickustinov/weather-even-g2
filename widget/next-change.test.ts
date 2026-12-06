import { describe, expect, it } from 'vitest'
import { parseForecast } from './forecast'
import { HORIZON_HOURS, nextChange, precipChance, precipitationOf, temperatureTurn } from './next-change'
import { SAMPLE_OPEN_METEO } from './sample'

const hour = (h: number, code: number, precipProb: number) => ({
  time: `2026-12-06T${String(h).padStart(2, '0')}:00`, temp: 5, code, precipProb,
})
const dryHours = (from: number, n: number) => Array.from({ length: n }, (_, i) => hour((from + i) % 24, 3, 5))

describe('precipitationOf', () => {
  it.each([
    [0, null], [3, null], [45, null], [51, 'rain'], [61, 'rain'], [67, 'rain'], [71, 'snow'],
    [77, 'snow'], [81, 'rain'], [85, 'snow'], [95, 'rain'], [99, 'rain'],
  ] as const)('classifies code %i as %s', (code, kind) => {
    expect(precipitationOf(code)).toBe(kind)
  })
})

describe('nextChange', () => {
  it('says when rain stops', () => {
    const upcoming = [hour(15, 61, 70), hour(16, 3, 25), ...dryHours(17, 10)]
    expect(nextChange(61, upcoming)).toEqual({ kind: 'stops', precip: 'rain', time: '16:00' })
  })

  it('says when snow stops', () => {
    expect(nextChange(73, [hour(15, 73, 80), ...dryHours(16, 11)])).toEqual({ kind: 'stops', precip: 'snow', time: '16:00' })
  })

  it('treats an unlikely wet hour as dry', () => {
    expect(nextChange(61, [hour(15, 61, 30), ...dryHours(16, 11)])).toEqual({ kind: 'stops', precip: 'rain', time: '15:00' })
  })

  it('says when rain or snow starts', () => {
    expect(nextChange(3, [...dryHours(15, 2), hour(17, 63, 60), ...dryHours(18, 9)]))
      .toEqual({ kind: 'starts', precip: 'rain', time: '17:00' })
    expect(nextChange(3, [hour(15, 71, 55), ...dryHours(16, 11)]))
      .toEqual({ kind: 'starts', precip: 'snow', time: '15:00' })
  })

  it('ignores a likely-dry forecast of drizzle', () => {
    expect(nextChange(2, [hour(15, 51, 20), ...dryHours(16, 11)])).toEqual({ kind: 'dry', hours: HORIZON_HOURS })
  })

  it('crosses midnight', () => {
    expect(nextChange(3, [...dryHours(22, 3), hour(1, 61, 90), ...dryHours(2, 8)]))
      .toEqual({ kind: 'starts', precip: 'rain', time: '01:00' })
  })

  it('reports ongoing rain across the whole horizon', () => {
    const wet = Array.from({ length: 20 }, (_, i) => hour((15 + i) % 24, 63, 90))
    expect(nextChange(63, wet)).toEqual({ kind: 'continues', precip: 'rain', hours: HORIZON_HOURS })
  })

  it('looks no further than the horizon', () => {
    expect(nextChange(0, [...dryHours(15, HORIZON_HOURS), hour(3, 61, 90)])).toEqual({ kind: 'dry', hours: HORIZON_HOURS })
  })

  it('reports a shorter horizon when the forecast runs out', () => {
    expect(nextChange(0, dryHours(15, 4))).toEqual({ kind: 'dry', hours: 4 })
  })
})

describe('precipChance', () => {
  const sample = parseForecast(SAMPLE_OPEN_METEO)
  const withHours = (hours: ReturnType<typeof hour>[]) => ({ ...sample, now: { ...sample.now, time: '2026-12-06T14:15' }, hours })

  it('is the likeliest hour from the current one to the horizon', () => {
    expect(precipChance(sample)).toBe(80)
  })

  it('leaves out the hours before the current one and past the horizon', () => {
    const hours = [hour(13, 61, 90), hour(14, 3, 20), ...dryHours(15, HORIZON_HOURS - 1), hour(3, 61, 95)]
    expect(precipChance(withHours(hours))).toBe(20)
  })

  it('is zero when the forecast has no hours left', () => {
    expect(precipChance(withHours([]))).toBe(0)
  })
})

describe('temperatureTurn', () => {
  const at = (h: number, temp: number) => ({ ...hour(h, 3, 0), temp })

  it('names the warmest hour ahead when the day is still warming', () => {
    expect(temperatureTurn(9, [at(13, 9), at(14, 11), at(15, 12), at(16, 10), at(17, 8)]))
      .toEqual({ kind: 'warmest', temp: 12, time: '15:00' })
  })

  it('names the coldest hour ahead when it is cooling down', () => {
    expect(temperatureTurn(12, [at(17, 11), at(20, 8), at(23, 5), at(2, 4), at(5, 4)]))
      .toEqual({ kind: 'coldest', temp: 4, time: '02:00' })
  })
})
