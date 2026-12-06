import { describe, expect, it, vi } from 'vitest'
import { parseForecast } from './forecast'
import { handleRequest, type ForecastSource } from './handler'
import { SAMPLE_OPEN_METEO } from './sample'

const query = 'lat=59.91&lon=10.75&place=Oslo&temp=C&wind=kmh&pressure=hPa&time=24h&lang=en'
const forecast = parseForecast(SAMPLE_OPEN_METEO)
const source: ForecastSource = vi.fn(async () => ({ forecast, cache: 'hit' as const }))

const get = (path: string, init?: RequestInit, src = source) =>
  handleRequest(new Request(`https://widget.test${path}`, init), src)

describe('handleRequest', () => {
  it('returns the widget payload for valid settings', async () => {
    const res = await get(`/v1/widget?${query}`)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('application/json; charset=utf-8')
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect(res.headers.get('x-forecast-cache')).toBe('hit')
    const body = await res.json() as Record<string, string>
    expect(body.next).toBe('rain stops around 16:00')
    expect(body.head0).toMatch(/^iVBOR/)
    expect(source).toHaveBeenCalledWith('59.91', '10.75')
  })

  it('stays well under the 256 KB response limit', async () => {
    const res = await get(`/v1/widget?${query}`)
    expect((await res.arrayBuffer()).byteLength).toBeLessThan(16 * 1024)
  })

  it('rejects invalid settings with 400', async () => {
    const res = await get('/v1/widget?lat=999')
    expect(res.status).toBe(400)
    expect(await res.json()).toHaveProperty('error')
  })

  it('reports an upstream failure as 502 so the app keeps the last content', async () => {
    const failing: ForecastSource = async () => { throw new Error('Open-Meteo 503') }
    const res = await get(`/v1/widget?${query}`, undefined, failing)
    expect(res.status).toBe(502)
  })

  it('answers only GET on the widget path', async () => {
    expect((await get('/elsewhere')).status).toBe(404)
    const post = await get(`/v1/widget?${query}`, { method: 'POST' })
    expect(post.status).toBe(405)
    expect(post.headers.get('allow')).toBe('GET')
  })
})
