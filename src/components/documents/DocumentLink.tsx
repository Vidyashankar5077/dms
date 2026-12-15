import type { ComponentProps } from 'react'
import { Link } from 'react-router-dom'
import type { DocumentRecord } from '@/adapters/searchAdapters'
import { ROUTES } from '@/constants/routes'
import { stashDocument } from '@/lib/documentHandoff'

interface DocumentLinkProps extends Omit<ComponentProps<typeof Link>, 'to' | 'state'> {
  row: DocumentRecord
}

/** A real link to a document's details page (keyboard and right-click friendly). */
export function DocumentLink({ row, onClick, ...props }: DocumentLinkProps) {
  return (
    <Link
      {...props}
      to={ROUTES.documentDetails}
      state={{ document: row }}
      onClick={(event) => {
        stashDocument(row)
        onClick?.(event)
      }}
    />
  )
}
