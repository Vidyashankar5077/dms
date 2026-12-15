import { useCallback, useState } from 'react'

const NONE: ReadonlySet<string> = new Set()

/**
 * Row selection that belongs to one result set. `scope` identifies that set
 * (here: the search request). When it changes, the selection is dropped
 * automatically, without an effect, because keys are only meaningful inside the
 * page they came from (ids are not mapped yet, so keys can be positional).
 */
export function useRowSelection(scope: string, allKeys: readonly string[]) {
  const [state, setState] = useState<{ scope: string; keys: ReadonlySet<string> }>({
    scope,
    keys: NONE,
  })
  const selected = state.scope === scope ? state.keys : NONE

  const toggle = useCallback(
    (key: string, checked: boolean) =>
      setState((prev) => {
        const base = prev.scope === scope ? prev.keys : NONE
        const next = new Set(base)
        if (checked) next.add(key)
        else next.delete(key)
        return { scope, keys: next }
      }),
    [scope],
  )

  // `allKeys` changes identity every render; join keeps the callback stable.
  const keysSignature = allKeys.join('\u0000')
  const toggleAll = useCallback(
    (checked: boolean) =>
      setState({ scope, keys: checked ? new Set(keysSignature ? keysSignature.split('\u0000') : []) : NONE }),
    [scope, keysSignature],
  )
  const clear = useCallback(() => setState({ scope, keys: NONE }), [scope])

  return { selected, toggle, toggleAll, clear }
}
