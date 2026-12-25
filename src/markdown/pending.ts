import { hasTooManySigns } from './limits'
import { isMath } from './math'
import type { MarkdownNode } from './parse'

/**
 * What to show of a text that is still being written. A sign means nothing until its partner has
 * come, so the end of the text is made whole first: what is open is closed, and what could still
 * become anything waits.
 */

export interface PendingOptions {
  backslashMath: boolean
  dropHtml: boolean
}

type Read = (text: string) => readonly MarkdownNode[]

const lineStart = (text: string, at = text.length) => text.lastIndexOf('\n', at - 1) + 1
const startOf = (node: MarkdownNode) => node.position?.start.offset ?? 0

/** The innermost thing at the end, down to the paragraph, heading, cell or code. */
export function lastLeaf(nodes: readonly MarkdownNode[]): MarkdownNode | undefined {
  let leaf = nodes.at(-1)
  while (leaf && !['paragraph', 'heading', 'tableCell'].includes(leaf.type)) {
    const inner: MarkdownNode | undefined = 'children' in leaf ? leaf.children.at(-1) : undefined
    if (!inner) break
    leaf = inner
  }
  return leaf
}

/** Whether a fence or a formula has the sign that ends it. `slice` starts at the opening one. */
export function isClosed(slice: string): boolean {
  if (isMath(slice, 0)) return slice.length > 3 && /(?:\$\$|\\\])[ \t]*$/.test(slice)
  const [, fence = ''] = /^(`{3,}|~{3,})/.exec(slice) ?? []
  // Code without a fence needs none.
  if (fence === '') return true
  const last = slice.slice(lineStart(slice)).replace(/^[ \t>]+|[ \t]+$/g, '')
  return (
    slice.includes('\n') &&
    last.length >= fence.length &&
    last === fence.charAt(0).repeat(last.length)
  )
}

/** Only signs: a list, a line, a heading, a table or a fence, or the end of one, begins like this. */
const ONLY_SIGNS =
  /^[\s>]*(?:(?:[-+*]|\d{1,9}[.)])\s+)*(?:\d{1,9}[.)]?|[-=+*_#>|:`~$\\[!<\s]*|\[[ xX]?\]?)\s*$/

/**
 * `text` without what cannot be shown yet, and with an end for everything that is open. `first` is
 * what the parser made of it as it is, with positions that count from `shift` before it.
 */
export function held(
  text: string,
  first: { nodes: readonly MarkdownNode[]; shift: number },
  read: Read,
  options: PendingOptions,
): string {
  // Half of a sign that takes two places, or of a line end.
  let shown = text.replace(/[\r\uD800-\uDBFF]$/, '')
  let leaf = lastLeaf(first.nodes)
  let shift = first.shift
  if (leaf?.type === 'code') return heldCode(shown, startOf(leaf) - shift)
  const lastLine = shown.slice(lineStart(shown))
  if (lastLine.trim() !== '' && ONLY_SIGNS.test(lastLine)) {
    shown = shown.slice(0, lineStart(shown))
    leaf = lastLeaf(read(shown))
    shift = 0
  }
  if (!leaf) return shown
  const start = startOf(leaf) - shift
  const own = shown.slice(start)
  if (leaf.type === 'definition') return own.includes('\n') ? shown : shown.slice(0, start)
  const isOver =
    leaf.type === 'paragraph'
      ? /\n[ \t>]*\n/.test(own)
      : /\n/.test(own) || /(?:^|[^\\])\|[ \t]*$/.test(own)
  if (isOver || !['paragraph', 'heading', 'tableCell'].includes(leaf.type)) return shown
  if (hasTooManySigns(own)) return shown
  const from = leaf.type === 'paragraph' ? heldLines(own) : own
  const done = completed(from, options)
  // Space at the end changes nothing, and what is the same does not have to be read again.
  return done === own.trimEnd() ? shown : shown.slice(0, start) + done
}

