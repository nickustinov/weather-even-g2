import { describe, expect, it } from 'vitest'
import { HORIZON_HOURS, nextChange, precipitationOf } from './next-change'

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
