// The widget's headline: the app's dotted temperature with the condition icon
// beside it, drawn as one strip and cut into tiles (see HEADLINE in layout.ts).

import { drawDotted, measureDotted, type DotTextOpts } from '../g2/dot-digits'
import { wmoToIconKey, type IconKey } from '../g2/wmo'
import { GreyBitmap } from './grey-bitmap'
import { ICON_MASKS, ICON_SIZE } from './icon-masks.generated'
import { HEADLINE, HEADLINE_TILES } from './layout'
import { encodeGreyPng } from './png'

// The chart screens' headline size, with a tighter character gap so a minus
// sign, three digits and the degree sign fit beside the icon.
const DOTS: DotTextOpts = { dotSize: 2, dotGap: 1, cellGap: 1, charGap: 8 }

// The app draws its dotted headline and icons at #999 so they sit behind the
// brighter firmware text; the widget matches.
export const HEADLINE_INK = 0x99

const ICON_GAP = 12
// The icon hangs slightly below the digits' baseline, as on the Today screen.
const ICON_DROP = 6

const masks = new Map<IconKey, Uint8Array>()

function iconMask(key: IconKey): Uint8Array {
  let mask = masks.get(key)
  if (!mask) {
    mask = Uint8Array.from(atob(ICON_MASKS[key]), c => c.charCodeAt(0))
    masks.set(key, mask)
  }
  return mask
}

export function renderHeadline(temp: number, wmoCode: number, isDay: boolean): GreyBitmap {
  const strip = new GreyBitmap(HEADLINE.width, HEADLINE.height)
  const text = `${temp}°`
  const size = measureDotted(text, DOTS)
  const top = Math.floor((HEADLINE.height - size.height) / 2)
  strip.level = HEADLINE_INK
  drawDotted(strip, text, 0, top, DOTS)
  strip.drawMask(
    iconMask(wmoToIconKey(wmoCode, isDay)),
    ICON_SIZE,
    ICON_SIZE,
    size.width + ICON_GAP,
    top + size.height - ICON_SIZE + ICON_DROP,
    HEADLINE_INK,
  )
  return strip
}

export function cutTiles(strip: GreyBitmap): GreyBitmap[] {
  let x = 0
  return HEADLINE_TILES.map((width) => {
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

export async function headlineImages(temp: number, wmoCode: number, isDay: boolean): Promise<string[]> {
  const tiles = cutTiles(renderHeadline(temp, wmoCode, isDay))
  return Promise.all(tiles.map(async t => toBase64(await encodeGreyPng(t.width, t.height, t.data))))
}
