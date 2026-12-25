import { type ComponentPropsWithoutRef, memo, useMemo, useRef, useState } from 'react'
import { Button } from '../button'
import type { Signal } from '../engine/signal'
import { useLocale } from '../look/locale'
import { ScrollArea } from '../scroll-area'
import { JumpButton, useFollow } from '../scroll-area/follow'
import { Status } from '../status'
import { type AnsiLine, type AnsiPiece, type AnsiStyle, PLAIN, parseAnsi } from './ansi'
import './terminal.css'

export type TerminalState = 'running' | 'done' | 'failed' | 'stopped'

export interface TerminalLabels extends Record<TerminalState, string> {
  copy: string
  copied: string
  copyFailed: string
  earlier: (lines: number) => string
  jump: (lines: number) => string
}

const labelsIn = (locale: string | undefined): TerminalLabels => ({
  running: 'running',
  done: 'done',
  failed: 'failed',
  stopped: 'stopped',
  copy: 'Copy',
  copied: 'Copied',
  copyFailed: 'Not copied',
  earlier: (lines) => `${lines.toLocaleString(locale)} earlier lines are not shown`,
  jump: (lines) =>
    lines === 0
      ? 'Back to the end'
      : `${lines.toLocaleString(locale)} new ${lines === 1 ? 'line' : 'lines'}`,
})

type Source =
  | {
      /** The output, line by line. Or give `text`. */
      lines: readonly string[]
      text?: undefined
    }
  | {
      /** The output as one text. Or give `lines`. */
      text: string
      lines?: undefined
    }

export type TerminalProps = Omit<ComponentPropsWithoutRef<'div'>, 'children' | 'className'> &
  Source & {
    className?: string | undefined
    /** What the output is from, such as the command. */
    label: string
    /** Whether the command still runs, and how it ended. */
    state?: TerminalState | undefined
    /** How many of the last lines are kept on the page. Copying still takes them all. */
    limit?: number | undefined
    labels?: Partial<TerminalLabels> | undefined
  }

const SIGNALS: Record<TerminalState, Signal> = {
  running: 'busy',
  done: 'done',
  failed: 'failed',
  stopped: 'open',
}

const plain = (line: string) =>
  parseAnsi(line)
    .pieces.map(({ text }) => text)
    .join('')

function Piece({ text, style }: AnsiPiece) {
  if (style === PLAIN) return text
  const { color, background, bold, dim, italic, underline, strike, inverse } = style
  const marks = { bold, dim, italic, underline, strike, inverse }
  const names = Object.entries(marks).flatMap(([name, on]) => (on ? [name] : []))
  return (
    <span data-ansi={names.join(' ')} data-color={color} data-background={background}>
      {text}
    </span>
  )
}

function Line({ pieces }: { pieces: readonly AnsiPiece[] }) {
  let at = 0
  return (
    <span className="dw-terminal-line">
      {pieces.map((piece) => {
        const key = at
        at += piece.text.length
        return <Piece key={key} {...piece} />
      })}
    </span>
  )
}

interface Parsed extends AnsiLine {
  /** Counted from the very first line, so it stays the same when earlier ones are let go. */
  number: number
  source: string
  from: AnsiStyle
}

/** Lines are drawn in blocks, so fast output redraws the last block and not every line. */
const BLOCK = 50

const Block = memo(function Block({ lines }: { lines: readonly Parsed[] }) {
  return (
    <span className="dw-terminal-block">
      {lines.map(({ number, pieces }) => (
        <Line key={number} pieces={pieces} />
      ))}
    </span>
  )
})

type Blocks = ReadonlyMap<number, readonly Parsed[]>

/** Keeps the result for every line, and the whole block, that has not changed. */
function useBlocks(source: readonly string[], limit: number): Blocks {
  const kept = useRef<Blocks>(new Map())
  return useMemo(() => {
    const blocks = new Map<number, readonly Parsed[]>()
    let number = Math.max(0, source.length - limit)
    let from = PLAIN
    while (number < source.length) {
      const key = Math.floor(number / BLOCK)
      const old = kept.current.get(key) ?? []
      const first = old[0]?.number ?? 0
      const lines: Parsed[] = []
      let same = first === number
      for (; number < Math.min(source.length, (key + 1) * BLOCK); number++) {
        const line = source[number] ?? ''
        const before = old[number - first]
        const reused = before?.source === line && before.from === from
        const parsed = reused ? before : { ...parseAnsi(line, from), number, source: line, from }
        same &&= reused
        lines.push(parsed)
        from = parsed.style
      }
      blocks.set(key, same && old.length === lines.length ? old : lines)
    }
    kept.current = blocks
    return blocks
  }, [source, limit])
}

/** Shows output. It is not a terminal to type in. */
export function Terminal({
  className,
  label,
  lines,
  text,
  state,
  limit = 1000,
  labels,
  ...rest
}: TerminalProps) {
  const words = { ...labelsIn(useLocale()), ...labels }
  const source = useMemo(() => lines ?? text?.replace(/\n$/, '').split('\n') ?? [], [lines, text])
  const blocks = useBlocks(source, limit)
  const { content, box, following, away, follow } = useFollow<HTMLPreElement>()
  const [left, setLeft] = useState<number | null>(null)
  if (following && left !== null) setLeft(null)
  if (!following && left === null) setLeft(source.length)
  const earlier = Math.max(0, source.length - limit)

  return (
    <div {...rest} className={className ? `dw-terminal ${className}` : 'dw-terminal'}>
      <div className="dw-terminal-head">
        <span className="dw-terminal-label">{label}</span>
        <span role="status">
          {state ? <Status signal={SIGNALS[state]}>{words[state]}</Status> : null}
        </span>
        <Button
          variant="quiet"
          size="small"
          run={() => navigator.clipboard.writeText(source.map(plain).join('\n'))}
          doneLabel={words.copied}
          failedLabel={words.copyFailed}
          onRunError={() => {}}
        >
          {words.copy}
        </Button>
      </div>
      <ScrollArea label={label} className="dw-terminal-scroll">
        <pre ref={content} className="dw-terminal-lines">
          {earlier > 0 ? (
            <span className="dw-terminal-earlier">{words.earlier(earlier)}</span>
          ) : null}
          {[...blocks].map(([key, lines]) => (
            <Block key={key} lines={lines} />
          ))}
        </pre>
      </ScrollArea>
      <JumpButton
        shown={away}
        onClick={() => {
          follow()
          box()?.focus({ preventScroll: true })
        }}
      >
        {words.jump(Math.max(0, source.length - (left ?? source.length)))}
      </JumpButton>
    </div>
  )
}
