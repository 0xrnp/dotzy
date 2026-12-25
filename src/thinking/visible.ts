import type { ReactNode } from 'react'

/** Characters that draw nothing, or that change the order in which the others are drawn. */
const HIDDEN = '[\\p{Cc}\\p{Zl}\\p{Zp}\\p{Cs}\\p{Default_Ignorable_Code_Point}\\u{FFF9}-\\u{FFFB}]'
/** They look like a plain space. */
const SPACES = '(?! )[\\p{Zs}\\u{2800}]'
/** Their letters change with a mark between them that cannot be seen. */
const JOINING = `[${[
  'Arabic',
  'Syriac',
  'Mongolian',
  'Devanagari',
  'Bengali',
  'Gurmukhi',
  'Gujarati',
  'Oriya',
  'Tamil',
  'Telugu',
  'Kannada',
  'Malayalam',
  'Sinhala',
  'Khmer',
  'Myanmar',
]
  .map((script) => `\\p{Script=${script}}`)
  .join('')}]`
/** Hidden characters that have work to do where they stand. */
const NEEDED = [
  `(?<=${JOINING})[\\u{200C}\\u{200D}](?=${JOINING})`,
  // One emoji made of several, its colour, and the three flags that are spelled out.
  '(?<=[\\p{Extended_Pictographic}\\p{Emoji_Modifier}\\u{FE0F}])\\u{200D}(?=\\p{Extended_Pictographic})',
  '(?<=\\p{Emoji})[\\u{FE0E}\\u{FE0F}]',
  '\\u{1F3F4}\\u{E0067}\\u{E0062}[\\u{E0061}-\\u{E007A}]{3}\\u{E007F}',
  '(?<=\\p{Script=Han})[\\u{FE00}-\\u{FE0F}\\u{E0100}-\\u{E01EF}]',
].join('|')

const ANY_HIDDEN = new RegExp(HIDDEN, 'u')
const IN_PROSE = new RegExp(`(?<needed>${NEEDED})|${HIDDEN}`, 'gu')
const ANYWHERE = new RegExp(`${SPACES}|${HIDDEN}`, 'gu')

function written(sign: string, at: number, text: string): string {
  if (sign === '\t' || sign === '\n' || (sign === '\r' && text[at + 1] === '\n')) return sign
  const number = (sign.codePointAt(0) ?? 0).toString(16).toUpperCase()
  return number.length > 4 ? `\\u{${number}}` : `\\u${number.padStart(4, '0')}`
}

/**
 * For what someone approves, such as a path, a command or code: every character that hides, or that
 * hides others, is written as its number.
 */
export const exact = (text: string): string => text.replace(ANYWHERE, written)

/** For prose. The same, without the marks that emoji and the letters of some languages need. */
export const readable = (text: string): string =>
  ANY_HIDDEN.test(text)
    ? text.replace(IN_PROSE, (sign, needed: string | undefined, at: number) =>
        needed === undefined ? written(sign, at, text) : sign,
      )
    : text

/** Only for text. An element is the page's own. */
export const visibleIn = (node: ReactNode, show: (text: string) => string): ReactNode =>
  typeof node === 'string' ? show(node) : node
