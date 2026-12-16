import { useEffect, useState } from 'react'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { useTagSuggestions } from '@/hooks/useTagSuggestions'
import { isApiError } from '@/services/errors'
import { TagInput, type TagInputProps } from './TagInput'

const DEBOUNCE_MS = 300

type Props = Omit<
  TagInputProps,
  'suggestions' | 'isLoadingSuggestions' | 'suggestionsUnavailable' | 'onQueryChange'
>

/**
 * TagInput wired to POST /documentTags: the text is debounced, so the API is
 * called once typing pauses (not on every keystroke).
 */
export function TagAutocompleteInput(props: Props) {
  const [query, setQuery] = useState('')
  const debounced = useDebouncedValue(query.trim(), DEBOUNCE_MS)
  const { data, isFetching, error } = useTagSuggestions(debounced)

  // In development, log the masked structure if the tag response ever changes format.
  useEffect(() => {
    if (import.meta.env.DEV && isApiError(error) && error.details) {
      console.warn('[tags] unrecognised /documentTags response structure:\n' + error.details)
    }
  }, [error])

  const waiting = query.trim() !== debounced || isFetching

  return (
    <TagInput
      {...props}
      suggestions={error ? [] : (data ?? [])}
      isLoadingSuggestions={waiting && query.trim() !== ''}
      suggestionsUnavailable={Boolean(error) && !waiting}
      onQueryChange={setQuery}
    />
  )
}
