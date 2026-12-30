import { Button as BaseButton } from '@base-ui/react/button'
import {
  type ComponentPropsWithoutRef,
  type CSSProperties,
  type KeyboardEvent,
  useEffect,
  useMemo,
  useState,
} from 'react'
import { cssColor } from '../engine/palette'
import type { Signal } from '../engine/signal'
import type { Tone } from '../engine/wire'
import { inDevelopment } from '../look/dev'
import { Icon } from '../look/icon'
import { useLocale } from '../look/locale'
import { useLive } from '../look/use-live'
import { Diagram, type DiagramLink } from '../picture/diagram'
import type { LinkLook } from '../picture/marks'
import { arrangeCommits, lineOf, placeCommits } from './layout'
import './git-graph.css'

export interface GitCommit {
  id: string
  /** Ids of the commits it was made from. The first one is the line it goes on with. */
  parents: readonly string[]
  message: string
  author?: string | undefined
  /** A `Date`, milliseconds, text such as `2026-11-02T09:30:00Z`, or `2026-11-02` for a whole day. */
  date?: Date | number | string | undefined
  /** Names of branches and tags that point to it. Write a tag as git does, `tag: v1.2`. */
  refs?: readonly string[] | undefined
  /** Work on this commit, such as checks: `busy`, `done` or `failed`. */
  signal?: Signal | undefined
  /** What there is to know about that work, such as "2 of 246 failed". */
  note?: string | undefined
}

export interface GitGraphLabels {
  /** Words for a signal, shown beside the commit. */
  signals: Partial<Record<Signal, string>>
  /** For assistive technology, instead of the lane. */
  on: (branch: string) => string
  /** For assistive technology, instead of the wires. `into` is missing when no name is known. */
  merges: (commits: string, into: string | undefined) => string
  /** Under the last row, when there are more commits than `limit`. */
  older: (count: number) => string
}

export interface GitGraphProps extends Omit<ComponentPropsWithoutRef<'figure'>, 'children'> {
  /** Names the history for assistive technology. */
  label: string
  /** As `git log` lists them, or in any other order. The newest comes first. */
  commits: readonly GitCommit[]
  /**
   * The colour of the way from the chosen commit, and of work that runs or has passed: one of the
   * theme, such as `good`, or any CSS colour. What failed keeps the colour of damage.
   */
  color?: Tone | undefined
  /** Makes every commit a button, for example to show what it changed. */
  onCommitPress?: ((id: string) => void) | undefined
  /** Id of the commit that the rest of the page is about. The line it stands on lights up. */
  selected?: string | undefined
  /** Most commits that are drawn, the newest first. The page says how many are left out. */
  limit?: number | undefined
  empty?: string | undefined
  /** How dates and numbers are written, such as `en-IN`. */
  locale?: string | undefined
  labels?: Partial<GitGraphLabels> | undefined
}

/** The first lane has the colour of the text. The accent stays free for what is chosen. */
const LANES: readonly Tone[] = ['series2', 'series3', 'series4', 'series5']
const toneOf = (lane: number) => (lane === 0 ? undefined : LANES[(lane - 1) % LANES.length])

const SIGNALS: GitGraphLabels['signals'] = {
  live: 'live',
  busy: 'running',
  done: 'passed',
  strained: 'slow',
  failed: 'failed',
  down: 'failed',
  open: 'skipped',
}
const DAMAGE: readonly (Signal | undefined)[] = ['failed', 'down']
/** A wire between two rows is too short to break in a way that can be seen, so all of it is red. */
const drawnAs = (signal: Signal): Signal => (signal === 'failed' ? 'down' : signal)

const DAY = /^\d{4}-\d{2}-\d{2}$/
/** A day alone is midnight in London, and must not become the day before somewhere else. */
const isDay = (date: GitCommit['date']) => typeof date === 'string' && DAY.test(date)
const timeOf = (date: GitCommit['date']) =>
  date === undefined ? Number.NaN : new Date(date).getTime()
/** A longer drawing is more than a browser draws with sharp dots, and slow to light on a phone. */
const LIMIT = 200
const shortId = (id: string) => id.slice(0, 7)

