export type JsonKind =
  | 'object'
  | 'array'
  /** A part of a long array or object. */
  | 'range'
  | 'string'
  | 'number'
  | 'boolean'
  | 'null'
  /** An object that contains itself. */
  | 'circle'
  /** Not JSON, such as `undefined`, a function or an error. */
  | 'other'

export interface JsonNode {
  /** Unlike any other in the same value, also when the value changes. */
  id: string
  /** Its name in an object or its place in an array. Nothing for the whole and for a range. */
  name: string | number | null
  value: unknown
  kind: JsonKind
  parent: JsonNode | null
  /** The whole is 1. */
  level: number
  /** Its place among those beside it, from 1. */
  position: number
  siblings: number
  /** What is in it, for a range: the part of its parent from `start`. */
  start: number
  size: number
}

export type JsonPath = readonly (string | number)[]

/** More than this below each other is cut into ranges. */
const CUT = 100
/** A longer text is cut, and opens like an object. */
export const LONG = 180

const keysOf = new WeakMap<object, readonly string[]>()
function keys(value: object): readonly string[] {
  const known = keysOf.get(value) ?? Object.keys(value)
  keysOf.set(value, known)
  return known
}

const listOf = new WeakMap<object, object>()
/** JSON would write these as `{}`. An error that says no more than its message stays an error. */
function listed(value: unknown): unknown {
  if (typeof value !== 'object' || value === null) return value
  const known = listOf.get(value)
  if (known) return known
  let list: object = value
  if (value instanceof Map || value instanceof Set) list = Array.from<unknown>(value)
  else if (value instanceof Error && keys(value).length > 0) {
    list = Object.assign({ message: value.message }, value)
  }
  // The same list each time, or something that contains itself would have no end.
  if (list !== value) listOf.set(value, list)
  return list
}

/** Like `JSON.stringify`, for more kinds of values. Throws for what contains itself. */
export const writeJson = (value: unknown, space?: number): string | undefined =>
  JSON.stringify(
    value,
    (_, one: unknown) => {
      const list = listed(one)
      return typeof list === 'bigint' || list instanceof Error ? String(list) : list
    },
    space,
  )

/** What JSON makes of a value: a date is a text in it. The error, when it cannot be read. */
function plain(read: () => unknown): unknown {
  try {
    const value = read()
    const writes = typeof value === 'object' && value !== null && 'toJSON' in value
    return listed(writes && typeof value.toJSON === 'function' ? value.toJSON() : value)
  } catch (error) {
    return error
  }
}

function kindOf(value: unknown, parent: JsonNode | null): JsonKind {
  if (value === null) return 'null'
  if (value instanceof Error) return 'other'
  if (Array.isArray(value) || typeof value === 'object') {
    for (let up = parent; up; up = up.parent) if (up.value === value) return 'circle'
    return Array.isArray(value) ? 'array' : 'object'
  }
  const type = typeof value
  return type === 'string' || type === 'number' || type === 'boolean' ? type : 'other'
}

function makeNode(
  read: () => unknown,
  name: string | number | null,
  parent: JsonNode | null,
  position: number,
  siblings: number,
): JsonNode {
  const value = plain(read)
  const kind = kindOf(value, parent)
  const size =
    kind === 'array' && Array.isArray(value)
      ? value.length
      : kind === 'object' && typeof value === 'object' && value !== null
        ? keys(value).length
        : 0
  const step = String(name).replaceAll('~', '~0').replaceAll('/', '~1')
  // A range does not count, so that something keeps its id when the list around it grows.
  const id = parent ? `${placeOf(parent).id}/${step}` : ''
  const level = parent ? parent.level + 1 : 1
  return { id, name, value, kind, parent, level, position, siblings, start: 0, size }
}

/** The object or array that something is in. */
const placeOf = (node: JsonNode): JsonNode =>
  node.kind === 'range' && node.parent ? placeOf(node.parent) : node

export const isLong = ({ kind, value }: JsonNode) =>
  kind === 'string' && typeof value === 'string' && value.length > LONG

export const opens = (node: JsonNode) => node.size > 0 || isLong(node)

