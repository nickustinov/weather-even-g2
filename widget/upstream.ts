// Forecast fetching with coarse-cell caching, in-flight coalescing, MET Norway
// primary, Open-Meteo fallback, and stale-on-error serving.
//
// Why MET Norway primary: Open-Meteo's free tier caps at 10,000 call-units/day
// across all users of a backend, which this widget already exceeded. MET Norway
// Locationforecast 2.0 is free, global (CC BY 4.0), and allows up to 20 req/s
// when responses are cached and carry a descriptive User-Agent.

import { forecastUrl, parseForecast, type Forecast } from './forecast'
import type { ForecastProvider, ForecastResult } from './handler'
import { METNO_USER_AGENT, metnoUrl, parseMetNorway } from './metno'

export const MIN_FRESH_TTL_MS = 15 * 60 * 1000
export const DEFAULT_FRESH_TTL_MS = 30 * 60 * 1000
export const MAX_FRESH_TTL_MS = 60 * 60 * 1000
export const STALE_TTL_MS = 6 * 60 * 60 * 1000
const FETCH_TIMEOUT_MS = 8_000
const MAX_MEMORY_ENTRIES = 600

export type CacheEntry = {
  forecast: Forecast
  source: ForecastProvider
  freshUntil: number
  staleUntil: number
}

export type EdgeCache = {
  match(key: string): Promise<Response | undefined>
  put(key: string, response: Response): Promise<void>
}

export type FetcherDeps = {
  fetchImpl?: typeof fetch
  edgeCache?: EdgeCache
  now?: () => number
  waitUntil?: (promise: Promise<unknown>) => void
}

// Round coordinates to 0.1° (~11 km at the equator, matching numerical weather
// model grid resolution) so users in the same city share one upstream call.
export function cacheCell(lat: string, lon: string): { lat: string; lon: string; key: string } {
  const round = (raw: string) => {
    const r = Math.round(Number(raw) * 10) / 10
    return (Object.is(r, -0) ? 0 : r).toFixed(1)
  }
  const cLat = round(lat)
  const cLon = round(lon)
  return { lat: cLat, lon: cLon, key: `${cLat},${cLon}` }
}

function edgeCacheUrl(cell: { lat: string; lon: string }): string {
  return `https://forecast-cache.internal/v2/${cell.lat}/${cell.lon}`
}

function freshUntilFromHeaders(headers: Headers, nowMs: number): number {
  const expires = headers.get('expires')
  if (expires) {
    const parsed = Date.parse(expires)
    if (Number.isFinite(parsed)) {
      const ttl = Math.max(MIN_FRESH_TTL_MS, Math.min(MAX_FRESH_TTL_MS, parsed - nowMs))
      return nowMs + ttl
    }
  }
  return nowMs + DEFAULT_FRESH_TTL_MS
}

function withTimeout(ms: number): AbortSignal | undefined {
  return typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
    ? AbortSignal.timeout(ms)
    : undefined
}

async function fetchMetNorway(
  fetchImpl: typeof fetch,
  cell: { lat: string; lon: string },
  nowMs: number,
): Promise<CacheEntry> {
  const res = await fetchImpl(metnoUrl(cell.lat, cell.lon), {
    headers: { 'user-agent': METNO_USER_AGENT, accept: 'application/json' },
    signal: withTimeout(FETCH_TIMEOUT_MS),
  })
  if (!res.ok) throw new Error(`MET Norway ${res.status}`)
  const json = await res.json()
  const forecast = parseMetNorway(json, Number(cell.lat), Number(cell.lon), new Date(nowMs))
  return {
    forecast,
    source: 'metno',
    freshUntil: freshUntilFromHeaders(res.headers, nowMs),
    staleUntil: nowMs + STALE_TTL_MS,
  }
}

async function fetchOpenMeteo(
  fetchImpl: typeof fetch,
  cell: { lat: string; lon: string },
  nowMs: number,
): Promise<CacheEntry> {
  const res = await fetchImpl(forecastUrl(cell.lat, cell.lon), {
    signal: withTimeout(FETCH_TIMEOUT_MS),
  })
  if (!res.ok) throw new Error(`Open-Meteo ${res.status}`)
  const json = await res.json()
  const forecast = parseForecast(json)
  return {
    forecast,
    source: 'open-meteo',
    freshUntil: nowMs + DEFAULT_FRESH_TTL_MS,
    staleUntil: nowMs + STALE_TTL_MS,
  }
}

