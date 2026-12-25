import { Button as BaseButton } from '@base-ui/react/button'
import {
  type ComponentPropsWithoutRef,
  type CSSProperties,
  useEffect,
  useId,
  useMemo,
  useState,
} from 'react'
import { cssColor } from '../engine/palette'
import type { Signal } from '../engine/signal'
import type { Tone } from '../engine/wire'
import { inDevelopment } from '../look/dev'
import { Dots } from '../look/dots'
import { Icon } from '../look/icon'
import { useLocale } from '../look/locale'
import { Diagram, type DiagramLink } from '../picture/diagram'
import type { StepState } from '../steps'
import { durationFormat } from './duration'
import { arrangeJobs, jobKey, lookOf, MOST_LINKS, markKey, placeJobs } from './layout'
import './pipeline.css'

export interface PipelineJob {
  id: string
  label: string
  /** Ids of the jobs that must pass before this one starts. */
  needs?: readonly string[] | undefined
  /** `skipped` is for what never ran, for example because a job before it failed. */
  state: StepState
  /** Milliseconds since 1970, as from `Date.now()`. */
  startedAt?: number | undefined
  endedAt?: number | undefined
  /** What there is to know about it, such as "3 of 412 failed". */
  note?: string | undefined
}

export interface PipelineLabels {
  states: Record<StepState, string>
  /** For assistive technology, instead of the wires. */
  needs: (jobs: string) => string
  /** Said once, when everything has passed. */
  finished: string
}

export interface PipelineProps extends Omit<ComponentPropsWithoutRef<'figure'>, 'children'> {
  /** Names the run for assistive technology. */
  label: string
  /** In any order. Their needs decide where they stand. */
  jobs: readonly PipelineJob[]
  /**
   * The colour of what runs and what has passed: one of the theme, such as `good`, or any CSS
   * colour. What failed keeps the colour of damage.
   */
  color?: Tone | undefined
  /** Makes every job a button, for example to open its log. */
  onJobPress?: ((id: string) => void) | undefined
  /** Id of the job that the rest of the page is about. */
  selected?: string | undefined
  empty?: string | undefined
  labels?: Partial<PipelineLabels> | undefined
}

const ENGLISH: PipelineLabels = {
  states: {
    waiting: 'waiting',
    running: 'running',
    done: 'passed',
    failed: 'failed',
    skipped: 'skipped',
  },
  needs: (jobs) => `Needs ${jobs}.`,
  finished: 'Everything passed.',
}

const WORK: readonly Signal[] = ['live', 'busy', 'done']
/**
 * A run that has passed flows from end to end, and every wire of it is drawn again in every frame.
 * With more links or jobs than this it stays lit instead, and only what runs flows.
 */
const MOST_JOBS = 60

/** Counts by itself, so that nothing around it has to render again. Empty on a server. */
function Elapsed({
  since = Number.NaN,
  format,
}: {
  since: number | undefined
  format: (milliseconds: number) => string
}) {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    if (!Number.isFinite(since)) return setSeconds(0)
    let timer: ReturnType<typeof setTimeout>
    const tick = () => {
      const gone = Math.max(0, Date.now() - since)
      setSeconds(Math.floor(gone / 1000))
      timer = setTimeout(tick, 1000 - (gone % 1000))
    }
    tick()
    return () => clearTimeout(timer)
  }, [since])
  return seconds > 0 ? `, ${format(seconds * 1000)}` : null
}

const Mark = ({ state }: { state: StepState }) => (
  <span
    className="dw-pick dw-pipeline-mark"
    data-state={state}
    data-checked={state === 'done' || undefined}
    aria-hidden="true"
  >
    {state === 'failed' ? <Icon name="close" /> : <Dots />}
  </span>
)

