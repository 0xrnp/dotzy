import type { CSSProperties } from 'react'
import { largest } from '../engine/geometry'
import { Diagram, type DiagramLink, type DiagramNode } from '../picture/diagram'
import { type LinkLook, type Mark, type Marks, readMarks } from '../picture/marks'
import { legendOf, markText, type PictureProps, Shell, TextList } from '../picture/picture'
import { useBefore } from '../picture/use-before'
import { repeated, unknown, useProblems } from '../picture/use-problems'
import { type Frame, useFrame } from '../player'
import { arrangeQueue, DEAD, headKey, itemKey, nameKey, noteKey, QUEUE, slotKey } from './layout'
import { routesOf, type Spot, spotsOf, type Way, wireKey } from './spots'
import { useTravel } from './travel'
import './queue-view.css'

type Name = string | number

/**
 * One step, as plain JSON. Producers, workers and the limit do not change, so they are not in the
 * frames. For example `{ "caption": "Worker 1 takes the oldest one.", "queue": [2, 3],
 * "holds": { "shop": 4, "worker 1": 1 }, "marks": { "active": [1] } }`.
 */
export interface QueueFrame extends Frame {
  /** What waits, the one that leaves next first. Every item needs a name of its own. */
  queue: readonly Name[]
  /**
   * The one item that a producer or a worker has, by its name. A producer that still has its item
   * while the queue is full has to wait.
   */
  holds?: Readonly<Record<string, Name | null>> | undefined
  /** What was given up after too many tries. */
  dead?: readonly Name[] | undefined
  /** Items, producers and workers that carry a mark. */
  marks?: Marks<Name> | undefined
  /** A few words beside a producer or a worker by its name, for example `{ "worker 1": "try 2 of 3" }`. */
  notes?: Readonly<Record<string, Name>> | undefined
}

export interface QueueWords {
  queue: string
  /** Stands beside the name of the queue. */
  waiting: (count: number, limit: number | undefined) => string
  full: string
  dead: string
  /** Items that are too many to draw. */
  more: (count: number) => string
  /** For assistive technology, about a producer or a worker without an item. */
  free: string
  /** For assistive technology, about a producer that cannot get rid of its item. */
  blocked: string
}

export interface QueueViewProps extends PictureProps<QueueFrame, Mark> {
  /** One picture for each step. */
  frames: readonly QueueFrame[]
  /** The names of those that put items into the queue. */
  producers: readonly string[]
  /** The names of those that take items out of it. */
  workers: readonly string[]
  /** How many items may wait. Without one the queue has no end. */
  limit?: number | undefined
  /** Its words, for another language. */
  words?: Partial<QueueWords> | undefined
}

const WORDS: QueueWords = {
  queue: 'queue',
  waiting: (count, limit) => (limit === undefined ? `${count} waiting` : `${count} of ${limit}`),
  full: 'full',
  dead: 'dead letters',
  more: (count) => `${count} more`,
  free: 'free',
  blocked: 'has to wait',
}
/** Places that are drawn at most. */
const MOST = 24
/** Letters that an item makes room for. */
const LONGEST = 12
const NO_SPOTS: ReadonlyMap<string, Spot> = new Map()

const STRANDS: Record<Way, LinkLook['strands']> = { in: 3, out: 3, back: 1, dead: 1 }

