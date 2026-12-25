import {
  type ComponentPropsWithoutRef,
  type KeyboardEvent,
  type ReactNode,
  useMemo,
  useRef,
  useState,
} from 'react'
import { writeJson } from '../json-view/nodes'
import { Icon } from '../look/icon'
import { useLocale } from '../look/locale'
import { useLive } from '../look/use-live'
import { Toggle } from '../toggle'
import { VirtualList, type VirtualListHandle, type VirtualListLabels } from '../virtual-list'
import './log-view.css'

/** From the least to the most serious. */
export const LOG_LEVELS = ['trace', 'debug', 'info', 'warn', 'error', 'fatal'] as const
export type LogLevel = (typeof LOG_LEVELS)[number]

export interface LogLine {
  id: string | number
  text: string
  /** A line without one is always shown. */
  level?: LogLevel | undefined
  /** A date, or milliseconds since 1970. */
  time?: Date | number | undefined
  /** More about it, folded away until someone wants to see it. */
  fields?: Readonly<Record<string, unknown>> | undefined
}

export interface LogViewLabels extends VirtualListLabels {
  /** Names the switches for the levels. */
  levels: string
  level: Readonly<Record<LogLevel, string>>
  fields: (count: number) => string
}

export interface LogViewProps
  extends Omit<ComponentPropsWithoutRef<'div'>, 'children' | 'aria-label'> {
  /** Names the log for assistive technology. */
  label: string
  /** From the oldest to the newest. Hand over a new list when there are more. */
  lines: readonly LogLine[]
  /** The levels that are shown. */
  levels?: readonly LogLevel[] | undefined
  /** All of them, when left out. */
  defaultLevels?: readonly LogLevel[] | undefined
  onLevelsChange?: ((levels: LogLevel[]) => void) | undefined
  /** Keeps the newest line in view, until the reader scrolls away. */
  follow?: boolean | undefined
  /** Shows a field to find lines by their text, level and fields. */
  searchable?: boolean | undefined
  /** It is as high as its lines, up to this. A number is in pixels. */
  height?: number | string | undefined
  /** Writes the time of a line. */
  formatTime?: ((time: Date) => string) | undefined
  emptyText?: ReactNode
  /** Shown when there are lines, but none at the chosen levels. */
  noneText?: ReactNode
  labels?: Partial<LogViewLabels> | undefined
}

const LINE = 28
const SHORT = 90

/** A text as it is, anything else as JSON. */
function write(value: unknown, space?: number): string {
  if (typeof value === 'string' || typeof value === 'bigint') return String(value)
  try {
    return writeJson(value, space) ?? String(value)
  } catch {
    // It contains itself, or cannot be read. Not `String(value)`, which can throw as well.
    return '[object Object]'
  }
}
const fieldsOf = ({ fields }: LogLine) => Object.entries(fields ?? {})
const inOneLine = (line: LogLine) =>
  fieldsOf(line)
    .map(([name, value]) => `${name}=${write(value)}`)
    .join(' ')
const textOf = (line: LogLine) => `${line.level ?? ''} ${line.text} ${inOneLine(line)}`
const hasFields = (line: LogLine) => fieldsOf(line).length > 0
const keyOf = ({ id }: LogLine) => id