export function childrenOf(node: JsonNode): JsonNode[] {
  const { value, start, size } = node
  if (size === 0 || typeof value !== 'object' || value === null) return []
  if (size > CUT) {
    let step = CUT
    while (size / step > CUT) step *= CUT
    const count = Math.ceil(size / step)
    return Array.from({ length: count }, (_, i) => ({
      ...node,
      id: `${placeOf(node).id}\0${start + i * step} ${step}`,
      name: null,
      kind: 'range',
      parent: node,
      level: node.level + 1,
      position: i + 1,
      siblings: count,
      start: start + i * step,
      size: Math.min(step, size - i * step),
    }))
  }
  if (Array.isArray(value)) {
    // Not `map`, which leaves out the holes of an array.
    return Array.from({ length: size }, (_, i) =>
      makeNode(() => value[start + i], start + i, node, i + 1, size),
    )
  }
  return keys(value)
    .slice(start, start + size)
    .map((key, i) => makeNode(() => Reflect.get(value, key), key, node, i + 1, size))
}

/** Goes through a value from top to bottom. `into` says whether to go into something. */
function* walk(value: unknown, into: (node: JsonNode) => boolean): Generator<JsonNode> {
  // A stack of its own, because a value can be nested deeper than functions can.
  const waiting = [makeNode(() => value, null, null, 1, 1)]
  for (let node = waiting.pop(); node; node = waiting.pop()) {
    yield node
    if (node.size > 0 && into(node)) waiting.push(...childrenOf(node).reverse())
  }
}

export const visibleNodes = (value: unknown, isOpen: (node: JsonNode) => boolean): JsonNode[] => [
  ...walk(value, isOpen),
]

/** A value in one line. */
export function textOf({ kind, value }: JsonNode): string {
  if (kind === 'string') return JSON.stringify(value)
  if (kind === 'other' && typeof value === 'function') return 'function'
  return String(value)
}

/** Everything with a text in its name or its value, also in what is closed. */
export const findNodes = (value: unknown, text: string): JsonNode[] =>
  [...walk(value, () => true)].filter((node) => {
    if (typeof node.name === 'string' && node.name.toLowerCase().includes(text)) return true
    if (node.kind === 'string') return String(node.value).toLowerCase().includes(text)
    return node.size === 0 && node.kind !== 'range' && textOf(node).toLowerCase().includes(text)
  })

export function pathOf(node: JsonNode): JsonPath {
  const path: (string | number)[] = []
  for (let at: JsonNode | null = node; at; at = at.parent)
    if (at.name !== null) path.unshift(at.name)
  return path
}

const NAME = /^[\p{L}_$][\p{L}\p{N}_$]*$/u

/** Such as `$.users[0]["full name"]`. */
export const writePath = (path: JsonPath): string =>
  path.reduce<string>(
    (text, step) =>
      typeof step === 'number'
        ? `${text}[${step}]`
        : NAME.test(step)
          ? `${text}.${step}`
          : `${text}[${JSON.stringify(step)}]`,
    '$',
  )

/** The first and the last name in a range. */
export function endsOf({ value, start, size }: JsonNode): [string | number, string | number] {
  const last = start + size - 1
  if (Array.isArray(value) || typeof value !== 'object' || value === null) return [start, last]
  const names = keys(value)
  return [names[start] ?? '', names[last] ?? '']
}

/** What is copied. A text without its quotes, because it is mostly pasted somewhere as a text. */
export function writeValue({ kind, value, start, size }: JsonNode): string {
  if (typeof value === 'string') return value
  if (kind === 'other') return String(value)
  let part = value
  if (kind === 'range' && Array.isArray(value)) part = value.slice(start, start + size)
  else if (kind === 'range' && typeof value === 'object' && value !== null) {
    part = Object.fromEntries(Object.entries(value).slice(start, start + size))
  }
  return writeJson(part, 2) ?? String(part)
}

const SHORT = 24
const SOME = 8
/** The start of what is in something closed, such as `id: 7, name: "Ada", …`. */
export function previewOf(node: JsonNode): string {
  const parts: string[] = []
  let length = 0
  for (const child of childrenOf({ ...node, size: Math.min(node.size, SOME) })) {
    const inside = { object: '{…}', array: '[…]', range: '…', circle: '…' }[String(child.kind)]
    const text = inside ?? textOf(child)
    const cut = text.length > SHORT ? `${text.slice(0, SHORT)}…` : text
    const part = typeof child.name === 'string' ? `${child.name}: ${cut}` : cut
    if (length + part.length > 60) break
    parts.push(part)
    length += part.length + 2
  }
  if (parts.length < node.size) parts.push('…')
  return parts.join(', ')
}
