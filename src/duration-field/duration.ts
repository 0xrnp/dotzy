import { knownLocale } from '../look/known-locale'

export type DurationUnit = 'days' | 'hours' | 'minutes' | 'seconds'

export interface DurationOptions {
  /** The units to use. Hours and minutes when left out. */
  units?: readonly DurationUnit[] | undefined
  /** Whose words and signs, such as `en-IN`. Those of the computer when left out. */
  locale?: string | undefined
}

export interface ReadDurationOptions extends DurationOptions {
  /** What a number without a unit counts. Minutes, or the smallest of `units` without them. */
  bareUnit?: DurationUnit | undefined
}

export interface WriteDurationOptions extends DurationOptions {
  /** How long the words are: `1h 30m`, `1 hr, 30 mins` or `1 hour, 30 minutes`. */
  display?: 'narrow' | 'short' | 'long' | undefined
}

/** Where in a text a unit stands, with its number. */
export interface Part {
  unit: DurationUnit
  from: number
  to: number
}

/** In seconds. */
export const SIZE = { days: 86_400, hours: 3600, minutes: 60, seconds: 1 } as const
const ALL = ['days', 'hours', 'minutes', 'seconds'] as const
const NAMES = { days: 'day', hours: 'hour', minutes: 'minute', seconds: 'second' } as const
const WIDTHS = ['narrow', 'short', 'long'] as const
/** Between them they use every plural form that a language has. */
const COUNTS = [1, 2, 3, 5, 6, 11, 20, 21, 100, 0.5]
/** Understood everywhere, unless the language means something else by them. */
const ENGLISH: Readonly<Record<DurationUnit, string>> = {
  days: 'd day days',
  hours: 'h hr hrs hour hours',
  minutes: 'm min mins minute minutes',
  seconds: 's sec secs second seconds',
}

/** From the largest to the smallest. */
export function unitsOf(units: readonly DurationUnit[] | undefined): DurationUnit[] {
  const known = ALL.filter((unit) => units?.includes(unit))
  return known.length > 0 ? known : ['hours', 'minutes']
}
export const leastOf = (units: readonly DurationUnit[] | undefined): DurationUnit =>
  unitsOf(units).at(-1) ?? 'minutes'

const number = (
  locale: string | undefined,
  unit: DurationUnit,
  unitDisplay: (typeof WIDTHS)[number],
) =>
  new Intl.NumberFormat(locale, {
    style: 'unit',
    unit: NAMES[unit],
    unitDisplay,
    useGrouping: false,
    maximumFractionDigits: 2,
  })

interface Word {
  /** Without one it only joins the others, such as "and". */
  unit?: DurationUnit
  /** Some languages have one word for two hours, and write no number. */
  count?: number
}
interface Language {
  words: Map<string, Word>
  longest: number
  /** Digits and the decimal sign, where they are not the usual ones. */
  signs: Map<string, string>
  group: string
}

/** Small letters and usual digits, and where each of them was in the text. */
function plain(text: string, signs: Language['signs']): { text: string; places: number[] } {
  const places: number[] = []
  let out = ''
  let at = 0
  for (const letter of text) {
    // Marks that only set the direction of the text are not a part of it.
    const now = /[\u200e\u200f\u061c\u2066-\u2069]/.test(letter)
      ? ''
      : (signs.get(letter) ?? letter.normalize('NFKC').toLowerCase())
    for (let i = 0; i < now.length; i++) places.push(at)
    out += now
    at += letter.length
  }
  places.push(at)
  return { text: out, places }
}

const languages = new Map<string, Language>()

