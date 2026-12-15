import { describe, expect, it } from 'vitest'
import { fileKindFromName } from './fileKind'

describe('fileKindFromName', () => {
  it.each([
    ['Invoice_1.pdf', 'pdf'],
    ['SCAN.PDF', 'pdf'],
    ['photo.JPG', 'image'],
    ['a.b.png', 'image'],
    ['https://files.example.com/x/report.pdf?token=1#page=2', 'pdf'],
  ])('%s is %s', (name, kind) => expect(fileKindFromName(name)).toBe(kind))

  it.each([undefined, '', 'README', 'notes.txt', 'archive.zip', 'trailing.', 'https://x.test/download?file=a.pdf'])(
    'does not guess for %s',
    (name) => expect(fileKindFromName(name)).toBeUndefined(),
  )
})
