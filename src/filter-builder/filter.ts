interface Common {
  /** The name of the value in a row. */
  key: string
  /** What people call it. */
  label: string
}
export interface FilterTextField extends Common {
  type: 'text'
}
export interface FilterNumberField extends Common {
  type: 'number'
}
export interface FilterDateField extends Common {
  type: 'date'
}
export interface FilterBooleanField extends Common {
  type: 'boolean'
}
export interface FilterChoiceField extends Common {
  type: 'choice'
  options: readonly { value: string; label: string }[]
}
export type FilterField =
  FilterTextField | FilterNumberField | FilterDateField | FilterBooleanField | FilterChoiceField

/** What can be asked of each type. The first one is where a new rule starts. */
export const OPERATORS = {
  text: ['contains', 'not-contains', 'is', 'is-not', 'starts-with', 'ends-with', 'empty', 'filled'],
  number: ['is', 'is-not', 'more-than', 'at-least', 'less-than', 'at-most', 'empty', 'filled'],
  date: ['on', 'before', 'after', 'empty', 'filled'],
  choice: ['is', 'is-not', 'empty', 'filled'],
  boolean: ['yes', 'no'],
} as const

export type FilterFieldType = keyof typeof OPERATORS
export type FilterOperator<T extends FilterFieldType = FilterFieldType> =
  (typeof OPERATORS)[T][number]

type ValueOf<F extends FilterField> = F extends { options: readonly { value: infer V }[] }
  ? V
  : F extends FilterNumberField
    ? number
    : F extends FilterBooleanField
      ? never
      : string

/**
 * One question about one field. A date is a day, such as `2026-03-14`. Without a `value` that it
 * needs, a rule is not finished, and is left out.
 */
export type FilterRule<F extends FilterField = FilterField> = F extends FilterField
  ? { field: F['key']; operator: FilterOperator<F['type']>; value?: ValueOf<F> | undefined }
  : never

/** Rules that belong together. There are no groups in a group. */
export interface FilterGroup<F extends FilterField = FilterField> {
  match: 'all' | 'any'
  rules: readonly FilterRule<F>[]
}

/** Plain data, to keep in an address or a database. */
export interface Filter<F extends FilterField = FilterField> {
  match: 'all' | 'any'
  rules: readonly (FilterRule<F> | FilterGroup<F>)[]
}

