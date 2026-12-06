import { inflateSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { AlphaMask } from './alpha-mask'
import { cutTiles, encodeImage, encodeTiles, renderHeadline, renderStatIcons } from './headline'
import { HEADLINE, HEADLINE_TILES, INK, LINE_HEIGHT, STAT_ICON_SIZE } from './layout'

function litRows(mask: AlphaMask, x0 = 0, x1 = mask.width): number[] {
  const rows = new Set<number>()
  mask.data.forEach((v, i) => {
    const x = i % mask.width
    if (v > 0 && x >= x0 && x < x1) rows.add(Math.floor(i / mask.width))
  })
  return [...rows].sort((a, b) => a - b)
}

function litColumns(mask: AlphaMask): number[] {
  const cols = new Set<number>()
  mask.data.forEach((v, i) => { if (v > 0) cols.add(i % mask.width) })
  return [...cols].sort((a, b) => a - b)
}

describe('renderHeadline', () => {
  it('fills the headline strip', () => {
    const strip = renderHeadline(9, 61, true)
    expect([strip.width, strip.height]).toEqual([HEADLINE.width, HEADLINE.height])
  })

  it('draws 48 px digits from the strip’s top row', () => {
    const rows = litRows(renderHeadline(88, 3, true), 0, 80)
    expect(rows[0]).toBe(0)
    expect(rows.at(-1)! - rows[0] + 1).toBe(48)
  })

  it('draws fully opaque', () => {
    expect(Math.max(...renderHeadline(9, 61, true).data)).toBe(255)
  })

  it('places the icon after the temperature, so a longer temperature pushes it right', () => {
    const short = litColumns(renderHeadline(9, 61, true))
    const long = litColumns(renderHeadline(-12, 61, true))
    expect(long.at(-1)!).toBeGreaterThan(short.at(-1)!)
  })

  it('differs between day and night for a clear sky', () => {
    expect(renderHeadline(20, 0, true).data).not.toEqual(renderHeadline(20, 0, false).data)
  })

  // Record lows and highs in either unit. Icons keep a margin inside their
  // box, so a clipped one would light the strip's last column or row.
  it.each([-89, -60, -40, -12, 0, 9, 23, 57, 100, 134])('fits %i° and its icon', (temp) => {
    const strip = renderHeadline(temp, 95, true)
    expect(litColumns(strip).at(-1)!).toBeLessThan(strip.width - 1)
    expect(litRows(strip).at(-1)!).toBeLessThan(strip.height - 1)
  })
})

describe('renderStatIcons', () => {
  const column = renderStatIcons(['wind', 'sun', 'pressure'])

  it('stacks one icon per text line', () => {
    expect([column.width, column.height]).toEqual([STAT_ICON_SIZE, 2 * LINE_HEIGHT + STAT_ICON_SIZE])
  })

  it('keeps each icon within the top of its own line', () => {
    const rows = litRows(column)
    for (let line = 0; line < 3; line++) {
      const top = line * LINE_HEIGHT
      expect(rows.some(r => r >= top && r < top + STAT_ICON_SIZE), `line ${line}`).toBe(true)
    }
    expect(rows.filter(r => r % LINE_HEIGHT >= STAT_ICON_SIZE)).toEqual([])
  })

  it('draws a different icon for each stat', () => {
    expect(renderStatIcons(['rain']).data).not.toEqual(renderStatIcons(['humidity']).data)
  })
})

describe('cutTiles', () => {
  it('cuts the strip into the layout’s tiles, which join back into the strip', () => {
    const strip = renderHeadline(-12, 71, true)
    const tiles = cutTiles(strip)
    expect(tiles.map(t => t.width)).toEqual(HEADLINE_TILES.map(t => t.width))
    for (let y = 0; y < strip.height; y++) {
      const row = tiles.flatMap(t => Array.from(t.data.subarray(y * t.width, (y + 1) * t.width)))
      expect(row).toEqual(Array.from(strip.data.subarray(y * strip.width, (y + 1) * strip.width)))
    }
  })
})

describe('encodeTiles', () => {
  it('returns one base64 PNG per tile', async () => {
    const images = await encodeTiles(renderHeadline(9, 61, true))
    expect(images).toHaveLength(HEADLINE_TILES.length)
    for (const b64 of images) {
      expect(Array.from(Buffer.from(b64, 'base64').subarray(1, 4))).toEqual([80, 78, 71])
    }
  })
})

describe('encodeImage', () => {
  // The app's dimmed headline grey, on a transparent background so phone
  // previews show their own background rather than a black box.
  it('draws in the headline ink on transparency', async () => {
    const mask = renderStatIcons(['wind'])
    const png = Buffer.from(await encodeImage(mask), 'base64')
    const idatAt = png.indexOf('IDAT', 0, 'latin1')
    const raw = inflateSync(png.subarray(idatAt + 4, idatAt + 4 + png.readUInt32BE(idatAt - 4)))
    const pixels = Array.from({ length: mask.height * mask.width }, (_, i) => {
      const at = Math.floor(i / mask.width) * (mask.width * 4 + 1) + 1 + (i % mask.width) * 4
      return Array.from(raw.subarray(at, at + 4))
    })
    expect(pixels.at(-1)).toEqual([0, 0, 0, 0])
    expect(pixels).toContainEqual([INK, INK, INK, 255])
  })
})
