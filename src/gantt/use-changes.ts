import { useCallback, useEffect, useRef, useState } from 'react'
import type { Dates, GanttTask, Work } from './tasks'
import { sameTime } from './time'

export interface GanttChange<Task extends GanttTask = GanttTask> {
  before: Task
  /** The same task with its new `start` and `end`. */
  after: Task
}

/**
 * - `busy`: the page is saving it
 * - `stored`: saved, but the page may take a moment to say so
 * - `failed`: refused a moment ago
 * - `refused`: refused before. The page may have taken the new dates already, and not taken them back.
 */
type Phase = 'busy' | 'stored' | 'failed' | 'refused'

interface Change {
  phase: Phase
  before: Dates
  after: Dates
}

interface Options<Task extends GanttTask> {
  tasks: readonly Task[] | undefined
  defaultTasks: readonly Task[]
  onTasksChange: ((tasks: Task[], change: GanttChange<Task>) => unknown) | undefined
  onTasksChangeError: ((error: unknown, change: GanttChange<Task>) => void) | undefined
  /** It is back where it was. */
  onBack: (task: Task) => void
}

/** How long a page may take to store what it saved, in milliseconds. */
const STORED_IN = 1000
/** How long the broken wire of a task that came back is shown. */
const FAILED_FOR = 2400

/** Not only a `Promise`: queries often have a `then` of their own, and start with it. */
const isThenable = (value: unknown): value is PromiseLike<unknown> =>
  typeof value === 'object' && value !== null && 'then' in value && typeof value.then === 'function'

export const datesOf = ({ start, end }: GanttTask): Dates => ({ start, end })
const same = (a: Dates, b: Dates) => sameTime(a.start, b.start) && sameTime(a.end, b.end)

/** The tasks of the page, and over them what has been moved and is not stored yet. */
export function useChanges<Task extends GanttTask>(options: Options<Task>) {
  const [kept, setKept] = useState(options.defaultTasks)
  const tasks = options.tasks ?? kept
  const [changes, setChanges] = useState<ReadonlyMap<string, Change>>(new Map())
  const latest = useRef(options)
  latest.current = options
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>())
  const gone = useRef(false)
  useEffect(() => {
    gone.current = false
    const all = timers.current
    return () => {
      gone.current = true
      for (const timer of all.values()) clearTimeout(timer)
      all.clear()
    }
  }, [])

  const set = (key: string, change: Change | null) => {
    clearTimeout(timers.current.get(key))
    timers.current.delete(key)
    if (gone.current) return
    setChanges((old) => {
      const next = new Map(old)
      if (change) next.set(key, change)
      else next.delete(key)
      return next
    })
  }
  const later = (key: string, ms: number, change: Change | null) =>
    timers.current.set(
      key,
      setTimeout(() => set(key, change), ms),
    )

  /** The dates that a task has now, when they are not those of the page. */
  const over = useCallback(
    (key: string, task: Task): Dates | undefined => {
      const change = changes.get(key)
      if (!change) return undefined
      const { phase, before, after } = change
      if (phase === 'busy') return after
      const own = datesOf(task)
      if (phase === 'stored') return same(own, before) ? after : undefined
      return same(own, after) ? before : undefined
    },
    [changes],
  )
  const phaseOf = useCallback((key: string) => changes.get(key)?.phase, [changes])

  const save = (work: Work<Task>, dates: Dates, works: readonly Work<Task>[]) => {
    const { key, index, task } = work
    const after: Task = { ...task, ...dates }
    const change: GanttChange<Task> = { before: task, after }
    // Together with others that are still on their way.
    const shown = new Map(works.map((one) => [one.index, one.task]))
    const next = tasks.map((one, i) => (i === index ? after : (shown.get(i) ?? one)))
    const entry = { before: datesOf(task), after: dates }
    const stored = () => {
      if (gone.current) return
      if (latest.current.tasks) {
        set(key, { ...entry, phase: 'stored' })
        later(key, STORED_IN, null)
      } else {
        set(key, null)
        setKept((old) => old.map((one, i) => (i === index ? { ...one, ...dates } : one)))
      }
    }
    const failed = (error: unknown) => {
      if (!gone.current) {
        set(key, { ...entry, phase: 'failed' })
        later(key, FAILED_FOR, { ...entry, phase: 'refused' })
        latest.current.onBack(task)
      }
      const { onTasksChangeError } = latest.current
      if (onTasksChangeError) onTasksChangeError(error, change)
      else reportError(error)
    }
    let result: unknown
    try {
      result = latest.current.onTasksChange?.(next, change)
    } catch (error) {
      failed(error)
      return
    }
    if (!isThenable(result)) {
      stored()
      return
    }
    set(key, { ...entry, phase: 'busy' })
    Promise.resolve(result).then(stored, failed)
  }

  return { tasks, over, save, phaseOf }
}
