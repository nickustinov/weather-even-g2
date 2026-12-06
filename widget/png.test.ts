import { crc32, inflateSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { encodeInkPng } from './png'

type Chunk = { type: string; data: Buffer; crcOk: boolean }

function readChunks(png: Uint8Array): Chunk[] {
  const buf = Buffer.from(png)
  const chunks: Chunk[] = []
  let at = 8
  while (at < buf.length) {
    const len = buf.readUInt32BE(at)
    const type = buf.toString('latin1', at + 4, at + 8)
    const data = buf.subarray(at + 8, at + 8 + len)
    const crc = buf.readUInt32BE(at + 8 + len)
    chunks.push({ type, data, crcOk: crc32(buf.subarray(at + 4, at + 8 + len)) === crc })
    at += 12 + len
  }
  return chunks
}

describe('encodeInkPng', () => {
  const width = 3
  const height = 2
  const alpha = Uint8Array.from([0, 153, 255, 10, 20, 30])
  const ink = 0x99

  it('writes the PNG signature and well-formed IHDR, IDAT and IEND chunks', async () => {
    const png = await encodeInkPng(width, height, ink, alpha)
    expect(Array.from(png.subarray(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10])
    const chunks = readChunks(png)
    expect(chunks.map(c => c.type)).toEqual(['IHDR', 'IDAT', 'IEND'])
    expect(chunks.every(c => c.crcOk)).toBe(true)
  })

  // RGBA rather than the smaller greyscale-with-alpha: the simulator ignores
  // alpha in the latter, and RGBA is the form the Even app is sure to handle.
  it('declares 8-bit RGBA at the given size', async () => {
    const [ihdr] = readChunks(await encodeInkPng(width, height, ink, alpha))
    expect(ihdr.data.readUInt32BE(0)).toBe(width)
    expect(ihdr.data.readUInt32BE(4)).toBe(height)
    expect(Array.from(ihdr.data.subarray(8))).toEqual([8, 6, 0, 0, 0])
  })

  // Unlit pixels are transparent, so the Even app's light theme shows its own
  // background instead of a black box. The colour is also scaled by coverage,
  // so a decoder that ignores alpha (the simulator does) still sees black
  // where nothing is drawn.
  it('paints the ink scaled by coverage, with the coverage as opacity', async () => {
    const idat = readChunks(await encodeInkPng(width, height, ink, alpha))[1]
    expect(Array.from(inflateSync(idat.data))).toEqual([
      0, 0, 0, 0, 0, 92, 92, 92, 153, ink, ink, ink, 255,
      0, 6, 6, 6, 10, 12, 12, 12, 20, 18, 18, 18, 30,
    ])
  })

  it('rejects a mask that does not match the size', async () => {
    await expect(encodeInkPng(4, 4, ink, alpha)).rejects.toThrow()
  })
})
