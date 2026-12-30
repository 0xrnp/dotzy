import type { ClassItem, RegexEdge, RegexGroup, RegexPart, RegexProblem, RegexSet } from './parse'

export interface RegexLabels {
  /** What a set such as `\d` stands for. */
  sets: Readonly<Record<RegexSet, string>>
  /** Places between two characters. */
  edges: Readonly<Record<RegexEdge | 'lineStart' | 'lineEnd', string>>
  /** Above a group that looks around, and does not become part of the match. */
  around: Readonly<Record<Exclude<RegexGroup, 'capture' | 'plain'>, string>>
  /** Above a group whose text is kept. */
  group: (number: number, name: string | undefined) => string
  /** A group that only holds its parts together, for assistive technology. */
  together: string
  /** Above a group with flags of its own, such as `i` or `-s`. */
  groupFlags: (flags: string) => string
  /** The dot, with and without the `s` flag. */
  any: string
  anyInLine: string
  /** Characters of one kind, with the name of a Unicode property. */
  property: (name: string, negated: boolean) => string
  /** Before what a class holds. */
  oneOf: string
  noneOf: string
  /** A class of one range, and a range among others. */
  letters: (from: string, to: string) => string
  digits: (from: string, to: string) => string
  range: (from: string, to: string) => string
  /** A space, which cannot be seen. */
  space: string
  /** Any other character that cannot be seen. `hex` is its number, such as `200B`. */
  unseen: (code: number, hex: string) => string
  /** The text of an earlier group once more. */
  again: (group: string) => string
  /** An alternative without anything in it. */
  nothing: string
  /** On the track around what can be left out. */
  optional: string
  /** On the track that goes back. `most` can be `Infinity`. */
  times: (least: number, most: number) => string
  /** Added to it when the shortest match wins. */
  lazy: string
  /** Names an alternative, for assistive technology. Counts from 1. */
  way: (nth: number, count: number) => string
  /** Over a part that is not explained, and shown as it is written. */
  unknown: string
  /** What each flag does. */
  flags: Readonly<Record<string, string>>
  /** What is wrong with a pattern. */
  problems: Readonly<Record<RegexProblem, string>>
  /** Added to a problem. Counts from 1. */
  place: (character: number) => string
  /** Instead of a drawing that nobody could read. */
  tooLong: (most: number) => string
}

const UNSEEN: Readonly<Record<number, string>> = {
  0: 'a null character',
  8: 'a backspace',
  9: 'a tab',
  10: 'a line break',
  11: 'a vertical tab',
  12: 'a form feed',
  13: 'a carriage return',
  160: 'a no-break space',
}

const times = (least: number, most: number): string => {
  if (most === 0) return 'never'
  if (most === Number.POSITIVE_INFINITY) {
    if (least === 0) return 'any number of times'
    return least === 1 ? 'once or more' : `${least} or more times`
  }
  if (least === most) return least === 1 ? 'once' : `${least} times`
  if (least === 0) return most === 1 ? 'once at most' : `up to ${most} times`
  return `${least} to ${most} times`
}

export const ENGLISH: RegexLabels = {
  sets: {
    digit: 'a digit',
    notDigit: 'anything but a digit',
    word: 'a letter, digit or _',
    notWord: 'anything but a letter, digit or _',
    space: 'white space',
    notSpace: 'anything but white space',
  },
  edges: {
    start: 'start',
    end: 'end',
    lineStart: 'start of a line',
    lineEnd: 'end of a line',
    wordEdge: 'edge of a word',
    notWordEdge: 'not at the edge of a word',
  },
  around: {
    ahead: 'if this comes next',
    notAhead: 'if this does not come next',
    behind: 'if this is just before',
    notBehind: 'if this is not just before',
  },
  group: (number, name) => (name === undefined ? `group ${number}` : `group ${number}, ${name}`),
  together: 'together',
  groupFlags: (flags) => `with flags ${flags}`,
  any: 'any character',
  anyInLine: 'anything but a line break',
  property: (name, negated) =>
    negated ? `a character that is not ${name}` : `a character that is ${name}`,
  oneOf: 'one of',
  noneOf: 'anything but',
  letters: (from, to) => `any letter ${from} to ${to}`,
  digits: (from, to) => `any digit ${from} to ${to}`,
  range: (from, to) => `${from} to ${to}`,
  space: 'a space',
  unseen: (code, hex) => UNSEEN[code] ?? `the character U+${hex}`,
  again: (group) => `the text of group ${group} again`,
  nothing: 'nothing',
  optional: 'optional',
  times,
  lazy: 'as few as possible',
  way: (nth, count) => `way ${nth} of ${count}`,
  unknown: 'not explained',
  flags: {
    d: 'keeps where each group was',
    g: 'finds every match',
    i: 'upper and lower case are the same',
    m: 'start and end count for every line',
    s: 'a dot is also a line break',
    u: 'reads whole Unicode characters',
    v: 'reads whole Unicode characters, and sets of them',
    y: 'starts exactly where it is told to',
  },
  problems: {
    'group is not closed': 'This group has no closing bracket',
    'group is not opened': 'This bracket closes a group that was never opened',
    'group of no known kind': 'No kind of group begins like this',
    'class is not closed': 'This set has no closing bracket',
    'nothing to repeat': 'There is nothing before this that could repeat',
    'repeats out of order': 'The smaller number has to come first',
    'range out of order': 'This range runs backwards',
    'range of more than letters': 'A range needs one character on each side',
    'sign needs a backslash': 'Here this sign needs a backslash before it',
    'escape is not known': 'This backslash means nothing here',
    'escape has no end': 'Nothing comes after this backslash',
    'name is not valid': 'This is not a name that a group can have',
    'name is used twice': 'Another group has this name already',
    'group does not exist': 'No group has this number or name',
    'flag is not known': 'These flags do not exist, or do not go together',
    refused: 'This browser does not accept the pattern',
  },
  place: (character) => `at character ${character}`,
  tooLong: (most) => `Too long to draw. There is room for ${most} characters.`,
}

