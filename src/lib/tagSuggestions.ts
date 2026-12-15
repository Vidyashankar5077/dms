/**
 * Turns text recognised in a document into a short list of *suggested* tags.
 * Nothing here saves anything: the upload form only receives the tags the user accepts.
 */

export interface OcrWord {
  text: string
  /** 0-100, as reported by Tesseract. */
  confidence: number
}

export interface TagSuggestion {
  tag: string
  /** Why it was suggested, shown to the user. */
  reason: 'document type' | 'frequent word' | 'heading'
  score: number
}

export interface SuggestOptions {
  /** Tags already on the form (case-insensitive); never suggested again. */
  existing?: readonly string[]
  /** Words below this confidence are ignored when word data is available. */
  minConfidence?: number
  max?: number
  maxTagLength?: number
}

const MIN_CONFIDENCE = 60
const MAX_SUGGESTIONS = 8

/** Words that say nothing about what a document is. */
const STOPWORDS = new Set(
  (
    'a about above after again against all also am an and any are as at be because been before being below between both but by ' +
    'can could did do does doing down during each few for from further had has have having he her here hers him his how i if in ' +
    'into is it its itself just me more most my no nor not now of off on once only or other our out over own same she should so ' +
    'some such than that the their them then there these they this those through to too under until up very was we were what ' +
    'when where which while who whom why will with would you your yours yourself ' +
    'dear sir madam please thank thanks regards sincerely yours faithfully page pages date dated ref reference no number ' +
    'name address phone email mobile tel fax www http https com org net inc ltd pvt llp co street road city state ' +
    'january february march april may june july august september october november december ' +
    'mon tue wed thu fri sat sun monday tuesday wednesday thursday friday saturday sunday'
  ).split(' '),
)

/** Phrases that identify a kind of document -> the tag to suggest. Matched on whole words. */
const DOCUMENT_TYPES: ReadonlyArray<readonly [tag: string, patterns: readonly RegExp[]]> = [
  ['invoice', [/\binvoice\b/, /\bbill to\b/, /\btax invoice\b/]],
  ['receipt', [/\breceipt\b/, /\bpayment received\b/]],
  ['purchase-order', [/\bpurchase order\b/, /\bp\.?o\.? number\b/]],
  ['quotation', [/\bquotation\b/, /\bquote\b/, /\bestimate\b/]],
  ['contract', [/\bcontract\b/, /\bagreement\b/, /\bterms and conditions\b/]],
  ['resume', [/\bresume\b/, /\bcurriculum vitae\b/, /\bwork experience\b/]],
  ['offer-letter', [/\boffer letter\b/, /\bletter of offer\b/]],
  ['payslip', [/\bpayslip\b/, /\bsalary slip\b/, /\bnet pay\b/]],
  ['certificate', [/\bcertificate\b/, /\bcertify that\b/, /\bcertification\b/]],
  ['report', [/\breport\b/, /\bexecutive summary\b/]],
  ['statement', [/\bbank statement\b/, /\baccount statement\b/, /\bstatement of account\b/]],
  ['tax', [/\bincome tax\b/, /\bgst\b/, /\btax return\b/, /\bvat\b/]],
  ['passport', [/\bpassport\b/]],
  ['id-card', [/\bidentity card\b/, /\bdriving licen[cs]e\b/, /\baadhaar\b/, /\bpan card\b/]],
  ['insurance', [/\binsurance\b/, /\bpolicy number\b/]],
  ['minutes', [/\bminutes of (the )?meeting\b/, /\bagenda\b/]],
  ['proposal', [/\bproposal\b/]],
  ['resignation', [/\bresignation\b/]],
  ['leave', [/\bleave application\b/, /\bleave request\b/]],
]

function normalise(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^\p{L}\p{N}.\-\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 4 && w.length <= 30 && !/^\d+$/.test(w) && !STOPWORDS.has(w))
}

/** Quality gate for text: very short or mostly-symbol output means recognition found nothing useful. */
export function isUsefulText(text: string): boolean {
  const letters = (text.match(/\p{L}/gu) ?? []).length
  return letters >= 20 && letters / Math.max(text.length, 1) >= 0.4
}

export function suggestTags(text: string, words: readonly OcrWord[] | undefined, options: SuggestOptions = {}): TagSuggestion[] {
  const { existing = [], minConfidence = MIN_CONFIDENCE, max = MAX_SUGGESTIONS, maxTagLength = 50 } = options

  // Prefer word-level data so low-confidence noise never becomes a tag.
  const reliable = words
    ? words.filter((w) => w.confidence >= minConfidence).map((w) => w.text).join(' ')
    : text
  const source = words && reliable.trim().length > 0 ? reliable : text
  if (!isUsefulText(source)) return []

  const have = new Set(existing.map((t) => t.trim().toLowerCase()))
  const flat = normalise(source)
  const found = new Map<string, TagSuggestion>()
  const add = (tag: string, reason: TagSuggestion['reason'], score: number) => {
    const key = tag.toLowerCase()
    if (!tag || tag.length > maxTagLength || have.has(key)) return
    const current = found.get(key)
    if (!current || current.score < score) found.set(key, { tag, reason, score })
  }

  // 1. Document types are the most useful tags: they are strong signals and few false positives.
  for (const [tag, patterns] of DOCUMENT_TYPES) {
    if (patterns.some((p) => p.test(flat))) add(tag, 'document type', 100)
  }

  // 2. Frequent words (weighted up when they appear in the heading, the first lines).
  const lines = source.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  const heading = new Set(tokens(lines.slice(0, 3).join(' ')))
  const counts = new Map<string, number>()
  for (const word of tokens(source)) counts.set(word, (counts.get(word) ?? 0) + 1)
  for (const [word, count] of counts) {
    const inHeading = heading.has(word)
    if (count < 2 && !inHeading) continue
    // Words that appear once even in a heading are weak when the text is long.
    if (count < 2 && flat.length > 400) continue
    add(word, inHeading ? 'heading' : 'frequent word', count * (inHeading ? 3 : 1))
  }

  return [...found.values()].sort((a, b) => b.score - a.score || a.tag.localeCompare(b.tag)).slice(0, max)
}
