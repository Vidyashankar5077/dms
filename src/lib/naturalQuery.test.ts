import { format } from 'date-fns'
import { describe, expect, it } from 'vitest'
import { describeFilters, NL_MAX_LENGTH, parseNaturalQuery } from './naturalQuery'

/** Tuesday 15 December 2026, noon. Every relative phrase below is checked against this fixed "now". */
const NOW = new Date(2026, 11, 15, 12, 0, 0)

const day = (d?: Date) => (d ? format(d, 'yyyy-MM-dd') : undefined)

async function parse(text: string) {
  const result = await parseNaturalQuery(text, NOW)
  return {
    ...result,
    from: day(result.filters.fromDate),
    to: day(result.filters.toDate),
  }
}

describe('parseNaturalQuery: the assignment example', () => {
  it('"Find HR files uploaded last week" -> Professional › HR, previous Monday to Sunday', async () => {
    const r = await parse('Find HR files uploaded last week')
    expect(r.filters.majorHead).toBe('Professional')
    expect(r.filters.minorHead).toBe('HR')
    expect(r.from).toBe('2026-12-07')
    expect(r.to).toBe('2026-12-13')
    // Nothing left over that would turn into a (probably zero-result) text search.
    expect(r.filters.query).toBe('')
    expect(r.filters.tags).toEqual([])
    expect(r.source).toBe('local')
  })

  it('says that the API cannot filter by upload date', async () => {
    const r = await parse('Find HR files uploaded last week')
    expect(r.notes.join(' ')).toMatch(/no upload-date filter/i)
  })

  it('does not add that caveat when the sentence does not talk about uploads', async () => {
    const r = await parse('HR files from last week')
    expect(r.notes.join(' ')).not.toMatch(/upload-date/i)
  })

  it('describes what it understood in words', async () => {
    const r = await parse('Find HR files uploaded last week')
    expect(r.understood.map((u) => u.label)).toEqual([
      'Category: Professional',
      'Department: HR',
      'From: 07 Dec 2026',
      'To: 13 Dec 2026',
    ])
  })
})

describe('parseNaturalQuery: date expressions', () => {
  it.each([
    ['documents from yesterday', '2026-12-14', '2026-12-14'],
    ['documents from today', '2026-12-15', '2026-12-15'],
    ['files this week', '2026-12-14', '2026-12-20'],
    ['files last month', '2026-11-01', '2026-11-30'],
    ['files this month', '2026-12-01', '2026-12-31'],
    ['files last year', '2025-01-01', '2025-12-31'],
    ['files from the last 30 days', '2026-11-15', '2026-12-15'],
    ['files from the past 2 weeks', '2026-12-01', '2026-12-15'],
    ['files from past 3 months', '2026-09-15', '2026-12-15'],
    ['files from the past week', '2026-12-08', '2026-12-15'],
  ])('%s', async (text, from, to) => {
    const r = await parse(text)
    expect(r.from).toBe(from)
    expect(r.to).toBe(to)
  })

  it('reads an explicit day-first date', async () => {
    const r = await parse('invoices dated 05/03/2026')
    expect(r.from).toBe('2026-03-05')
    expect(r.to).toBe('2026-03-05')
  })

  it('treats a month name as the whole month', async () => {
    const r = await parse('files in March 2026')
    expect(r.from).toBe('2026-03-01')
    expect(r.to).toBe('2026-03-31')
  })

  it('treats a bare year as the whole year', async () => {
    const r = await parse('files from 2025')
    expect(r.from).toBe('2025-01-01')
    expect(r.to).toBe('2025-12-31')
  })

  it('reads an explicit range', async () => {
    const r = await parse('files between 1 March 2026 and 10 March 2026')
    expect(r.from).toBe('2026-03-01')
    expect(r.to).toBe('2026-03-10')
  })

  it('reads "from X to Y"', async () => {
    const r = await parse('files from 1 Feb 2026 to 15 Feb 2026')
    expect(r.from).toBe('2026-02-01')
    expect(r.to).toBe('2026-02-15')
  })

  it('"before" excludes the named day, "until" includes it', async () => {
    expect((await parse('files before 5 May 2026')).to).toBe('2026-05-04')
    expect((await parse('files until 5 May 2026')).to).toBe('2026-05-05')
    expect((await parse('files before 5 May 2026')).from).toBeUndefined()
  })

  it('"after" excludes the named day, "since" includes it', async () => {
    expect((await parse('files after 5 May 2026')).from).toBe('2026-05-06')
    expect((await parse('files since 5 May 2026')).from).toBe('2026-05-05')
    expect((await parse('files since 5 May 2026')).to).toBeUndefined()
  })

  it('swaps a reversed range instead of producing an empty one', async () => {
    const r = await parse('files between 10 March 2026 and 1 March 2026')
    expect(r.from).toBe('2026-03-01')
    expect(r.to).toBe('2026-03-10')
  })

  it('leaves dates empty when there is none', async () => {
    const r = await parse('HR files')
    expect(r.filters.fromDate).toBeUndefined()
    expect(r.filters.toDate).toBeUndefined()
  })
})

