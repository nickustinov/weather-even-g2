// The widget's images: the dotted temperature with the condition icon after
// it, drawn as one strip and cut into tiles (see HEADLINE in layout.ts), and
// the card's columns of stat icons.

import { drawDotted, measureDotted, type DotTextOpts } from '../g2/dot-digits'
import { wmoToIconKey } from '../g2/wmo'
import { AlphaMask } from './alpha-mask'
import { ICON_MASKS, ICON_SIZE, STAT_ICON_MASKS } from './icon-masks.generated'
import { HEADLINE, HEADLINE_TILES, INK, LINE_HEIGHT, STAT_ICON_SIZE, type StatName } from './layout'
import { encodeInkPng } from './png'

// 48 px: the app's 7-row dotted cells with each cell's dots run together into
// one 6 px square. Finer 1 px dots at this size are too faint to read.
const DOTS: DotTextOpts = { dotSize: 2, dotGap: 0, cellGap: 1, charGap: 4 }

const ICON_GAP = 8
// The icon hangs slightly below the digits' baseline, as on the Today screen.
const ICON_DROP = 3

const decode = (b64: string) => Uint8Array.from(atob(b64), c => c.charCodeAt(0))

export function renderHeadline(temp: number, wmoCode: number, isDay: boolean): AlphaMask {
  const strip = new AlphaMask(HEADLINE.width, HEADLINE.height)
  const text = `${temp}°`
  const size = measureDotted(text, DOTS)
  drawDotted(strip, text, 0, 0, DOTS)
  strip.drawMask(
    decode(ICON_MASKS[wmoToIconKey(wmoCode, isDay)]),
    ICON_SIZE,
    ICON_SIZE,
    size.width + ICON_GAP,
    size.height - ICON_SIZE + ICON_DROP,
    255,
  )
  return strip
}

// One icon per text row, each at the top of its 28 px line.
export function renderStatIcons(rows: StatName[]): AlphaMask {
  const column = new AlphaMask(STAT_ICON_SIZE, (rows.length - 1) * LINE_HEIGHT + STAT_ICON_SIZE)
  rows.forEach((name, i) => {
    column.drawMask(decode(STAT_ICON_MASKS[name]), STAT_ICON_SIZE, STAT_ICON_SIZE, 0, i * LINE_HEIGHT, 255)
  })
  return column
}

export function cutTiles(strip: AlphaMask): AlphaMask[] {
  let x = 0
  return HEADLINE_TILES.map(({ width }) => {
    const tile = strip.crop(x, 0, width, strip.height)
    x += width
    return tile
  })
}

function toBase64(bytes: Uint8Array): string {
  let binary = ''
  for (const b of bytes) binary += String.fromCharCode(b)
  return btoa(binary)
}

export async function encodeImage(mask: AlphaMask): Promise<string> {
  return toBase64(await encodeInkPng(mask.width, mask.height, INK, mask.data))
}

export async function encodeTiles(strip: AlphaMask): Promise<string[]> {
  return Promise.all(cutTiles(strip).map(encodeImage))
}