/** Lines of a log, as they come in. */
export function LogView({
  label,
  lines,
  levels: controlled,
  defaultLevels = LOG_LEVELS,
  onLevelsChange,
  follow = true,
  searchable = true,
  height = 420,
  formatTime,
  emptyText = 'Nothing logged yet',
  noneText = 'Nothing at these levels',
  labels,
  className,
  ...rest
}: LogViewProps) {
  const live = useLive()
  const locale = useLocale()
  const number = (n: number) => n.toLocaleString(locale)
  const words = {
    levels: 'Levels',
    fields: (count: number) => `${number(count)} ${count === 1 ? 'field' : 'fields'}`,
    jump: (count: number) =>
      count === 0 ? 'Back to the end' : `${number(count)} new ${count === 1 ? 'line' : 'lines'}`,
    ...labels,
    level: {
      trace: 'trace',
      debug: 'debug',
      info: 'info',
      warn: 'warn',
      error: 'error',
      fatal: 'fatal',
      ...labels?.level,
    },
  }
  const clock = useMemo(() => {
    const format = new Intl.DateTimeFormat(locale, {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      fractionalSecondDigits: 3,
      hourCycle: 'h23',
    })
    return (time: Date) => format.format(time)
  }, [locale])

  const [ownLevels, setOwnLevels] = useState(defaultLevels)
  const levels = controlled ?? ownLevels
  const counts = useMemo(() => {
    const found = new Map<LogLevel, number>()
    for (const { level } of lines) if (level) found.set(level, (found.get(level) ?? 0) + 1)
    return found
  }, [lines])
  const off = LOG_LEVELS.filter((level) => !levels.includes(level)).join()
  const shown = useMemo(() => {
    const hidden = new Set<string>(off.split(','))
    // The same list, so that nothing is done again for lines that only grow.
    return off === '' ? lines : lines.filter(({ level }) => !level || !hidden.has(level))
  }, [lines, off])

  const list = useRef<VirtualListHandle>(null)
  const [open, setOpen] = useState<ReadonlySet<LogLine['id']>>(new Set())
  /** The line with the focus. Tab goes on from it to what comes after the log, not to 10,000 lines. */
  const [focused, setFocused] = useState<LogLine['id'] | null>(null)

  const change = (level: LogLevel, on: boolean) => {
    const next = LOG_LEVELS.filter((one) => (one === level ? on : levels.includes(one)))
    setOwnLevels(next)
    onLevelsChange?.(next)
  }
  const fold = ({ id }: LogLine, on: boolean) => {
    list.current?.stay()
    setOpen((now) => new Set(on ? [...now, id] : [...now].filter((one) => one !== id)))
  }

  const keys = (event: KeyboardEvent, index: number, line: LogLine) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    let next = -1
    if (event.key === 'ArrowDown') {
      next = shown.findIndex((one, i) => i > index && hasFields(one))
    } else if (event.key === 'ArrowUp') {
      next = shown.findLastIndex((one, i) => i < index && hasFields(one))
    } else if (event.key === 'Home') next = shown.findIndex(hasFields)
    else if (event.key === 'End') next = shown.findLastIndex(hasFields)
    else if (event.key === 'ArrowRight') fold(line, true)
    else if (event.key === 'ArrowLeft') fold(line, false)
    else return
    event.preventDefault()
    if (next >= 0) list.current?.focus(next)
  }

  const draw = (line: LogLine, index: number) => {
    const { id, level, text, time } = line
    const when = time === undefined ? null : new Date(time)
    const fields = fieldsOf(line)
    const isOpen = open.has(id)
    return (
      <div className="dz-log-line" data-level={level}>
        {when && !Number.isNaN(when.getTime()) ? (
          // A server has another time zone. A new element takes the place of what it wrote.
          <time key={String(live)} dateTime={when.toISOString()} suppressHydrationWarning>
            {(formatTime ?? clock)(when)}
          </time>
        ) : null}
        {level ? <span className="dz-log-level">{words.level[level] ?? level}</span> : null}
        <div className="dz-log-text">
          {text}
          {fields.length > 0 ? (
            <button
              type="button"
              className="dz-log-fold"
              aria-expanded={isOpen}
              tabIndex={focused === null || focused === id ? 0 : -1}
              onClick={() => fold(line, !isOpen)}
              onKeyDown={(event) => keys(event, index, line)}
              onFocus={() => setFocused(id)}
              onBlur={() => setFocused(null)}
            >
              <Icon name="right" />
              <span>{isOpen ? words.fields(fields.length) : inOneLine(line).slice(0, SHORT)}</span>
            </button>
          ) : null}
          {isOpen && fields.length > 0 ? (
            <dl className="dz-log-fields">
              {fields.map(([name, value]) => (
                <div key={name}>
                  <dt>{name}</dt>
                  <dd>{write(value, 2)}</dd>
                </div>
              ))}
            </dl>
          ) : null}
        </div>
      </div>
    )
  }

  const switches = LOG_LEVELS.filter((level) => counts.has(level) || !levels.includes(level))
  return (
    <div {...rest} className={className ? `dz-log ${className}` : 'dz-log'}>
      {switches.length > 0 ? (
        <fieldset className="dz-log-levels">
          <legend className="dz-hidden">{words.levels}</legend>
          {switches.map((level) => (
            <Toggle
              key={level}
              pressed={levels.includes(level)}
              onPressedChange={(on) => change(level, on)}
            >
              {words.level[level]}{' '}
              <span className="dz-log-count">{number(counts.get(level) ?? 0)}</span>
            </Toggle>
          ))}
        </fieldset>
      ) : null}
      <VirtualList
        ref={list}
        label={label}
        items={shown}
        itemKey={keyOf}
        renderItem={draw}
        height={height}
        estimateHeight={LINE}
        searchBy={searchable ? textOf : undefined}
        filterable
        onFind={(line, text) => {
          const inText = `${line.level ?? ''} ${line.text}`.toLowerCase().includes(text)
          if (!inText && hasFields(line)) setOpen((now) => new Set([...now, line.id]))
        }}
        follow={follow}
        dividers={false}
        emptyText={lines.length === 0 ? emptyText : noneText}
        labels={words}
      />
    </div>
  )
}