function languageOf(locale: string | undefined): Language {
  const known = languages.get(locale ?? '')
  if (known) return known
  const signs = new Map<string, string>()
  const digits = new Intl.NumberFormat(locale, { useGrouping: false })
  for (let digit = 0; digit < 10; digit++) signs.set(digits.format(digit), String(digit))
  const example = new Intl.NumberFormat(locale).formatToParts(12_345.5)
  const sign = (type: 'decimal' | 'group') => example.find((part) => part.type === type)?.value
  const decimal = sign('decimal') ?? '.'
  if (decimal !== ',') signs.set(decimal, '.')

  const words = new Map<string, Word>()
  const add = (written: string, word: Word) => {
    const text = plain(written, signs).text.trim()
    // With and without the point of an abbreviation.
    for (const one of [text, text.replace(/\.$/, '')])
      if (one && !words.has(one)) words.set(one, word)
  }
  for (const width of WIDTHS)
    for (const unit of ALL)
      for (const count of COUNTS) {
        const parts = number(locale, unit, width).formatToParts(count)
        const written = parts.filter(({ type }) => type === 'unit').map(({ value }) => value)
        const counted = parts.some(({ type }) => type === 'integer')
        add(written.join(''), counted ? { unit } : { unit, count })
      }
  for (const unit of ALL) for (const word of ENGLISH[unit].split(' ')) add(word, { unit })
  for (const style of WIDTHS) {
    const list = new Intl.ListFormat(locale, { type: 'unit', style })
    // Two things are joined by another word than three in some languages.
    const literals = [
      ['1', '2'],
      ['1', '2', '3'],
    ]
      .flatMap((things) => list.formatToParts(things))
      .filter(({ type }) => type === 'literal')
    for (const { value } of literals) for (const word of value.split(/\s+/)) add(word, {})
  }
  for (const word of [',', ';', '&', '+', 'and']) add(word, {})

  const language = {
    words,
    longest: Math.max(...[...words.keys()].map((word) => word.length)),
    signs,
    group: sign('group') ?? '',
  }
  languages.set(locale ?? '', language)
  return language
}

function numberOf(text: string, group: string): number {
  // "1,500" is a thousand and a half in one language, and one and a half in another.
  const whole =
    (group === ',' || group === '.') && !text.startsWith('0')
      ? text.replace(group === ',' ? /,(?=\d{3}(?!\d))/g : /\.(?=\d{3}(?!\d))/g, '')
      : text
  return Number(whole.replace(',', '.'))
}

type Token = { from: number; to: number } & ({ number: number } | Word)

function tokensOf(text: string, { words, longest, group }: Language): Token[] | null {
  const tokens: Token[] = []
  const digits = /\d+(?:[.,]\d+)*|\.\d+/y
  let at = 0
  while (at < text.length) {
    if (/\s/.test(text[at] ?? '')) {
      at++
      continue
    }
    digits.lastIndex = at
    const [found] = digits.exec(text) ?? []
    if (found) {
      tokens.push({ from: at, to: at + found.length, number: numberOf(found, group) })
      at += found.length
      continue
    }
    let size = Math.min(longest, text.length - at)
    while (size > 0 && !words.has(text.slice(at, at + size))) size--
    const word = words.get(text.slice(at, at + size))
    if (!word) return null
    // The point of an abbreviation, whether or not it belongs there.
    if (word.unit && text[at + size] === '.') size++
    if (word.unit) tokens.push({ from: at, to: at + size, ...word })
    at += size
  }
  return tokens
}

/** What was typed: how long it is, and where in it which unit stands. `null` if it is not clear. */
export function understand(
  written: string,
  { units, locale, bareUnit }: ReadDurationOptions = {},
): { seconds: number; parts: Part[] } | null {
  // Nobody types more than this, but anything can be pasted.
  if (written.length > 200) return null
  const language = languageOf(knownLocale(locale))
  const { text, places } = plain(written, language.signs)
  const shown = unitsOf(units)
  const counts: (Part & { count: number })[] = []
  const add = (unit: DurationUnit | undefined, count: number, from: number, to: number) => {
    if (!unit || !Number.isFinite(count) || counts.some((one) => one.unit === unit)) return false
    counts.push({ unit, count, from: places[from] ?? 0, to: places[to] ?? written.length })
    return true
  }

  if (/^\s*\d+(?::\d{1,2}){1,2}\s*$/.test(text)) {
    // As on a clock: with two numbers the first are hours, if there are hours here.
    const numbers = [...text.matchAll(/\d+/g)]
    const first = numbers.length === 3 || shown.includes('hours') ? 1 : 2
    for (const [i, { 0: digits, index }] of numbers.entries()) {
      if (i > 0 && Number(digits) > 59) return null
      if (!add(ALL[first + i], Number(digits), index, index + digits.length)) return null
    }
  } else {
    const tokens = tokensOf(text, language)
    if (!tokens?.length) return null
    // A few languages, such as Swahili, write the unit first.
    const [head] = tokens
    const unitFirst = head !== undefined && !('number' in head) && head.count === undefined
    for (let i = 0; i < tokens.length; i++) {
      const one = tokens[i]
      const other = tokens[i + 1]
      if (!one) return null
      if (!('number' in one)) {
        if (one.count !== undefined && !(unitFirst && other && 'number' in other)) {
          if (!add(one.unit, one.count, one.from, one.to)) return null
        } else {
          if (!other || !('number' in other)) return null
          if (!add(one.unit, other.number, one.from, other.to)) return null
          i++
        }
      } else if (other && !('number' in other)) {
        if (!add(other.unit, one.number, one.from, other.to)) return null
        i++
      } else {
        if (other) return null
        // The last one of "1h 30" counts what comes after hours.
        const before = counts.at(-1)
        const usual = shown.includes('minutes') ? 'minutes' : shown.at(-1)
        const unit = before ? ALL[ALL.indexOf(before.unit) + 1] : (bareUnit ?? usual)
        if (!add(unit, one.number, one.from, one.to)) return null
      }
    }
  }

  const least = SIZE[leastOf(units)]
  const sum = counts.reduce((all, { unit, count }) => all + count * SIZE[unit], 0)
  const seconds = Math.round(sum / least) * least
  return Number.isSafeInteger(seconds) ? { seconds, parts: counts } : null
}

