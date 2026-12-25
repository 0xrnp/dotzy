/** More than this is cut off, so that no answer of a tool can stop the page. */
const MOST = 200_000
const DEEPEST = 40
const CUT = '\n… cut off here'

interface Page {
  text: string
  /** The objects around the one being written, to notice a circle. */
  inside: Set<object>
  /** Something of it is not in the text. */
  lacks: boolean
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

const isBytes = (value: unknown): value is ArrayBuffer | ArrayBufferView =>
  value instanceof ArrayBuffer || ArrayBuffer.isView(value)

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
  if (isBytes(value)) return `[${value.byteLength} bytes]`
  return null
}

function write(page: Page, value: unknown, depth: number): void {
  const word = brief(value)
  if (word !== null || typeof value !== 'object' || value === null) {
    if (typeof value === 'function' || isBytes(value)) page.lacks = true
    put(page, word ?? '')
    return
  }
  if (page.inside.has(value) || depth > DEEPEST) {
    if (depth > DEEPEST) page.lacks = true
    put(page, depth > DEEPEST ? '[more inside]' : '[the same as above]')
    return
  }
  page.inside.add(value)
  const next = (item: unknown) => write(page, item, depth + 1)
  const pair = ([key, item]: readonly [unknown, unknown]) => {
    const isObject = typeof key === 'object' && key !== null
    if (isObject) page.lacks = true
    next(isObject ? String(key) : key)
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
        page.lacks = true
        put(page, '[could not be read]')
        return
      }
      next(item)
    })
  }
  page.inside.delete(value)
}

export interface Written {
  text: string
  /** Laid out like JSON, so it can be coloured as such. */
  json: boolean
  /** Everything that is in the value is in the text too. */
  isWhole: boolean
}

/** An object as text, laid out like JSON. For anything a tool can take or give, without fail. */
function layOut(value: unknown): Written {
  const page: Page = { text: '', inside: new Set(), lacks: false }
  try {
    write(page, value, 0)
    return { text: page.text, json: true, isWhole: !page.lacks }
  } catch (error) {
    const text =
      error instanceof Full ? page.text.slice(0, MOST) + CUT : `${page.text}[could not be read]`
    return { text, json: true, isWhole: false }
  }
}

const TOKEN = /"[^"\\]*(?:\\.[^"\\]*)*"|[[\]{},:]|[^\s"[\]{},:]+/g

/**
 * The same for JSON that comes as text. It is never made into an object, which would forget the
 * first of two values with one name, and the last digits of a long number.
 */
function layOutText(json: string): string {
  const page: Page = { text: '', inside: new Set(), lacks: false }
  let depth = 0
  let before = ''
  for (const [token] of json.matchAll(TOKEN)) {
    const isEnd = token === ']' || token === '}'
    if (isEnd) depth--
    const isFirst = before === '[' || before === '{'
    if (before === ',' || (isFirst ? !isEnd : isEnd)) put(page, `\n${'  '.repeat(depth)}`)
    // Many tools write every letter that is not English as a number, which nobody can read.
    put(page, token.startsWith('"') ? JSON.stringify(JSON.parse(token)) : token)
    if (token === ':') put(page, ' ')
    if (token === '[' || token === '{') depth++
    before = token
  }
  return page.text
}

export function written(value: unknown): Written {
  if (typeof value !== 'string') return layOut(value)
  // Tools and models pass objects on as JSON in one line.
  const closed = /^\s*[[{]/.test(value) && ']}'.includes(value.trimEnd().slice(-1))
  if (closed && value.length <= MOST) {
    try {
      JSON.parse(value)
      return { text: layOutText(value), json: true, isWhole: true }
    } catch {
      // Something else that starts and ends this way, half of it while it streams in, or too long.
    }
  }
  return { text: value, json: false, isWhole: true }
}

/** The first lines, or the first part of one that is very long. */
export function start(text: string, lines: number, characters: number): string {
  let end = -1
  for (let i = 0; i < lines; i++) {
    end = text.indexOf('\n', end + 1)
    if (end < 0) break
  }
  const some = end < 0 ? text : text.slice(0, end)
  // Not in the middle of a character that takes two places.
  return some.length > characters ? some.slice(0, characters).replace(/[\uD800-\uDBFF]$/, '') : some
}

export function countLines(text: string): number {
  let count = 1
  for (let at = text.indexOf('\n'); at >= 0; at = text.indexOf('\n', at + 1)) count++
  return count
}
