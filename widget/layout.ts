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

// Rows in each column of the expanded view's hourly table.
export const HOURS_ROWS = 7

// The dotted temperature and condition icon are drawn as one strip, then cut
// into tiles because a widget image may be at most 100 px a side.
export const HEADLINE = { x: 8, y: 52, width: 272, height: 88 }
export const HEADLINE_TILES = [100, 100, 72]

export type TextName =
  | 'header' | 'headerFull' | 'range' | 'detail' | 'next'
  | 'times' | 'temps' | 'precip' | 'conds'

export type ImageName = 'head0' | 'head1' | 'head2'

type Rect = { x: number; y: number; width: number; height: number }

const TABLE_Y = 54
const TABLE_H = HOURS_ROWS * LINE_HEIGHT

const TEXT: Record<ViewName, Partial<Record<TextName, Rect>>> = {
  card: {
    header: { x: 8, y: 4, width: 336, height: LINE_HEIGHT },
    range: { x: 8, y: 156, width: 336, height: LINE_HEIGHT },
    next: { x: 8, y: 188, width: 336, height: 2 * LINE_HEIGHT },
  },
  expanded: {
    headerFull: { x: 8, y: 4, width: 560, height: LINE_HEIGHT },
    range: { x: 8, y: 156, width: 272, height: LINE_HEIGHT },
    detail: { x: 8, y: 184, width: 272, height: LINE_HEIGHT },
    next: { x: 8, y: 212, width: 272, height: 2 * LINE_HEIGHT },
    // Widths cover the widest value in any language: "12午前" (60 px), "-40°"
    // (41), "100%" (46), "poco nuvoloso" (124). payload.test.ts checks them.
    times: { x: 284, y: TABLE_Y, width: 60, height: TABLE_H },
    temps: { x: 348, y: TABLE_Y, width: 42, height: TABLE_H },
    precip: { x: 394, y: TABLE_Y, width: 48, height: TABLE_H },
    conds: { x: 446, y: TABLE_Y, width: 126, height: TABLE_H },
  },
}

export const TEXT_NAMES = Object.keys({ ...TEXT.card, ...TEXT.expanded }) as TextName[]
export const IMAGE_NAMES: ImageName[] = ['head0', 'head1', 'head2']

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
  let tileX = HEADLINE.x
  const imageObject = HEADLINE_TILES.map((width, i) => {
    const tile = {
      containerID: textObject.length + i + 1,
      containerName: IMAGE_NAMES[i],
      xPosition: tileX,
      yPosition: HEADLINE.y,
      width,
      height: HEADLINE.height,
    }
    tileX += width
    return tile
  })
  return { containerTotalNum: textObject.length + imageObject.length, textObject, imageObject }
}

export function buildLayout(): Record<ViewName, LayoutView> {
  return { card: buildView('card'), expanded: buildView('expanded') }
}
