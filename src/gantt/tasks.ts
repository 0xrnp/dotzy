import type { Signal } from '../engine/signal'
import type { Tone } from '../engine/wire'
import { namesOf } from '../sortable-list/arrange'
import { type GanttTime, type Moment, readTime, weekdayOf } from './time'

/** When a task is. */
export interface Dates {
  start: GanttTime
  end: GanttTime | undefined
}

export interface GanttTask {
  id: string
  label: string
  /** Its first day. */
  start: GanttTime
  /** Its last day, which belongs to it. Left out, the task is a milestone without length. */
  end?: GanttTime | undefined
  /** How much of it is finished, from 0 to 1. */
  progress?: number | undefined
  /** The heading that it stands under. */
  group?: string | undefined
  /** The ids of the tasks that have to end before this one can begin. */
  needs?: readonly string[] | undefined
  /**
   * How it goes. Left out, it follows from `progress`: `live` once begun, `done` at 1, and
   * `strained`, which is late, when its last day has passed before that.
   */
  signal?: Signal | undefined
  /** A name from the theme or any CSS colour, over that of the chart. */
  color?: Tone | undefined
}

/** A task as it is drawn. Places are in days since 1970. */
export interface Work<Task extends GanttTask = GanttTask> {
  /** Its id, or another name if that is taken. */
  key: string
  /** Its place among the tasks of the page. */
  index: number
  task: Task
  label: string
  start: Moment | null
  end: Moment | null
  /** Where it is drawn. The last day belongs to it, so `to` is the end of that day. */
  from: number
  to: number
  milestone: boolean
  progress: number | undefined
  /** What needs it may begin here. */
  finish: number
  /** What it needs has to be finished here. */
  begin: number
  /** Its dates could be read. */
  timed: boolean
  needs: Need<Task>[]
}

export interface Need<Task extends GanttTask = GanttTask> {
  id: string
  from: Work<Task>
  to: Work<Task>
  /** The later one begins before the other ends. */
  early: boolean
  /** Both wait for each other, so there is no way through. */
  loop: boolean
}

export interface GanttPlan<Task extends GanttTask = GanttTask> {
  works: Work<Task>[]
  byKey: ReadonlyMap<string, Work<Task>>
  needs: Need<Task>[]
  /** Tasks that wait for each other, each in the order of waiting. */
  loops: Work<Task>[][]
  /** For the developer. */
  problems: string[]
}

const share = (n: unknown) =>
  typeof n === 'number' && !Number.isNaN(n) ? Math.min(1, Math.max(0, n)) : undefined

function readWork<Task extends GanttTask>(
  task: Task,
  key: string,
  index: number,
  local: boolean,
): Work<Task> {
  const start = readTime(task.start, local)
  const milestone = task.end === undefined || task.end === null
  const end = milestone ? null : readTime(task.end, local)
  const from = start?.at ?? 0
  // The last day belongs to a task. A milestone stands in the middle of its day.
  const last = end ? end.at + (end.whole ? 1 : 0) : from
  const day = start?.whole ? 1 : 0
  const to = milestone ? from : Math.max(last, from + (end?.whole ? 1 : 0))
  return {
    key,
    index,
    task,
    label: String(task.label ?? '') || key,
    start,
    end,
    from,
    to,
    milestone,
    progress: share(task.progress),
    finish: milestone ? from : to,
    begin: milestone ? from + day : from,
    timed: start !== null && (milestone || end !== null),
    needs: [],
  }
}

/** Reads what a page gives. What cannot be read is left out, and named in `problems`. */
export function readPlan<Task extends GanttTask>(
  tasks: readonly Task[],
  local: boolean,
  /** Dates that a task has instead of its own, for one that is being moved. */
  over: (key: string, task: Task) => Dates | undefined = () => undefined,
): GanttPlan<Task> {
  const problems: string[] = []
  const keys = namesOf(tasks, (task, i) => {
    try {
      return String(task?.id ?? `task ${i + 1}`)
    } catch {
      return `task ${i + 1}`
    }
  })
  const works = tasks.flatMap((task, i): Work<Task>[] => {
    const key = keys[i] ?? ''
    try {
      const dates = over(key, task)
      const work = readWork(dates ? { ...task, ...dates } : task, key, i, local)
      if (!work.timed) problems.push(`the dates of "${key}" cannot be read`)
      else if (work.end && work.end.at < work.from) problems.push(`"${key}" ends before it starts`)
      if (key !== String(task.id)) problems.push(`the id "${String(task.id)}" is used twice`)
      return [work]
    } catch (error) {
      problems.push(`task ${i + 1} cannot be read: ${String(error)}`)
      return []
    }
  })
  const byKey = new Map(works.map((work) => [work.key, work]))
  const needs: Need<Task>[] = []
  for (const to of works) {
    const ids = Array.isArray(to.task.needs) ? new Set(to.task.needs.map(String)) : []
    for (const id of ids) {
      const from = byKey.get(id)
      if (!from) {
        problems.push(`"${to.key}" needs "${id}", which is not there`)
        continue
      }
      const early = from.timed && to.timed && to.begin < from.finish
      const need = { id: `${from.key}\n${to.key}`, from, to, early, loop: false }
      needs.push(need)
      to.needs.push(need)
    }
  }
  const loops = findLoops(works)
  for (const loop of loops)
    problems.push(`${loop.map(({ key }) => `"${key}"`).join(', ')} wait for each other`)
  return { works, byKey, needs, loops, problems }
}