describe('parseNaturalQuery: categories, names and departments', () => {
  it('infers the category from a known department', async () => {
    const r = await parse('show accounts documents')
    expect(r.filters.majorHead).toBe('Professional')
    expect(r.filters.minorHead).toBe('Accounts')
  })

  it('infers Personal from a known name', async () => {
    const r = await parse('documents about Emily')
    expect(r.filters.majorHead).toBe('Personal')
    expect(r.filters.minorHead).toBe('Emily')
    expect(r.filters.query).toBe('')
  })

  it('takes a category word on its own', async () => {
    const r = await parse('all professional files')
    expect(r.filters.majorHead).toBe('Professional')
    expect(r.filters.minorHead).toBe('')
  })

  it('does not mistake the word "it" for the IT department', async () => {
    const r = await parse('can you find it')
    expect(r.filters.minorHead).toBe('')
    expect(r.filters.majorHead).toBe('')
  })

  it('still recognises the department when it is written as IT', async () => {
    const r = await parse('IT files')
    expect(r.filters.minorHead).toBe('IT')
  })

  it('uses only one name or department and says so', async () => {
    const r = await parse('HR and Finance files')
    expect(r.filters.minorHead).toBe('HR')
    expect(r.notes.join(' ')).toMatch(/only one/i)
  })

  it('reports a category that conflicts with the department', async () => {
    const r = await parse('personal HR files')
    expect(r.filters.majorHead).toBe('Professional')
    expect(r.notes.join(' ')).toMatch(/conflicts/i)
  })

  it('does not treat unknown names as names', async () => {
    const r = await parse('files for Zebediah')
    expect(r.filters.minorHead).toBe('')
    // ...but they stay searchable as text, visibly.
    expect(r.filters.query).toBe('Zebediah')
  })
})

describe('parseNaturalQuery: tags and text', () => {
  it('reads "tagged a, b and c"', async () => {
    const r = await parse('files tagged tax, q1 and urgent')
    expect(r.filters.tags).toEqual(['tax', 'q1', 'urgent'])
    expect(r.filters.query).toBe('')
  })

  it('stops a tag list at the next clause', async () => {
    const r = await parse('HR documents tagged contract uploaded last month')
    expect(r.filters.tags).toEqual(['contract'])
    expect(r.filters.minorHead).toBe('HR')
    expect(r.from).toBe('2026-11-01')
  })

  it('reads #hashtags', async () => {
    const r = await parse('find #urgent #Finance papers')
    expect(r.filters.tags).toEqual(['urgent', 'Finance'])
  })

  it('does not repeat a tag that differs only by case', async () => {
    const r = await parse('#Tax files tagged tax')
    expect(r.filters.tags).toEqual(['Tax'])
  })

  it('warns that several tags have unknown AND/OR semantics, but not for one', async () => {
    expect((await parse('tagged a and b')).notes.join(' ')).toMatch(/any or all/i)
    expect((await parse('tagged a')).notes.join(' ')).not.toMatch(/any or all/i)
  })

  it('uses a quoted phrase as a literal text search', async () => {
    const r = await parse('find "annual report" from 2025')
    expect(r.filters.query).toBe('annual report')
    expect(r.from).toBe('2025-01-01')
  })

  it('reads "containing X" as text', async () => {
    const r = await parse('files containing invoice number 42')
    expect(r.filters.query).toBe('invoice number 42')
  })

  it('keeps unrecognised meaningful words as a visible text search', async () => {
    const r = await parse('find rmc reports')
    expect(r.filters.query).toBe('rmc reports')
  })

  it('caps text and tags to the limits the search form accepts', async () => {
    const long = 'x'.repeat(250)
    const r = await parse(`find ${long}`)
    expect(r.filters.query.length).toBeLessThanOrEqual(200)
    const manyTags = Array.from({ length: 30 }, (_, i) => `#t${i}`).join(' ')
    expect((await parse(manyTags)).filters.tags.length).toBeLessThanOrEqual(20)
  })
})

describe('parseNaturalQuery: robustness', () => {
  it('finds nothing in a request with no filter words', async () => {
    const r = await parse('find files please')
    expect(r.understood).toEqual([])
  })

  it('handles empty and whitespace-only input', async () => {
    expect((await parse('')).understood).toEqual([])
    expect((await parse('   \n ')).understood).toEqual([])
  })

  it('only reads the first part of a very long sentence and says so', async () => {
    const r = await parse(`HR ${'word '.repeat(200)}`)
    expect(r.notes.join(' ')).toContain(String(NL_MAX_LENGTH))
    expect(r.filters.minorHead).toBe('HR')
  })

  it('is case-insensitive and ignores punctuation', async () => {
    const r = await parse('FIND hr FILES, UPLOADED LAST WEEK!!')
    expect(r.filters.minorHead).toBe('HR')
    expect(r.from).toBe('2026-12-07')
    expect(r.filters.query).toBe('')
  })

  it('never throws on regular-expression characters', async () => {
    await expect(parse('find (.*) [a-z]+ ^$ \\d tagged *.')).resolves.toBeDefined()
  })

  it('produces filters the search form accepts', async () => {
    const { searchFormSchema } = await import('@/schemas/search')
    const r = await parse('Find HR files tagged contract uploaded last week')
    expect(searchFormSchema.safeParse(r.filters).success).toBe(true)
  })
})

describe('describeFilters', () => {
  it('labels a Personal minor head as a name and a Professional one as a department', () => {
    const base = { query: '', tags: [], uploadedBy: '', fromDate: undefined, toDate: undefined }
    expect(describeFilters({ ...base, majorHead: 'Personal', minorHead: 'John' })[1]?.label).toBe('Name: John')
    expect(describeFilters({ ...base, majorHead: 'Professional', minorHead: 'HR' })[1]?.label).toBe('Department: HR')
  })
})
