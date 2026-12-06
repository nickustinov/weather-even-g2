import { describe, expect, it } from 'vitest'
import { buildLayout, fitWidth, HEADLINE, HEADLINE_TILES, VIEW_SIZE, type ViewName } from './layout'

// Limits from https://hub.evenrealities.com/docs/build/widgets (Layout limits).
const views = Object.entries(buildLayout()) as [ViewName, ReturnType<typeof buildLayout>[ViewName]][]

describe('widget layout', () => {
  it('declares both views', () => {
    expect(views.map(([name]) => name).sort()).toEqual(['card', 'expanded'])
  })

  it.each(views)('%s counts its containers correctly', (_name, view) => {
    expect(view.containerTotalNum).toBe(view.textObject.length + view.imageObject.length)
    expect(view.containerTotalNum).toBeGreaterThan(0)
  })

  it.each(views)('%s stays within 8 text and 4 image containers', (_name, view) => {
    expect(view.textObject.length).toBeLessThanOrEqual(8)
    expect(view.imageObject.length).toBeLessThanOrEqual(4)
  })

  it.each(views)('%s keeps every container inside the view', (name, view) => {
    for (const c of [...view.textObject, ...view.imageObject]) {
      expect(c.xPosition, c.containerName).toBeGreaterThanOrEqual(0)
      expect(c.yPosition, c.containerName).toBeGreaterThanOrEqual(0)
      expect(c.xPosition + c.width, c.containerName).toBeLessThanOrEqual(VIEW_SIZE[name].width)
      expect(c.yPosition + c.height, c.containerName).toBeLessThanOrEqual(VIEW_SIZE[name].height)
    }
  })

  it.each(views)('%s uses unique container ids and names', (_name, view) => {
    const all = [...view.textObject, ...view.imageObject]
    expect(new Set(all.map(c => c.containerID)).size).toBe(all.length)
    expect(new Set(all.map(c => c.containerName)).size).toBe(all.length)
  })

  it.each(views)('%s sizes images between 20 and 100 px a side', (_name, view) => {
    for (const img of view.imageObject) {
      for (const side of [img.width, img.height]) {
        expect(side).toBeGreaterThanOrEqual(20)
        expect(side).toBeLessThanOrEqual(100)
      }
    }
  })

  it.each(views)('%s starts every text container empty', (_name, view) => {
    for (const t of view.textObject) expect(t.content).toBe('')
  })

  it.each(views)('%s tiles the headline strip without gaps', (_name, view) => {
    const tiles = view.imageObject.filter(i => i.containerName.startsWith('head'))
    expect(tiles.map(t => t.width)).toEqual(HEADLINE_TILES)
    let x = HEADLINE.x
    for (const t of tiles) {
      expect(t.xPosition).toBe(x)
      expect(t.yPosition).toBe(HEADLINE.y)
      expect(t.height).toBe(HEADLINE.height)
      x += t.width
    }
    expect(x - HEADLINE.x).toBe(HEADLINE.width)
  })
})

describe('fitWidth', () => {
  it('is the narrowest width a shared container has in any view', () => {
    expect(fitWidth('next')).toBe(Math.min(...views.flatMap(([, v]) => v.textObject.filter(t => t.containerName === 'next').map(t => t.width))))
    expect(fitWidth('header')).toBe(views[0][1].textObject.find(t => t.containerName === 'header')?.width)
  })
})
