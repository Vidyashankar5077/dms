import { useMutation, useQueryClient } from '@tanstack/react-query'
import axios from 'axios'
import { useCallback, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useAuth } from '@/hooks/useAuth'
import { queryKeys } from '@/lib/queryKeys'
import type { UploadFormValues } from '@/schemas/upload'
import { uploadDocument } from '@/services/documentService'
import { ApiError } from '@/services/errors'

export interface UploadProgress {
  /** 0-100, or null when the browser cannot report the total size. */
  percent: number | null
  /** `processing` = all bytes sent, waiting for the server's answer. */
  phase: 'uploading' | 'processing'
}

/**
 * Upload mutation with progress, cancellation and cache invalidation.
 *
 * Duplicate submissions are prevented by the consumer disabling the form while
 * `isPending`, and here by ignoring `upload()` calls while one is in flight.
 */
export function useUploadDocument() {
  const { session } = useAuth()
  const queryClient = useQueryClient()
  const [progress, setProgress] = useState<UploadProgress | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const inFlightRef = useRef(false)

  const mutation = useMutation({
    mutationFn: async (values: UploadFormValues) => {
      if (!session) throw new ApiError('unauthorized', 'You must be signed in to upload documents.')

      const controller = new AbortController()
      abortRef.current = controller
      setProgress({ percent: 0, phase: 'uploading' })

      return uploadDocument({
        values,
        userId: session.mobileNumber, // ASSUMPTION A-8: expected `user_id` is unverified.
        signal: controller.signal,
        onProgress: ({ loaded, total }) => {
          const percent = total ? Math.min(100, Math.round((loaded / total) * 100)) : null
          setProgress({ percent, phase: percent === 100 ? 'processing' : 'uploading' })
        },
      })
    },
    onSuccess: async () => {
      // New documents change search results; new tags change tag suggestions.
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.documents.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.tags.all }),
      ])
    },
    onError: (error) => {
      if (axios.isCancel(error)) toast.info('Upload cancelled')
    },
    onSettled: () => {
      abortRef.current = null
      inFlightRef.current = false
      setProgress(null)
    },
  })

  const { mutate, reset: resetMutation, isPending } = mutation

  /**
   * Starts an upload unless one is already running; returns whether it started.
   *
   * The guard is a ref, not `isPending`: form validation is asynchronous, so a
   * quick double-click can call this twice before React has re-rendered with
   * `isPending = true`. A ref flips synchronously and closes that window.
   */
  const upload = useCallback(
    (values: UploadFormValues, options?: Parameters<typeof mutate>[1]): boolean => {
      if (inFlightRef.current) return false
      inFlightRef.current = true
      resetMutation() // clear the previous attempt's error/success before starting
      mutate(values, options)
      return true
    },
    [mutate, resetMutation],
  )

  const cancel = useCallback(() => abortRef.current?.abort(), [])

  return {
    upload,
    cancel,
    reset: mutation.reset,
    progress,
    isPending,
    isSuccess: mutation.isSuccess,
    /** Cancellation is reported via toast, not as an error state. */
    error: axios.isCancel(mutation.error) ? null : mutation.error,
  }
}
