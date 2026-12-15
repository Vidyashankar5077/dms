import { useCallback, useEffect, useState } from 'react'
import {
  deleteSavedFilter,
  loadSavedFilters,
  saveFilter,
  savedFiltersStorageKey,
  type SaveFilterResult,
} from '@/lib/savedFilters'
import type { SearchFormValues } from '@/schemas/search'

/**
 * The signed-in user's saved filters (browser-local). Stays in sync with other tabs through the
 * `storage` event.
 */
export function useSavedFilters(owner: string | undefined) {
  // The list is remembered together with whose it is, so a different user (sign out / in)
  // never sees the previous one's list, without an effect to reset it.
  const [stored, setStored] = useState(() => ({ owner, list: loadSavedFilters(owner) }))
  const list = stored.owner === owner ? stored.list : loadSavedFilters(owner)

  useEffect(() => {
    if (!owner) return
    const key = savedFiltersStorageKey(owner)
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === key) setStored({ owner, list: loadSavedFilters(owner) })
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [owner])

  const save = useCallback(
    (name: string, filters: SearchFormValues): SaveFilterResult => {
      const result = saveFilter(owner, name, filters)
      if (result.ok) setStored({ owner, list: result.list })
      return result
    },
    [owner],
  )

  const remove = useCallback(
    (id: string) => {
      setStored({ owner, list: deleteSavedFilter(owner, id) })
    },
    [owner],
  )

  return { list, save, remove }
}
