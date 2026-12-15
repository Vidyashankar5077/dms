import { format } from 'date-fns'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { DocumentRecord } from '@/adapters/searchAdapters'
import { isAbortError } from '@/services/fileErrors'
import { saveBlob } from '@/services/fileService'
import { isAccessible, type FileSource } from '@/services/fileSource'
import type { CollectedResults, CollectProgress } from '@/services/searchAll'
import { startZipJob, ZipJobError, type ZipJob } from '@/services/zipClient'
import type { ZipFailure, ZipInput } from '@/workers/zipProtocol'

export type ZipState =
  | { phase: 'idle' }
  | { phase: 'collecting'; collected: number; total: number | undefined }
  | { phase: 'zipping'; completed: number; total: number; currentName: string; bytes: number }
  | {
      phase: 'done'
      fileName: string
      added: number
      failed: ZipFailure[]
      /** Documents left out because they have no file location. */
      skipped: number
      bytes: number
      truncated: boolean
      usedDemo: boolean
      /** The worker's own confirmation that it ran off the main thread. */
      inWorker: boolean
    }
  | { phase: 'error'; message: string; failed: ZipFailure[] }

export interface ZipRequest {
  /** File name without extension. */
  baseName: string
  collect: (signal: AbortSignal, onProgress: (p: CollectProgress) => void) => Promise<CollectedResults>
  getSource: (row: DocumentRecord) => FileSource
}

export function zipBaseName(prefix: string): string {
  return `${prefix}-${format(new Date(), 'yyyyMMdd-HHmm')}`
}

/**
 * Drives "download as ZIP": collect the rows, pick the ones with a file, hand
 * them to the ZIP Web Worker, then save the archive. One run at a time.
 */
export function useZipDownload() {
  const [state, setState] = useState<ZipState>({ phase: 'idle' })
  const running = useRef(false)
  const abort = useRef<AbortController | null>(null)
  const job = useRef<ZipJob | null>(null)

  const cancel = useCallback(() => {
    abort.current?.abort()
    job.current?.cancel()
  }, [])

  // Never leave a worker running after the page that started it is gone.
  useEffect(() => cancel, [cancel])

  const start = useCallback(async (request: ZipRequest) => {
    if (running.current) return
    running.current = true
    const controller = new AbortController()
    abort.current = controller
    setState({ phase: 'collecting', collected: 0, total: undefined })

    try {
      const { rows, truncated } = await request.collect(controller.signal, ({ collected, total }) =>
        setState({ phase: 'collecting', collected, total }),
      )

      const inputs: ZipInput[] = []
      let usedDemo = false
      for (const row of rows) {
        const source = request.getSource(row)
        if (source.kind === 'remote') {
          inputs.push({ name: source.fileName, source: { kind: 'url', url: source.url } })
        } else if (source.kind === 'demo') {
          usedDemo = true
          inputs.push({ name: source.fileName, source: { kind: 'demo', spec: source.spec } })
        }
      }
      const skipped = rows.filter((row) => !isAccessible(request.getSource(row))).length

      // Empty selection: say so and never start a worker for nothing.
      if (inputs.length === 0) {
        setState({
          phase: 'error',
          message:
            rows.length === 0
              ? 'There are no documents to download.'
              : 'None of these documents has a file that can be downloaded, so no ZIP was created.',
          failed: [],
        })
        return
      }

      setState({ phase: 'zipping', completed: 0, total: inputs.length, currentName: '', bytes: 0 })
      job.current = startZipJob(inputs, (p) => setState({ phase: 'zipping', ...p }))
      const outcome = await job.current.done

      const fileName = `${request.baseName}.zip`
      saveBlob(outcome.blob, fileName)
      setState({
        phase: 'done',
        fileName,
        added: outcome.added,
        failed: outcome.failed,
        skipped,
        bytes: outcome.bytes,
        truncated,
        usedDemo,
        inWorker: outcome.inWorker,
      })
    } catch (error) {
      if (isAbortError(error)) setState({ phase: 'idle' })
      else if (error instanceof ZipJobError) {
        setState({ phase: 'error', message: error.message, failed: error.failed })
      } else {
        setState({
          phase: 'error',
          message: error instanceof Error ? error.message : 'The ZIP could not be created.',
          failed: [],
        })
      }
    } finally {
      running.current = false
      abort.current = null
      job.current = null
    }
  }, [])

  const dismiss = useCallback(() => setState({ phase: 'idle' }), [])

  return { state, start, cancel, dismiss, isRunning: state.phase === 'collecting' || state.phase === 'zipping' }
}
