/** More than this is cut off, so that no answer of a tool can stop the page. */
const MOST = 200_000
const DEEPEST = 40
const CUT = '\n… cut off here'

interface Page {
  text: string
  /** The objects around the one being written, to notice a circle. */
  inside: Set<object>
}

class Full extends Error {}

function put(page: Page, text: string) {
  page.text += text
  if (page.text.length > MOST) throw new Full()
}

function list<T>(
  page: Page,
  items: Iterable<T>,
  ends: string,
  depth: number,
  each: (item: T) => void,
) {
  const pad = '  '.repeat(depth)
  let first = true
  put(page, ends.charAt(0))
  for (const item of items) {
    put(page, `${first ? '' : ','}\n${pad}  `)
    first = false
    each(item)
  }
  put(page, first ? ends.charAt(1) : `\n${pad}${ends.charAt(1)}`)
}

/** What needs one word only. */
function brief(value: unknown): string | null {
  if (typeof value === 'string') return JSON.stringify(value.slice(0, MOST + 1))
  if (typeof value === 'function') return `[function ${value.name}]`
  // `String`, because NaN, undefined or a symbol has no JSON.
  if (typeof value !== 'object' || value === null) return String(value)
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? 'Invalid Date' : `"${value.toISOString()}"`
  }
  if (value instanceof Error) return `${value.name}: ${value.message}`
  if (value instanceof URL || value instanceof RegExp) return `"${value}"`
  if (value instanceof ArrayBuffer || ArrayBuffer.isView(value))
    return `[${value.byteLength} bytes]`
  return null
}

function write(page: Page, value: unknown, depth: number): void {
  const word = brief(value)
  if (word !== null || typeof value !== 'object' || value === null) {
    put(page, word ?? '')
    return
  }
  if (page.inside.has(value) || depth > DEEPEST) {
    put(page, depth > DEEPEST ? '[more inside]' : '[the same as above]')
    return
  }
  page.inside.add(value)
  const next = (item: unknown) => write(page, item, depth + 1)
  const pair = ([key, item]: readonly [unknown, unknown]) => {
    next(typeof key === 'object' ? String(key) : key)
    put(page, ': ')
    next(item)
  }
  if (Array.isArray(value)) list(page, value, '[]', depth, next)
  else if (value instanceof Set) list(page, value, '[]', depth, next)
  else if (value instanceof Map) list(page, value, '{}', depth, pair)
  else {
    list(page, Object.keys(value), '{}', depth, (key) => {
      put(page, `${JSON.stringify(key)}: `)
      let item: unknown
      try {
        item = Reflect.get(value, key)
      } catch {
        put(page, '[could not be read]')
        return
      }
      next(item)
    })
  }
  page.inside.delete(value)
}

/** An object as text, laid out like JSON. For anything a tool can take or give, without fail. */
function layOut(value: unknown): string {
  const page: Page = { text: '', inside: new Set() }
  try {
    write(page, value, 0)
    return page.text
  } catch (error) {
    if (error instanceof Full) return page.text.slice(0, MOST) + CUT
    return `${page.text}[could not be read]`
  }
}

/** A number this long would lose its last digits on the way through `JSON.parse`. */
const LONG_NUMBER = /\d{16}/

export interface Written {
  text: string
  /** Laid out like JSON, so it can be coloured as such. */
  json: boolean
}

export function written(value: unknown): Written {
  if (typeof value !== 'string') return { text: layOut(value), json: true }
  // Tools and models pass objects on as JSON in one line.
  const closed = /^\s*[[{]/.test(value) && ']}'.includes(value.trimEnd().slice(-1))
  if (closed && value.length <= MOST && !LONG_NUMBER.test(value)) {
    try {
      return { text: layOut(JSON.parse(value)), json: true }
    } catch {
      // Something else that starts and ends this way, or half of it while it streams in.
    }
  }
  return { text: value, json: false }
}

/** The first lines, or the first part of one that is very long. */
export function start(text: string, lines: number, characters: number): string {
  let end = -1
  for (let i = 0; i < lines; i++) {
    end = text.indexOf('\n', end + 1)
    if (end < 0) break
  }
  const some = end < 0 ? text : text.slice(0, end)
  return some.length > characters ? some.slice(0, characters) : some
}

export function countLines(text: string): number {
  let count = 1
  for (let at = text.indexOf('\n'); at >= 0; at = text.indexOf('\n', at + 1)) count++
  return count
}
