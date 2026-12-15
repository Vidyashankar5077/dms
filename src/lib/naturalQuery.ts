import {
  endOfMonth,
  endOfWeek,
  endOfYear,
  format,
  startOfDay,
  startOfMonth,
  startOfWeek,
  startOfYear,
  addDays,
  subDays,
  subMonths,
  subYears,
} from 'date-fns'
import { MAJOR_HEADS, MINOR_HEADS, type MajorHead } from '@/constants/heads'
import { SEARCH_LIMITS } from '@/constants/search'
import type { SearchFormValues } from '@/schemas/search'
import { EMPTY_FILTERS } from '@/utils/searchParams'

/** Longest sentence interpreted; longer input is cut (also bounds the work done). */
export const NL_MAX_LENGTH = 300

export interface Understood {
  kind: 'category' | 'name' | 'department' | 'tag' | 'from' | 'to' | 'text'
  label: string
}

export interface Interpretation {
  filters: SearchFormValues
  /** What was recognised, in words, so the user can check it before trusting the results. */
  understood: Understood[]
  /** Caveats the user should know about (ambiguity, API limits). */
  notes: string[]
  source: 'local' | 'ai'
  /** Set when AI mode was requested but could not be used: why, in words. The built-in parser answered. */
  aiUnavailableReason?: string
}

/** Words that carry no filter meaning in a request such as "find HR files uploaded last week". */
const STOPWORDS = new Set(
  (
    'a an the and or of for to in on at by with from into onto me my mine our all any some every each please ' +
    'find show get list give fetch search look looking need want see display open i we you it its is are was were be been ' +
    'file files document documents doc docs paper papers record records item items stuff things ' +
    'uploaded upload uploads added saved dated date dates created made that which who whom whose where when ' +
    'about containing contains mentioning named called titled tagged tag tags category categories department departments ' +
    'dept name names between since until till before after during within over under around approximately approx recent recently latest'
  ).split(' '),
)

/** Words that end a free-text capture such as "tagged <invoice, tax> uploaded …". */
const BOUNDARY_WORDS =
  'uploaded|upload|from|between|since|before|after|until|till|in|on|last|this|past|previous|yesterday|today|for|by|dated|files?|documents?|docs?|personal|professional|containing|about|named|called'

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

interface HeadEntry {
  major: MajorHead
  minor: string
  pattern: RegExp
}

/** One whole-word pattern per known name/department. Short words that are also common words ("IT") match only as typed. */
function headEntries(): HeadEntry[] {
  const entries: HeadEntry[] = []
  for (const major of MAJOR_HEADS) {
    for (const minor of MINOR_HEADS[major]) {
      const caseSensitive = STOPWORDS.has(minor.toLowerCase())
      entries.push({ major, minor, pattern: new RegExp(`(?<![\\w-])${escapeRegExp(minor)}(?![\\w-])`, caseSensitive ? '' : 'i') })
    }
  }
  return entries
}

/** Removes the first match of `pattern` from `text` and returns it with the shortened text. */
function take(text: string, pattern: RegExp): { match: RegExpExecArray | null; rest: string } {
  const match = pattern.exec(text)
  if (!match) return { match: null, rest: text }
  return { match, rest: `${text.slice(0, match.index)} ${text.slice(match.index + match[0].length)}` }
}

