import { useMutation, useMutationState, useQueryClient, type Mutation } from '@tanstack/react-query'
import axios from 'axios'
import { useCallback, useMemo } from 'react'
import { toast } from 'sonner'
import { useAuth } from '@/hooks/useAuth'
import {
  applyOptimisticUpload,
  rollbackOptimisticUpload,
  type OptimisticSnapshot,
} from '@/lib/optimisticUpload'
import { queryKeys } from '@/lib/queryKeys'
import {
  beginUpload,
  cancelUpload,
  claimFile,
  endUpload,
  releaseFile,
  reportProgress,
} from '@/lib/uploadTracker'
import type { UploadFormValues } from '@/schemas/upload'
import { uploadDocument } from '@/services/documentService'
import { getErrorMessage } from '@/services/errors'

export type { UploadProgress } from '@/lib/uploadTracker'

export const UPLOAD_MUTATION_KEY = ['upload'] as const

export interface UploadVariables {
  /** Identifies this attempt (progress, cancel, the optimistic row). */
  uploadId: string
  values: UploadFormValues
  /** Captured at submit time so a retry still uploads as the same user. */
  userId: string
}

interface UploadContext {
  snapshot: OptimisticSnapshot
}

/** One upload as the UI lists it. */
export interface UploadItem {
  /** The mutation's own id (used to dismiss it). */
  mutationId: number
  uploadId: string
  values: UploadFormValues
  status: 'pending' | 'success' | 'error'
  /** Present for `status: error`; a cancelled upload has `cancelled: true` instead. */
  error: unknown
  cancelled: boolean
  submittedAt: number
}

let nextUploadId = 0
const newUploadId = () => `${Date.now().toString(36)}-${(nextUploadId += 1)}`

/**
 * Uploads with optimistic UI and rollback (assignment 6.1), on TanStack Query.
 *
 *  - `onMutate`   runs first and synchronously feels instant: it cancels
 *    competing fetches, adds a "Syncing" row to the cached search pages the
 *    document belongs to and its new tags to the cached tag suggestions, and
 *    returns a snapshot.
 *  - `onError`    rolls those changes back (precisely: see `rollbackOptimisticUpload`)
 *    and tells the user, with the failed upload kept so it can be retried or edited.
 *  - `onSettled`  always invalidates the document and tag queries, so the
 *    server's truth replaces the optimistic guess whatever happened.
 *
 * Uploads run independently (several may be in flight); the same `File` object
 * cannot be uploaded twice at once (synchronous guard, so a double click is
 * safe even before React re-renders).
 */
export function useUploadDocument() {
  const { session } = useAuth()
  const queryClient = useQueryClient()

  const mutation = useMutation<unknown, Error, UploadVariables, UploadContext>({
    mutationKey: UPLOAD_MUTATION_KEY,
    // Fail fast and visibly when offline: the default would silently pause the
    // upload until the network returns, with the optimistic row still showing.
    networkMode: 'always',

    onMutate: async ({ uploadId, values }) => ({
      snapshot: await applyOptimisticUpload(queryClient, values, uploadId),
    }),

    mutationFn: async ({ uploadId, values, userId }) => {
      const controller = beginUpload(uploadId)
      try {
        return await uploadDocument({
          values,
          userId, // The login's `user_id` (mobile number only for sessions saved before it was kept). See A-8.
          signal: controller.signal,
          onProgress: ({ loaded, total }) => reportProgress(uploadId, loaded, total),
        })
      } finally {
        endUpload(uploadId)
      }
    },

    onSuccess: (_result, { values }) => {
      toast.success('Document uploaded', { description: values.file.name })
    },

    onError: (error, { values }, context) => {
      rollbackOptimisticUpload(queryClient, context?.snapshot)
      if (axios.isCancel(error)) toast.info('Upload cancelled', { description: values.file.name })
      else toast.error(`Upload failed: ${values.file.name}`, { description: getErrorMessage(error) })
    },

    onSettled: (_result, _error, { values }) => {
      releaseFile(values.file)
      // New documents change search results; new tags change tag suggestions.
      // Not awaited: the upload is finished; refetching must not keep it "pending".
      void queryClient.invalidateQueries({ queryKey: queryKeys.documents.all })
      void queryClient.invalidateQueries({ queryKey: queryKeys.tags.all })
    },
  })

  const { mutate } = mutation

  /**
   * Starts an upload unless this file is already uploading. Returns the upload
   * id, or `null` when ignored (duplicate, or not signed in).
   */
  const upload = useCallback(
    (values: UploadFormValues): string | null => {
      if (!session) {
        toast.error('You must be signed in to upload documents.')
        return null
      }
      if (!claimFile(values.file)) return null
      const uploadId = newUploadId()
      mutate({ uploadId, values, userId: session.userId ?? session.mobileNumber })
      return uploadId
    },
    [mutate, session],
  )

  const cancel = useCallback((uploadId: string) => cancelUpload(uploadId), [])

  /** Removes a finished upload from the list. */
  const dismiss = useCallback(
    (mutationId: number) => {
      const cache = queryClient.getMutationCache()
      const found = cache.getAll().find((m) => m.mutationId === mutationId)
      if (found && found.state.status !== 'pending') cache.remove(found as Mutation<unknown, unknown, unknown, unknown>)
    },
    [queryClient],
  )

  return { upload, cancel, dismiss }
}

/** Every upload still known to the mutation cache (recent ones), newest first. */
export function useUploads(): UploadItem[] {
  const raw = useMutationState({
    filters: { mutationKey: UPLOAD_MUTATION_KEY },
    select: (mutation) => ({
      mutationId: mutation.mutationId,
      status: mutation.state.status,
      variables: mutation.state.variables as UploadVariables | undefined,
      error: mutation.state.error as unknown,
      submittedAt: mutation.state.submittedAt,
    }),
  })

  return useMemo(
    () =>
      raw
        .flatMap((item): UploadItem[] =>
          item.variables && item.status !== 'idle'
            ? [
                {
                  mutationId: item.mutationId,
                  uploadId: item.variables.uploadId,
                  values: item.variables.values,
                  status: item.status === 'pending' ? 'pending' : item.status === 'success' ? 'success' : 'error',
                  error: item.error,
                  cancelled: axios.isCancel(item.error),
                  submittedAt: item.submittedAt,
                },
              ]
            : [],
        )
        .sort((a, b) => b.submittedAt - a.submittedAt),
    [raw],
  )
}
