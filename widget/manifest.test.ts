import { describe, expect, it } from 'vitest'
import { CONFIG_FIELDS, CONFIG_NAMES } from './config'
import { buildLayout, TEXT_NAMES } from './layout'
import { buildManifest, REFRESH_SECONDS, sampleResponse, SAMPLE_CONFIG, WIDGET_ENDPOINT } from './manifest'
import { parseWidgetQuery } from './request'

// Rules from https://hub.evenrealities.com/docs/build/widgets.
describe('widget manifest', async () => {
  const manifest = buildManifest(await sampleResponse())
  const layout = buildLayout()

  it('polls an HTTPS endpoint no more often than every 60 seconds', () => {
    expect(WIDGET_ENDPOINT).toMatch(/^https:\/\//)
    expect(Number.isInteger(REFRESH_SECONDS) && REFRESH_SECONDS >= 60).toBe(true)
  })

  it('keeps the compatibility fields older Portal validators expect', () => {
    expect(manifest.interval.seconds).toBe(manifest.data.interval)
    expect(manifest.data.request.url).toBe(manifest.data.endpoint)
    expect(manifest.data.request.method).toBe('GET')
  })

  it('leaves out legacy and notification fields', () => {
    for (const key of ['timer', 'endpoint_notif', 'notify']) expect(manifest).not.toHaveProperty(key)
  })

  it('names files in the widget directory only', () => {
    for (const file of [manifest.layout, manifest.icon]) expect(file).toMatch(/^[\w-]+\.(json|png)$/)
  })

  it('reads every setting from the plugin’s storage and sends it as a query parameter', () => {
    expect(Object.keys(manifest.config)).toEqual(CONFIG_NAMES)
    for (const name of CONFIG_NAMES) {
      expect(manifest.config[name].source.localStorage).toBe(CONFIG_FIELDS[name].key)
      expect(manifest.data.request.query[name]).toEqual({ from: `config.${name}` })
    }
  })

  it('binds every container in both views to a mapped response field', () => {
    const names = new Set(Object.values(layout).flatMap(v => [...v.textObject, ...v.imageObject].map(c => c.containerName)))
    expect(Object.keys(manifest.bindings).sort()).toEqual([...names].sort())
    const responseMap: Record<string, string> = manifest.data.responseMap
    for (const [name, binding] of Object.entries(manifest.bindings)) {
      expect(binding.from).toBe(`data.${name}`)
      expect(responseMap[name]).toBe(`$.${name}`)
    }
  })

  it('has sample settings the backend accepts', () => {
    expect(manifest.defaultData.config).toEqual(SAMPLE_CONFIG)
    expect(parseWidgetQuery(new URLSearchParams(SAMPLE_CONFIG)).ok).toBe(true)
  })

  it('keeps sample text within 32 bytes a container', () => {
    for (const name of TEXT_NAMES) {
      const text = manifest.defaultData.response[name]
      expect(new TextEncoder().encode(text).length, `${name}: ${text}`).toBeLessThanOrEqual(32)
    }
  })

  it('embeds decodable sample tiles the size of their containers', () => {
    for (const img of Object.values(layout).flatMap(v => v.imageObject)) {
      const png = Buffer.from(manifest.defaultData.response[img.containerName], 'base64')
      expect(png.toString('latin1', 1, 4)).toBe('PNG')
      expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([img.width, img.height])
    }
  })
})