function heldCode(text: string, start: number): string {
  const own = text.slice(start)
  if (isMath(own, 0)) {
    if (own.length === 2) return text.slice(0, start)
    return isClosed(own) ? text : text.replace(/(?:\$|\\)$/, '')
  }
  const sign = own.charAt(0)
  if (sign !== '`' && sign !== '~') return text
  // The language is not known before the line is over.
  if (!own.includes('\n')) return text.slice(0, start)
  const last = text.slice(lineStart(text)).replace(/^[ \t>]+|[ \t]+$/g, '')
  const ends = last !== '' && last === sign.repeat(last.length)
  return ends && !isClosed(own.trimEnd()) ? text.slice(0, lineStart(text)) : text
}

/**
 * Where the first pipe is in a line that may be the names above a table, though it does not begin
 * with a pipe. In the middle of a longer text it is far more often only a pipe.
 */
function pipeIn(line: string) {
  if (line.length > 120) return -1
  const before = /^(?:[^|`\\]|\\.|`[^`]*`)*(?=\|)/.exec(line)?.[0]
  return before !== undefined && before.trim() !== '' && before.length < 60 ? before.length : -1
}

/** A paragraph that may become a table, a note with a name, or the address of a link. */
function heldLines(own: string): string {
  if (/^\[!\w*\]?[ \t]*$/.test(own)) return ''
  // `[^1]` may be the note itself, and `[1]` may be where the links with that number go.
  if (/^\[[^\]\n]{0,80}(?:\](?::[^\n]*)?)?$/.test(own)) return ''
  const lines = own.split('\n')
  const isRow = (line: string | undefined) => line !== undefined && /^[ \t>]*\|/.test(line)
  while (lines.length > 1 && lines.at(-1)?.trim() === '') lines.pop()
  const last = lines.at(-1)
  const pipe = pipeIn(last ?? '')
  if (pipe > 0) return own.slice(0, own.lastIndexOf(last ?? '') + pipe)
  if (isRow(last) && !isRow(lines.at(-2))) return lines.slice(0, -1).join('\n')
  if (isRow(last) && /^[ \t>|:-]*$/.test(last ?? '') && !isRow(lines.at(-3)))
    return lines.slice(0, -2).join('\n')
  return own
}

interface Opener {
  sign: string
  count: number
  /** Where its last sign ends. */
  end: number
  /** It could also be the end of something. */
  both: boolean
}

const isSpace = (sign: string) => sign === '' || /\s/.test(sign)
const isPunctuation = (sign: string) => /[\p{P}\p{S}]/u.test(sign)
/** Words, and not a formula. "$HOME is where" is a name and not mathematics. */
const isProse = (text: string) => /^\d/.test(text) || /(?:^|\s)[a-z]{2,} [a-z]{2,}/i.test(text)

/** Closes what is open in a line of text that ends in the middle of something. */
export function completed(text: string, { backslashMath, dropHtml }: PendingOptions): string {
  /** What is left out, in order. */
  const cuts: [from: number, to: number][] = []
  let end = text.length
  const solid = text.trimEnd().length
  let codeEnd = ''
  const openers: Opener[] = []
  const brackets: { at: number; image: boolean; openers: number }[] = []
  /** Signs that were looked for up to the end, and are not there. */
  const missing = new Set<string>()
  const find = (sign: string, from: number) => {
    if (missing.has(sign)) return -1
    const found = text.indexOf(sign, from)
    if (found < 0) missing.add(sign)
    return found
  }
  const stopAt = (at: number) => {
    end = Math.min(end, at)
    return text.length
  }

  let at = 0
  while (at < text.length) {
    const sign = text.charAt(at)
    const next = text.charAt(at + 1)

    if (sign === '\\') {
      // At the end of a line it breaks the line, but only when another line comes.
      if (at === solid - 1) at = stopAt(at)
      else if (backslashMath && (next === '(' || next === '[')) {
        const close = find(next === '(' ? '\\)' : '\\]', at + 2)
        at = close < 0 ? stopAt(at) : close + 2
      } else at += 2
      continue
    }

    if (sign === '`') {
      const run = /^`+/.exec(text.slice(at, at + 200))?.[0] ?? sign
      const close = closingRun(text, run, at + run.length, missing)
      if (close >= 0) {
        at = close + run.length
        continue
      }
      const code = text.slice(at + run.length).replace(/[`\\]+$/, '')
      if (code.trim() === '') at = stopAt(at)
      else {
        at = stopAt(at + run.length + code.length)
        codeEnd = run
      }
      continue
    }

    if (sign === '$') {
      const double = next === '$'
      const from = at + (double ? 2 : 1)
      const close = double ? find('$$', from) : closingDollar(text, from, missing)
      const inside = text.slice(from, from + 200)
      if (close >= 0) at = close + (double ? 2 : 1)
      else if (close === NOT_YET && (double || !isProse(inside))) at = stopAt(at)
      else at = from
      continue
    }

    if (sign === '<') {
      const rest = text.slice(at, at + 1000)
      const whole = /^<(?:[a-z][a-z\d+.-]*:[^\s<>]*|\/?[a-z][^<>]*|!--[\s\S]*?--)>/i.exec(rest)?.[0]
      const opens =
        /^<(?:[a-z][a-z\d+.-]*(?::[^\s<>]*|\s*\/)?)?$/i.test(rest) ||
        (dropHtml && /^<[a-z/!][^<>]*$/i.test(rest))
      at = whole ? at + whole.length : opens ? stopAt(at) : at + 1
      continue
    }

    if (sign === '!' && next === '[') {
      brackets.push({ at, image: true, openers: openers.length })
      at += 2
      continue
    }
    if (sign === '[') {
      // `list[0]` is no link.
      const isIndex = /[\p{L}\p{N}_]/u.test(text.charAt(at - 1)) && next !== '^'
      if (next === '^' && !/^\S*\]/.test(text.slice(at, at + 200))) at = stopAt(at)
      else {
        if (!isIndex) brackets.push({ at, image: false, openers: openers.length })
        at += 1
      }
      continue
    }
    if (sign === ']') {
      const bracket = brackets.pop()
      at += 1
      if (!bracket) continue
      const target = targetAt(text, at)
      if (target === 'none') continue
      if (target === 'pending') {
        if (text.charAt(bracket.at + 1) === '^' && next === '') continue
        if (!bracket.image) cuts.push([bracket.at, bracket.at + 1])
        at = stopAt(bracket.image ? bracket.at : at - 1)
      } else {
        // Nothing reaches out of a link.
        openers.length = Math.min(openers.length, bracket.openers)
        at = target
      }
      continue
    }

    if (sign === '*' || sign === '_' || sign === '~') {
      let after = at
      while (text.charAt(after) === sign) after += 1
      // It may get longer, and what follows decides what it is.
      if (after === text.length) {
        at = stopAt(at)
        continue
      }
      emphasis(openers, text, at, after)
      at = after
      continue
    }
    at += 1
  }

  for (const { at, image } of brackets) {
    if (at >= end) continue
    // Longer than the words of a link or a picture have ever been.
    if (end - at > (image ? 1000 : 300)) continue
    if (image) end = at
    else cuts.push([at, at + 1])
  }
  // The name of a sign, such as `&nbsp;`.
  if (codeEnd === '') {
    const name = /&(?:#?[a-z\d]{0,8})$/i.exec(text.slice(Math.max(0, end - 10), end))?.[0]
    if (name) end -= name.length
  }

  let out = ''
  let from = 0
  const ends = openers.map((opener) => opener.end)
  for (const [start, stop] of cuts.sort(([a], [b]) => a - b)) {
    if (start >= end) break
    out += text.slice(from, start)
    from = stop
    openers.forEach((opener, i) => {
      if ((ends[i] ?? 0) > start) opener.end -= stop - start
    })
  }
  out += text.slice(from, end)
  if (codeEnd === '') out = out.trimEnd()
  else out += codeEnd
  // What was opened just now holds nothing yet.
  for (let last = openers.at(-1); last && last.end >= out.length; last = openers.at(-1)) {
    if (last.end - last.count <= out.length) out = out.slice(0, last.end - last.count).trimEnd()
    openers.pop()
  }
  return (
    out +
    openers
      .map(({ sign, count }) => sign.repeat(count))
      .reverse()
      .join('')
  )
}

