import { describe, expect, it, vi } from 'vitest'
import { SAMPLE_OPEN_METEO } from './sample'
import { cacheCell, createForecastFetcher, DEFAULT_FRESH_TTL_MS, MAX_FRESH_TTL_MS, MIN_FRESH_TTL_MS, type EdgeCache } from './upstream'

function metnoFixture(startUtc = '2026-12-13T12:00:00Z') {
  const start = Date.parse(startUtc)
  return {
    properties: {
      timeseries: Array.from({ length: 48 }, (_, i) => ({
        time: new Date(start + i * 3_600_000).toISOString().replace('.000Z', 'Z'),
        data: {
          instant: {
            details: {
              air_temperature: 7.5,
              apparent_air_temperature: 5.0,
              air_pressure_at_sea_level: 1010,
              cloud_area_fraction: 40,
              relative_humidity: 70,
              ultraviolet_index_clear_sky: 1.2,
              wind_from_direction: 180,
              wind_speed: 4.0,
            },
          },
          next_1_hours: {
            summary: { symbol_code: 'fair_day' },
            details: { precipitation_amount: 0, probability_of_precipitation: 10 },
          },
        },
      })),
    },
  }
}

function makeMemoryEdgeCache(): EdgeCache {
  const store = new Map<string, string>()
  return {
    async match(key) {
      const body = store.get(key)
      return body ? new Response(body, { headers: { 'content-type': 'application/json' } }) : undefined
    },
    async put(key, res) {
      store.set(key, await res.text())
    },
  }
}

describe('cacheCell', () => {
  it('rounds to 0.1° and merges nearby points in the same city', () => {
    expect(cacheCell('37.56', '126.97')).toEqual({ lat: '37.6', lon: '127.0', key: '37.6,127.0' })
    expect(cacheCell('37.55', '127.04')).toEqual({ lat: '37.6', lon: '127.0', key: '37.6,127.0' })
    expect(cacheCell('-0.02', '-0.04')).toEqual({ lat: '0.0', lon: '0.0', key: '0.0,0.0' })
  })
})

describe('createForecastFetcher', () => {
  it('fetches MET Norway first with a descriptive User-Agent and caches across nearby coordinates', async () => {
    let now = Date.parse('2026-12-13T12:10:00Z')
    const fetchImpl = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers)
      expect(headers.get('user-agent')).toContain('WeatherEvenG2/')
      return new Response(JSON.stringify(metnoFixture()), {
        status: 200,
        headers: { expires: new Date(now + 40 * 60_000).toUTCString() },
      })
    }) as unknown as typeof fetch

    const getForecast = createForecastFetcher({ fetchImpl, now: () => now })

    const first = await getForecast('37.56', '126.97')
    expect(first.cache).toBe('miss')
    expect(first.source).toBe('metno')
    expect(fetchImpl).toHaveBeenCalledTimes(1)

    // Nearby user 25 minutes later hits memory cache (within 40m Expires).
    now += 25 * 60_000
    const second = await getForecast('37.55', '127.04')
    expect(second.cache).toBe('hit')
    expect(second.source).toBe('metno')
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('clamps Expires TTL between MIN and MAX fresh bounds', async () => {
    let now = Date.parse('2026-12-13T12:10:00Z')
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify(metnoFixture()), {
      status: 200,
      headers: { expires: new Date(now + 60_000).toUTCString() }, // 1 min -> clamped to MIN_FRESH_TTL_MS
    })) as unknown as typeof fetch

    const getForecast = createForecastFetcher({ fetchImpl, now: () => now })
    await getForecast('59.91', '10.75')
    now += MIN_FRESH_TTL_MS - 1_000
    expect((await getForecast('59.91', '10.75')).cache).toBe('hit')
    now += 2_000
    expect((await getForecast('59.91', '10.75')).cache).toBe('miss')

    // Very far Expires -> clamped to MAX_FRESH_TTL_MS
    const fetchFar = vi.fn(async () => new Response(JSON.stringify(metnoFixture()), {
      status: 200,
      headers: { expires: new Date(now + 10 * 3_600_000).toUTCString() },
    })) as unknown as typeof fetch
    const getFar = createForecastFetcher({ fetchImpl: fetchFar, now: () => now })
    await getFar('59.91', '10.75')
    now += MAX_FRESH_TTL_MS + 1_000
    expect((await getFar('59.91', '10.75')).cache).toBe('miss')
  })

  it('coalesces concurrent requests for the same 0.1° cell into one upstream call', async () => {
    const now = Date.parse('2026-12-13T12:10:00Z')
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify(metnoFixture()), { status: 200 })) as unknown as typeof fetch
    const getForecast = createForecastFetcher({ fetchImpl, now: () => now })

    const [a, b] = await Promise.all([
      getForecast('59.91', '10.75'),
      getForecast('59.92', '10.76'),
    ])
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    expect(a.source).toBe('metno')
    expect(b.source).toBe('metno')
  })

  it('reads fresh entries from the edge cache when isolate memory is cold', async () => {
    const now = Date.parse('2026-12-13T12:10:00Z')
    const edgeCache = makeMemoryEdgeCache()
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify(metnoFixture()), { status: 200 })) as unknown as typeof fetch

    const isolate1 = createForecastFetcher({ fetchImpl, edgeCache, now: () => now })
    expect((await isolate1('59.91', '10.75')).cache).toBe('miss')

    const isolate2 = createForecastFetcher({ fetchImpl, edgeCache, now: () => now + 5 * 60_000 })
    const res = await isolate2('59.91', '10.75')
    expect(res.cache).toBe('hit')
    expect(res.source).toBe('metno')
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('falls back to Open-Meteo when MET Norway fails', async () => {
    const now = Date.parse('2026-12-13T12:10:00Z')
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('api.met.no')) return new Response('unavailable', { status: 503 })
      return new Response(JSON.stringify(SAMPLE_OPEN_METEO), { status: 200 })
    }) as unknown as typeof fetch

    const getForecast = createForecastFetcher({ fetchImpl, now: () => now })
    const res = await getForecast('59.91', '10.75')
    expect(res.cache).toBe('miss')
    expect(res.source).toBe('open-meteo')
    expect(res.forecast.now.temp).toBe(9.4)
  })

  it('serves stale cached data when both providers fail rather than erroring', async () => {
    let now = Date.parse('2026-12-13T12:10:00Z')
    let failAll = false
    const fetchImpl = vi.fn(async () => {
      if (failAll) return new Response('rate limited', { status: 429 })
      return new Response(JSON.stringify(metnoFixture()), { status: 200 })
    }) as unknown as typeof fetch

    const getForecast = createForecastFetcher({ fetchImpl, now: () => now })
    expect((await getForecast('59.91', '10.75')).cache).toBe('miss')

    // Expire fresh TTL, then fail both upstreams -> serves stale.
    now += DEFAULT_FRESH_TTL_MS + 60_000
    failAll = true
    const stale = await getForecast('59.91', '10.75')
    expect(stale.cache).toBe('stale')
    expect(stale.source).toBe('metno')
  })

  it('throws when both providers fail and no stale entry exists', async () => {
    const fetchImpl = vi.fn(async () => new Response('down', { status: 503 })) as unknown as typeof fetch
    const getForecast = createForecastFetcher({ fetchImpl })
    await expect(getForecast('59.91', '10.75')).rejects.toThrow(/MET Norway 503.*Open-Meteo 503/)
  })
})
