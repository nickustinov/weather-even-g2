import type { RectTarget } from '../g2/dot-digits'

// 8-bit greyscale canvas for the backend, where there is no DOM canvas.
// fillRect makes it a drop-in target for the app's dotted-digit renderer.
export class GreyBitmap implements RectTarget {
  readonly data: Uint8Array
  level = 255

  constructor(readonly width: number, readonly height: number) {
    this.data = new Uint8Array(width * height)
  }

  fillRect(x: number, y: number, w: number, h: number): void {
    const x0 = Math.max(0, x)
    const y0 = Math.max(0, y)
    const x1 = Math.min(this.width, x + w)
    const y1 = Math.min(this.height, y + h)
    for (let row = y0; row < y1; row++) {
      this.data.fill(this.level, row * this.width + x0, row * this.width + x1)
    }
  }

  // Paints `level` scaled by each mask byte's coverage (0–255), keeping the
  // brighter of the old and new value so overlapping shapes stay lit.
  drawMask(mask: Uint8Array, maskWidth: number, maskHeight: number, x: number, y: number, level: number): void {
    for (let my = 0; my < maskHeight; my++) {
      const by = y + my
      if (by < 0 || by >= this.height) continue
      for (let mx = 0; mx < maskWidth; mx++) {
        const bx = x + mx
        if (bx < 0 || bx >= this.width) continue
        const value = Math.round((level * mask[my * maskWidth + mx]) / 255)
        const i = by * this.width + bx
        if (value > this.data[i]) this.data[i] = value
      }
    }
  }

  crop(x: number, y: number, w: number, h: number): GreyBitmap {
    const out = new GreyBitmap(w, h)
    for (let row = 0; row < h; row++) {
      const from = (y + row) * this.width + x
      out.data.set(this.data.subarray(from, from + w), row * w)
    }
    return out
  }
}
