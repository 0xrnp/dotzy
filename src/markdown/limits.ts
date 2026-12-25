import type { Construct, Context, Syntax } from './math'
import type { MarkdownNode } from './parse'

/**
 * Texts that nobody writes by hand, made to be slow to read or huge to draw. Every limit is far
 * above what a real text needs, and what goes over it is still shown, only plainer.
 */

/** Each sign that finds no partner makes the parser look through all of those before it. */
const MOST_SIGNS = 500
/**
 * After a bracket that never closes, each word that may be an address makes it look back to that
 * bracket. The addresses in the words after these are still found, by a search when all is read.
 */
const MOST_WORDS = 500

const SIGNS = [...'!*[]_~']
const LETTERS = [...'+-._0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz']
const codeOf = (sign: string) => sign.charCodeAt(0)
const isLetter = (code: number | null) =>
  code !== null && code > 0 && /[a-z]/i.test(String.fromCharCode(code))

/** After so many signs in one paragraph the rest of it is only what it looks like. */
export function fewerSigns(): Syntax {
  const seen = new WeakMap<Context, { signs: number; words: number; bracket: boolean }>()
  const count = (what: 'signs' | 'words'): Construct => ({
    name: `dotzy-${what}`,
    // The parser asks about a word at its start only.
    previous: (code) => what === 'signs' || !isLetter(code),
    tokenize(effects, ok, nok) {
      return (code) => {
        const counts = seen.get(this) ?? { signs: 0, words: 0, bracket: false }
        seen.set(this, counts)
        if (code === codeOf('[') || code === codeOf('!')) counts.bracket = true
        if (what === 'signs' || counts.bracket) counts[what] += 1
        if (counts.signs <= MOST_SIGNS && (what === 'signs' || counts.words <= MOST_WORDS))
          return nok(code)
        effects.enter('data')
        effects.consume(code)
        effects.exit('data')
        return ok
      }
    },
  })
  const signs = count('signs')
  const words = count('words')
  const text: Record<number, Construct | Construct[]> = {}
  for (const sign of SIGNS) text[codeOf(sign)] = signs
  for (const letter of LETTERS) text[codeOf(letter)] = letter === '_' ? [signs, words] : words
  return { text }
}

export const hasTooManySigns = (text: string) =>
  text.length > MOST_SIGNS && (text.match(/[*_~]+|[![\]]/g)?.length ?? 0) > MOST_SIGNS

/** How much HTML a text may become, in characters. A short one may become what it wants. */
export const roomFor = (text: string) => 300_000 + 14 * text.length

type Lengths = (label: string) => number

/**
 * About how many characters of HTML a block becomes beyond its own words. A heading of three
 * letters has a link and its sign, a task nine dots, and one address can stand in a thousand links.
 */
export function weightOf(nodes: readonly MarkdownNode[], lengthOf: Lengths): number {
  let weight = 0
  for (const node of nodes) {
    if (node.type === 'heading') weight += 400
    else if (node.type === 'code') weight += 900 + codeWeight(node.value, Boolean(node.lang))
    else if (node.type === 'listItem') weight += typeof node.checked === 'boolean' ? 1250 : 0
    else if (node.type === 'blockquote') weight += 300
    else if (node.type === 'footnoteReference') weight += 500
    else if (node.type === 'linkReference' || node.type === 'imageReference')
      weight += lengthOf(node.identifier)
    else if (node.type === 'table') {
      const [first, ...rows] = node.children
      const width = first?.children.length ?? 0
      const cell = node.align?.some(Boolean) ? 40 : 10
      weight += 300 + cell * width * (rows.length + 1)
    }
  }
  return weight
}

const codeWeight = (code: string, isColoured: boolean) =>
  60 * (code.match(/\n/g)?.length ?? 0) +
  (isColoured ? 32 * (code.match(/[\p{L}\p{N}_]+|[^\s\p{L}\p{N}_]/gu)?.length ?? 0) : 0)