/** A run of jobs that need each other, such as a build or a release. Places them by itself. */
export function Pipeline({
  label,
  jobs,
  color,
  onJobPress,
  selected,
  empty = 'No jobs yet',
  labels,
  className,
  style,
  ...rest
}: PipelineProps) {
  const id = useId()
  const format = durationFormat(useLocale())
  const words = { ...ENGLISH, ...labels }

  // Apps pass a new list on every change of state. Only new jobs or needs may move anything.
  const shape = JSON.stringify([
    jobs.map((job) => job.id),
    jobs.flatMap(({ id: to, needs = [] }) => needs.map((from) => ({ from, to }))),
  ])
  const arrangement = useMemo(
    () => arrangeJobs(...(JSON.parse(shape) as Parameters<typeof arrangeJobs>)),
    [shape],
  )
  useEffect(() => {
    if (!inDevelopment()) return
    for (const problem of arrangement.skipped) console.warn(`Pipeline: ${problem}.`)
  }, [arrangement])

  const jobOf = new Map(jobs.toReversed().map((job) => [job.id, job]))
  const stateOf = (name: string) => jobOf.get(name)?.state ?? 'waiting'
  const failed = jobs.filter(({ state }) => state === 'failed')
  const passed =
    jobs.some(({ state }) => state === 'done') &&
    jobs.every(({ state }) => state === 'done' || state === 'skipped')

  const { routes } = arrangement
  const flows = passed && routes.length <= MOST_LINKS && jobs.length <= MOST_JOBS
  const links = routes.map(({ key, from, to }): DiagramLink => {
    const look = lookOf(stateOf(from), stateOf(to), flows)
    const own = WORK.includes(look.signal) ? { ...look, color } : look
    return { key, from: markKey(from), to: markKey(to), look: own }
  })
  // Read in the order they run, whatever the order of the props.
  const ordered = arrangement.columns
    .flat()
    .flatMap(({ node }) => (node === null ? [] : (jobOf.get(node) ?? [])))

  const nodes = ordered.flatMap((job, i) => {
    const { state, startedAt, endedAt, note } = job
    const known = [...new Set(job.needs)].flatMap((need) =>
      need !== job.id && jobOf.has(need) ? [jobOf.get(need)?.label ?? need] : [],
    )
    const isOver = state === 'done' || state === 'failed'
    const took = isOver ? format((endedAt ?? Number.NaN) - (startedAt ?? Number.NaN)) : ''
    const needs = known.length > 0 ? words.needs(known.join(', ')) : ''
    const inside = (
      <>
        <span className="dw-pipeline-label" data-text={job.label}>
          {job.label}
        </span>
        <span className="dw-hidden">, </span>
        <span className="dw-pipeline-state">
          {words.states[state]}
          {state === 'running' ? (
            <Elapsed since={startedAt} format={format} />
          ) : (
            took && `, ${took}`
          )}
        </span>
        {note ? (
          <>
            <span className="dw-hidden">, </span>
            <span className="dw-pipeline-note">
              <span>{note}</span>
            </span>
          </>
        ) : null}
      </>
    )
    const current = job.id === selected || undefined
    return [
      { id: markKey(job.id), content: <Mark state={state} /> },
      {
        id: jobKey(job.id),
        content: (
          <>
            {onJobPress ? (
              <BaseButton
                className="dw-pipeline-job"
                data-state={state}
                aria-current={current}
                aria-describedby={needs ? `${id}-${i}` : undefined}
                onClick={() => onJobPress(job.id)}
              >
                {inside}
              </BaseButton>
            ) : (
              <span className="dw-pipeline-job" data-state={state} aria-current={current}>
                {inside}
              </span>
            )}
            <span id={`${id}-${i}`} className="dw-hidden" hidden={Boolean(onJobPress)}>
              {needs}
            </span>
          </>
        ),
      },
    ]
  })

  return (
    <figure
      {...rest}
      aria-label={label}
      className={className ? `dw-pipeline ${className}` : 'dw-pipeline'}
      style={color ? ({ '--dw-pipeline-work': cssColor(color), ...style } as CSSProperties) : style}
    >
      <Diagram
        label={label}
        nodes={nodes}
        links={links}
        place={(sizes, room) => placeJobs(arrangement, sizes, room)}
        empty={empty}
        spoken
      />
      <span role="status" className="dw-hidden">
        {failed.length > 0
          ? failed.map((job) => `${job.label}: ${words.states.failed}.`).join(' ')
          : passed
            ? words.finished
            : null}
      </span>
    </figure>
  )
}
