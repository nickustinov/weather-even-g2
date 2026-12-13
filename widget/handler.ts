// HTTP handling for the widget endpoint, kept apart from the Workers entry so
// it runs in tests with a stand-in forecast source.

import type { Forecast } from './forecast'
import { widgetPayload } from './payload'
import { parseWidgetQuery } from './request'

export const WIDGET_PATH = '/v1/widget'

// `cache` reports whether the upstream forecast came from cache, and `source`
// names the provider that supplied it.
export type ForecastCacheState = 'hit' | 'miss' | 'stale'
export type ForecastProvider = 'metno' | 'open-meteo'
export type ForecastResult = { forecast: Forecast; cache: ForecastCacheState; source?: ForecastProvider }
export type ForecastSource = (lat: string, lon: string) => Promise<ForecastResult>

function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  })
}

export async function handleRequest(request: Request, getForecast: ForecastSource): Promise<Response> {
  const url = new URL(request.url)
  if (url.pathname !== WIDGET_PATH) return json(404, { error: 'not found' })
  if (request.method !== 'GET') return json(405, { error: 'method not allowed' }, { allow: 'GET' })

  const query = parseWidgetQuery(url.searchParams)
  if (!query.ok) return json(400, { error: query.error })

  let source: Awaited<ReturnType<ForecastSource>>
  try {
    source = await getForecast(query.lat, query.lon)
  } catch (err) {
    // No coordinates or settings in the log: only what failed.
    console.error('forecast unavailable:', err instanceof Error ? err.message : String(err))
    return json(502, { error: 'forecast unavailable' })
  }

  const headers: Record<string, string> = { 'x-forecast-cache': source.cache }
  if (source.source) headers['x-forecast-source'] = source.source
  return json(200, await widgetPayload(source.forecast, query.prefs), headers)
}
