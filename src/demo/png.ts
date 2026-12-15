/**
 * Builds a small RGB PNG with no library and no canvas (so it also runs inside
 * a Web Worker and under jsdom). It uses uncompressed ("stored") deflate
 * blocks: bigger than a compressed PNG, but trivial and dependency-free.
 * DEMO ONLY: a coloured gradient with the word "DEMO".
 */

const WIDTH = 240
const HEIGHT = 150
const SCALE = 8

const GLYPHS: Record<string, readonly string[]> = {
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
}

const PALETTE: readonly (readonly [number, number, number])[] = [
  [37, 99, 235],
  [5, 150, 105],
  [217, 119, 6],
  [147, 51, 234],
  [220, 38, 38],
  [8, 145, 178],
]

let crcTable: Uint32Array | undefined
function crc32(bytes: Uint8Array): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256)
    for (let n = 0; n < 256; n += 1) {
      let c = n
      for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
      crcTable[n] = c >>> 0
    }
  }
  let crc = 0xffffffff
  for (const byte of bytes) crc = (crcTable[(crc ^ byte) & 0xff] as number) ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

function adler32(bytes: Uint8Array): number {
  let a = 1
  let b = 0
  for (const byte of bytes) {
    a = (a + byte) % 65521
    b = (b + a) % 65521
  }
  return ((b << 16) | a) >>> 0
}

function u32(value: number): number[] {
  return [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff]
}

function zlibStored(data: Uint8Array): Uint8Array {
  const out: number[] = [0x78, 0x01]
  for (let pos = 0; pos < data.length; pos += 65535) {
    const block = data.subarray(pos, Math.min(pos + 65535, data.length))
    const final = pos + 65535 >= data.length ? 1 : 0
    const len = block.length
    out.push(final, len & 0xff, len >>> 8, ~len & 0xff, (~len >>> 8) & 0xff)
    for (const byte of block) out.push(byte)
  }
  out.push(...u32(adler32(data)))
  return Uint8Array.from(out)
}

function chunk(type: string, data: Uint8Array): number[] {
  const typeBytes = Array.from(type, (c) => c.charCodeAt(0))
  const body = Uint8Array.from([...typeBytes, ...data])
  return [...u32(data.length), ...body, ...u32(crc32(body))]
}

function isLetterPixel(x: number, y: number): boolean {
  const word = 'DEMO'
  const columns = word.length * 5 + (word.length - 1)
  const left = Math.floor((WIDTH - columns * SCALE) / 2)
  const top = Math.floor((HEIGHT - 7 * SCALE) / 2)
  const gx = Math.floor((x - left) / SCALE)
  const gy = Math.floor((y - top) / SCALE)
  if (gx < 0 || gx >= columns || gy < 0 || gy >= 7) return false
  const letterIndex = Math.floor(gx / 6)
  const column = gx % 6
  if (column === 5) return false // gap between letters
  return GLYPHS[word.charAt(letterIndex)]?.[gy]?.charAt(column) === '1'
}

/** @param colorIndex any integer; picks a palette colour so different files look different. */
export function buildDemoPng(colorIndex: number): Uint8Array {
  const [r, g, b] = PALETTE[Math.abs(colorIndex) % PALETTE.length] as readonly [number, number, number]
  const raw = new Uint8Array(HEIGHT * (1 + WIDTH * 3))
  let o = 0
  for (let y = 0; y < HEIGHT; y += 1) {
    raw[o++] = 0 // filter: none
    const shade = 1 - (y / HEIGHT) * 0.45
    for (let x = 0; x < WIDTH; x += 1) {
      if (isLetterPixel(x, y)) {
        raw[o++] = 255
        raw[o++] = 255
        raw[o++] = 255
      } else {
        raw[o++] = Math.round(r * shade)
        raw[o++] = Math.round(g * shade)
        raw[o++] = Math.round(b * shade)
      }
    }
  }
  const ihdr = Uint8Array.from([...u32(WIDTH), ...u32(HEIGHT), 8, 2, 0, 0, 0])
  return Uint8Array.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ...chunk('IHDR', ihdr),
    ...chunk('IDAT', zlibStored(raw)),
    ...chunk('IEND', new Uint8Array(0)),
  ])
}