const NOT_YET = -1
/** What came after it shows that it is a price or a name. */
const NEVER = -2

function closingRun(text: string, run: string, from: number, missing: Set<string>) {
  if (missing.has(run)) return -1
  for (let at = text.indexOf(run, from); at >= 0; ) {
    let after = at
    while (text.charAt(after) === '`') after += 1
    // At the end of the text it may still get longer, and then it is not the one.
    if (after - at === run.length) return at
    at = text.indexOf(run, after)
  }
  missing.add(run)
  return -1
}

function closingDollar(text: string, from: number, missing: Set<string>) {
  if (/^\s/.test(text.charAt(from))) return NEVER
  if (missing.has('$')) return NOT_YET
  for (let at = from; at < text.length; at++) {
    const sign = text.charAt(at)
    if (sign === '\\') at += 1
    else if (sign === '$')
      return isSpace(text.charAt(at - 1)) || /\d/.test(text.charAt(at + 1)) ? NEVER : at
  }
  missing.add('$')
  return NOT_YET
}

/** Where the address after `[words]` ends. `pending` when it has begun, or may still come. */
function targetAt(text: string, at: number): number | 'none' | 'pending' {
  const sign = text.charAt(at)
  if (sign === '') return 'pending'
  if (sign === '[') {
    const close = text.indexOf(']', at)
    if (close >= 0) return close + 1
    return text.length - at < 200 ? 'pending' : 'none'
  }
  if (sign !== '(') return 'none'
  const rest = text.slice(at, at + 4000)
  const whole =
    /^\(\s*(?:<[^<>\n]*>|(?:[^\s()\\]|\\.|\((?:[^\s()\\]|\\.)*\))*)(?:\s+(?:"(?:[^"\\]|\\[\s\S])*"|'(?:[^'\\]|\\[\s\S])*'|\((?:[^()\\]|\\[\s\S])*\)))?\s*\)/.exec(
      rest,
    )?.[0]
  if (whole) return at + whole.length
  const begun = /^\(\s*(?:<[^<>\n]*>?|[^\s<]\S*)?(?:\s+(?:["'(][\s\S]*)?)?$/.test(rest)
  return begun ? 'pending' : 'none'
}

/** The rules of CommonMark for `*` and `_`, and for the two `~` of GitHub. */
function emphasis(openers: Opener[], text: string, at: number, after: number) {
  const sign = text.charAt(at)
  const before = text.charAt(at - 1)
  const next = text.charAt(after)
  const opensLeft =
    !isSpace(next) && (!isPunctuation(next) || isSpace(before) || isPunctuation(before))
  const opensRight =
    !isSpace(before) && (!isPunctuation(before) || isSpace(next) || isPunctuation(next))
  const canOpen = opensLeft && (sign !== '_' || !opensRight || isPunctuation(before))
  const canClose = opensRight && (sign !== '_' || !opensLeft || isPunctuation(next))
  const both = canOpen && canClose
  let count = after - at

  if (sign === '~') {
    if (count > 2) return
    const partner = openers.findLastIndex((other) => other.sign === sign && other.count === count)
    if (canClose && partner >= 0) openers.length = partner
    // One `~` is "about" far more often than it is a mistake.
    else if (canOpen && count === 2) openers.push({ sign, count, end: after, both })
    return
  }
  while (canClose && count > 0) {
    const partner = openers.findLastIndex(
      (other) =>
        other.sign === sign &&
        !(
          (both || other.both) &&
          (other.count + count) % 3 === 0 &&
          (other.count % 3 !== 0 || count % 3 !== 0)
        ),
    )
    const opener = openers[partner]
    if (!opener) break
    const used = opener.count > 1 && count > 1 ? 2 : 1
    openers.length = partner + 1
    opener.count -= used
    opener.end -= used
    count -= used
    if (opener.count === 0) openers.pop()
  }
  if (canOpen && count > 0) openers.push({ sign, count, end: after, both })
}
