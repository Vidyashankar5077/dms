import { describe, expect, it } from 'vitest'
import { getPageItems, getRange, pageToStart, totalPagesOf } from './pagination'

describe('pagination helpers', () => {
  it('converts a 1-based page to a row offset', () => {
    expect(pageToStart(1, 10)).toBe(0)
    expect(pageToStart(3, 25)).toBe(50)
    expect(pageToStart(0, 10)).toBe(0)
    expect(pageToStart(-4, 10)).toBe(0)
  })

  it('counts pages, with at least one', () => {
    expect(totalPagesOf(0, 10)).toBe(1)
    expect(totalPagesOf(10, 10)).toBe(1)
    expect(totalPagesOf(11, 10)).toBe(2)
    expect(totalPagesOf(1001, 100)).toBe(11)
  })

  it('shows every page when there are few', () => {
    expect(getPageItems(1, 1)).toEqual([1])
    expect(getPageItems(2, 3)).toEqual([1, 2, 3])
  })

  it('collapses distant pages into ellipses around the current page', () => {
    expect(getPageItems(1, 20)).toEqual([1, 2, 'ellipsis-end', 20])
    expect(getPageItems(10, 20)).toEqual([1, 'ellipsis-start', 9, 10, 11, 'ellipsis-end', 20])
    expect(getPageItems(20, 20)).toEqual([1, 'ellipsis-start', 19, 20])
  })

  it('does not add an ellipsis for a gap of exactly one page', () => {
    expect(getPageItems(4, 6)).toEqual([1, 'ellipsis-start', 3, 4, 5, 6])
    expect(getPageItems(3, 6)).toEqual([1, 2, 3, 4, 'ellipsis-end', 6])
  })

  it('reports the visible row range', () => {
    expect(getRange(1, 10, 10)).toEqual({ from: 1, to: 10 })
    expect(getRange(3, 10, 4)).toEqual({ from: 21, to: 24 })
    expect(getRange(2, 10, 0)).toEqual({ from: 0, to: 0 })
  })
})
