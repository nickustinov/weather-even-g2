import type { City } from './state'

// Fixed identity of the GPS entry. Persisted as the active-city reference, so
// it must never collide with a coordinate key (which always contains a comma).
export const CURRENT_KEY = 'current'

// Stable identifier for a city — coordinates uniquely identify a place
// (two cities sharing a name distinguish themselves by lat/lng) and survive
// rename quirks in the geocoder.
//
// The GPS entry is the exception: its coordinates change on every fix, so a
// coordinate key would make it look like a different city each launch and
// break the stored active-city reference. It gets a fixed key instead.
export function cityKey(city: City): string {
  if (city.kind === 'current') return CURRENT_KEY
  return `${city.latitude.toFixed(4)},${city.longitude.toFixed(4)}`
}
