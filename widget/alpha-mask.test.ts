import { describe, expect, it } from 'vitest'
import { AlphaMask } from './alpha-mask'

const rows = (b: AlphaMask) =>
  Array.from({ length: b.height }, (_, y) => Array.from(b.data.subarray(y * b.width, (y + 1) * b.width)))

describe('AlphaMask', () => {
  it('starts transparent', () => {
    expect(new AlphaMask(2, 2).data.every(v => v === 0)).toBe(true)
  })

  it('fills rectangles at the current level and clips them to the bitmap', () => {
    const b = new AlphaMask(3, 3)
    b.level = 153
    b.fillRect(1, 1, 5, 5)
    b.fillRect(-2, 0, 3, 1)
    expect(rows(b)).toEqual([[153, 0, 0], [0, 153, 153], [0, 153, 153]])
  })

  it('draws a coverage mask at a level without making what is already drawn more transparent', () => {
    const b = new AlphaMask(3, 1)
    b.level = 200
    b.fillRect(0, 0, 1, 1)
    b.drawMask(Uint8Array.from([255, 255, 128]), 3, 1, 0, 0, 100)
    expect(rows(b)).toEqual([[200, 100, 50]])
  })

  it('clips masks that hang off the edge', () => {
    const b = new AlphaMask(2, 2)
    b.drawMask(Uint8Array.from([255, 255, 255, 255]), 2, 2, 1, 1, 255)
    expect(rows(b)).toEqual([[0, 0], [0, 255]])
  })

  it('crops a region', () => {
    const b = new AlphaMask(3, 2)
    b.data.set([1, 2, 3, 4, 5, 6])
    const c = b.crop(1, 0, 2, 2)
    expect([c.width, c.height]).toEqual([2, 2])
    expect(rows(c)).toEqual([[2, 3], [5, 6]])
  })
})
