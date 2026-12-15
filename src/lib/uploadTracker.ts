import { useSyncExternalStore } from 'react'

/**
 * Live, non-cache state of uploads: progress, the abort controller, and which
 * `File` objects are in flight. It lives outside React and the query cache
 * because progress ticks many times a second, must be readable from the
 * mutation function, and has to survive the upload form unmounting (the user
 * may navigate away while a file is still going up).
 */
export interface UploadProgress {
  /** 0-100, or null when the browser cannot report the total size. */
  percent: number | null
  /** `processing` = all bytes sent, waiting for the server's answer. */
  phase: 'uploading' | 'processing'
}

const progress = new Map<string, UploadProgress>()
const controllers = new Map<string, AbortController>()
const activeFiles = new Set<File>()
const listeners = new Set<() => void>()
let snapshot: ReadonlyMap<string, UploadProgress> = new Map()

function emit() {
  snapshot = new Map(progress) // a new reference tells React something changed
  for (const listener of listeners) listener()
}

/**
 * Claims a file for an upload. Returns false if that very `File` is already
 * being uploaded, so a double click (or a retry racing the original) cannot
 * send the same file twice.
 */
export function claimFile(file: File): boolean {
  if (activeFiles.has(file)) return false
  activeFiles.add(file)
  return true
}

export function releaseFile(file: File): void {
  activeFiles.delete(file)
}

export function beginUpload(uploadId: string): AbortController {
  const controller = new AbortController()
  controllers.set(uploadId, controller)
  progress.set(uploadId, { percent: 0, phase: 'uploading' })
  emit()
  return controller
}

export function reportProgress(uploadId: string, loaded: number, total: number | undefined): void {
  if (!progress.has(uploadId)) return
  const percent = total ? Math.min(100, Math.round((loaded / total) * 100)) : null
  progress.set(uploadId, { percent, phase: percent === 100 ? 'processing' : 'uploading' })
  emit()
}

export function endUpload(uploadId: string): void {
  controllers.delete(uploadId)
  if (progress.delete(uploadId)) emit()
}

export function cancelUpload(uploadId: string): void {
  controllers.get(uploadId)?.abort()
}

export function useUploadProgress(uploadId: string): UploadProgress | undefined {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => snapshot.get(uploadId),
    () => undefined,
  )
}

/** Test helper: forgets everything. */
export function resetUploadTracker(): void {
  progress.clear()
  controllers.clear()
  activeFiles.clear()
  emit()
}
