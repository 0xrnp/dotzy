import { describe, expect, it } from 'vitest'
import {
  type ClassItem,
  DEEPEST,
  parseRegex,
  type RegexPart,
  type RegexProblem,
  type RegexWay,
} from './parse'

const partsOf = (pattern: string, flags?: string) => {
  const { ways, problem } = parseRegex(pattern, flags)
  expect(problem).toBeUndefined()
  expect(ways).toHaveLength(1)
  return ways[0] ?? []
}
const engineTakes = (pattern: string, flags: string) => {
  try {
    new RegExp(pattern, flags)
    return true
  } catch {
    return false
  }
}

const hex = (code: number) => code.toString(16).padStart(4, '0')
/** In halves, which mean the same with and without the `u` flag. */
const codeOf = (code: number) =>
  [...String.fromCodePoint(code).split('')].map((half) => `\\u${hex(half.charCodeAt(0))}`).join('')
const SETS = { digit: 'd', notDigit: 'D', word: 'w', notWord: 'W', space: 's', notSpace: 'S' }
const EDGES = { start: '^', end: '$', wordEdge: '\\b', notWordEdge: '\\B' }
const HEADS = {
  capture: '',
  plain: '?:',
  ahead: '?=',
  notAhead: '?!',
  behind: '?<=',
  notBehind: '?<!',
}
const writeItem = (item: ClassItem): string => {
  if (item.kind === 'char') return codeOf(item.code)
  if (item.kind === 'range') return `${codeOf(item.from)}-${codeOf(item.to)}`
  if (item.kind === 'set') return `\\${SETS[item.name]}`
  return `\\${item.negated ? 'P' : 'p'}{${item.name}}`
}
/** Writes what was understood as a pattern of its own, so that JavaScript can say what it means. */
const write = (part: RegexPart): string => {
  switch (part.kind) {
    case 'text':
      return [...part.text].map((letter) => codeOf(letter.codePointAt(0) ?? 0)).join('')
    case 'code':
      return codeOf(part.code)
    case 'any':
      return '.'
    case 'class':
      return `[${part.negated ? '^' : ''}${part.items.map(writeItem).join('')}]`
    case 'set':
    case 'property':
      return writeItem(part)
    case 'edge':
      return EDGES[part.name]
    case 'again':
      return /^\d/.test(part.group) ? `(?:\\${part.group})` : `\\k<${part.group}>`
    case 'unknown':
      return part.raw
    case 'group': {
      const name = part.name === undefined ? '' : `?<${part.name}>`
      const head = part.flags === undefined ? HEADS[part.group] : `?${part.flags}:`
      return `(${name || head}${part.ways.map(writeWay).join('|')})`
    }
    case 'repeat': {
      const most = part.most === Number.POSITIVE_INFINITY ? '' : part.most
      return `${write(part.part)}{${part.least},${most}}${part.lazy ? '?' : ''}`
    }
  }
}
const writeWay = (way: RegexWay) => way.map(write).join('')

const BITS =
  String.raw`] ] ] [ [ [^ ) ) ) ( ( (?: (?= (?! (?<= (?<! (?<n> (?<m> (?i: (?-s: (?- (? (?<1> (?<n a b z 0 1 9 - . ^ $ | { } {2} {2,} {3,2} {,5} {0,1} * + ? \ \d \W \s \b \B \1 \2 \8 \07 \0 \k \k<n> \k<x> \cA \c \c1 \x41 \x4 \u0041 \u00 \u{61} \u{110000} \uD83D\uDE00 \p{L} \p \P{Lu} \- \/ / \. \a , & && ! .. -- a-z z-a \d-z \q{a|b} é 😀 (?<\u0061>`
    .split(' ')
    .concat(' ', '\n')