const hexOf = (code: number) => code.toString(16).toUpperCase().padStart(4, '0')
const isUnseen = (letter: string) => /[\p{C}\p{M}\p{Z}]/u.test(letter)

/** One character, so that it can be seen. */
function letterOf(code: number, words: RegexLabels): string {
  const letter = String.fromCodePoint(code)
  if (letter === ' ') return words.space
  return isUnseen(letter) ? words.unseen(code, hexOf(code)) : letter
}

export interface Said {
  /** Small, above the rest. */
  head?: string | undefined
  /** With a line for each kind of character in a class. */
  text: string
  /** `text` for characters that stand for themselves, `words` for what stands for others. */
  look: 'text' | 'words' | 'edge' | 'unknown'
}

function sayItem(item: ClassItem, words: RegexLabels): string {
  switch (item.kind) {
    case 'char':
      return letterOf(item.code, words)
    case 'range':
      return words.range(letterOf(item.from, words), letterOf(item.to, words))
    case 'set':
      return words.sets[item.name]
    case 'property':
      return words.property(item.name, item.negated)
  }
}

function sayClass(negated: boolean, items: readonly ClassItem[], words: RegexLabels): Said {
  const [first] = items
  if (!first) return { text: negated ? words.any : words.nothing, look: 'words' }
  if (items.length === 1 && !negated) {
    if (first.kind === 'char') return sayText(String.fromCodePoint(first.code), words)
    if (first.kind === 'range') {
      const [from, to] = [String.fromCodePoint(first.from), String.fromCodePoint(first.to)]
      const both = (kind: RegExp) => kind.test(from) && kind.test(to)
      if (both(/\p{L}/u)) return { text: words.letters(from, to), look: 'words' }
      if (both(/\p{Nd}/u)) return { text: words.digits(from, to), look: 'words' }
    }
  }
  // Single signs stand side by side, because any comma between them could be one of them.
  const isSign = (item: ClassItem) =>
    item.kind === 'char' && !isUnseen(String.fromCodePoint(item.code))
  const say = (some: readonly ClassItem[]) => [...new Set(some.map((item) => sayItem(item, words)))]
  const lines = [
    say(items.filter(({ kind }) => kind === 'range')).join(', '),
    ...say(items.filter((item) => item.kind !== 'range' && !isSign(item))),
    say(items.filter(isSign)).join(' '),
  ]
  return {
    head: negated ? words.noneOf : words.oneOf,
    text: lines.filter(Boolean).join('\n'),
    look: 'words',
  }
}

/** Tells letters that are meant from words about them. */
export const quote = (text: string) => (text.startsWith('“') ? text : `“${text}”`)

function sayText(text: string, words: RegexLabels): Said {
  const [first = ''] = text
  if (text === first && (first === ' ' || isUnseen(first)))
    return { text: letterOf(first.codePointAt(0) ?? 0, words), look: 'words' }
  // Without the quotes nobody would see a space at the end.
  return { text: /^ | $/.test(text) ? quote(text) : text, look: 'text' }
}

type Simple = Exclude<RegexPart, { kind: 'group' | 'repeat' }>

/** What a part means, in the words of the page. */
export function sayPart(part: Simple, words: RegexLabels, flags: string): Said {
  switch (part.kind) {
    case 'text':
      return sayText(part.text, words)
    case 'code':
      return { text: letterOf(part.code, words), look: 'words' }
    case 'any':
      return { text: flags.includes('s') ? words.any : words.anyInLine, look: 'words' }
    case 'set':
      return { text: words.sets[part.name], look: 'words' }
    case 'property':
      return { text: words.property(part.name, part.negated), look: 'words' }
    case 'class':
      return sayClass(part.negated, part.items, words)
    case 'edge': {
      const inLine = flags.includes('m') && { start: 'lineStart', end: 'lineEnd' }
      const name = (inLine as Partial<Record<RegexEdge, 'lineStart' | 'lineEnd'>>)[part.name]
      return { text: words.edges[name ?? part.name], look: 'edge' }
    }
    case 'again':
      return { text: words.again(part.group), look: 'words' }
    case 'unknown':
      return { head: words.unknown, text: shorten(part.raw), look: 'unknown' }
  }
}

/** The start of a long text. */
export const shorten = (text: string, most = 80) =>
  text.length > most ? `${text.slice(0, most)}…` : text

/** What stands above a group. Nothing for one that only holds its parts together. */
export function sayGroup(
  part: Extract<RegexPart, { kind: 'group' }>,
  words: RegexLabels,
): string | undefined {
  if (part.group === 'capture') return words.group(part.number ?? 0, part.name)
  if (part.group !== 'plain') return words.around[part.group]
  return part.flags === undefined ? undefined : words.groupFlags(part.flags)
}

export function sayRepeat(
  { least, most, lazy }: Extract<RegexPart, { kind: 'repeat' }>,
  words: RegexLabels,
): string {
  const often = least === 0 && most === 1 ? words.optional : words.times(least, most)
  return lazy && least !== most ? `${often}, ${words.lazy}` : often
}
