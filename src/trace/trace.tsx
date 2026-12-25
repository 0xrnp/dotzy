import {
  type ComponentPropsWithoutRef,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  memo,
  type RefObject,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { numberTicks } from '../chart/scale'
import type { Signal } from '../engine/signal'
import type { Tone } from '../engine/wire'
import { inDevelopment } from '../look/dev'
import { Icon } from '../look/icon'
import { useLocale } from '../look/locale'
import { useDotwork } from '../look/provider'
import { durationFormat } from '../pipeline/duration'
import { type Bar, TracePlot } from './plot'
import {
  clipRows,
  criticalPath,
  openRows,
  pathOver,
  readSpans,
  type Span,
  type TraceSpan,
} from './spans'
import './trace.css'

export interface TraceLabels {
  /** Words for a signal, shown beside the name when it is not plain good news. */
  signals: Partial<Record<Signal, string>>
  /** For assistive technology: how long the whole request waited for this span alone. */
  critical: (duration: string) => string
  /** Beside a span that is folded. */
  inside: (count: number) => string
}

export interface TraceProps
  extends Omit<ComponentPropsWithoutRef<'div'>, 'children' | 'onSelect' | 'aria-label'> {
  /** Names the trace for assistive technology. */
  label: string
  /** In any order. */
  spans: readonly TraceSpan[]
  /** The colour of the critical path: one of the theme, such as `good`, or any CSS colour. */
  color?: Tone | undefined
  /** The id of the chosen span. A new one is scrolled into view. */
  selected?: string | null | undefined
  defaultSelected?: string | null | undefined
  /** Called with the span that someone chose. */
  onSelect?: ((id: string, span: TraceSpan) => void) | undefined
  /** The ids of the spans whose children are hidden. */
  folded?: readonly string[] | undefined
  defaultFolded?: readonly string[] | undefined
  onFoldedChange?: ((ids: readonly string[]) => void) | undefined
  empty?: string | undefined
  /** How times are written, such as `en-IN`. */
  locale?: string | undefined
  labels?: Partial<TraceLabels> | undefined
}

const ENGLISH: TraceLabels = {
  signals: {
    failed: 'failed',
    down: 'failed',
    strained: 'slow',
    busy: 'running',
    open: 'never ran',
  },
  critical: (duration) => `critical path ${duration}`,
  inside: (count) => `${count} inside`,
}

const NOTHING: readonly string[] = []
/** Rows that a server draws, and that are drawn until the height is known. */
const AT_FIRST = 40
/** Rows that are ready above and below what can be seen. */
const BEYOND = 16

interface Range {
  first: number
  last: number
}

/** A measure from the style sheet, which has others for a narrow page. */
const measure = (box: HTMLElement, name: 'row' | 'middle' | 'joined') =>
  Number.parseFloat(getComputedStyle(box).getPropertyValue(`--dw-trace-${name}`)) || 0

/** The rows worth drawing. It changes only when what can be seen comes near its end. */
function useRange(view: RefObject<HTMLElement | null>, total: number) {
  const [range, setRange] = useState<Range>({ first: 0, last: AT_FIRST })
  // Asking the browser for styles while someone scrolls would make it work them out every time.
  const row = useRef(0)
  const look = useCallback(() => {
    const box = view.current
    if (!box || row.current === 0) return
    const top = Math.floor(box.scrollTop / row.current)
    const bottom = Math.ceil((box.scrollTop + box.clientHeight) / row.current)
    setRange((now) => {
      const enough = now.first <= Math.max(0, top - 2) && now.last >= Math.min(total, bottom + 2)
      const many = now.last - now.first > bottom - top + 3 * BEYOND
      return enough && !many ? now : { first: Math.max(0, top - BEYOND), last: bottom + BEYOND }
    })
  }, [view, total])
  useLayoutEffect(() => {
    const box = view.current
    if (!box) return
    const measureRow = () => {
      row.current = measure(box, 'row')
      look()
    }
    measureRow()
    const observer = new ResizeObserver(measureRow)
    observer.observe(box)
    return () => observer.disconnect()
  }, [view, look])
  return [range, look] as const
}

interface RowProps {
  id: string
  spanId: string
  index: number
  level: number
  position: number
  siblings: number
  open: boolean | undefined
  rails: string
  label: string
  service: string | undefined
  signal: Signal
  word: string | undefined
  inside: string | undefined
  took: string
  critical: string | undefined
  selected: boolean
  active: boolean
}

const Row = memo(function Row(row: RowProps) {
  const { index, level, open, rails, signal, critical } = row
  return (
    <div
      role="treeitem"
      id={row.id}
      className="dw-trace-row"
      data-span={row.spanId}
      data-signal={signal}
      data-critical={critical !== undefined || undefined}
      data-active={row.active || undefined}
      tabIndex={-1}
      aria-level={level}
      aria-posinset={row.position}
      aria-setsize={row.siblings}
      aria-expanded={open}
      aria-selected={row.selected}
      style={{ '--dw-trace-at': index } as CSSProperties}
    >
      <span className="dw-trace-name">
        {[...rails].map((rail, i) => (
          // Every beginning of the text is there once, because each one is longer than the last.
          <span
            key={rails.slice(0, i + 1)}
            className="dw-trace-rail"
            data-rail={rail}
            aria-hidden="true"
          />
        ))}
        <span className="dw-trace-toggle" data-open={open} aria-hidden="true">
          {open === undefined ? null : <Icon name="right" />}
        </span>
        <span className="dw-trace-label" title={row.label}>
          {row.label}
        </span>
        {row.service ? (
          <>
            <span className="dw-hidden">, </span>
            <span className="dw-trace-service">{row.service}</span>
          </>
        ) : null}
        {row.word ? (
          <>
            <span className="dw-hidden">, </span>
            <span className="dw-trace-word">{row.word}</span>
          </>
        ) : null}
        {row.inside ? (
          <>
            <span className="dw-hidden">, </span>
            <span className="dw-trace-inside">{row.inside}</span>
          </>
        ) : null}
      </span>
      <span className="dw-hidden">, </span>
      <span className="dw-trace-took">{row.took}</span>
      {critical ? <span className="dw-hidden">, {critical}</span> : null}
    </div>
  )
})

function countInside(span: Span): number {
  let count = 0
  const open = [...span.children]
  for (let one = open.pop(); one; one = open.pop()) {
    count++
    for (const child of one.children) open.push(child)
  }
  return count
}

/** Whole and simple steps, in the unit that a time this long is written in. */
function ticksFor(total: number): number[] {
  const unit = total >= 7_200_000 ? 3_600_000 : total >= 120_000 ? 60_000 : total >= 2000 ? 1000 : 1
  return total > 0 ? numberTicks(0, total / unit, 6).map((tick) => tick * unit) : []
}

/** One request, and everything it waited for. The lit wire is what made it take this long. */
export function Trace({
  label,
  spans,
  color,
  selected: controlledSelected,
  defaultSelected = null,
  onSelect,
  folded: controlledFolded,
  defaultFolded = NOTHING,
  onFoldedChange,
  empty = 'Nothing was recorded',
  locale,
  labels,
  className,
  style,
  onBlur,
  onKeyDown,
  onClick,
  onMouseDown,
  onScroll,
  ...rest
}: TraceProps) {
  const id = useId()
  const format = durationFormat(useLocale(locale))
  const words = { ...ENGLISH, ...labels }
  const signals = { ...ENGLISH.signals, ...labels?.signals }
  const { motion, revision } = useDotwork()
  const [ownSelected, setOwnSelected] = useState(defaultSelected)
  const [ownFolded, setOwnFolded] = useState(defaultFolded)
  const [focused, setFocused] = useState<string | null>(null)
  /** Someone uses the mouse, so there is no frame around the row until the next key. */
  const [byMouse, setByMouse] = useState(false)
  const selected = controlledSelected === undefined ? ownSelected : controlledSelected
  const folded = controlledFolded ?? ownFolded

  const view = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const plot = useRef<TracePlot | null>(null)

  const request = useMemo(() => readSpans(spans), [spans])
  const pieces = useMemo(() => criticalPath(request), [request])
  const { byId, roots, start, end, problems } = request
  const rows = useMemo(() => openRows(roots, new Set(folded)), [roots, folded])
  /** The row of a span, or of the one that it is folded into. */
  const rowOf = useMemo(() => {
    const places = new Map(rows.map(({ one }, i) => [one.id, i]))
    return (key: string | null | undefined) => {
      let one = byId.get(key ?? '')
      while (one && !places.has(one.id)) one = byId.get(one.span.parent ?? '')
      return places.get(one?.id ?? '')
    }
  }, [rows, byId])
  /** The critical path over the rows, and how much of it is in each. */
  const way = useMemo(() => {
    const times = new Map<number, number>()
    for (const { id: key, from, to } of pieces) {
      const row = rowOf(key) ?? 0
      times.set(row, (times.get(row) ?? 0) + to - from)
    }
    return { times, lines: pathOver(pieces, { start, end }, (key) => rowOf(key) ?? 0) }
  }, [rowOf, pieces, start, end])

  const [range, look] = useRange(view, rows.length)
  const first = Math.min(range.first, Math.max(0, rows.length - 1))
  const last = Math.min(range.last, rows.length)

  const active = rowOf(focused) ?? rowOf(selected) ?? 0

  useEffect(() => {
    if (!inDevelopment()) return
    for (const problem of problems) console.warn(`Trace: ${problem}.`)
  }, [problems])

  const latest = useRef(motion)
  latest.current = motion
  const isEmpty = rows.length === 0
  useLayoutEffect(() => {
    if (isEmpty || !canvas.current) return
    const made = new TracePlot(canvas.current, latest.current)
    plot.current = made
    return () => {
      made.destroy()
      plot.current = null
    }
  }, [isEmpty])
  useLayoutEffect(() => plot.current?.setMotion(motion), [motion])
  useEffect(() => plot.current?.refresh(revision), [revision])

  const draw = useCallback(() => {
    const box = view.current
    if (!box) return
    const share = (time: number) => (time - start) / (end - start || 1)
    const bars = rows.slice(first, last).flatMap(({ one }, i): Bar[] => {
      const { id, span, timed } = one
      const { signal = 'idle' } = span
      const place = { from: share(one.start), to: share(one.end), row: first + i }
      return timed ? [{ id, signal, ...place }] : []
    })
    plot.current?.show({
      first,
      bars,
      path: way.lines.flatMap((line) => clipRows(line, first - 1, last)),
      joined: measure(box, 'joined') === 1,
      row: measure(box, 'row'),
      middle: measure(box, 'middle'),
      color,
    })
  }, [rows, way, first, last, start, end, color])
  useLayoutEffect(draw, [draw])
  // A narrow page gives every row two lines, and the wires go where the rows go.
  useEffect(() => {
    const box = view.current
    if (!box) return
    let height = measure(box, 'row')
    const observer = new ResizeObserver(() => {
      if (measure(box, 'row') === height) return
      height = measure(box, 'row')
      draw()
    })
    observer.observe(box)
    return () => observer.disconnect()
  }, [draw])

  const fold = (next: readonly string[]) => {
    setOwnFolded(next)
    onFoldedChange?.(next)
  }
  const toggle = (index: number) => {
    const row = rows[index]
    if (!row || row.open === undefined) return
    fold(row.open ? [...folded, row.one.id] : folded.filter((key) => key !== row.one.id))
  }
  const select = (index: number) => {
    const span = rows[index]?.one.span
    if (!span) return
    setOwnSelected(span.id)
    onSelect?.(span.id, span)
  }
  const go = useCallback(
    (index: number) => {
      const at = Math.min(rows.length - 1, Math.max(0, index))
      const box = view.current
      const row = rows[at]
      if (!row || !box) return
      setFocused(row.one.id)
      const height = measure(box, 'row')
      const head = box.querySelector<HTMLElement>('.dw-trace-axis')?.offsetHeight ?? 0
      const lowest = head + (at + 1) * height - box.clientHeight
      if (at * height < box.scrollTop) box.scrollTop = at * height
      else if (lowest > box.scrollTop) box.scrollTop = lowest
    },
    [rows],
  )
  // Once for every choice, also one that the page makes, such as "go to the error".
  const shown = useRef<string | null>(null)
  useLayoutEffect(() => {
    if (selected === shown.current) return
    const index = rowOf(selected)
    // The spans can come later than the choice.
    if (selected !== null && index === undefined) return
    shown.current = selected
    if (index !== undefined) go(index)
  }, [selected, rowOf, go])

  const keyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(event)
    setByMouse(false)
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return
    const row = rows[active]
    const box = view.current
    if (!row || !box) return
    const page = Math.max(1, Math.floor(box.clientHeight / (measure(box, 'row') || 1)) - 2)
    switch (event.key) {
      case 'ArrowDown':
        go(active + 1)
        break
      case 'ArrowUp':
        go(active - 1)
        break
      case 'PageDown':
        go(active + page)
        break
      case 'PageUp':
        go(active - page)
        break
      case 'Home':
        go(0)
        break
      case 'End':
        go(rows.length - 1)
        break
      case 'ArrowRight':
        if (row.open === false) toggle(active)
        else if (row.open) go(active + 1)
        break
      case 'ArrowLeft':
        if (row.open) toggle(active)
        else if (row.parent) go(rowOf(row.parent.id) ?? 0)
        break
      case '*': {
        const beside = new Set(
          rows.filter(({ parent }) => parent === row.parent).map(({ one }) => one.id),
        )
        fold(folded.filter((key) => !beside.has(key)))
        break
      }
      case 'Enter':
      case ' ':
        select(active)
        break
      default:
        return
    }
    event.preventDefault()
  }

  // The keyboard belongs to the tree. A row that had it would take it along when it is scrolled away.
  const hold = (event: MouseEvent<HTMLDivElement>) => {
    onMouseDown?.(event)
    if (event.defaultPrevented || !(event.target instanceof Element)) return
    if (!event.target.closest('.dw-trace-row')) return
    event.preventDefault()
    setByMouse(true)
    view.current?.focus({ preventScroll: true })
  }
  const press = (event: MouseEvent<HTMLDivElement>) => {
    onClick?.(event)
    if (event.defaultPrevented || !(event.target instanceof Element)) return
    const key = event.target.closest('.dw-trace-row')?.getAttribute('data-span')
    const index = rowOf(key)
    if (index === undefined) return
    view.current?.focus({ preventScroll: true })
    setFocused(key ?? null)
    if (event.target.closest('.dw-trace-toggle') && rows[index]?.open !== undefined) toggle(index)
    else select(index)
  }

  // The row with the keyboard is always there, also when it is scrolled away.
  const drawn = rows.slice(first, last).map((_, i) => first + i)
  if (rows.length > 0 && !drawn.includes(active)) drawn.push(active)
  const total = end - start
  const ticks = ticksFor(total)
  const atOf = (time: number) => ({ '--dw-trace-at': time / (total || 1) }) as CSSProperties

  return (
    <div className={className ? `dw-trace ${className}` : 'dw-trace'} style={style}>
      {isEmpty ? (
        <p className="dw-trace-empty">{empty}</p>
      ) : (
        <div
          {...rest}
          ref={view}
          role="tree"
          aria-label={label}
          tabIndex={0}
          aria-activedescendant={`${id}-${active}`}
          className="dw-trace-view"
          data-mouse={byMouse || undefined}
          onBlur={(event) => {
            onBlur?.(event)
            setByMouse(false)
          }}
          onKeyDown={keyDown}
          onMouseDown={hold}
          onClick={press}
          onScroll={(event) => {
            onScroll?.(event)
            look()
          }}
        >
          <div className="dw-trace-axis" aria-hidden="true">
            <span className="dw-trace-times">
              {ticks.map((time) => (
                <span
                  key={time}
                  className="dw-trace-tick"
                  data-late={time > 0.85 * total || undefined}
                  style={atOf(time)}
                >
                  {format(time)}
                </span>
              ))}
            </span>
          </div>
          <div
            role="presentation"
            className="dw-trace-sheet"
            style={{ '--dw-trace-rows': rows.length } as CSSProperties}
          >
            <span className="dw-trace-times" aria-hidden="true">
              {ticks.map((time) => (
                <span key={time} className="dw-trace-line" style={atOf(time)} />
              ))}
            </span>
            {drawn.map((index) => {
              const row = rows[index]
              if (!row) return null
              const { one } = row
              const { span } = one
              const { signal = 'idle' } = span
              const waited = way.times.get(index)
              return (
                <Row
                  key={span.id}
                  id={`${id}-${index}`}
                  spanId={span.id}
                  index={index}
                  level={row.level}
                  position={row.position}
                  siblings={row.siblings}
                  open={row.open}
                  rails={row.rails}
                  label={span.label}
                  service={span.service}
                  signal={signal}
                  word={signals[signal]}
                  inside={row.open === false ? words.inside(countInside(one)) : undefined}
                  took={one.timed ? format(one.end - one.start) : ''}
                  critical={waited === undefined ? undefined : words.critical(format(waited))}
                  selected={span.id === selected}
                  active={index === active}
                />
              )
            })}
            <span
              className="dw-trace-times dw-trace-wires"
              aria-hidden="true"
              style={{ '--dw-trace-at': first, '--dw-trace-rows': last - first } as CSSProperties}
            >
              <canvas ref={canvas} />
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