/** The history of a repository. Finds the lanes of its branches by itself. */
export function GitGraph({
  label,
  commits,
  color,
  onCommitPress,
  selected,
  limit = LIMIT,
  empty = 'No commits yet',
  locale: ownLocale,
  labels,
  className,
  style,
  ...rest
}: GitGraphProps) {
  const locale = useLocale(ownLocale)
  const live = useLive()
  const [focused, setFocused] = useState<string>()
  const words: GitGraphLabels = {
    on: (branch) => `on ${branch}`,
    merges: (names, into) => (into ? `merges ${names} into ${into}` : `merges ${names}`),
    older: (count) =>
      `${count.toLocaleString(locale)} older ${count === 1 ? 'commit is' : 'commits are'} not shown.`,
    ...labels,
    signals: { ...SIGNALS, ...labels?.signals },
  }

  const layout = useMemo(
    () =>
      arrangeCommits(
        commits.map(({ id, parents, refs, date }) => ({ id, parents, refs, time: timeOf(date) })),
        limit,
      ),
    [commits, limit],
  )
  const { rows, links, lanes, left, problems } = layout
  const line = useMemo(() => lineOf(layout, selected), [layout, selected])
  // Not the list itself, because an app can make a new one for every render.
  const wrong = problems.join('\n')
  useEffect(() => {
    if (!inDevelopment() || !wrong) return
    for (const problem of wrong.split('\n')) console.warn(`GitGraph: ${problem}.`)
  }, [wrong])

  const [day, time] = useMemo(() => {
    const format = (timeZone: string | undefined) =>
      new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone })
    // The zone of a server would be wrong for almost everyone.
    return [format('UTC'), format(live ? undefined : 'UTC')]
  }, [locale, live])

  const branches = new Map(rows.map(({ id, branch }) => [id, branch]))
  const ids = rows.map(({ id }) => id)
  const isShown = (id: string | undefined) => id !== undefined && branches.has(id)
  /** The one that Tab goes to. The arrow keys go on from there. */
  const active = isShown(focused) ? focused : isShown(selected) ? selected : ids[0]

  const keyDown = (event: KeyboardEvent<HTMLElement>, row: number) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
    const next = { ArrowDown: row + 1, ArrowUp: row - 1, Home: 0, End: ids.length - 1 }[event.key]
    if (next === undefined) return
    event.preventDefault()
    const all = event.currentTarget
      .closest('.dz-git-graph')
      ?.querySelectorAll<HTMLElement>('.dz-git-graph-row')
    all?.[next]?.focus()
  }

  const drawn = links.map(({ key, from, parent, first, lane }): DiagramLink => {
    const id = rows[from]?.id ?? ''
    const { signal = 'idle' } = commits[rows[from]?.index ?? 0] ?? {}
    const strands = first ? 3 : 2
    let look: LinkLook = { signal: 'idle', strands, color: toneOf(lane) }
    if (first && signal !== 'idle') look = { signal: drawnAs(signal), strands, color }
    else if (first && line.has(id)) look = { signal: 'lit', strands, color }
    return { key, from: parent, to: id, look }
  })

  const nodes = rows.flatMap(({ id, index, lane, branch, merged }, row) => {
    const commit = commits[index]
    if (!commit) return []
    const { message, author, date, refs = [], signal, note } = commit
    const at = timeOf(date)
    const known = Number.isFinite(at)
    const word = signal && words.signals[signal]
    const names = merged.map((parent) => branches.get(parent) ?? shortId(parent)).join(', ')
    const said = [
      branch !== undefined && !refs.includes(branch) ? words.on(branch) : '',
      names ? words.merges(names, branch) : '',
    ].filter(Boolean)
    const tone = toneOf(lane)
    const props = {
      className: 'dz-git-graph-row',
      'data-signal': signal,
      'data-line': line.has(id) || undefined,
      'aria-current': id === selected || undefined,
      style: {
        '--dz-git-graph-at': lane,
        ...(tone ? { '--dz-git-graph-tone': cssColor(tone) } : {}),
      } as CSSProperties,
    }
    const inside = (
      <>
        <span
          className="dz-git-graph-mark"
          data-merge={merged.length > 0 || undefined}
          aria-hidden="true"
        >
          {DAMAGE.includes(signal) ? <Icon name="close" /> : null}
        </span>
        <span className="dz-git-graph-message" title={message}>
          {message}
        </span>
        <span className="dz-git-graph-facts">
          {word || note ? (
            <>
              <span className="dz-hidden">, </span>
              <span className="dz-git-graph-word">{[word, note].filter(Boolean).join(', ')}</span>
            </>
          ) : null}
          {[...new Set(refs)].map((ref) => (
            <span key={ref} className="dz-git-graph-ref" title={ref}>
              <span className="dz-hidden">, </span>
              {ref}
            </span>
          ))}
          <span className="dz-hidden">{said.map((text) => `, ${text}`).join('')}, </span>
          <span className="dz-git-graph-id">{shortId(id)}</span>
          {author ? (
            <span className="dz-git-graph-author" title={author}>
              <span className="dz-hidden">, </span>
              {author}
            </span>
          ) : null}
          {known ? (
            <span className="dz-git-graph-date">
              <span className="dz-hidden">, </span>
              <time
                dateTime={isDay(date) ? String(date) : new Date(at).toISOString()}
                suppressHydrationWarning
              >
                {(isDay(date) ? day : time).format(at)}
              </time>
            </span>
          ) : null}
        </span>
      </>
    )
    return {
      id,
      content: onCommitPress ? (
        <BaseButton
          {...props}
          tabIndex={id === active ? 0 : -1}
          onFocus={() => setFocused(id)}
          onKeyDown={(event) => keyDown(event, row)}
          onClick={() => onCommitPress(id)}
        >
          {inside}
        </BaseButton>
      ) : (
        <span {...props}>{inside}</span>
      ),
    }
  })

  const newest = commits[rows[0]?.index ?? 0]
  const result = newest?.signal
  const isOver = result === 'done' || DAMAGE.includes(result)
  return (
    <figure
      {...rest}
      aria-label={label}
      className={className ? `dz-git-graph ${className}` : 'dz-git-graph'}
      style={
        {
          '--dz-git-graph-lanes': Math.max(1, lanes),
          ...(color ? { '--dz-git-graph-color': cssColor(color) } : {}),
          ...style,
        } as CSSProperties
      }
    >
      <Diagram
        label={label}
        nodes={nodes}
        links={drawn}
        place={(sizes, room) => placeCommits(layout, sizes, room)}
        empty={empty}
        spoken
      />
      {left > 0 ? <p className="dz-git-graph-older">{words.older(left)}</p> : null}
      <span role="status" className="dz-hidden">
        {newest && result && isOver ? `${newest.message}: ${words.signals[result]}.` : null}
      </span>
    </figure>
  )
}
