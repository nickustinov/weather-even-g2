// Cloudflare Worker entry for the Weather widget backend.
//
// Upstream forecasts are cached per rounded coordinate for UPSTREAM_TTL, so
// every user at the same place shares one Open-Meteo call per interval (the
// free API allows 10,000 calls a day across all users).

import { forecastUrl, parseForecast } from './forecast'
import { handleRequest } from './handler'

const UPSTREAM_TTL = 600

async function forecastFor(lat: string, lon: string, ctx: ExecutionContext) {
  const url = forecastUrl(lat, lon)
  const cache = caches.default
  const cached = await cache.match(url)
  if (cached) return { forecast: parseForecast(await cached.json()), cache: 'hit' as const }

  const res = await fetch(url)
  if (!res.ok) throw new Error(`Open-Meteo ${res.status}`)
  const body = await res.text()
  const forecast = parseForecast(JSON.parse(body))
  ctx.waitUntil(cache.put(url, new Response(body, {
    headers: { 'content-type': 'application/json', 'cache-control': `max-age=${UPSTREAM_TTL}` },
  })))
  return { forecast, cache: 'miss' as const }
}

export default {
  fetch(request, _env, ctx) {
    return handleRequest(request, (lat, lon) => forecastFor(lat, lon, ctx))
  },
} satisfies ExportedHandler
