import { describe, expect, it } from 'vitest'
import { describeShape, describeShapeJson } from './shape'

describe('describeShape', () => {
  it('reports keys and types but never string values', () => {
    const shape = describeShape({ status: true, data: { token: 'super-secret-token-value', count: 3 }, list: ['a', 'b'] })
    expect(shape).toEqual({
      status: 'boolean(true)',
      data: { token: 'string(length 24)', count: 'number' },
      list: ['string(length 1)'],
    })
    expect(describeShapeJson({ token: 'super-secret-token-value' })).not.toContain('super-secret')
  })

  it('handles null, empty arrays and primitives', () => {
    expect(describeShape(null)).toBe('null')
    expect(describeShape([])).toEqual([])
    expect(describeShape(undefined)).toBe('undefined')
  })
})
