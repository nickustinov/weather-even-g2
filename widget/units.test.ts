import { describe, expect, it } from 'vitest'
import { temperature, windSpeed } from './units'

describe('temperature', () => {
  it.each([[9.4, 'C', 9], [-0.4, 'C', 0], [9.4, 'F', 49], [-40, 'F', -40], [37, 'F', 99]] as const)(
    '%f °C in %s is %i', (c, unit, out) => {
      expect(temperature(c, unit)).toBe(out)
    })

  it('never shows minus zero', () => {
    expect(Object.is(temperature(-0.2, 'C'), -0)).toBe(false)
  })
})

describe('windSpeed', () => {
  it.each([[17.6, 'kmh', 18], [17.6, 'mph', 11], [17.6, 'ms', 5], [0, 'ms', 0]] as const)(
    '%f km/h in %s is %i', (kmh, unit, out) => {
      expect(windSpeed(kmh, unit)).toBe(out)
    })
})
