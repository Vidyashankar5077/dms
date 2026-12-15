import { useCallback, useEffect, useRef, useState } from 'react'
import { analyzeFile, AnalysisError, type AnalysisErrorKind, type AnalysisProgress, type AnalysisResult } from '@/services/ocrClient'

export type AnalysisState =
  | { status: 'idle' }
  | { status: 'running'; progress: AnalysisProgress }
  | { status: 'done'; result: AnalysisResult }
  | { status: 'error'; kind: AnalysisErrorKind; message: string }

/**
 * Runs text recognition on the chosen file when asked (never automatically: the engine is a sizeable
 * download). Picking another file, or leaving the page, cancels the job and clears its result.
 */
export function useDocumentAnalysis(file: File | undefined) {
  const [state, setState] = useState<AnalysisState>({ status: 'idle' })
  const controller = useRef<AbortController | null>(null)

  const cancel = useCallback(() => {
    controller.current?.abort()
    controller.current = null
    setState({ status: 'idle' })
  }, [])

  useEffect(() => {
    // A different file (or none): drop the old job and its result.
    return () => {
      controller.current?.abort()
      controller.current = null
      setState({ status: 'idle' })
    }
  }, [file])

  const start = useCallback(async () => {
    if (!file) return
    controller.current?.abort()
    const mine = new AbortController()
    controller.current = mine
    setState({ status: 'running', progress: { fraction: 0, label: 'Starting…' } })
    try {
      const result = await analyzeFile(file, {
        signal: mine.signal,
        onProgress: (progress) => {
          if (controller.current === mine) setState({ status: 'running', progress })
        },
      })
      if (controller.current !== mine) return
      setState({ status: 'done', result })
    } catch (error) {
      if (controller.current !== mine) return
      const failure =
        error instanceof AnalysisError ? error : new AnalysisError('engine', 'The file could not be analysed.')
      setState(failure.kind === 'cancelled' ? { status: 'idle' } : { status: 'error', kind: failure.kind, message: failure.message })
    } finally {
      if (controller.current === mine) controller.current = null
    }
  }, [file])

  return { state, start, cancel }
}
