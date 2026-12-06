// Minimal PNG encoder for one-colour images with transparency: a grey ink
// drawn through a coverage mask. The Even app treats transparency as black
// (unlit) on the glasses and reduces the rest to 16 grey levels; its phone
// previews show their own background through it.
// Compression uses the platform's CompressionStream, whose "deflate" format is
// the zlib stream PNG's IDAT chunk expects.

const SIGNATURE = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10])

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length)
  const view = new DataView(out.buffer)
  view.setUint32(0, data.length)
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i)
  out.set(data, 8)
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)))
  return out
}

async function deflate(data: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  const stream = new Blob([data]).stream().pipeThrough(new CompressionStream('deflate'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

export async function encodeInkPng(width: number, height: number, ink: number, alpha: Uint8Array): Promise<Uint8Array> {
  if (alpha.length !== width * height) {
    throw new Error(`Expected ${width * height} mask values, got ${alpha.length}`)
  }

  const header = new Uint8Array(13)
  const view = new DataView(header.buffer)
  view.setUint32(0, width)
  view.setUint32(4, height)
  header[8] = 8 // bit depth
  // RGBA rather than the smaller greyscale-with-alpha: the simulator ignores
  // alpha in the latter, and RGBA is the form the Even app is sure to handle.
  header[9] = 6 // colour type: RGBA

  // Every row starts with filter type 0 (none), then four bytes per pixel.
  const stride = width * 4 + 1
  const raw = new Uint8Array(height * stride)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = y * stride + 1 + x * 4
      // Colour scaled by coverage as well, so decoders that ignore alpha
      // (the simulator does) still see black where nothing is drawn.
      const a = alpha[y * width + x]
      raw.fill(Math.round((ink * a) / 255), at, at + 3)
      raw[at + 3] = a
    }
  }

  const parts = [SIGNATURE, chunk('IHDR', header), chunk('IDAT', await deflate(raw)), chunk('IEND', new Uint8Array(0))]
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}