/** Follows every need once. One that leads back to a task on the way there closes a loop. */
function findLoops<Task extends GanttTask>(works: readonly Work<Task>[]): Work<Task>[][] {
  const loops: Work<Task>[][] = []
  const state = new Map<Work<Task>, 'open' | 'closed'>()
  for (const first of works) {
    if (state.has(first)) continue
    // A list instead of a function that calls itself, which thousands in a row would break.
    const way = [{ work: first, next: 0 }]
    state.set(first, 'open')
    for (let top = way.at(-1); top; top = way.at(-1)) {
      const need = top.work.needs[top.next++]
      if (!need) {
        state.set(top.work, 'closed')
        way.pop()
      } else if (state.get(need.from) === 'open') {
        const at = way.findIndex(({ work }) => work === need.from)
        const loop = way.slice(at)
        for (const { work, next } of loop) {
          const used = work.needs[next - 1]
          if (used) used.loop = true
        }
        loops.push(loop.map(({ work }) => work))
      } else if (!state.has(need.from)) {
        state.set(need.from, 'open')
        way.push({ work: need.from, next: 0 })
      }
    }
  }
  return loops
}

/** Days between two places on which somebody could work. More than a few are only "some". */
function freeDays(from: number, to: number, weekend: ReadonlySet<number>): number {
  let count = 0
  for (let day = Math.ceil(from); day < Math.floor(to) && count < 8; day++)
    if (!weekend.has(weekdayOf(day))) count++
  return count
}

/**
 * What decides the end: the tasks that end last, what those waited for without a free day, and so
 * on. If one of these takes a day longer, so does everything.
 */
export function findCritical<Task extends GanttTask>(
  { works }: GanttPlan<Task>,
  weekend: ReadonlySet<number>,
): ReadonlySet<Work<Task> | Need<Task>> {
  const found = new Set<Work<Task> | Need<Task>>()
  const timed = works.filter((work) => work.timed)
  const endOf = ({ milestone, to, begin }: Work<Task>) => (milestone ? begin : to)
  let end = Number.NEGATIVE_INFINITY
  for (const work of timed) end = Math.max(end, endOf(work))
  const open = timed.filter((work) => endOf(work) === end)
  for (const work of open) found.add(work)
  for (let work = open.pop(); work; work = open.pop()) {
    for (const need of work.needs) {
      if (need.loop || !need.from.timed) continue
      if (freeDays(endOf(need.from), work.from, weekend) > 0) continue
      found.add(need)
      if (found.has(need.from)) continue
      found.add(need.from)
      open.push(need.from)
    }
  }
  return found
}

/** How a task goes. `today` is not known on a server. */
export function signalOf({ task, progress, to }: Work, today: number | null): Signal {
  if (task.signal) return task.signal
  if (progress === undefined) return 'idle'
  if (progress === 1) return 'done'
  if (today !== null && to <= today) return 'strained'
  return progress > 0 ? 'live' : 'idle'
}

export type Row<Task extends GanttTask = GanttTask> =
  | { kind: 'task'; key: string; work: Work<Task>; group: string | null }
  | {
      kind: 'group'
      key: string
      name: string
      open: boolean
      works: Work<Task>[]
      from: number
      to: number
      progress: number | undefined
    }

/** One row for each task and each group. A group stands where its first task does. */
export function rowsOf<Task extends GanttTask>(
  { works }: GanttPlan<Task>,
  folded: ReadonlySet<string>,
): Row<Task>[] {
  const groups = new Map<string, Work<Task>[]>()
  const order: (Work<Task> | string)[] = []
  for (const work of works) {
    const { group } = work.task
    if (!group) {
      order.push(work)
      continue
    }
    const name = String(group)
    const known = groups.get(name)
    if (known) known.push(work)
    else {
      groups.set(name, [work])
      order.push(name)
    }
  }
  return order.flatMap((one): Row<Task>[] => {
    if (typeof one !== 'string') return [{ kind: 'task', key: one.key, work: one, group: null }]
    const inside = groups.get(one) ?? []
    let from = Number.POSITIVE_INFINITY
    let to = Number.NEGATIVE_INFINITY
    let long = 0
    let done = 0
    let known = false
    for (const work of inside) {
      if (!work.timed) continue
      from = Math.min(from, work.from)
      to = Math.max(to, work.to)
      long += work.to - work.from
      done += (work.to - work.from) * (work.progress ?? (work.task.signal === 'done' ? 1 : 0))
      known ||= work.progress !== undefined || work.task.signal === 'done'
    }
    const open = !folded.has(one)
    const progress = known && long > 0 ? done / long : undefined
    // The space tells it from a task with the same name.
    const key = ` ${one}`
    const head = { kind: 'group', key, name: one, open, works: inside, from, to, progress } as const
    const rows = inside.map(
      (work): Row<Task> => ({ kind: 'task', key: work.key, work, group: key }),
    )
    return open ? [head, ...rows] : [head]
  })
}
