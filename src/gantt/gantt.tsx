import {
  type ComponentPropsWithoutRef,
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { Button } from '../button'
import { intlFor } from '../date-picker/dates'
import type { Tone } from '../engine/wire'
import { inDevelopment } from '../look/dev'
import { Icon } from '../look/icon'
import { useLocale } from '../look/locale'
import { useDotzy } from '../look/provider'
import { useLive } from '../look/use-live'
import { SegmentedControl } from '../toggle'
import { Toolbar, ToolbarButton } from '../toolbar'
import { Wire } from '../wire'
import { linesOf, placeOf } from './lines'
import { GanttPlot } from './plot'
import { GanttRow } from './row'
import {
  findCritical,
  type GanttPlan,
  type GanttTask,
  type Row,
  readPlan,
  rowsOf,
  signalOf,
  type Work,
} from './tasks'
import {
  type Cell,
  cellsOf,
  dateWriter,
  dayNow,
  type GanttScale,
  type GanttTime,
  readTime,
  SCALES,
  startOf,
  weekdayOf,
} from './time'
import { type GanttChange, useChanges } from './use-changes'
import { movedDates, type Part, useMoving } from './use-moving'
import { ENGLISH, type GanttLabels } from './words'
import './gantt.css'

export interface GanttProps<Task extends GanttTask = GanttTask>
  extends Omit<ComponentPropsWithoutRef<'div'>, 'children' | 'aria-label'> {
  /** Names the chart for assistive technology. */
  label: string
  /** In the order of their rows, when the page keeps them. Those of one group stand together. */
  tasks?: readonly Task[] | undefined
  defaultTasks?: readonly Task[] | undefined
  /** Tasks can be moved and stretched. */
  editable?: boolean | undefined
  /**
   * Called with all tasks when one has got other dates. Return a promise, and the task shows that it
   * is on its way. When that fails, the task goes back to where it was. Nothing that needs it moves
   * along: what now begins too early is only marked.
   */
  onTasksChange?: ((tasks: Task[], change: GanttChange<Task>) => unknown) | undefined
  /** Called when `onTasksChange` fails. Without it the error goes to the global error handler. */
  onTasksChangeError?: ((error: unknown, change: GanttChange<Task>) => void) | undefined
  /** Called when a task is pressed, or Enter on its row. */
  onTaskPress?: ((task: Task) => void) | undefined
  /** `day`, `week`, `month` or `quarter`, when the page keeps it. */
  scale?: GanttScale | undefined
  defaultScale?: GanttScale | undefined
  onScaleChange?: ((scale: GanttScale) => void) | undefined
  /** Names of the groups whose tasks are hidden. */
  folded?: readonly string[] | undefined
  defaultFolded?: readonly string[] | undefined
  onFoldedChange?: ((groups: readonly string[]) => void) | undefined
  /** The day of the line across the chart. That of the visitor when left out, `null` for none. */
  today?: GanttTime | null | undefined
  /** Lights what decides the end: if one of these tasks takes a day longer, so does everything. */
  critical?: boolean | undefined
  /** Colour of what works: a name from the theme or any CSS colour. Late work keeps its own. */
  color?: Tone | undefined
  /** Days on which nobody works, from 0 for Sunday. */
  weekend?: readonly number[] | undefined
  /** The day a week starts with, from 0 for Sunday. That of the language when left out. */
  weekStartsOn?: 0 | 1 | 2 | 3 | 4 | 5 | 6 | undefined
  empty?: string | undefined
  locale?: string | undefined
  labels?: Partial<GanttLabels> | undefined
}

const NOTHING: readonly never[] = []
const WEEKEND: readonly number[] = [6, 0]
const NAMES: readonly GanttScale[] = ['day', 'week', 'month', 'quarter']
const RULE = { taper: false, swell: 0.6, sag: 4, gap: 8, every: 60 } as const
/** Rows and pixels that are ready around what can be seen. */
const ROWS_BEYOND = 10
const TIME_BEYOND = 360
/** What a server draws, and what is drawn until the size is known. */
const AT_FIRST = { row: 40, middle: 20, names: 220, room: 900, height: 600 }

interface Latest<Task extends GanttTask> {
  /** The tasks without the one that is held at this moment. */
  stored: GanttPlan<Task>
  range: Cell
  px: number
  rows: readonly Row<Task>[]
  size: typeof AT_FIRST
}
const NO_RANGE: Cell = { from: 0, to: 0 }

const everyMinute = (tell: () => void) => {
  const timer = setInterval(tell, 30_000)
  return () => clearInterval(timer)
}
const unknown = () => null

/** Work over time: what comes when, what waits for what, and what is late. */
export function Gantt<Task extends GanttTask>({
  label,
  tasks: controlled,
  defaultTasks = NOTHING,
  editable = false,
  onTasksChange,
  onTasksChangeError,
  onTaskPress,
  scale: controlledScale,
  defaultScale = 'week',
  onScaleChange,
  folded: controlledFolded,
  defaultFolded = NOTHING,
  onFoldedChange,
  today: givenToday,
  critical = false,
  color,
  weekend = WEEKEND,
  weekStartsOn,
  empty = 'Nothing planned',
  locale,
  labels,
  className,
  ...rest
}: GanttProps<Task>) {
  const id = useId()
  const live = useLive()
  const language = useLocale(locale)
  const words = { ...ENGLISH, ...labels }
  const signals = { ...ENGLISH.signals, ...labels?.signals }
  const write = useMemo(() => dateWriter(language), [language])
  const starts = useMemo(
    () => weekStartsOn ?? intlFor(language).weekStartsOn,
    [weekStartsOn, language],
  )
  const { motion, revision } = useDotzy()

  const clock = useSyncExternalStore(everyMinute, dayNow, unknown)
  const read = givenToday === undefined ? undefined : readTime(givenToday, live)
  const today = read === undefined ? clock : read === null ? null : Math.floor(read.at)

  const [ownScale, setOwnScale] = useState(defaultScale)
  const wanted = controlledScale ?? ownScale
  const scale = SCALES[wanted] ? wanted : 'week'
  const { width: px, fine, coarse, room } = SCALES[scale]
  const [ownFolded, setOwnFolded] = useState(defaultFolded)
  const folded = controlledFolded ?? ownFolded

  const [news, setNews] = useState('')
  const [focused, setFocused] = useState<string | null>(null)
  const [byMouse, setByMouse] = useState(false)
  const [size, setSize] = useState(AT_FIRST)
  const [seen, setSeen] = useState({ first: 0, last: 30, left: 0, right: 1200 })

  const root = useRef<HTMLDivElement>(null)
  const view = useRef<HTMLDivElement>(null)
  const table = useRef<HTMLTableElement>(null)
  const corner = useRef<HTMLDivElement>(null)
  const axis = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const plot = useRef<GanttPlot | null>(null)

  const isRtl = useCallback(
    () => view.current !== null && getComputedStyle(view.current).direction === 'rtl',
    [],
  )

  const datesIn = (work: Work<Task>) => (work.start ? write.span(work.start, work.end) : '')
  const say = (task: GanttTask) => {
    const start = readTime(task.start, live)
    return start ? write.span(start, readTime(task.end, live)) : ''
  }

  const saving = useChanges<Task>({
    tasks: controlled,
    defaultTasks,
    onTasksChange,
    onTasksChangeError,
    onBack: (task) => setNews(words.failed(String(task.label), say(task))),
  })
  const { tasks, over, phaseOf } = saving

  /** Without the task that is held at this moment. */
  const stored = useMemo(() => readPlan(tasks, live, over), [tasks, live, over])
  const latest = useRef<Latest<Task>>({ stored, range: NO_RANGE, px, rows: NOTHING, size })

  const moving = useMoving<Task>({
    editable,
    workOf: (key) => latest.current.stored.byKey.get(key),
    free: (key) => phaseOf(key) !== 'busy',
    view: () => view.current,
    edges: () => {
      const box = view.current?.getBoundingClientRect()
      if (!box) return [0, 0]
      const names = size.names
      return isRtl() ? [box.left, box.right - names] : [box.left + names, box.right]
    },
    dayAt: (x) => {
      const box = view.current?.getBoundingClientRect()
      if (!box || !view.current) return 0
      const from = isRtl() ? box.right - x : x - box.left
      const { range } = latest.current
      return range.from + (from + Math.abs(view.current.scrollLeft) - size.names) / px
    },
    onChange: (kind, key, dates) => {
      const work = latest.current.stored.byKey.get(key)
      if (!work) return
      setFocused(key)
      const text = say({ ...work.task, ...dates })
      setNews(kind === 'lifted' ? words.lifted(work.label, text) : words.moved(text))
    },
    onEnd: (work, dates) => {
      if (!dates) {
        setNews(words.returned(work.label, say(work.task)))
        return
      }
      setNews(words.dropped(work.label, say({ ...work.task, ...dates })))
      saving.save(work, dates, latest.current.stored.works)
    },
  })
  const { held } = moving

  const plan = useMemo(() => {
    if (!held) return stored
    return readPlan(
      stored.works.map(({ task }) => task),
      live,
      (key, task) => (key === held.key ? movedDates(task, held) : undefined),
    )
  }, [stored, held, live])
  const { works, byKey, needs, loops, problems } = plan

  const off = useMemo(() => new Set(weekend), [weekend])
  const decides = useMemo(
    () => (critical ? findCritical(plan, off) : new Set<never>()),
    [critical, plan, off],
  )
  const rows = useMemo(() => rowsOf(plan, new Set(folded)), [plan, folded])
  const places = useMemo(() => new Map(rows.map(({ key }, i) => [key, i])), [rows])

  /** From the first day that is shown to the end of the last one. */
  const span = useMemo(() => {
    let from = Number.POSITIVE_INFINITY
    let to = Number.NEGATIVE_INFINITY
    // Also where the held task was: a start that moves under the pointer would carry it away.
    for (const list of [works, stored.works])
      for (const work of list) {
        if (!work.timed) continue
        from = Math.min(from, work.from)
        to = Math.max(to, work.to + 1)
      }
    return from <= to ? { from, to } : null
  }, [works, stored])
  const range = useMemo(() => {
    const { from, to } = span ?? { from: today ?? 0, to: (today ?? 0) + 1 }
    const first = startOf(fine, from - room, starts)
    // Time goes on to the edge of what can be seen.
    const last = Math.max(to + room, first + Math.ceil(size.room / px))
    return { from: first, to: Math.ceil(last) }
  }, [span, today, fine, room, starts, size.room, px])
  const length = (range.to - range.from) * px
  const xOf = useCallback((day: number) => (day - range.from) * px, [range.from, px])

  latest.current = { stored, range, px, rows, size }

  const isEmpty = rows.length === 0

  useEffect(() => {
    if (!inDevelopment()) return
    for (const problem of problems.slice(0, 10)) console.warn(`Gantt: ${problem}.`)
  }, [problems])

  // What is held can go away, or be taken from the person, while it is held.
  const holds = held !== null && editable && stored.byKey.has(held.key)
  const letGo = useRef(moving.end)
  letGo.current = moving.end
  useEffect(() => {
    if (held && !holds) letGo.current(false)
  }, [held, holds])

  /** Which part has to be drawn. It changes only when what can be seen comes near its end. */
  const look = useCallback(() => {
    const box = view.current
    if (!box) return
    const { size, rows, px, range } = latest.current
    const top = Math.floor(box.scrollTop / size.row)
    const bottom = Math.ceil((box.scrollTop + box.clientHeight) / size.row)
    const left = Math.abs(box.scrollLeft)
    const right = left + box.clientWidth - size.names
    const whole = (range.to - range.from) * px
    anchor.current = {
      px,
      start: range.from + left / px,
      middle: range.from + (left + right) / 2 / px,
    }
    setSeen((now) => {
      const enough =
        now.first <= Math.max(0, top - 2) &&
        now.last >= Math.min(rows.length, bottom + 2) &&
        now.left <= Math.max(0, left - 60) &&
        now.right >= Math.min(whole, right + 60)
      const many =
        now.last - now.first > bottom - top + 3 * ROWS_BEYOND ||
        now.right - now.left > right - left + 3 * TIME_BEYOND
      if (enough && !many) return now
      return {
        first: Math.max(0, top - ROWS_BEYOND),
        last: bottom + ROWS_BEYOND,
        left: Math.max(0, left - TIME_BEYOND),
        right: right + TIME_BEYOND,
      }
    })
  }, [])
  /** The day that is at the edge and in the middle of what can be seen. */
  const anchor = useRef<{ px: number; start: number; middle: number } | null>(null)

  useLayoutEffect(() => {
    const box = view.current
    if (!box || isEmpty) return
    const measure = () => {
      const row = box.querySelector<HTMLElement>('.dz-gantt-row')
      const names = corner.current?.offsetWidth ?? 0
      if (!row || box.clientWidth === 0) return
      const next = {
        row: row.offsetHeight,
        middle: Number.parseFloat(getComputedStyle(box).getPropertyValue('--dz-gantt-middle')),
        names,
        room: box.clientWidth - names,
        height: box.clientHeight,
      }
      setSize((old) => {
        const same = (Object.keys(next) as (keyof typeof next)[]).every((k) => old[k] === next[k])
        return same ? old : next
      })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    return () => observer.disconnect()
  }, [isEmpty])

  /** It opens at today, or at the first task. After that the person decides. */
  const opened = useRef(false)
  // The place stays under the eye when time gets longer at its start, or another scale.
  useLayoutEffect(() => {
    const box = view.current
    if (!box) return
    const sign = getComputedStyle(box).direction === 'rtl' ? -1 : 1
    const width = box.clientWidth - size.names
    const before = anchor.current
    const to = (day: number, share: number) => {
      const left = Math.max(0, (day - range.from) * px - share * width)
      if (Math.abs(Math.abs(box.scrollLeft) - left) >= 1) box.scrollLeft = sign * left
    }
    if (!opened.current) {
      if (!live || box.clientWidth === 0) return
      const inside = today !== null && span !== null && today >= span.from && today <= span.to
      opened.current = true
      // The state may still hold the width of the names from before the first measure.
      const room = box.clientWidth - (corner.current?.offsetWidth ?? 0)
      // Not for a few days that would fit as well.
      if (inside && (today - range.from) * px > 0.6 * room)
        box.scrollLeft = sign * Math.max(0, (today - range.from) * px - 0.35 * room)
    } else if (before && before.px !== px) to(before.middle, 0.5)
    else if (before) to(before.start, 0)
    look()
  }, [range.from, px, live, size, today, span, look])
  // After every render, because other rows can be in view now. It asks for another only then.
  useLayoutEffect(look)

  const latestMotion = useRef(motion)
  latestMotion.current = motion
  useLayoutEffect(() => {
    if (isEmpty || !canvas.current) return
    const made = new GanttPlot(canvas.current, latestMotion.current)
    plot.current = made
    return () => {
      made.destroy()
      plot.current = null
    }
  }, [isEmpty])
  useLayoutEffect(() => plot.current?.setMotion(motion), [motion])
  useEffect(() => plot.current?.refresh(revision), [revision])

  const first = Math.min(seen.first, Math.max(0, rows.length - 1))
  const last = Math.min(seen.last, rows.length)
  const left = Math.min(seen.left, Math.max(0, length - size.room))
  const right = Math.min(seen.right, length)
  const activeAt = places.get(focused ?? '') ?? 0
  const activeRow = rows[activeAt]
  const lights = held?.key ?? focused

  // After every render that changes something of it, because the wires go where the bars go.
  useLayoutEffect(() => {
    const window = {
      left,
      right,
      top: first * size.row,
      bottom: last * size.row,
    }
    const scene = {
      rows,
      rowOf: (key: string) => places.get(key),
      first,
      last,
      window,
      height: size.row,
      middle: size.middle,
      xOf,
      today,
      critical: decides,
      active: lights,
      color,
      phaseOf,
    }
    plot.current?.show({
      lines: linesOf(scene, needs),
      left,
      top: window.top,
      mirrored: isRtl(),
    })
  }, [
    rows,
    places,
    needs,
    first,
    last,
    left,
    right,
    size,
    xOf,
    today,
    decides,
    lights,
    color,
    phaseOf,
    isRtl,
  ])

  const fold = (next: readonly string[]) => {
    setOwnFolded(next)
    onFoldedChange?.(next)
  }
  const toggle = (name: string, open: boolean) =>
    fold(open ? [...folded, name] : folded.filter((one) => one !== name))

  /** Scrolls to a bar that cannot be seen. */
  const showTime = (key: string) => {
    const box = view.current
    const work = byKey.get(key)
    if (!box || !work?.timed) return
    const [from, to] = placeOf(work, xOf)
    const start = Math.abs(box.scrollLeft)
    const width = box.clientWidth - size.names
    if (to > start + 24 && from < start + width - 24) return
    const next = Math.max(0, from - width * 0.2)
    box.scrollLeft = isRtl() ? -next : next
  }
  const go = (index: number) => {
    const box = view.current
    const at = Math.min(rows.length - 1, Math.max(0, index))
    const row = rows[at]
    if (!box || !row) return
    setFocused(row.key)
    const head = axis.current?.offsetHeight ?? 0
    const lowest = head + (at + 1) * size.row - box.clientHeight
    if (at * size.row < box.scrollTop) box.scrollTop = at * size.row
    else if (lowest > box.scrollTop) box.scrollTop = lowest
    showTime(row.key)
  }
  const shown = useRef(showTime)
  shown.current = showTime
  useLayoutEffect(() => {
    if (!held) return
    if (held.by === 'keys') shown.current(held.key)
    // The new dates stand on the side that has room for them.
    const tag = view.current?.querySelector<HTMLElement>('.dz-gantt-tag')
    const bar = tag?.parentElement?.getBoundingClientRect()
    const box = view.current?.getBoundingClientRect()
    if (!tag || !bar || !box) return
    const need = tag.offsetWidth + 34
    const [left, right] = [bar.left - box.left, box.right - bar.right]
    const [after, before] = isRtl() ? [left, right] : [right, left]
    // Without room on either, they stand only under the chart.
    tag.dataset.side = after >= need ? 'after' : before >= need + size.names ? 'before' : 'none'
  }, [held, isRtl, size.names])

  const holdingKeys = (event: KeyboardEvent) => {
    const onward = isRtl() ? -1 : 1
    const part: Part = event.shiftKey ? 'end' : 'all'
    switch (event.key) {
      case 'ArrowRight':
        moving.step(part, onward)
        return true
      case 'ArrowLeft':
        moving.step(part, -onward)
        return true
      case 'PageDown':
        moving.step(part, 7)
        return true
      case 'PageUp':
        moving.step(part, -7)
        return true
      case 'Escape':
        event.stopPropagation()
        moving.end(false)
        return true
      case 'Enter':
      case ' ':
        moving.end(true)
        return true
      default:
        return event.key.startsWith('Arrow') || event.key === 'Home' || event.key === 'End'
    }
  }
  const keyDown = (event: KeyboardEvent<HTMLElement>) => {
    setByMouse(false)
    if (event.ctrlKey || event.metaKey || event.altKey || !activeRow) return
    if (held) {
      if (holdingKeys(event)) event.preventDefault()
      return
    }
    const page = Math.max(1, Math.floor(size.height / size.row) - 2)
    const isGroup = activeRow.kind === 'group'
    const [onward, back] = isRtl() ? ['ArrowLeft', 'ArrowRight'] : ['ArrowRight', 'ArrowLeft']
    const steps: Record<string, number> = {
      ArrowDown: activeAt + 1,
      ArrowUp: activeAt - 1,
      PageDown: activeAt + page,
      PageUp: activeAt - page,
      Home: 0,
      End: rows.length - 1,
    }
    const step = steps[event.key]
    if (step !== undefined) go(step)
    else if (event.key === onward) {
      if (isGroup && !activeRow.open) toggle(activeRow.name, false)
      else if (isGroup) go(activeAt + 1)
    } else if (event.key === back) {
      if (isGroup && activeRow.open) toggle(activeRow.name, true)
      else if (!isGroup && activeRow.group) go(places.get(activeRow.group) ?? 0)
    } else if (event.key === 'Enter' || event.key === ' ') {
      if (isGroup) toggle(activeRow.name, activeRow.open)
      else if (event.key === 'Enter' && onTaskPress) onTaskPress(activeRow.work.task)
      else if (editable) pickUp(activeRow.key)
      else onTaskPress?.(activeRow.work.task)
    } else return
    event.preventDefault()
  }
  const pickUp = (key: string) => {
    if (moving.lift(key)) table.current?.focus({ preventScroll: true })
  }

  const within = (target: EventTarget, selector: string) =>
    target instanceof Element ? target.closest<HTMLElement>(selector) : null

  const pointerDown = (event: PointerEvent<HTMLElement>) => {
    const key = within(event.target, '[data-row]')?.dataset.row
    if (key === undefined || !within(event.target, '[data-bar="move"]')) return
    const part = within(event.target, '[data-part]')?.dataset.part
    moving.press(event, key, part === 'start' || part === 'end' ? part : 'all')
  }
  // The keyboard belongs to the chart. A row would take it along when it is scrolled away.
  const mouseDown = (event: MouseEvent<HTMLElement>) => {
    if (!within(event.target, '[data-row]')) return
    event.preventDefault()
    setByMouse(true)
    table.current?.focus({ preventScroll: true })
  }
  const click = (event: MouseEvent<HTMLElement>) => {
    const key = within(event.target, '[data-row]')?.dataset.row
    const row = rows[places.get(key ?? '') ?? -1]
    if (!row) return
    table.current?.focus({ preventScroll: true })
    setFocused(row.key)
    if (row.kind === 'group') {
      toggle(row.name, row.open)
      return
    }
    if (held) {
      moving.end(true)
      if (held.key === row.key) return
    }
    const onBar = within(event.target, '[data-bar]') !== null
    if (onBar && editable) moving.lift(row.key)
    else if (!onBar) showTime(row.key)
    onTaskPress?.(row.work.task)
  }
  const blur = (event: FocusEvent<HTMLElement>) => {
    if (root.current?.contains(event.relatedTarget)) return
    setByMouse(false)
    // Going to another window and back changes nothing.
    if (held?.by === 'keys' && document.activeElement !== event.target) moving.end(true)
  }

  const percent = useMemo(() => {
    const made = new Intl.NumberFormat(language, { style: 'percent', maximumFractionDigits: 0 })
    return (n: number) => made.format(n)
  }, [language])
  const namesOf = (list: readonly Work<Task>[]) => {
    const some = list.slice(0, 4).map((work) => work.label)
    return list.length > 4 ? `${some.join(', ')}, …` : some.join(', ')
  }

  const describe = (work: Work<Task>) => {
    const signal = signalOf(work, today)
    const early = work.needs.filter((need) => need.early && !need.loop)
    const looped = work.needs.some((need) => need.loop)
    const free = early.reduce<Work<Task> | null>(
      (most, { from }) => (most && most.finish >= from.finish ? most : from),
      null,
    )
    const hurt = signal === 'failed' || signal === 'down'
    const word = !work.timed
      ? words.undated
      : looped
        ? words.looped
        : (hurt && signals[signal]) || (early.length > 0 ? words.early : signals[signal])
    const state = [
      signals[signal],
      work.milestone ? words.milestone : null,
      work.timed ? null : words.undated,
      work.progress === undefined ? null : words.finished(percent(work.progress)),
      decides.has(work) ? words.critical : null,
      looped ? words.looped : null,
      work.needs.length > 0 ? words.needs(namesOf(work.needs.map(({ from }) => from))) : null,
      free
        ? words.earlyFor(
            namesOf(early.map(({ from }) => from)),
            // A milestone stands in the middle of the day on which it can be.
            write.moment({
              at: work.milestone && work.start?.whole ? free.finish - 1 : free.finish,
              whole: Number.isInteger(free.finish),
            }),
          )
        : null,
    ]
    const tone: 'hot' | 'strain' | undefined =
      looped || hurt ? 'hot' : word && signal !== 'open' && work.timed ? 'strain' : undefined
    return { word, tone, state: state.filter(Boolean).join(', '), done: signal === 'done' }
  }

  // The row with the keyboard is always there, also when it is scrolled away.
  const drawn = rows.slice(first, last).map((_, i) => first + i)
  if (rows.length > 0 && !drawn.includes(activeAt)) drawn.push(activeAt)

  const [firstDay, lastDay] = [range.from + left / px, range.from + right / px]
  const cells = cellsOf(fine, firstDay, lastDay, starts)
  const heads = cellsOf(coarse, Math.max(firstDay, range.from), lastDay, starts)
  const lines = scale === 'day' ? cellsOf('week', firstDay, lastDay, starts) : cells
  const quiet =
    scale === 'day' || scale === 'week'
      ? cellsOf('day', firstDay, lastDay, starts).filter(({ from }) => off.has(weekdayOf(from)))
      : NOTHING
  const nameOf = (from: number) => {
    if (fine === 'month') return write.shortMonth(from)
    if (fine === 'quarter')
      return words.quarterName(
        (Math.floor(new Date(from * 86_400_000).getUTCMonth() / 3) + 1).toLocaleString(language),
      )
    return write.day(from)
  }
  const at = (from: number, to?: number) =>
    ({
      '--dz-gantt-left': `${xOf(from)}px`,
      ...(to === undefined ? null : { '--dz-gantt-width': `${(to - from) * px}px` }),
    }) as CSSProperties
  const showsToday = today !== null && today >= range.from && today < range.to
  const heldWork = held && byKey.get(held.key)

  const steps = [
    { name: words.earlier, icon: 'left', part: 'all', press: () => moving.step('all', -1) },
    { name: words.later, icon: 'right', part: 'all', press: () => moving.step('all', 1) },
    { name: words.shorter, icon: 'minus', part: 'end', press: () => moving.step('end', -1) },
    { name: words.longer, icon: 'plus', part: 'end', press: () => moving.step('end', 1) },
    { name: words.putBack, icon: 'close', part: 'none', press: () => moving.end(false) },
    { name: words.putDown, icon: 'check', part: 'none', press: () => moving.end(true) },
  ] as const

  return (
    <div {...rest} ref={root} className={className ? `dz-gantt ${className}` : 'dz-gantt'}>
      <div className="dz-gantt-head">
        <SegmentedControl<GanttScale>
          className="dz-gantt-scale"
          label={words.scale}
          value={scale}
          options={NAMES.map((value) => ({ value, label: words[value] }))}
          onValueChange={(next) => {
            setOwnScale(next)
            onScaleChange?.(next)
          }}
        />
        {showsToday ? (
          <Button
            className="dz-gantt-now"
            variant="quiet"
            size="small"
            onClick={() => {
              const box = view.current
              if (!box) return
              const next = Math.max(0, xOf(today) - 0.35 * (box.clientWidth - size.names))
              box.scrollLeft = isRtl() ? -next : next
            }}
          >
            {words.today}
          </Button>
        ) : null}
      </div>
      <Wire className="dz-gantt-rule" options={RULE} />
      {isEmpty ? (
        <p className="dz-gantt-empty">{empty}</p>
      ) : (
        <div ref={view} className="dz-gantt-view" data-moving={held?.by} onScroll={look}>
          <div
            ref={axis}
            className="dz-gantt-axis"
            aria-hidden="true"
            style={{ '--dz-gantt-length': `${length}px` } as CSSProperties}
          >
            <div ref={corner} className="dz-gantt-corner" />
            {heads.map(({ from, to }) => (
              <span
                key={from}
                className="dz-gantt-cell"
                data-line="coarse"
                style={at(Math.max(from, range.from), Math.min(to, range.to))}
              >
                <span className="dz-gantt-unit" suppressHydrationWarning>
                  {coarse === 'year' ? write.year(from) : write.month(from)}
                </span>
              </span>
            ))}
            {cells.map(({ from, to }) => (
              <span
                key={from}
                className="dz-gantt-cell"
                data-line="fine"
                data-quiet={(fine === 'day' && off.has(weekdayOf(from))) || undefined}
                data-today={(fine === 'day' && from === today) || undefined}
                style={at(from, to)}
                suppressHydrationWarning
              >
                {nameOf(from)}
              </span>
            ))}
            {showsToday && fine !== 'day' ? (
              <span className="dz-gantt-today" style={at(today + 0.5)}>
                {words.today}
              </span>
            ) : null}
          </div>
          <div
            className="dz-gantt-sheet"
            style={
              {
                '--dz-gantt-rows': rows.length,
                '--dz-gantt-length': `${length}px`,
              } as CSSProperties
            }
          >
            <div
              className="dz-gantt-back"
              aria-hidden="true"
              style={{ '--dz-gantt-at': first, '--dz-gantt-rows': last - first } as CSSProperties}
            >
              {quiet.map(({ from, to }) => (
                <span key={from} className="dz-gantt-weekend" style={at(from, to)} />
              ))}
              {lines.map(({ from }) => (
                <span key={from} className="dz-gantt-line" style={at(from)} />
              ))}
            </div>
            <table
              // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: ARIA makes a tree grid of a table in the same way
              role="treegrid"
              aria-label={label}
              aria-describedby={editable ? `${id}-help` : undefined}
              aria-readonly={!editable}
              aria-rowcount={rows.length + 1}
              aria-activedescendant={`${id}-${activeAt}`}
              tabIndex={0}
              className="dz-gantt-table"
              ref={table}
              data-mouse={byMouse || undefined}
              onBlur={blur}
              onKeyDown={keyDown}
              onPointerDown={pointerDown}
              onMouseDown={mouseDown}
              onClick={click}
              onContextMenu={(event) => {
                // A finger that rests on a task picks it up, and asks for no menu.
                if (held) event.preventDefault()
              }}
            >
              <thead className="dz-hidden">
                <tr aria-rowindex={1}>
                  {[words.task, words.start, words.end, words.state].map((name) => (
                    <th key={name} scope="col">
                      {name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {drawn.map((index) => {
                  const row = rows[index]
                  if (!row) return null
                  const shared = {
                    id: `${id}-${index}`,
                    rowKey: row.key,
                    index,
                    active: index === activeAt,
                  }
                  if (row.kind === 'group') {
                    const inside = words.inside(row.works.length)
                    const ends = row.from <= row.to
                    return (
                      <GanttRow
                        key={row.key}
                        {...shared}
                        kind="group"
                        level={1}
                        open={row.open}
                        label={row.name}
                        word={row.open ? undefined : inside}
                        tone={undefined}
                        start={ends ? write.moment({ at: row.from, whole: true }) : ''}
                        end={ends ? write.moment({ at: Math.ceil(row.to) - 1, whole: true }) : ''}
                        state={[
                          inside,
                          row.progress === undefined ? '' : words.finished(percent(row.progress)),
                        ]
                          .filter(Boolean)
                          .join(', ')}
                        left={undefined}
                        width={0}
                        milestone={false}
                        done={false}
                        critical={false}
                        color={undefined}
                        held={false}
                        busy={false}
                        editable={false}
                        tag={undefined}
                      />
                    )
                  }
                  const { work } = row
                  const { word, tone, state, done } = describe(work)
                  const [from, to] = placeOf(work, xOf)
                  const own = held?.key === work.key
                  const { start, end } = work
                  return (
                    <GanttRow
                      key={row.key}
                      {...shared}
                      kind="task"
                      level={row.group ? 2 : 1}
                      open={undefined}
                      label={work.label}
                      word={word}
                      tone={tone}
                      start={start ? write.moment(start) : ''}
                      end={end ? write.moment(end) : ''}
                      state={state}
                      left={work.timed ? from : undefined}
                      width={to - from}
                      milestone={work.milestone}
                      done={done}
                      critical={decides.has(work)}
                      color={work.task.color ?? color}
                      held={own}
                      busy={phaseOf(work.key) === 'busy'}
                      editable={editable}
                      tag={own ? datesIn(work) : undefined}
                    />
                  )
                })}
              </tbody>
            </table>
            <span
              className="dz-gantt-wires"
              aria-hidden="true"
              style={
                {
                  '--dz-gantt-at': first,
                  '--dz-gantt-rows': last - first,
                  '--dz-gantt-left': `${left}px`,
                  '--dz-gantt-width': `${right - left}px`,
                } as CSSProperties
              }
            >
              <canvas ref={canvas} />
            </span>
          </div>
        </div>
      )}
      {loops.length > 0 ? (
        <p className="dz-gantt-loop">
          {loops
            .slice(0, 3)
            .map((loop) => words.loop(namesOf(loop)))
            .join(' ')}
        </p>
      ) : null}
      {editable && !isEmpty ? (
        <div className="dz-gantt-hand">
          {heldWork ? (
            <span className="dz-gantt-holds" aria-hidden="true">
              <strong>{heldWork.label}</strong> {datesIn(heldWork)}
            </span>
          ) : null}
          {held?.by === 'keys' && heldWork ? (
            <Toolbar label={heldWork.label} className="dz-gantt-steps" onBlur={blur}>
              {steps
                .filter(({ part }) => part !== 'end' || !heldWork.milestone)
                .map(({ name, icon, press }) => (
                  <ToolbarButton
                    key={name}
                    aria-label={name}
                    title={name}
                    data-sign={icon}
                    // The focus stays in the chart, which puts the task down when it leaves.
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={press}
                  >
                    <Icon name={icon} />
                  </ToolbarButton>
                ))}
            </Toolbar>
          ) : heldWork ? null : (
            <span aria-hidden="true">{words.hint}</span>
          )}
          <span id={`${id}-help`} hidden>
            {words.help}
          </span>
          <span className="dz-hidden" aria-live="assertive">
            {news}
          </span>
        </div>
      ) : null}
    </div>
  )
}
