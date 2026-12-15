import type { DocumentRecord } from '@/adapters/searchAdapters'
import { buildDemoPdf } from './pdf'
import { buildDemoPng } from './png'

/**
 * DEMO FILES: clearly labelled stand-ins used ONLY when the search response
 * gives no file location (the API has no preview/download endpoint) and the
 * user switches demo mode on. They are generated in the browser from the row's
 * metadata. They are NOT the documents stored on the server, and the UI says so
 * wherever one can be opened or downloaded.
 *
 * Isolated here (DOM-free, so the ZIP worker can use it) so that removing demo
 * mode is deleting this folder plus the toggle.
 */

export type DemoKind = 'pdf' | 'image' | 'unsupported'

/** The slice of a row a demo file is built from; plain data, so it can be posted to a worker. */
export interface DemoSpec {
  key: string
  title: string
  category: string
  date: string
  tags: string[]
  remarks: string
}

export interface DemoFile {
  bytes: Uint8Array
  mime: string
  extension: string
  kind: DemoKind
}

export function demoSpecFor(row: DocumentRecord): DemoSpec {
  return {
    key: row.key,
    title: row.fileName ?? row.remarks ?? 'Untitled document',
    category: [row.majorHead, row.minorHead].filter(Boolean).join(' / ') || 'n/a',
    date: row.documentDate ?? 'n/a',
    tags: row.tags,
    remarks: row.remarks ?? '',
  }
}

function hashKey(key: string): number {
  let hash = 0
  for (const char of key) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return hash
}

/**
 * Deterministic per key: mostly PDFs, some images, and one in five an
 * "unsupported" file so the unsupported-type message can be exercised.
 */
export function demoKindFor(key: string): DemoKind {
  const slot = hashKey(key) % 5
  return slot <= 2 ? 'pdf' : slot === 3 ? 'image' : 'unsupported'
}

export function demoExtensionFor(kind: DemoKind): string {
  return kind === 'pdf' ? 'pdf' : kind === 'image' ? 'png' : 'csv'
}

export function createDemoFile(spec: DemoSpec): DemoFile {
  const kind = demoKindFor(spec.key)
  if (kind === 'pdf') {
    const bytes = buildDemoPdf(`DEMO FILE - ${spec.title}`, [
      'This file was generated in your browser.',
      'It is NOT the document stored on the server.',
      `Category: ${spec.category}`,
      `Date: ${spec.date}`,
      `Tags: ${spec.tags.join(', ') || 'none'}`,
      `Remarks: ${spec.remarks || 'none'}`,
    ])
    return { bytes, mime: 'application/pdf', extension: 'pdf', kind }
  }
  if (kind === 'image') {
    return { bytes: buildDemoPng(hashKey(spec.key)), mime: 'image/png', extension: 'png', kind }
  }
  const text = `demo,file\nnote,"Generated in your browser. Not a document from the server."\ntitle,"${spec.title.replace(/"/g, '""')}"\n`
  return { bytes: new TextEncoder().encode(text), mime: 'text/csv', extension: 'csv', kind }
}
