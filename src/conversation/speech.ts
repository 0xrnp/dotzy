/** A sentence, a line, or a mark that ends a sentence without a space after it. */
const ENDS = /[.!?…]+["'”’)\]*_]*(?=\s)|[。！？]|\n/g
const FENCE = '```'

export interface Speech {
  text: string
  /** How much of the content has been dealt with. */
  to: number
}

/**
 * The part of a growing message that is ready to be read out: whole sentences only, without
 * Markdown's marks and without blocks of code.
 */
export function nextSpeech(content: string, from: number, finished: boolean): Speech {
  let to = from
  if (finished) to = content.length
  else {
    for (const end of content.slice(from).matchAll(ENDS)) to = from + end.index + end[0].length
    const inCode = content.slice(0, to).split(FENCE).length % 2 === 0
    if (inCode) to = Math.max(from, content.lastIndexOf(FENCE, to - 1))
  }
  const text = content
    .slice(from, to)
    .replace(/```[\s\S]*?(```|$)/g, ' ')
    .replace(/^\s*(#+|>|[-*])\s+/gm, '')
    .replace(/\*\*|__|`/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  return { text, to }
}
