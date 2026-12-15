import { useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import type { DocumentRecord } from '@/adapters/searchAdapters'
import { ROUTES } from '@/constants/routes'
import { stashDocument } from '@/lib/documentHandoff'

/** Returns a function that opens a document's details page. */
export function useOpenDocument() {
  const navigate = useNavigate()
  return useCallback(
    (row: DocumentRecord) => {
      stashDocument(row)
      navigate(ROUTES.documentDetails, { state: { document: row } })
    },
    [navigate],
  )
}
