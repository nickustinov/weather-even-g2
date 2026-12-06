import { crc32, inflateSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { encodeGreyPng } from './png'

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

describe('encodeGreyPng', () => {
  const width = 3
  const height = 2
  const pixels = Uint8Array.from([0, 153, 255, 10, 20, 30])

  it('writes the PNG signature and well-formed IHDR, IDAT and IEND chunks', async () => {
    const png = await encodeGreyPng(width, height, pixels)
    expect(Array.from(png.subarray(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10])
    const chunks = readChunks(png)
    expect(chunks.map(c => c.type)).toEqual(['IHDR', 'IDAT', 'IEND'])
    expect(chunks.every(c => c.crcOk)).toBe(true)
  })

  it('declares 8-bit greyscale at the given size', async () => {
    const [ihdr] = readChunks(await encodeGreyPng(width, height, pixels))
    expect(ihdr.data.readUInt32BE(0)).toBe(width)
    expect(ihdr.data.readUInt32BE(4)).toBe(height)
    expect(Array.from(ihdr.data.subarray(8))).toEqual([8, 0, 0, 0, 0])
  })

  it('stores each row unfiltered, so the pixels survive a round trip', async () => {
    const idat = readChunks(await encodeGreyPng(width, height, pixels))[1]
    expect(Array.from(inflateSync(idat.data))).toEqual([0, 0, 153, 255, 0, 10, 20, 30])
  })

  it('rejects a buffer that does not match the size', async () => {
    await expect(encodeGreyPng(4, 4, pixels)).rejects.toThrow()
  })
})
