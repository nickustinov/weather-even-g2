import type { TempUnit, WindUnit } from '../g2/state'

// `+ 0` turns -0 into 0, so a reading of -0.2 °C prints as "0°", not "-0°".
const round = (v: number) => Math.round(v) + 0

export function temperature(celsius: number, unit: TempUnit): number {
  return round(unit === 'F' ? celsius * 9 / 5 + 32 : celsius)
}

export function windSpeed(kmh: number, unit: WindUnit): number {
  if (unit === 'mph') return round(kmh / 1.609344)
  if (unit === 'ms') return round(kmh / 3.6)
  return round(kmh)
}
