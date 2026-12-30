/** Why JavaScript refuses a pattern. */
export type RegexProblem =
  | 'group is not closed'
  | 'group is not opened'
  | 'group of no known kind'
  | 'class is not closed'
  | 'nothing to repeat'
  | 'repeats out of order'
  | 'range out of order'
  | 'range of more than letters'
  | 'sign needs a backslash'
  | 'escape is not known'
  | 'escape has no end'
  | 'name is not valid'
  | 'name is used twice'
  | 'group does not exist'
  | 'flag is not known'
  | 'refused'

export type RegexSet = 'digit' | 'notDigit' | 'word' | 'notWord' | 'space' | 'notSpace'
export type RegexEdge = 'start' | 'end' | 'wordEdge' | 'notWordEdge'
export type RegexGroup = 'capture' | 'plain' | 'ahead' | 'notAhead' | 'behind' | 'notBehind'

export type ClassItem =
  | { kind: 'char'; code: number }
  | { kind: 'range'; from: number; to: number }
  | { kind: 'set'; name: RegexSet }
  | { kind: 'property'; name: string; negated: boolean }

export type RegexPart =
  /** One or more characters that stand for themselves. */
  | { kind: 'text'; text: string }
  /** A character that can not be seen, such as a tab. */
  | { kind: 'code'; code: number }
  | { kind: 'any' }
  | { kind: 'set'; name: RegexSet }
  | { kind: 'property'; name: string; negated: boolean }
  | { kind: 'class'; negated: boolean; items: readonly ClassItem[] }
  | { kind: 'edge'; name: RegexEdge }
  /** The text of an earlier group once more. A number, or a name. */
  | { kind: 'again'; group: string }
  /** Something this parser does not know, as it is written. */
  | { kind: 'unknown'; raw: string }
  | {
      kind: 'group'
      group: RegexGroup
      number?: number | undefined
      name?: string | undefined
      /** Flags that count only in here, such as `i` or `-s`. */
      flags?: string | undefined
      ways: readonly RegexWay[]
    }
  | { kind: 'repeat'; least: number; most: number; lazy: boolean; part: RegexPart }

/** Parts that follow each other. */
export type RegexWay = readonly RegexPart[]

export interface ParsedRegex {
  /** Alternatives, one of which has to match. */
  ways: readonly RegexWay[]
  /** `at` counts from 0. */
  problem?: { kind: RegexProblem; at: number } | undefined
}

/** Groups inside of each other that are read. What is deeper is shown as it is written. */
export const DEEPEST = 60

