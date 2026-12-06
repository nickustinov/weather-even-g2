import { describe, expect, it } from 'vitest'
import { translator } from './i18n'
import { dayAndDate, displayTime, pressureText, unitLabel, windLabel } from './format'

const en = translator('en')

describe('windLabel', () => {
  it.each([[0, 'n'], [44, 'ne'], [180, 's'], [225, 'sw'], [350, 'n']])('names %i° as %s', (deg, label) => {
    expect(windLabel(en, deg)).toBe(label)
  })
})

describe('unitLabel', () => {
  it('names units in the given locale', () => {
    expect(unitLabel(en, 'kmh')).toBe('km/h')
    expect(unitLabel(en, 'C')).toBe('°C')
  })
})

describe('displayTime', () => {
  it('keeps 24h times as they are', () => {
    expect(displayTime(en, '24h', '07:05')).toBe('07:05')
    expect(displayTime(en, '24h', '15:00', true)).toBe('15:00')
  })

  it('converts to 12h with a spaced suffix', () => {
    expect(displayTime(en, '12h', '00:30')).toBe('12:30 am')
    expect(displayTime(en, '12h', '15:00')).toBe('3:00 pm')
  })

  it('drops whole hours and the space in compact form', () => {
    expect(displayTime(en, '12h', '12:00', true)).toBe('12pm')
    expect(displayTime(en, '12h', '09:30', true)).toBe('9:30am')
  })

  it('uses the locale suffixes', () => {
    expect(displayTime(translator('ru'), '12h', '15:00')).toBe('3:00 пп')
  })
})

describe('pressureText', () => {
  it('writes hPa and mmHg whole and inHg to two decimals', () => {
    expect(pressureText(en, 'hPa', 1006)).toBe('1006 hPa')
    expect(pressureText(en, 'mmHg', 1006)).toBe('755 mmHg')
    expect(pressureText(en, 'inHg', 1006)).toBe('29.71 inHg')
  })

  it('uses the locale’s unit names', () => {
    expect(pressureText(translator('ru'), 'hPa', 1006)).toBe('1006 гПа')
  })
})

describe('dayAndDate', () => {
  it('pairs the short weekday with the day of the month', () => {
    expect(dayAndDate(en, 0, 6)).toBe('sun 6')
    expect(dayAndDate(en, 3, 31)).toBe('wed 31')
  })
})
