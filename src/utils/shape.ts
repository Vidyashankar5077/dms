/**
 * Describes the *structure* of an unknown value without revealing it:
 * keys and types only (plus boolean values). Safe to display or paste when
 * reporting an unverified API response, because tokens/OTPs never appear.
 */
export type Shape = string | Shape[] | { [key: string]: Shape }

const MAX_DEPTH = 5

export function describeShape(value: unknown, depth = 0): Shape {
  if (value === null) return 'null'
  if (typeof value === 'string') return `string(length ${value.length})`
  if (typeof value === 'boolean') return `boolean(${value})`
  if (typeof value === 'number') return 'number'
  if (Array.isArray(value)) {
    if (depth >= MAX_DEPTH) return 'array'
    return value.length === 0 ? [] : [describeShape(value[0], depth + 1)]
  }
  if (typeof value === 'object') {
    if (depth >= MAX_DEPTH) return 'object'
    const out: { [key: string]: Shape } = {}
    for (const [key, v] of Object.entries(value)) out[key] = describeShape(v, depth + 1)
    return out
  }
  return typeof value
}

export function describeShapeJson(value: unknown): string {
  return JSON.stringify(describeShape(value), null, 2)
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
