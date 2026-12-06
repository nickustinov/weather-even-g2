import { describe, expect, it } from 'vitest'
import { HEADLINE, HEADLINE_TILES } from './layout'
import { cutTiles, headlineImages, HEADLINE_INK, renderHeadline } from './headline'

function litColumns(data: Uint8Array, width: number): number[] {
  const cols = new Set<number>()
  data.forEach((v, i) => { if (v > 0) cols.add(i % width) })
  return [...cols].sort((a, b) => a - b)
}

describe('renderHeadline', () => {
  it('fills the headline strip', () => {
    const strip = renderHeadline(9, 61, true)
    expect([strip.width, strip.height]).toEqual([HEADLINE.width, HEADLINE.height])
  })

  it('draws the digits at the app’s dimmed headline grey', () => {
    const strip = renderHeadline(9, 61, true)
    expect(strip.data.some(v => v === HEADLINE_INK)).toBe(true)
    expect(Math.max(...strip.data)).toBe(HEADLINE_INK)
  })

  it('places the icon after the temperature, so a longer temperature pushes it right', () => {
    const short = litColumns(renderHeadline(9, 61, true).data, HEADLINE.width)
    const long = litColumns(renderHeadline(-12, 61, true).data, HEADLINE.width)
    expect(long.at(-1)!).toBeGreaterThan(short.at(-1)!)
  })

  it('differs between day and night for a clear sky', () => {
    expect(renderHeadline(20, 0, true).data).not.toEqual(renderHeadline(20, 0, false).data)
  })

  // Record lows and highs in either unit, with room to spare at the edge.
  it.each([-89, -60, -40, -12, 0, 9, 23, 57, 100, 134])('fits %i° without clipping the icon', (temp) => {
    const strip = renderHeadline(temp, 95, true)
    const cols = litColumns(strip.data, strip.width)
    expect(cols[0]).toBeGreaterThanOrEqual(0)
    expect(cols.at(-1)!).toBeLessThan(HEADLINE.width - 1)
    const lastRow = strip.data.subarray((strip.height - 1) * strip.width)
    expect(lastRow.every(v => v === 0)).toBe(true)
  })
})

describe('cutTiles', () => {
  it('cuts the strip into the layout’s tiles, which join back into the strip', () => {
    const strip = renderHeadline(-12, 71, true)
    const tiles = cutTiles(strip)
    expect(tiles.map(t => t.width)).toEqual(HEADLINE_TILES)
    for (let y = 0; y < strip.height; y++) {
      const row = tiles.flatMap(t => Array.from(t.data.subarray(y * t.width, (y + 1) * t.width)))
      expect(row).toEqual(Array.from(strip.data.subarray(y * strip.width, (y + 1) * strip.width)))
    }
  })
})

describe('headlineImages', () => {
  it('returns one base64 PNG per tile', async () => {
    const images = await headlineImages(9, 61, true)
    expect(images).toHaveLength(HEADLINE_TILES.length)
    for (const b64 of images) {
      expect(Array.from(Buffer.from(b64, 'base64').subarray(1, 4))).toEqual([80, 78, 71])
    }
  })
})