function splitList(text: string): string[] {
  return text
    .split(/,|&|\band\b/i)
    .map((part) => part.replace(/^["'“”]+|["'“”.?!]+$/g, '').trim())
    .filter(Boolean)
}

type DateRange = { from?: Date; to?: Date }

/** "last week", "past 3 months", "this year"… which chrono does not turn into a range. */
function relativeRange(text: string, now: Date): { range: DateRange; rest: string } | null {
  const today = startOfDay(now)

  const rolling = /\b(?:in\s+)?(?:the\s+)?(?:last|past)\s+(\d{1,3})\s+(day|week|month|year)s?\b/i.exec(text)
  const rollingOne = /\b(?:in\s+)?(?:the\s+)?past\s+(week|month|year)\b/i.exec(text)
  const calendar = /\b(?:in\s+)?(this|last|previous)\s+(week|month|year)\b/i.exec(text)

  const cut = (m: RegExpExecArray) => `${text.slice(0, m.index)} ${text.slice(m.index + m[0].length)}`
  const back = (unit: string, n: number): Date =>
    unit === 'day' ? subDays(today, n) : unit === 'week' ? subDays(today, 7 * n) : unit === 'month' ? subMonths(today, n) : subYears(today, n)

  if (rolling) {
    const n = Number(rolling[1])
    return { range: { from: back(rolling[2]!.toLowerCase(), n), to: today }, rest: cut(rolling) }
  }
  if (rollingOne) return { range: { from: back(rollingOne[1]!.toLowerCase(), 1), to: today }, rest: cut(rollingOne) }
  if (calendar) {
    const unit = calendar[2]!.toLowerCase()
    const ago = calendar[1]!.toLowerCase() === 'this' ? 0 : 1
    // Weeks run Monday to Sunday, the common convention in the date formats this app uses.
    const anchor = unit === 'week' ? subDays(today, 7 * ago) : unit === 'month' ? subMonths(today, ago) : subYears(today, ago)
    const range: DateRange =
      unit === 'week'
        ? { from: startOfWeek(anchor, { weekStartsOn: 1 }), to: endOfWeek(anchor, { weekStartsOn: 1 }) }
        : unit === 'month'
          ? { from: startOfMonth(anchor), to: endOfMonth(anchor) }
          : { from: startOfYear(anchor), to: endOfYear(anchor) }
    return { range, rest: cut(calendar) }
  }
  return null
}

/** A bare four-digit year ("from 2025", "in 2024") means that whole calendar year. */
function yearRange(text: string): { range: DateRange; rest: string } | null {
  const match = /(?:\b(?:in|during|of|from|for|year)\s+)?(?<![\w/.-])((?:19|20)\d{2})(?![\w/.-])/i.exec(text)
  if (!match) return null
  const year = Number(match[1])
  return {
    range: { from: new Date(year, 0, 1), to: new Date(year, 11, 31) },
    rest: `${text.slice(0, match.index)} ${text.slice(match.index + match[0].length)}`,
  }
}

/** Everything chrono-node can find: "yesterday", "5 March 2026", "from 1 Jan to 10 Jan", "in March", "before May"… */
async function chronoRange(text: string, now: Date): Promise<{ range: DateRange; rest: string } | null> {
  const chrono = await import('chrono-node')
  // Day-first (en.GB): the API and this app write dates as DD-MM-YYYY.
  // Ignore matches that are only a time of day ('2025' can be read as 20:25).
  const results = chrono.en.GB.parse(text, { instant: now, timezone: 0 }, { forwardDate: false }).filter(
    (r) => r.start.isCertain('day') || r.start.isCertain('month') || r.start.isCertain('year') || r.start.isCertain('weekday'),
  )
  const first = results[0]
  if (!first) return yearRange(text)

  const wholePeriod = (c: typeof first.start): DateRange | null => {
    const date = c.date()
    if (c.isCertain('day')) return null
    if (c.isCertain('month')) return { from: startOfMonth(date), to: endOfMonth(date) }
    if (c.isCertain('year')) return { from: startOfYear(date), to: endOfYear(date) }
    return null
  }

  let range: DateRange
  let start = first.index
  let end = first.index + first.text.length

  if (first.end) {
    range = { from: startOfDay(first.start.date()), to: startOfDay(first.end.date()) }
  } else {
    const before = text.slice(0, first.index)
    const keyword = /\b(before|until|till|by|prior to|up to|after|since)\s*$/i.exec(before)
    const period = wholePeriod(first.start)
    const day = startOfDay(first.start.date())
    const second = results[1]
    if (keyword) {
      const word = keyword[1]!.toLowerCase()
      // before/after exclude the date named, until/by/till/up to/since include it.
      if (word === 'before' || word === 'prior to') range = { to: subDays(period?.from ?? day, 1) }
      else if (['until', 'till', 'by', 'up to'].includes(word)) range = { to: period?.to ?? day }
      else if (word === 'after') range = { from: addDays(period?.to ?? day, 1) }
      else range = { from: period?.from ?? day }
      start = keyword.index
    } else if (second && !second.end && first.index + first.text.length <= second.index) {
      // "between 1 March and 5 March": two separate dates form a range.
      const a = startOfDay(first.start.date())
      const b = startOfDay(second.start.date())
      range = a <= b ? { from: a, to: b } : { from: b, to: a }
      end = second.index + second.text.length
      const lead = /\b(between|from)\s*$/i.exec(before)
      if (lead) start = lead.index
    } else {
      range = period ?? { from: day, to: day }
      const lead = /\b(?:on|in|during|from|of)\s*$/i.exec(before)
      if (lead) start = lead.index
    }
  }
  // "…to 10 Jan": the range words that chrono leaves behind.
  const rest = `${text.slice(0, start)} ${text.slice(end)}`
  if (range.from && range.to && range.from > range.to) range = { from: range.to, to: range.from }
  return { range, rest }
}

function formatDay(date: Date): string {
  return format(date, 'dd MMM yyyy')
}

/** The chips that tell the user what a set of filters means. Shared by the local parser and the AI mode. */
export function describeFilters(filters: SearchFormValues): Understood[] {
  const items: Understood[] = []
  if (filters.majorHead) items.push({ kind: 'category', label: `Category: ${filters.majorHead}` })
  if (filters.minorHead) {
    const isName = filters.majorHead === 'Personal'
    items.push({ kind: isName ? 'name' : 'department', label: `${isName ? 'Name' : 'Department'}: ${filters.minorHead}` })
  }
  for (const tag of filters.tags) items.push({ kind: 'tag', label: `Tag: ${tag}` })
  if (filters.fromDate) items.push({ kind: 'from', label: `From: ${formatDay(filters.fromDate)}` })
  if (filters.toDate) items.push({ kind: 'to', label: `To: ${formatDay(filters.toDate)}` })
  if (filters.query) items.push({ kind: 'text', label: `Text: “${filters.query}”` })
  return items
}

/**
 * Turns a plain-English request into the app's existing search filters, entirely in the browser:
 * categories, names/departments (from the known lists), tags, date expressions (chrono-node plus
 * relative ranges) and any remaining words as a text search.
 *
 * "Find HR files uploaded last week" -> Professional › HR, from/to = last Monday–Sunday.
 *
 * It never invents a value: a word is only used as a name/department if it is in the configured
 * list, and everything unrecognised either becomes a visible text search or is reported.
 */
export async function parseNaturalQuery(input: string, now: Date = new Date()): Promise<Interpretation> {
  const notes: string[] = []
  let rest = input.replace(/\s+/g, ' ').trim().slice(0, NL_MAX_LENGTH)
  if (input.trim().length > NL_MAX_LENGTH) notes.push(`Only the first ${NL_MAX_LENGTH} characters were read.`)

  const texts: string[] = []
  const tags: string[] = []

  // Quoted phrases are literal text searches.
  for (;;) {
    const { match, rest: next } = take(rest, /"([^"]{1,100})"|“([^”]{1,100})”/)
    if (!match) break
    texts.push((match[1] ?? match[2] ?? '').trim())
    rest = next
  }

  // #hashtags and "tagged a, b and c".
  for (;;) {
    const { match, rest: next } = take(rest, /#([\w-]{1,50})/)
    if (!match) break
    tags.push(match[1]!)
    rest = next
  }
  const headWords = headEntries().map((entry) => escapeRegExp(entry.minor))
  const stop = `(?=\\s+(?:${BOUNDARY_WORDS}${headWords.length ? `|${headWords.join('|')}` : ''})\\b|[.?!]|$)`
  const tagged = take(rest, new RegExp(`\\btag(?:s|ged)?(?:\\s+(?:with|as))?\\s+(.+?)${stop}`, 'i'))
  if (tagged.match) {
    tags.push(...splitList(tagged.match[1]!))
    rest = tagged.rest
  }

  // Dates, before heads so "in March" is not mistaken for text.
  let range: DateRange = {}
  const relative = relativeRange(rest, now)
  if (relative) {
    range = relative.range
    rest = relative.rest
  } else {
    const found = await chronoRange(rest, now)
    if (found) {
      range = found.range
      rest = found.rest
    }
  }

  // Category and name/department, only from the known lists.
  let majorHead: MajorHead | '' = ''
  let minorHead = ''
  const matches = headEntries()
    .map((entry) => ({ entry, match: entry.pattern.exec(rest) }))
    .filter((hit): hit is { entry: HeadEntry; match: RegExpExecArray } => hit.match !== null)
    .sort((a, b) => a.match.index - b.match.index)
  if (matches.length > 0) {
    const chosen = matches[0]!.entry
    const sameWord = matches.filter((hit) => hit.entry.minor.toLowerCase() === chosen.minor.toLowerCase())
    minorHead = chosen.minor
    // A name listed under both categories gives no way to pick one.
    if (sameWord.length === 1) majorHead = chosen.major
    for (const hit of matches) rest = `${rest.slice(0, hit.match.index)} ${rest.slice(hit.match.index + hit.match[0].length)}`
    const distinct = new Set(matches.map((hit) => hit.entry.minor.toLowerCase()))
    if (distinct.size > 1) notes.push(`Only one name or department can be used at a time; using “${chosen.minor}”.`)
  }
  const major = take(rest, /\b(personal|professional)\b/i)
  if (major.match) {
    const word = (major.match[1]!.charAt(0).toUpperCase() + major.match[1]!.slice(1).toLowerCase()) as MajorHead
    if (majorHead && majorHead !== word) notes.push(`“${word}” conflicts with “${minorHead}”, which is a ${majorHead.toLowerCase()} entry; using ${majorHead}.`)
    else if (!majorHead) majorHead = word
    rest = major.rest
  }

  // "containing X", "about X": an explicit text search.
  const about = take(rest, new RegExp(`\\b(?:containing|contains|mentioning|about|named|called|titled)\\s+(.+?)${stop}`, 'i'))
  if (about.match) {
    texts.push(about.match[1]!.trim())
    rest = about.rest
  }

  // Whatever meaningful words remain are a text search, visible and removable by the user.
  const leftover = rest
    .split(/[^\p{L}\p{N}_-]+/u)
    .filter((word) => word.length > 1 && !STOPWORDS.has(word.toLowerCase()))
  if (leftover.length > 0) texts.push(leftover.join(' '))

  const query = [...new Set(texts.map((t) => t.trim()).filter(Boolean))].join(' ').slice(0, SEARCH_LIMITS.maxQueryLength)
  const uniqueTags: string[] = []
  for (const tag of tags) {
    const clean = tag.trim().slice(0, SEARCH_LIMITS.maxTagLength)
    if (clean && !uniqueTags.some((t) => t.toLowerCase() === clean.toLowerCase()) && uniqueTags.length < SEARCH_LIMITS.maxTags) {
      uniqueTags.push(clean)
    }
  }

  const filters: SearchFormValues = {
    ...EMPTY_FILTERS,
    query,
    majorHead,
    minorHead,
    tags: uniqueTags,
    fromDate: range.from,
    toDate: range.to,
  }

  if ((range.from || range.to) && /\bupload/i.test(input)) {
    notes.push('Dates are matched against the document date: the API has no upload-date filter.')
  }
  if (uniqueTags.length > 1) notes.push('Several tags may match any or all of them; the API does not say which.')

  return { filters, understood: describeFilters(filters), notes, source: 'local' }
}