describe('parseRegex', () => {
  it('reads what a pattern is made of', () => {
    expect(partsOf(String.raw`^ab+?[^a-z\d_]\b(?<y>.)\k<y>\1`)).toEqual([
      { kind: 'edge', name: 'start' },
      { kind: 'text', text: 'a' },
      {
        kind: 'repeat',
        least: 1,
        most: Number.POSITIVE_INFINITY,
        lazy: true,
        part: { kind: 'text', text: 'b' },
      },
      {
        kind: 'class',
        negated: true,
        items: [
          { kind: 'range', from: 97, to: 122 },
          { kind: 'set', name: 'digit' },
          { kind: 'char', code: 95 },
        ],
      },
      { kind: 'edge', name: 'wordEdge' },
      { kind: 'group', group: 'capture', number: 1, name: 'y', ways: [[{ kind: 'any' }]] },
      { kind: 'again', group: 'y' },
      { kind: 'again', group: '1' },
    ])
  })

  it('joins letters that follow each other, however they are written', () => {
    expect(partsOf(String.raw`a\x62\u0063\. d`)).toEqual([{ kind: 'text', text: 'abc. d' }])
    expect(partsOf(String.raw`a\tb`).map(({ kind }) => kind)).toEqual(['text', 'code', 'text'])
    expect(partsOf(String.raw`\u{1F600}\uD83D\uDE00`, 'u')).toEqual([
      { kind: 'text', text: '😀😀' },
    ])
  })

  it('reads a letter of two halves as one, also without the flag for it', () => {
    expect(parseRegex('👍|a👎b').ways).toEqual([
      [{ kind: 'text', text: '👍' }],
      [{ kind: 'text', text: 'a👎b' }],
    ])
    // Here only the second half is repeated, as JavaScript does it.
    expect(partsOf('👍+')).toHaveLength(2)
  })

  it('takes the signs that have to be escaped inside of a set with the v flag', () => {
    for (const sign of '&-!#%,:;<=>@`~') {
      expect(engineTakes(`[\\${sign}]`, 'v')).toBe(true)
      expect(parseRegex(`[\\${sign}]`, 'v').problem).toBeUndefined()
    }
    expect(parseRegex('\\!', 'v').problem?.kind).toBe('escape is not known')
  })

  it('reads old patterns the old way', () => {
    // Without the `u` flag this is the letter u, twice.
    expect(partsOf(String.raw`\u{2}`)).toEqual([
      { kind: 'repeat', least: 2, most: 2, lazy: false, part: { kind: 'text', text: 'u' } },
    ])
    expect(partsOf('a{,5}]')).toEqual([{ kind: 'text', text: 'a{,5}]' }])
    expect(partsOf(String.raw`\1\101\c`)).toEqual([
      { kind: 'code', code: 1 },
      { kind: 'text', text: String.raw`A\c` },
    ])
  })

  it('shows sets inside of sets as they are written, because it does not know them', () => {
    expect(partsOf('a[[a-z]--[aeiou]]b', 'v')).toEqual([
      { kind: 'text', text: 'a' },
      { kind: 'unknown', raw: '[[a-z]--[aeiou]]' },
      { kind: 'text', text: 'b' },
    ])
    expect(partsOf('[a-z&]', 'v')[0]?.kind).toBe('class')
  })

  it('says what is wrong, and where', () => {
    const wrong: [pattern: string, kind: RegexProblem, at: number, flags?: string][] = [
      ['a(b', 'group is not closed', 1],
      ['a)', 'group is not opened', 1],
      ['(?a)', 'group of no known kind', 0],
      ['x[a', 'class is not closed', 1],
      ['a|*', 'nothing to repeat', 2],
      ['a**', 'nothing to repeat', 2],
      ['a{3,2}', 'repeats out of order', 1],
      ['[z-a]', 'range out of order', 1],
      [String.raw`[\d-z]`, 'range of more than letters', 1, 'u'],
      ['a}', 'sign needs a backslash', 1, 'u'],
      [String.raw`a\y`, 'escape is not known', 1, 'u'],
      ['ab\\', 'escape has no end', 2],
      ['(?<1>a)', 'name is not valid', 0],
      ['(?<a>.)(?<a>.)', 'name is used twice', 7],
      [String.raw`(?<a>.)\k<b>`, 'group does not exist', 7],
      ['a', 'flag is not known', 0, 'gg'],
    ]
    for (const [pattern, kind, at, flags = ''] of wrong) {
      expect(parseRegex(pattern, flags), pattern).toEqual({ ways: [], problem: { kind, at } })
      expect(engineTakes(pattern, flags), pattern).toBe(false)
    }
  })

  it('agrees with JavaScript about which patterns are right, and what they match', () => {
    let seed = 11
    const random = (n: number) => {
      seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff
      return (seed >>> 8) % n
    }
    const some = (from: readonly string[], most: number) =>
      Array.from({ length: 1 + random(most) }, () => from[random(from.length)]).join('')
    const texts = [...'ab z019-.,&!uAé\n\\]{}/'].concat('😀', 'aa')
    const wrong: string[] = []
    let right = 0
    for (let i = 0; i < 40_000; i++) {
      const flags = ['', 'u', 'v', 's'][i % 4] ?? ''
      const pattern = some(BITS, 7)
      const { ways, problem } = parseRegex(pattern, flags)
      // Sets inside of sets are not read, so nothing is said about them either.
      if (flags === 'v' && !problem && /--|&&|\\q|\[.*\[/.test(pattern)) continue
      if (engineTakes(pattern, flags) !== (problem === undefined)) {
        wrong.push(`/${pattern}/${flags} is ${problem ? `refused: ${problem.kind}` : 'taken'}`)
        continue
      }
      if (problem) continue
      right++
      const same = new RegExp(ways.map(writeWay).join('|'), flags)
      const own = new RegExp(pattern, flags)
      for (let n = 0; n < 6; n++) {
        const text = some(texts, 6)
        if (JSON.stringify(own.exec(text)) !== JSON.stringify(same.exec(text)))
          wrong.push(`/${pattern}/${flags} is not ${same}`)
      }
    }
    expect(wrong.slice(0, 5)).toEqual([])
    expect(right).toBeGreaterThan(5000)
  })

  it('takes long and deep patterns without a fall', () => {
    const start = performance.now()
    const deep = (count: number) => `${'('.repeat(count)}a${')'.repeat(count)}`
    let [part] = partsOf(deep(100_000))
    let depth = 0
    while (part?.kind === 'group') {
      depth++
      part = part.ways[0]?.[0]
    }
    expect(depth).toBe(DEEPEST)
    expect(part?.kind).toBe('unknown')
    expect(parseRegex('('.repeat(100_000)).problem?.kind).toBe('group is not closed')
    expect(partsOf('a.'.repeat(50_000))).toHaveLength(100_000)
    expect(performance.now() - start).toBeLessThan(1500)
  })
})