function isCacheEntry(value: unknown): value is CacheEntry {
  const v = value as Partial<CacheEntry> | null
  return Boolean(
    v
    && v.forecast
    && (v.source === 'metno' || v.source === 'open-meteo')
    && typeof v.freshUntil === 'number'
    && typeof v.staleUntil === 'number',
  )
}

export function createForecastFetcher(deps: FetcherDeps = {}) {
  const memory = new Map<string, CacheEntry>()
  const inFlight = new Map<string, Promise<CacheEntry>>()

  function remember(key: string, entry: CacheEntry) {
    if (memory.has(key)) memory.delete(key)
    memory.set(key, entry)
    if (memory.size > MAX_MEMORY_ENTRIES) {
      const oldest = memory.keys().next().value
      if (oldest !== undefined) memory.delete(oldest)
    }
  }

  return async function getForecast(lat: string, lon: string, runtimeDeps: FetcherDeps = {}): Promise<ForecastResult> {
    const fetchImpl = runtimeDeps.fetchImpl ?? deps.fetchImpl ?? fetch
    const edgeCache = runtimeDeps.edgeCache ?? deps.edgeCache
    const nowMs = (runtimeDeps.now ?? deps.now ?? Date.now)()
    const waitUntil = runtimeDeps.waitUntil ?? deps.waitUntil

    const cell = cacheCell(lat, lon)
    let stale: CacheEntry | undefined

    const memHit = memory.get(cell.key)
    if (memHit) {
      if (nowMs < memHit.freshUntil) {
        return { forecast: memHit.forecast, cache: 'hit', source: memHit.source }
      }
      if (nowMs < memHit.staleUntil) stale = memHit
    }

    const cacheUrl = edgeCacheUrl(cell)
    if (edgeCache) {
      try {
        const cachedRes = await edgeCache.match(cacheUrl)
        if (cachedRes) {
          const parsed: unknown = await cachedRes.json()
          if (isCacheEntry(parsed)) {
            remember(cell.key, parsed)
            if (nowMs < parsed.freshUntil) {
              return { forecast: parsed.forecast, cache: 'hit', source: parsed.source }
            }
            if (!stale && nowMs < parsed.staleUntil) stale = parsed
          }
        }
      } catch {
        // Ignore edge cache read failures and fetch upstream.
      }
    }

    let pending = inFlight.get(cell.key)
    if (!pending) {
      let task: Promise<CacheEntry> | undefined
      task = (async () => {
        try {
          return await fetchMetNorway(fetchImpl, cell, nowMs)
        } catch (metErr) {
          console.error('MET Norway failed, falling back to Open-Meteo:', metErr instanceof Error ? metErr.message : String(metErr))
          try {
            return await fetchOpenMeteo(fetchImpl, cell, nowMs)
          } catch (omErr) {
            const m1 = metErr instanceof Error ? metErr.message : String(metErr)
            const m2 = omErr instanceof Error ? omErr.message : String(omErr)
            throw new Error(`${m1}; fallback ${m2}`)
          }
        } finally {
          if (inFlight.get(cell.key) === task) inFlight.delete(cell.key)
        }
      })()
      pending = task
      inFlight.set(cell.key, task)
    }

    try {
      const entry = await pending
      remember(cell.key, entry)
      if (edgeCache) {
        const maxAge = Math.floor(STALE_TTL_MS / 1000)
        const putPromise = edgeCache.put(
          cacheUrl,
          new Response(JSON.stringify(entry), {
            headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${maxAge}` },
          }),
        ).catch(() => { /* ignore cache write errors */ })
        if (waitUntil) waitUntil(putPromise)
        else await putPromise
      }
      return { forecast: entry.forecast, cache: 'miss', source: entry.source }
    } catch (err) {
      if (stale) {
        console.error('serving stale forecast after upstream failure:', err instanceof Error ? err.message : String(err))
        return { forecast: stale.forecast, cache: 'stale', source: stale.source }
      }
      throw err
    }
  }
}