/** Producers, a queue with a limit, and workers. Items run along the wires, one step at a time. */
export function QueueView({
  frames,
  step,
  producers,
  workers,
  limit: givenLimit = Number.NaN,
  words,
  markLabels,
  describe,
  className,
  style,
  ...rest
}: QueueViewProps) {
  const limit = Number.isFinite(givenLimit) ? givenLimit : undefined
  const { frame, step: index, played } = useFrame(frames, step)
  const before = useBefore(frame)
  const say = { ...WORDS, ...words }
  const sides = new Set(producers)
  const spots = frame ? spotsOf(frame) : NO_SPOTS
  const travel = useTravel(frame, routesOf(before ? spotsOf(before) : NO_SPOTS, spots, sides))
  useProblems('QueueView', frames, ({ queue, holds = {}, dead = [], marks = {}, notes = {} }) => {
    const items = [...Object.values(holds).filter((item) => item !== null), ...queue, ...dead]
    const names = new Set([...producers, ...workers])
    const all = new Set([...names, ...items.map(String)])
    return [
      ...repeated(items.map(String)),
      ...unknown(Object.keys(holds), names, 'in `holds`, producer or worker'),
      ...unknown(Object.keys(notes), names, 'in `notes`, producer or worker'),
      ...unknown(
        Object.values(marks).flatMap((some) => some ?? []),
        all,
        'in `marks`, name',
      ),
      ...(limit !== undefined && queue.length > limit
        ? [`${queue.length} items wait, but the limit is ${limit}`]
        : []),
    ]
  })
  if (!frame) return null

  const { queue, holds = {}, notes = {}, dead = [] } = frame
  const isFull = limit !== undefined && queue.length >= limit
  const marks = readMarks(frame.marks)
  const last = frames[index - 1]
  const passed = new Set(
    [...routesOf(last ? spotsOf(last) : NO_SPOTS, spots, sides).values()].flatMap(
      ({ wires, reversed }) => (reversed ? [] : wires),
    ),
  )

  // The same room and the same wires in every frame, so nothing moves but the items.
  const used = { back: new Set<string>(), dead: new Set<string>() }
  let was = NO_SPOTS
  for (const one of frames) {
    const now = spotsOf(one)
    for (const worker of workers) {
      if (used.back.has(worker) && used.dead.has(worker)) continue
      const wires = [...routesOf(was, now, sides).values()].flatMap(({ wires }) => wires)
      if (wires.includes(wireKey('back', worker))) used.back.add(worker)
      if (wires.includes(wireKey('dead', worker))) used.dead.add(worker)
    }
    was = now
  }
  const longest = largest(frames.map((one) => one.queue.length))
  const places = {
    queue: Math.min(MOST, Math.max(1, limit ?? longest)),
    dead: Math.min(
      MOST,
      largest(
        frames.map((one) => one.dead?.length ?? 0),
        1,
      ),
    ),
  }
  const letters = Math.min(
    LONGEST,
    largest(
      frames.flatMap((one) => [...spotsOf(one).keys()].map((item) => item.length)),
      1,
    ),
  )
  const lengthiest = (name: string) =>
    frames
      .map((one) => String(one.notes?.[name] ?? ''))
      .reduce((long, note) => (note.length > long.length ? note : long), '')

  const drawn = [...spots].filter(([, spot]) => spot.in === 'hands' || spot.at < places[spot.in])
  const holderOf = (name: string) => {
    const item = holds[name]
    return item === null || item === undefined ? undefined : String(item)
  }
  const isBlocked = (name: string) => isFull && sides.has(name) && holderOf(name) !== undefined

  const link = (way: Way, name: string, from: string, to: string): DiagramLink => {
    const key = wireKey(way, name)
    const strands = STRANDS[way]
    let look: LinkLook = { signal: 'idle', strands }
    if (passed.has(key)) look = { signal: way === 'dead' ? 'down' : 'lit', strands, turn: index }
    else if (way === 'in' && isBlocked(name)) look = { signal: 'strained', strands }
    return { key, from, to, look, arrow: true }
  }
  const boxes = (count: number) =>
    Array.from({ length: count }, (_, i) => `place ${i}`).map((key) => (
      <span key={key} className="dw-queue-place" />
    ))
  const nodes: DiagramNode[] = [
    {
      id: QUEUE,
      content: (
        <span className="dw-queue-pipe" data-full={isFull || undefined}>
          {limit === undefined ? <span className="dw-queue-open" /> : boxes(places.queue)}
        </span>
      ),
    },
    {
      id: headKey(QUEUE),
      content: (
        <span className="dw-queue-head">
          {say.queue}
          <small>{say.waiting(queue.length, limit)}</small>
          {isFull ? <strong>{say.full}</strong> : null}
          {queue.length > places.queue ? (
            <small>{say.more(queue.length - places.queue)}</small>
          ) : null}
        </span>
      ),
    },
    ...(used.dead.size > 0
      ? [
          { id: DEAD, content: <span className="dw-queue-pipe">{boxes(places.dead)}</span> },
          {
            id: headKey(DEAD),
            content: (
              <span className="dw-queue-head">
                {say.dead}
                {dead.length > places.dead ? (
                  <small>{say.more(dead.length - places.dead)}</small>
                ) : null}
              </span>
            ),
          },
        ]
      : []),
    ...[...producers, ...workers].flatMap((name): DiagramNode[] => {
      const room = lengthiest(name)
      return [
        { id: slotKey(name), content: <span className="dw-queue-place" /> },
        {
          id: nameKey(name),
          content: (
            <span className="dw-queue-name" data-mark={marks.get(name)}>
              {name}
            </span>
          ),
        },
        ...(room
          ? [
              {
                id: noteKey(name),
                content: (
                  <span className="dw-queue-note" data-room={room}>
                    <span>{notes[name]}</span>
                  </span>
                ),
              },
            ]
          : []),
      ]
    }),
    ...drawn.map(([item, spot]) => ({
      id: itemKey(item),
      content: (
        <span
          ref={travel.ref(item)}
          className="dw-queue-item dw-picture-box"
          data-mark={marks.get(item)}
          data-working={(spot.in === 'hands' && !sides.has(spot.of)) || undefined}
        >
          <span>{item}</span>
        </span>
      ),
    })),
  ]
  const links = [
    ...producers.map((name) => link('in', name, slotKey(name), QUEUE)),
    ...workers.map((name) => link('out', name, QUEUE, slotKey(name))),
    ...[...used.back].map((name) => link('back', name, slotKey(name), QUEUE)),
    ...[...used.dead].map((name) => link('dead', name, slotKey(name), DEAD)),
  ]

  const nameItems = (items: readonly Name[]) => {
    const named = items
      .slice(0, MOST)
      .map((item) => `${item}${markText(marks.get(String(item)), markLabels)}`)
    if (items.length > MOST) named.push(say.more(items.length - MOST))
    return named.length > 0 ? `: ${named.join('; ')}` : ''
  }
  const lines = describe
    ? [describe(frame)]
    : [
        ...[...producers, ...workers].map((name) => {
          const item = holderOf(name)
          const has =
            item === undefined ? say.free : `${item}${markText(marks.get(item), markLabels)}`
          const more = [
            ...(isBlocked(name) ? [say.blocked] : []),
            ...((notes[name] ?? '') === '' ? [] : [notes[name]]),
          ]
          return `${name}${markText(marks.get(name), markLabels)}: ${[has, ...more].join(', ')}`
        }),
        `${say.queue}, ${say.waiting(queue.length, limit)}${isFull ? `, ${say.full}` : ''}${nameItems(queue)}`,
        ...(dead.length > 0 ? [`${say.dead}${nameItems(dead)}`] : []),
      ]

  return (
    <Shell
      {...rest}
      className={className ? `dw-queue ${className}` : 'dw-queue'}
      style={
        {
          ...style,
          '--dw-queue-letters': letters,
          '--dw-queue-places': places.queue,
        } as CSSProperties
      }
      caption={played ? undefined : frame.caption}
      legend={legendOf(frames, markLabels)}
    >
      <Diagram
        label={rest.label}
        nodes={nodes}
        links={links}
        place={(sizes, room) =>
          travel.keep(
            arrangeQueue({ producers, workers, places, items: spots, ...used }, sizes, room),
          )
        }
        focus={(frame.marks?.active ?? []).map((name) =>
          spots.has(String(name)) ? itemKey(String(name)) : nameKey(String(name)),
        )}
      />
      <TextList lines={lines} />
    </Shell>
  )
}