/**
 * Text and the place of each unit in it. `keep` is written also when there is none of it.
 *
 * It is put together as `Intl.DurationFormat` does it, from numbers with units and a list of them,
 * because a server or browser without `DurationFormat` would write something else than one with it.
 */
export function spell(
  seconds: number,
  { units, locale, display = 'narrow' }: WriteDurationOptions = {},
  keep?: DurationUnit,
): { text: string; parts: Part[] } {
  if (!Number.isFinite(seconds)) return { text: '', parts: [] }
  const language = knownLocale(locale)
  const least = leastOf(units)
  let left = Math.round((Math.abs(seconds) / SIZE[least]) * 100) / 100
  const counts = unitsOf(units).map((unit) => {
    const size = SIZE[unit] / SIZE[least]
    const count = unit === least ? left : Math.floor(left / size)
    left -= count * size
    return { unit, count }
  })
  const some = counts.filter(({ unit, count }) => count >= 0.005 || unit === keep)
  const used = some.length > 0 ? some : [{ unit: least, count: 0 }]
  const texts = used.map(({ unit, count }, i) =>
    number(language, unit, display).format(i === 0 && seconds < 0 && count > 0 ? -count : count),
  )
  const parts: Part[] = []
  let text = ''
  const list = new Intl.ListFormat(language, { type: 'unit', style: display })
  for (const { type, value } of list.formatToParts(texts)) {
    const unit = used[parts.length]?.unit
    if (type === 'element' && unit)
      parts.push({ unit, from: text.length, to: text.length + value.length })
    text += value
  }
  return { text, parts }
}

/**
 * Seconds from a text such as "1h 30m", "90", "1:30" or "1.5h", or `null` if it is not clear.
 * English and the language of `locale` are understood. What is less than the smallest of `units`
 * is rounded.
 */
export function readDuration(text: string, options?: ReadDurationOptions): number | null {
  return understand(text, options)?.seconds ?? null
}

/**
 * Writes seconds, such as "1h 30m" for 5400. `readDuration` reads it back. Less than nothing gets a
 * minus, which `readDuration` does not take.
 */
export function writeDuration(seconds: number, options?: WriteDurationOptions): string {
  return spell(seconds, options).text
}

export interface Limits {
  min?: number | undefined
  max?: number | undefined
  /** In seconds, counted from `min`. */
  step?: number | undefined
}

const startOf = ({ min = 0 }: Limits) => (Number.isFinite(min) ? min : 0)
const stepOf = ({ step = 0 }: Limits) => (step > 0 && Number.isFinite(step) ? step : undefined)

export function onStep(seconds: number, limits: Limits): boolean {
  const step = stepOf(limits)
  return step === undefined || (seconds - startOf(limits)) % step === 0
}

/** One more or one less of a unit, on the steps and within the limits. */
export function stepBy(seconds: number, unit: DurationUnit, way: 1 | -1, limits: Limits): number {
  const { max = Number.POSITIVE_INFINITY } = limits
  const start = startOf(limits)
  const step = stepOf(limits)
  let next = seconds + way * (step ? Math.ceil(SIZE[unit] / step) * step : SIZE[unit])
  let last = max
  if (step) {
    const round = way > 0 ? Math.floor : Math.ceil
    next = start + round((next - start) / step) * step
    last = start + Math.floor((max - start) / step) * step
  }
  return Math.max(start, Number.isNaN(last) ? next : Math.min(last, next))
}