const SETS: Readonly<Record<string, RegexSet>> = {
  d: 'digit',
  D: 'notDigit',
  w: 'word',
  W: 'notWord',
  s: 'space',
  S: 'notSpace',
}
const CONTROLS: Readonly<Record<string, number>> = { t: 9, n: 10, v: 11, f: 12, r: 13 }
const NAME = /^[$_\p{ID_Start}](?:[$\p{ID_Continue}]|\u200c|\u200d)*$/u
/** With the `v` flag these are kept for later, inside of a class. */
const DOUBLES = /^([!#$%&*+,.:;<=>?@^`~])\1/
/** Cannot be seen, or changes how its neighbours look. */
const UNSEEN = /[\p{C}\p{M}\p{Z}]/u

class Refusal extends Error {
  readonly kind: RegexProblem
  readonly at: number
  constructor(kind: RegexProblem, at: number) {
    super(kind)
    this.kind = kind
    this.at = at
  }
}

/** A single character while it is read. Later those that follow each other become one text. */
type Atom = RegexPart | { kind: 'char'; code: number }

interface Open {
  /** Where its bracket is. */
  at: number
  /** Everything about the group but its ways. Nothing for the pattern itself. */
  group: Omit<Extract<RegexPart, { kind: 'group' }>, 'ways'> | undefined
  ways: RegexPart[][]
  now: Atom[]
  /** Tells it from the others, for names that may be used twice. */
  id: number
}

/** Joins characters that follow each other. */
function join(atoms: readonly Atom[]): RegexPart[] {
  const parts: RegexPart[] = []
  for (let i = 0; i < atoms.length; i++) {
    const atom = atoms[i]
    if (atom?.kind !== 'char') {
      if (atom) parts.push(atom)
      continue
    }
    // Without the `u` flag an emoji is two halves, which mean nothing alone.
    const next = atoms[i + 1]
    const pair = next?.kind === 'char' ? String.fromCharCode(atom.code, next.code) : ''
    const isPair = atom.code < 0x10000 && /^[\ud800-\udbff][\udc00-\udfff]$/.test(pair)
    if (isPair) i++
    const text = isPair ? pair : String.fromCodePoint(atom.code)
    const last = parts.at(-1)
    if (text !== ' ' && UNSEEN.test(text)) parts.push({ kind: 'code', code: atom.code })
    else if (last?.kind === 'text')
      parts[parts.length - 1] = { kind: 'text', text: last.text + text }
    else parts.push({ kind: 'text', text })
  }
  return parts
}

/** Numbers and names of the groups, which a pattern can use before they are there. */
function findGroups(source: string, sets: boolean) {
  let count = 0
  let named = false
  let inside = 0
  for (let i = 0; i < source.length; i++) {
    const letter = source[i]
    if (letter === '\\') i++
    else if (letter === '[') inside = sets ? inside + 1 : 1
    else if (letter === ']') inside = Math.max(0, inside - 1)
    else if (letter === '(' && inside === 0) {
      const isNamed = /^\(\?<(?![=!])/.test(source.slice(i, i + 4))
      if (isNamed || source[i + 1] !== '?') count++
      named ||= isNamed
    }
  }
  return { count, named }
}

/**
 * Reads a pattern as JavaScript does, with or without the `u` or `v` flag. It never throws: what
 * is wrong comes back as a `problem`.
 */
export function parseRegex(source: string, flags = ''): ParsedRegex {
  if (!/^[dgimsuvy]*$/.test(flags) || new Set(flags).size < flags.length || /u.*v|v.*u/.test(flags))
    return { ways: [], problem: { kind: 'flag is not known', at: 0 } }
  try {
    return { ways: read(source, flags.includes('v'), /[uv]/.test(flags)) }
  } catch (error) {
    if (!(error instanceof Refusal)) throw error
    return { ways: [], problem: { kind: error.kind, at: error.at } }
  }
}

function read(source: string, sets: boolean, unicode: boolean): RegexWay[] {
  const groups = findGroups(source, sets)
  const names = new Map<string, (readonly [group: number, way: number])[][]>()
  const references: { name: string; at: number }[] = []
  let at = 0
  let numbers = 0
  let ids = 0

  const refuse = (kind: RegexProblem, where = at): never => {
    throw new Refusal(kind, where)
  }
  /** Moves past a match that begins here. */
  const take = (what: RegExp): RegExpExecArray | null => {
    what.lastIndex = at
    const found = what.exec(source)
    if (found) at += found[0].length
    return found
  }
  const takeChar = (): number => {
    const code = (unicode ? source.codePointAt(at) : source.charCodeAt(at)) ?? 0
    at += code > 0xffff ? 2 : 1
    return code
  }
  const hex = (digits: string | undefined) => Number.parseInt(digits ?? '', 16)

  /** After a backslash, for what means the same inside and outside of a class. */
  const readCode = (start: number, inClass: boolean): number => {
    if (at >= source.length) refuse('escape has no end', start)
    const letter = source[at] ?? ''
    const control = CONTROLS[letter]
    if (control !== undefined) {
      at++
      return control
    }
    if (letter === 'c') {
      const found = take(!unicode && inClass ? /c([A-Za-z0-9_])/y : /c([A-Za-z])/y)
      if (found) return (found[1] ?? '').charCodeAt(0) % 32
      // Then the backslash is a character, and the letter is the next one.
      return unicode ? refuse('escape is not known', start) : 92
    }
    if (letter === 'x') {
      const found = take(/x([\da-f]{2})/iy)
      if (found) return hex(found[1])
    }
    if (letter === 'u') {
      const pair = unicode ? take(/u(d[89ab][\da-f]{2})\\u(d[c-f][\da-f]{2})/iy) : null
      if (pair) return (hex(pair[1]) - 0xd800) * 0x400 + hex(pair[2]) - 0xdc00 + 0x10000
      const found = take(/u([\da-f]{4})/iy) ?? (unicode ? take(/u\{([\da-f]+)\}/iy) : null)
      if (found) {
        const code = hex(found[1])
        return code > 0x10ffff ? refuse('escape is not known', start) : code
      }
    }
    if (/\d/.test(letter)) {
      if (unicode) {
        if (take(/0(?!\d)/y)) return 0
        refuse('escape is not known', start)
      }
      const octal = take(/[0-3][0-7]{0,2}|[4-7][0-7]?/y)
      if (octal) return Number.parseInt(octal[0], 8)
    }
    if (
      unicode
        ? !/[$^\\.*+?()[\]{}|/]/.test(letter) &&
          !(inClass && (sets ? /[-&!#%,:;<=>@`~]/ : /-/).test(letter))
        : letter === 'k' && groups.named
    )
      refuse('escape is not known', start)
    return takeChar()
  }

  const readProperty = (start: number) => {
    const found = unicode ? take(/([pP])\{([A-Za-z_]+(?:=\w+)?)\}/y) : null
    if (found) return { kind: 'property', name: found[2] ?? '', negated: found[1] === 'P' } as const
    return unicode && /[pP]/.test(source[at] ?? '')
      ? refuse('escape is not known', start)
      : undefined
  }
  const readSet = () => {
    const name = SETS[source[at] ?? '']
    if (name) at++
    return name && ({ kind: 'set', name } as const)
  }

  const readEscape = (): Atom => {
    const start = at++
    const edge = take(/[bB]/y)
    if (edge) return { kind: 'edge', name: edge[0] === 'b' ? 'wordEdge' : 'notWordEdge' }
    const known = readSet() ?? readProperty(start)
    if (known) return known
    if (source[at] === 'k' && (unicode || groups.named)) {
      const found = take(/k<([^>]*)>/y)
      if (!found) return refuse('name is not valid', start)
      const name = readName(found[1] ?? '', start)
      references.push({ name, at: start })
      return { kind: 'again', group: name }
    }
    const number = /[1-9]\d*/y
    number.lastIndex = at
    const [digits] = number.exec(source) ?? []
    if (digits !== undefined) {
      if (Number(digits) <= groups.count) {
        at += digits.length
        return { kind: 'again', group: digits }
      }
      if (unicode) refuse('group does not exist', start)
    }
    return { kind: 'char', code: readCode(start, false) }
  }

  const readItem = (): ClassItem => {
    if (source[at] !== '\\') {
      if (sets && (/[(){}/|-]/.test(source[at] ?? '') || DOUBLES.test(source.slice(at, at + 2))))
        refuse('sign needs a backslash')
      return { kind: 'char', code: takeChar() }
    }
    const start = at++
    if (take(/b/y)) return { kind: 'char', code: 8 }
    return readSet() ?? readProperty(start) ?? { kind: 'char', code: readCode(start, true) }
  }

  const readClass = (): RegexPart => {
    const start = at
    if (sets) {
      const simple = take(/\[(?:[^\\[\]&-]|\\[^q]|-(?!-)|&(?!&))*\]/y)
      if (simple) at = start
      else {
        // Sets inside of sets. Their end is known, and their meaning is not explained.
        for (let open = 0; at < source.length; at++) {
          if (source[at] === '\\') at++
          else if (source[at] === '[') open++
          else if (source[at] === ']' && --open === 0) {
            at++
            return { kind: 'unknown', raw: source.slice(start, at) }
          }
        }
        refuse('class is not closed', start)
      }
    }
    at++
    const negated = take(/\^/y) !== null
    const items: ClassItem[] = []
    while (source[at] !== ']') {
      if (at >= source.length) refuse('class is not closed', start)
      const from = at
      const item = readItem()
      if (source[at] !== '-' || at + 1 >= source.length || source[at + 1] === ']') {
        items.push(item)
        continue
      }
      at++
      const to = readItem()
      if (item.kind === 'char' && to.kind === 'char') {
        if (item.code > to.code) refuse('range out of order', from)
        items.push({ kind: 'range', from: item.code, to: to.code })
      } else if (unicode) refuse('range of more than letters', from)
      else items.push(item, { kind: 'char', code: 45 }, to)
    }
    at++
    return { kind: 'class', negated, items }
  }

  const readName = (written: string, start: number): string => {
    const name = written.replace(/\\u(?:\{([\da-f]+)\}|([\da-f]{4}))/gi, (all, long, short) => {
      const code = hex(long ?? short)
      return code > 0x10ffff ? all : String.fromCodePoint(code)
    })
    return NAME.test(name) ? name : refuse('name is not valid', start)
  }

  const stack: Open[] = [{ at: 0, group: undefined, ways: [], now: [], id: ids++ }]
  const top = () => stack.at(-1) as Open

  const openGroup = () => {
    const start = at++
    let group: Open['group']
    if (source[at] !== '?') group = { kind: 'group', group: 'capture', number: ++numbers }
    else if (take(/\?:/y)) group = { kind: 'group', group: 'plain' }
    else if (take(/\?=/y)) group = { kind: 'group', group: 'ahead' }
    else if (take(/\?!/y)) group = { kind: 'group', group: 'notAhead' }
    else if (take(/\?<=/y)) group = { kind: 'group', group: 'behind' }
    else if (take(/\?<!/y)) group = { kind: 'group', group: 'notBehind' }
    else if (take(/\?</y)) {
      const found = take(/([^>]*)>/y)
      if (!found) return refuse('name is not valid', start)
      const name = readName(found[1] ?? '', start)
      const path = stack.map(({ id, ways }) => [id, ways.length] as const)
      // Two groups can share a name only when never both of them match.
      const apart = (other: typeof path) =>
        path.some(([id, way], i) => other[i]?.[0] === id && other[i]?.[1] !== way)
      const others = names.get(name) ?? []
      if (!others.every(apart)) refuse('name is used twice', start)
      names.set(name, [...others, path])
      group = { kind: 'group', group: 'capture', number: ++numbers, name }
    } else {
      const [, on = '', off] =
        take(/\?([ims]*)(?:-([ims]*))?:/y) ?? refuse('group of no known kind', start)
      const all = on + (off ?? '')
      if (all === '' || new Set(all).size < all.length) refuse('group of no known kind', start)
      group = { kind: 'group', group: 'plain', flags: off ? `${on}-${off}` : on }
    }
    stack.push({ at: start, group, ways: [], now: [], id: ids++ })
  }

  const closeGroup = () => {
    const { at: start, group, ways, now } = top()
    if (!group) return refuse('group is not opened')
    at++
    stack.pop()
    top().now.push(
      stack.length > DEEPEST
        ? { kind: 'unknown', raw: source.slice(start, at) }
        : { ...group, ways: [...ways, join(now)] },
    )
  }

  const canRepeat = (atom: Atom | undefined) => {
    if (!atom || atom.kind === 'edge' || atom.kind === 'repeat') return false
    if (atom.kind !== 'group' || atom.group === 'plain' || atom.group === 'capture') return true
    // Old patterns repeat what they look ahead for, and nothing else of this kind.
    return !unicode && (atom.group === 'ahead' || atom.group === 'notAhead')
  }
  const readRepeat = (): boolean => {
    const start = at
    const found = take(/([*+?])|\{(\d+)(?:(,)(\d*))?\}/y)
    if (!found) return false
    const { now } = top()
    const part = now.at(-1)
    if (!part || !canRepeat(part)) return refuse('nothing to repeat', start)
    const [, sign, low, comma, high] = found
    const least = sign ? (sign === '+' ? 1 : 0) : Number(low)
    const most = sign
      ? sign === '?'
        ? 1
        : Number.POSITIVE_INFINITY
      : comma
        ? high
          ? Number(high)
          : Number.POSITIVE_INFINITY
        : least
    if (most < least) refuse('repeats out of order', start)
    const lazy = take(/\?/y) !== null
    const [whole] = join([part])
    if (whole) now[now.length - 1] = { kind: 'repeat', least, most, lazy, part: whole }
    return true
  }

  while (at < source.length) {
    const letter = source[at]
    if (letter === '|') {
      at++
      top().ways.push(join(top().now))
      top().now = []
    } else if (letter === '(') openGroup()
    else if (letter === ')') closeGroup()
    else if (letter === '[') top().now.push(readClass())
    else if (letter === '\\') top().now.push(readEscape())
    else if (letter === '.') {
      at++
      top().now.push({ kind: 'any' })
    } else if (letter === '^' || letter === '$') {
      at++
      top().now.push({ kind: 'edge', name: letter === '^' ? 'start' : 'end' })
    } else if (!readRepeat()) {
      if (unicode && /[{}\]]/.test(letter ?? '')) refuse('sign needs a backslash')
      top().now.push({ kind: 'char', code: takeChar() })
    }
  }
  if (stack.length > 1) refuse('group is not closed', top().at)
  const lost = references.find(({ name }) => !names.has(name))
  if (lost) refuse('group does not exist', lost.at)
  return [...top().ways, join(top().now)]
}
