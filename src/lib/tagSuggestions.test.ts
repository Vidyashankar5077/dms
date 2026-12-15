import { describe, expect, it } from 'vitest'
import { isUsefulText, suggestTags, type OcrWord } from './tagSuggestions'

const INVOICE = `TAX INVOICE
Acme Supplies Pvt Ltd
Bill To: Globex Corporation
Invoice number 4821  Date 12 Nov 2026
Item Quantity Price
Laptop stand 4 1200
Total amount payable 4800 including GST`

const tags = (text: string, opts = {}) => suggestTags(text, undefined, opts).map((s) => s.tag)

describe('suggestTags', () => {
  it('recognises a document type from its wording', () => {
    const result = suggestTags(INVOICE, undefined)
    expect(result[0]?.tag).toBe('invoice')
    expect(result[0]?.reason).toBe('document type')
    expect(tags(INVOICE)).toContain('tax')
  })

  it('suggests repeated words and words that head the document, but not stopwords or numbers', () => {
    const text = 'Quarterly Budget Review\nThe budget for the quarter covers hiring. The budget was approved. 2026 4821 hiring plans follow.'
    const result = tags(text)
    expect(result).toContain('budget')
    expect(result).toContain('hiring')
    expect(result).not.toContain('the')
    expect(result).not.toContain('4821')
    expect(result).not.toContain('2026')
  })

  it('never suggests a tag the form already has (case-insensitive)', () => {
    expect(tags(INVOICE, { existing: ['Invoice'] })).not.toContain('invoice')
  })

  it('ignores low-confidence words so recognition noise does not become tags', () => {
    const words: OcrWord[] = [
      ...'Employment agreement between the company and the employee, this agreement sets the salary and the leave'.split(' ').map((text) => ({ text, confidence: 92 })),
      ...Array.from({ length: 5 }, () => ({ text: 'zzxqv', confidence: 20 })),
    ]
    const result = suggestTags(words.map((w) => w.text).join(' '), words).map((s) => s.tag)
    expect(result).toContain('contract')
    expect(result).not.toContain('zzxqv')
  })

  it('returns nothing for empty, tiny or symbol-only text', () => {
    expect(tags('')).toEqual([])
    expect(tags('ok')).toEqual([])
    expect(tags('~~ ## @@ ** !! %% ^^ && 12 34 56 78 90 ## ~~ @@')).toEqual([])
  })

  it('respects the maximum and the tag length limit', () => {
    const many = Array.from({ length: 30 }, (_, i) => `keyword${String.fromCharCode(97 + (i % 26))}${i} keyword${String.fromCharCode(97 + (i % 26))}${i}`).join('\n')
    expect(tags(many, { max: 5 }).length).toBeLessThanOrEqual(5)
    expect(tags('Supercalifragilisticexpialidocious Supercalifragilisticexpialidocious and more text here to pass', { maxTagLength: 10 })).not.toContain('supercalifragilisticexpialidocious')
  })

  it('is ordered strongest first and deterministic', () => {
    const a = suggestTags(INVOICE, undefined)
    const b = suggestTags(INVOICE, undefined)
    expect(a).toEqual(b)
    for (let i = 1; i < a.length; i++) expect(a[i - 1]!.score).toBeGreaterThanOrEqual(a[i]!.score)
  })
})

describe('isUsefulText', () => {
  it('accepts prose and rejects noise', () => {
    expect(isUsefulText(INVOICE)).toBe(true)
    expect(isUsefulText('  ')).toBe(false)
    expect(isUsefulText('|||| ---- ____ ///// \\\\\\ 1234')).toBe(false)
  })
})
