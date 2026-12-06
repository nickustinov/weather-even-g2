import { describe, expect, it } from 'vitest'
import { parseWidgetQuery } from './request'

const valid = { lat: '59.91', lon: '10.75', place: 'Oslo', temp: 'C', wind: 'kmh', pressure: 'hPa', time: '24h', lang: 'en' }
const parse = (over: Record<string, string | undefined>) => {
  const params = new URLSearchParams()
  for (const [k, v] of Object.entries({ ...valid, ...over })) if (v !== undefined) params.set(k, v)
  return parseWidgetQuery(params)
}

describe('parseWidgetQuery', () => {
  it('accepts the plugin’s settings', () => {
    expect(parse({})).toEqual({
      ok: true, lat: '59.91', lon: '10.75',
      prefs: { place: 'Oslo', temp: 'C', wind: 'kmh', pressure: 'hPa', time: '24h', lang: 'en' },
    })
  })

  it('rounds coordinates to two decimals', () => {
    expect(parse({ lat: '59.913868', lon: '-10.7522' })).toMatchObject({ lat: '59.91', lon: '-10.75' })
  })

  it('accepts a missing place', () => {
    expect(parse({ place: undefined })).toMatchObject({ ok: true, prefs: { place: '' } })
  })

  it('limits the place to 100 characters', () => {
    const result = parse({ place: 'x'.repeat(300) })
    expect(result.ok && result.prefs.place.length).toBe(100)
  })

  it.each([
    ['lat', '91'], ['lat', ''], ['lat', 'abc'], ['lon', '-181'], ['lon', undefined],
    ['temp', 'K'], ['wind', 'knots'], ['pressure', 'bar'], ['pressure', undefined], ['time', '36h'],
    ['lang', 'xx'], ['lang', undefined],
  ])('rejects %s=%s', (key, value) => {
    expect(parse({ [key]: value })).toMatchObject({ ok: false })
  })
})
