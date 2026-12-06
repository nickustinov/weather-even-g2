// Geometry of the Dashboard widget's two views. layout.json is generated from
// this (scripts/generate-widget.ts), and the backend reads the same widths to
// fit its text, so the two cannot drift apart.
//
// Widget text has one fixed style: font size 20, 28 px lines, top-left aligned,
// clipped at the container edge.

export type ViewName = 'card' | 'expanded'

export const VIEW_SIZE: Record<ViewName, { width: number; height: number }> = {
  card: { width: 352, height: 288 },
  expanded: { width: 576, height: 288 },
}

export const LINE_HEIGHT = 28

// Grey of every widget image. The app draws its dotted headline and icons at
// #999 so they sit behind the brighter firmware text; the widget matches.
export const INK = 0x99

// Rows in each column of the expanded view's hourly table.
export const HOURS_ROWS = 7

const PAD = 20

// The first and last text lines keep about 19 px from the top and bottom edges.
const HEADER_Y = 12
const BOTTOM_Y = 246

export type ImageName = 'head0' | 'head1' | 'icons0' | 'icons1'

type Rect = { x: number; y: number; width: number; height: number }

// The dotted temperature with the condition icon after it. It is drawn as one
// strip and cut into tiles, because a widget image may be at most 100 px a
// side; the strip is wide enough for "-40°" and its icon.
export const HEADLINE = { x: PAD, width: 196, height: 52 }

// The card's headline sits just under its header to leave room for the stats;
// the expanded view's stays level with the top of its hourly table.
export const HEADLINE_Y: Record<ViewName, number> = { card: 50, expanded: 70 }
export const HEADLINE_TILES: { name: ImageName; width: number }[] = [
  { name: 'head0', width: 100 },
  { name: 'head1', width: 96 },
]

// The card's stats: two columns of three rows, each row led by an icon. A
// column's icons are one image, so the six cost two of the four images.
export type StatName = 'wind' | 'sun' | 'pressure' | 'rain' | 'uv' | 'humidity'
export const STAT_ICON_SIZE = 24
// Centred between the summary and the outlook.
const STATS_Y = 132

export type StatColumn = {
  text: 'statsLeft' | 'statsRight'
  icons: ImageName
  iconX: number
  textX: number
  width: number
  rows: StatName[]
}

export const STAT_COLUMNS: StatColumn[] = [
  // The longer values: wind in Chinese runs to 150 px ("150 公里/时 西北").
  { text: 'statsLeft', icons: 'icons0', iconX: PAD, textX: 52, width: 158, rows: ['wind', 'sun', 'pressure'] },
  // Its icons line up under the summary.
  { text: 'statsRight', icons: 'icons1', iconX: 216, textX: 246, width: 86, rows: ['rain', 'uv', 'humidity'] },
]

export type TextName =
  | 'header' | 'summary' | 'statsLeft' | 'statsRight' | 'outlook'
  | 'headerFull' | 'range' | 'detail' | 'next' | 'times' | 'temps' | 'precip' | 'conds'

const CARD_W = VIEW_SIZE.card.width - 2 * PAD
const SUMMARY_X = HEADLINE.x + HEADLINE.width

// The expanded view's left column, beside the hourly table. The table's first
// row lines up with the top of the dotted digits, and the lines under the
// headline share the table's rows.
const LEFT_W = 264
const TABLE_Y = HEADLINE_Y.expanded - 7
const TABLE_H = HOURS_ROWS * LINE_HEIGHT
const tableRow = (row: number) => TABLE_Y + row * LINE_HEIGHT