/** Any rule, for code that does not know the fields. */
export interface LooseRule {
  field: string
  operator: string
  value?: unknown
}
export interface LooseGroup {
  match: 'all' | 'any'
  rules: LooseRule[]
}
export interface LooseFilter {
  match: 'all' | 'any'
  rules: (LooseRule | LooseGroup)[]
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null
export const isGroup = (item: LooseRule | LooseGroup): item is LooseGroup => 'rules' in item

const partsOf = (value: unknown): Record<string, unknown>[] =>
  isObject(value) && Array.isArray(value.rules) ? value.rules.filter(isObject) : []
const matchOf = (value: unknown) => (isObject(value) && value.match === 'any' ? 'any' : 'all')
const isRule = (part: Record<string, unknown>): part is Record<string, unknown> & LooseRule =>
  !('rules' in part) && typeof part.field === 'string' && typeof part.operator === 'string'

/** What a filter has to say, whatever it is: an old one can come from an address or a database. */
export function readFilter(value: unknown): LooseFilter {
  return {
    match: matchOf(value),
    rules: partsOf(value).flatMap((part): (LooseRule | LooseGroup)[] =>
      isRule(part)
        ? [part]
        : 'rules' in part
          ? [{ match: matchOf(part), rules: partsOf(part).filter(isRule) }]
          : [],
    ),
  }
}

const NEEDS_NOTHING = new Set(['empty', 'filled', 'yes', 'no'])
export const needsValue = (operator: string) => !NEEDS_NOTHING.has(operator)

/** The type that a rule asks about, or null if there is no such field or question. */
function typeOf({ field, operator, value }: LooseRule, fields?: readonly FilterField[]) {
  const can = (type: FilterFieldType) => (OPERATORS[type] as readonly string[]).includes(operator)
  if (fields) {
    const type = fields.find(({ key }) => key === field)?.type
    return type && can(type) ? type : null
  }
  if (typeof value === 'number' && can('number')) return 'number'
  return (['text', 'number', 'date', 'boolean'] as const).find(can) ?? null
}

/** The type of a rule that counts. Null for one that is not finished or asks something unknown. */
export function askedType(rule: LooseRule, fields?: readonly FilterField[]) {
  const type = typeOf(rule, fields)
  if (!type || !needsValue(rule.operator)) return type
  const { value } = rule
  if (type === 'number') return typeof value === 'number' && Number.isFinite(value) ? type : null
  if (typeof value !== 'string' || value.trim() === '') return null
  return type === 'date' && dayOf(value) === null ? null : type
}

const two = (n: number) => String(n).padStart(2, '0')

/**
 * The day of a `Date`, a time in milliseconds or a text, as `2026-03-14`. A text without a time is
 * that day everywhere. Everything else is the day it is where this runs.
 */
export function dayOf(value: unknown): string | null {
  const day = typeof value === 'string' ? /^(\d{4})-(\d\d)-(\d\d)$/.exec(value.trim()) : null
  const date = day
    ? new Date(Number(day[1]), Number(day[2]) - 1, Number(day[3]))
    : value instanceof Date
      ? value
      : typeof value === 'number' || (typeof value === 'string' && value.trim() !== '')
        ? new Date(value)
        : null
  if (!date || Number.isNaN(date.getTime())) return null
  const year = String(date.getFullYear()).padStart(4, '0')
  const text = `${year}-${two(date.getMonth() + 1)}-${two(date.getDate())}`
  // The 31st of February is no day.
  return day && text !== day[0] ? null : text
}

const isMissing = (value: unknown) =>
  value === undefined ||
  value === null ||
  (typeof value === 'string' && value.trim() === '') ||
  (typeof value === 'number' && Number.isNaN(value)) ||
  (value instanceof Date && Number.isNaN(value.getTime())) ||
  (Array.isArray(value) && value.length === 0)

const fold = (value: unknown) => String(value).normalize('NFC').trim().toLowerCase()

function compare(operator: string, own: unknown, value: unknown, type: FilterFieldType): boolean {
  switch (type) {
    case 'number': {
      const [a, b] = [Number(own), Number(value)]
      if (operator === 'is') return a === b
      if (operator === 'is-not') return a !== b
      if (operator === 'more-than') return a > b
      if (operator === 'at-least') return a >= b
      if (operator === 'less-than') return a < b
      return a <= b
    }
    case 'date': {
      const [a, b] = [dayOf(own), dayOf(value)]
      if (a === null || b === null) return false
      return operator === 'on' ? a === b : operator === 'before' ? a < b : a > b
    }
    case 'choice':
      return (String(own) === value) === (operator === 'is')
    default: {
      const [a, b] = [fold(own), fold(value)]
      if (operator === 'is') return a === b
      if (operator === 'is-not') return a !== b
      if (operator === 'starts-with') return a.startsWith(b)
      if (operator === 'ends-with') return a.endsWith(b)
      return a.includes(b) === (operator === 'contains')
    }
  }
}

/** Null for a rule that does not count. */
function ask(row: unknown, rule: LooseRule, fields?: readonly FilterField[]): boolean | null {
  const type = askedType(rule, fields)
  if (!type) return null
  const { field, operator, value } = rule
  const own = isObject(row) ? row[field] : undefined
  if (operator === 'yes') return own === true
  if (operator === 'no') return own !== true
  const missing = isMissing(own)
  if (operator === 'empty') return missing
  if (operator === 'filled') return !missing
  // Nothing is not "failed", and does not contain anything.
  if (missing) return operator === 'is-not' || operator === 'not-contains'
  return compare(operator, own, value, type)
}

function join(match: 'all' | 'any', answers: (boolean | null)[]): boolean | null {
  const said = answers.filter((answer) => answer !== null)
  if (said.length === 0) return null
  return match === 'any' ? said.includes(true) : !said.includes(false)
}

/**
 * Whether a row passes a filter. It is only a function, so a server can use it too.
 *
 * A rule that is not finished is left out, and a filter without rules lets everything through. A
 * row without a value passes "is not", "does not contain", "is empty" and "is no", and nothing else.
 * Text is compared without regard to capitals, and dates by their day.
 *
 * With `fields`, rules about a field that is not there any more are left out as well, and a choice
 * is compared exactly. Give the same ones as to the `FilterBuilder`, so that both agree.
 */
export function matchesFilter(
  row: unknown,
  filter: Filter | null | undefined,
  fields?: readonly FilterField[],
): boolean {
  const { match, rules } = readFilter(filter)
  const answers = rules.map((item) =>
    isGroup(item)
      ? join(
          item.match,
          item.rules.map((rule) => ask(row, rule, fields)),
        )
      : ask(row, item, fields),
  )
  return join(match, answers) ?? true
}
