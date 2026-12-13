// Cloudflare Worker entry for the Weather widget backend.
//
// Upstream forecasts come primarily from MET Norway Locationforecast 2.0 with
// automatic fallback to Open-Meteo and stale-on-error caching per 0.1° cell.

import { handleRequest } from './handler'
import { createForecastFetcher } from './upstream'

const fetchForecast = createForecastFetcher()

export default {
  fetch(request, _env, ctx) {
    return handleRequest(request, (lat, lon) =>
      fetchForecast(lat, lon, {
        edgeCache: caches.default,
        waitUntil: p => ctx.waitUntil(p),
      }),
    )
  },
} satisfies ExportedHandler