const TEXT: Record<ViewName, Partial<Record<TextName, Rect>>> = {
  // Header, temperature with today's range and feels-like beside it, the
  // stats, and the outlook along the bottom.
  card: {
    header: { x: PAD, y: HEADER_Y, width: CARD_W, height: LINE_HEIGHT },
    // Level with the temperature. Typical values take 90 px; only the widest
    // (feels-like in Spanish at -40°) reach into the right padding.
    summary: { x: SUMMARY_X, y: HEADLINE_Y.card - 4, width: VIEW_SIZE.card.width - SUMMARY_X, height: 2 * LINE_HEIGHT },
    ...Object.fromEntries(STAT_COLUMNS.map(c => [c.text, {
      x: c.textX, y: STATS_Y, width: c.width, height: c.rows.length * LINE_HEIGHT,
    }])),
    outlook: { x: PAD, y: BOTTOM_Y, width: CARD_W, height: LINE_HEIGHT },
  },
  expanded: {
    headerFull: { x: PAD, y: HEADER_Y, width: VIEW_SIZE.expanded.width - 2 * PAD, height: LINE_HEIGHT },
    range: { x: PAD, y: tableRow(3), width: LEFT_W, height: LINE_HEIGHT },
    detail: { x: PAD, y: tableRow(4), width: LEFT_W, height: LINE_HEIGHT },
    next: { x: PAD, y: tableRow(5), width: LEFT_W, height: 2 * LINE_HEIGHT },
    // Widths cover the widest value in any language: "12午前" (60 px), "-40°"
    // (41), "100%" (46), "poco nuvoloso" (124). payload.test.ts checks them.
    // Only those longest words reach into the right padding.
    times: { x: 288, y: TABLE_Y, width: 60, height: TABLE_H },
    temps: { x: 350, y: TABLE_Y, width: 42, height: TABLE_H },
    precip: { x: 394, y: TABLE_Y, width: 48, height: TABLE_H },
    conds: { x: 444, y: TABLE_Y, width: 124, height: TABLE_H },
  },
}

const headlineTiles = (view: ViewName): (Rect & { name: ImageName })[] => {
  let x = HEADLINE.x
  return HEADLINE_TILES.map(({ name, width }) => {
    const tile = { name, x, y: HEADLINE_Y[view], width, height: HEADLINE.height }
    x += width
    return tile
  })
}

// An icon sits 2 px into its 28 px text line, level with the letters.
const statIcons = (): (Rect & { name: ImageName })[] => STAT_COLUMNS.map(c => ({
  name: c.icons,
  x: c.iconX,
  y: STATS_Y + 2,
  width: STAT_ICON_SIZE,
  height: (c.rows.length - 1) * LINE_HEIGHT + STAT_ICON_SIZE,
}))

const IMAGES: Record<ViewName, (Rect & { name: ImageName })[]> = {
  card: [...headlineTiles('card'), ...statIcons()],
  expanded: headlineTiles('expanded'),
}

export const TEXT_NAMES = Object.keys({ ...TEXT.card, ...TEXT.expanded }) as TextName[]
export const IMAGE_NAMES = [...new Set([...IMAGES.card, ...IMAGES.expanded].map(i => i.name))]

// A container shared by both views must fit the narrower one.
export function fitWidth(name: TextName): number {
  const widths = Object.values(TEXT).flatMap(view => (view[name] ? [view[name].width] : []))
  return Math.min(...widths)
}

type TextObject = {
  containerID: number
  containerName: TextName
  xPosition: number
  yPosition: number
  width: number
  height: number
  content: string
}

type ImageObject = Omit<TextObject, 'containerName' | 'content'> & { containerName: ImageName }

export type LayoutView = {
  containerTotalNum: number
  textObject: TextObject[]
  imageObject: ImageObject[]
}

function buildView(view: ViewName): LayoutView {
  const textObject = (Object.entries(TEXT[view]) as [TextName, Rect][]).map(([name, r], i) => ({
    containerID: i + 1,
    containerName: name,
    xPosition: r.x,
    yPosition: r.y,
    width: r.width,
    height: r.height,
    content: '',
  }))
  const imageObject = IMAGES[view].map((r, i) => ({
    containerID: textObject.length + i + 1,
    containerName: r.name,
    xPosition: r.x,
    yPosition: r.y,
    width: r.width,
    height: r.height,
  }))
  return { containerTotalNum: textObject.length + imageObject.length, textObject, imageObject }
}

export function buildLayout(): Record<ViewName, LayoutView> {
  return { card: buildView('card'), expanded: buildView('expanded') }
}
