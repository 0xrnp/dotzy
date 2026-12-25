import { type ComponentPropsWithoutRef, type CSSProperties, Fragment, useId } from 'react'
import { Button } from '../button'
import { highlightCode } from '../highlight'
import type { SyntaxKind } from '../look/syntax'
import { useOverflows } from '../table/table'
import './code-block.css'

export interface CodeToken {
  text: string
  /** The theme colours a `SyntaxKind`. Style others by `data-kind`. */
  kind: SyntaxKind | (string & {})
}

export interface CodeBlockProps
  extends Omit<ComponentPropsWithoutRef<'pre'>, 'children' | 'className'> {
  className?: string | undefined
  /** The text, with its line breaks. */
  code: string
  /** Shown when there is no `filename`, and set as a `language-` class on the code. */
  language?: string | undefined
  /** Shown above the code. */
  filename?: string | undefined
  /**
   * Splits the code into tokens. Their texts, joined, must be the code again. Without it, the
   * `language` is coloured by `highlightCode`.
   */
  highlight?: ((code: string) => readonly CodeToken[]) | undefined
  /** Shows the number of each line. */
  lineNumbers?: boolean | undefined
  /** Counts from 1. */
  highlightLines?: readonly number[] | undefined
  /** Every line starts with `+`, `-` or a space. The copy button takes the code after the change. */
  diff?: boolean | undefined
  copyLabel?: string | undefined
  copiedLabel?: string | undefined
  copyFailedLabel?: string | undefined
}

type Change = 'added' | 'removed' | undefined
interface Piece extends CodeToken {
  /** Offset in the code, which is what tells two equal pieces apart. */
  at: number
}

/** Cuts tokens at line ends. A token may run over many lines, such as a comment. */
function linesOf(tokens: readonly CodeToken[]): Piece[][] {
  const lines: Piece[][] = [[]]
  let at = 0
  for (const { text, kind } of tokens) {
    text.split('\n').forEach((part, i) => {
      if (i > 0) lines.push([])
      if (part) lines.at(-1)?.push({ text: part, kind, at })
      at += part.length + 1
    })
    at -= 1
  }
  return lines
}

const CHANGES: Record<string, Change> = { '+': 'added', '-': 'removed' }

function read(source: string, diff: boolean, highlight: CodeBlockProps['highlight']) {
  const raw = source.replaceAll('\r\n', '\n').replace(/\n$/, '').split('\n')
  const changes = raw.map((line) => (diff ? CHANGES[line.charAt(0)] : undefined))
  const texts = diff ? raw.map((line) => line.slice(1)) : raw
  const text = texts.join('\n')
  const pieces = linesOf(highlight?.(text) ?? [{ text, kind: 'plain' }])
  let last = 0
  const lines = texts.map((_, i) => {
    const change = changes[i]
    // Numbers are those of the code after the change, so a removed line has none.
    const number = change === 'removed' ? undefined : ++last
    return { key: `line ${i}`, number, change, pieces: pieces[i] ?? [] }
  })
  return { lines, last, result: texts.filter((_, i) => changes[i] !== 'removed').join('\n') }
}

// Elements that already mean this to assistive technology.
const ELEMENTS = { added: 'ins', removed: 'del' } as const
const SIGNS = { added: '+', removed: '−' } as const

export function CodeBlock({
  className,
  code,
  language,
  filename,
  highlight,
  lineNumbers = false,
  highlightLines = [],
  diff = false,
  copyLabel = 'Copy',
  copiedLabel = 'Copied',
  copyFailedLabel = 'Not copied',
  ...rest
}: CodeBlockProps) {
  const name = useId()
  const [box, scrolls] = useOverflows<HTMLPreElement>()
  const { lines, last, result } = read(
    code,
    diff,
    highlight ?? (language ? (text) => highlightCode(text, language) : undefined),
  )
  const title = filename ?? language
  const marks = new Set(highlightLines)

  return (
    <div className={className ? `dz-snippet ${className}` : 'dz-snippet'}>
      <div className="dz-snippet-head">
        <span id={name} className="dz-snippet-name">
          {title}
        </span>
        <Button
          variant="quiet"
          size="small"
          doneLabel={copiedLabel}
          failedLabel={copyFailedLabel}
          run={() => navigator.clipboard.writeText(result)}
          // The button says that it failed. There is nothing more to do about it.
          onRunError={() => {}}
        >
          {copyLabel}
        </Button>
      </div>
      <pre
        {...rest}
        ref={box}
        {...(scrolls ? { tabIndex: 0 } : {})}
        {...(scrolls && title ? { role: 'region', 'aria-labelledby': name } : {})}
      >
        <code
          className={language ? `dz-syntax language-${language}` : 'dz-syntax'}
          style={{ '--dz-snippet-digits': String(last).length } as CSSProperties}
        >
          {lines.map(({ key, number, change, pieces }, i) => {
            const marked = number !== undefined && marks.has(number)
            const Line = change ? ELEMENTS[change] : marked ? 'mark' : 'span'
            return (
              <Fragment key={key}>
                <Line
                  className="dz-snippet-line"
                  data-marked={marked || undefined}
                  // CSS draws both from here, so that they are never part of a selection.
                  data-number={lineNumbers ? (number ?? '') : undefined}
                  data-sign={diff ? (change ? SIGNS[change] : ' ') : undefined}
                >
                  {pieces.map(({ text, kind, at }) => (
                    <span key={at} data-kind={kind}>
                      {text}
                    </span>
                  ))}
                </Line>
                {i < lines.length - 1 ? '\n' : null}
              </Fragment>
            )
          })}
        </code>
      </pre>
    </div>
  )
}
