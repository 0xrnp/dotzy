import type { CSSProperties } from 'react'
import { largest } from '../engine/geometry'
import { Diagram, type DiagramLink, type DiagramNode } from '../picture/diagram'
import { type LinkLook, type Mark, type Marks, readMarks } from '../picture/marks'
import { legendOf, markText, type PictureProps, Shell, TextList } from '../picture/picture'
import { useBefore } from '../picture/use-before'
import { repeated, unknown, useProblems } from '../picture/use-problems'
import { type Frame, useFrame } from '../player'
import type { Route } from '../queue-view/spots'
import { useTravel } from '../queue-view/travel'
import { APP, arrangeCache, BACK, CACHE, FRONT, HEAD, keyOf, STORE, WISH } from './layout'
import './cache-view.css'

type Name = string | number

/**
 * One step, as plain JSON. The picture draws what a frame says, and never decides itself what stays
 * and what goes. For example `{ "caption": "It is not here.", "slots": ["tea", "cup", null],
 * "asks": "jar", "result": "miss", "notes": { "cup": "leaves next" } }`.
 */
export interface CacheFrame extends Frame {
  /** The key in every place from top to bottom, and `null` for an empty one. */
  slots: readonly (Name | null)[]
  /** The key that is asked for. */
  asks?: Name | undefined
  /**
   * How far the question is. Left out, it is on its way to the cache. `hit`: the cache has it.
   * `miss`: it goes on to the slow store. `loaded`: the store has answered, and a key that is new
   * in the cache comes from there.
   */
  result?: 'hit' | 'miss' | 'loaded' | undefined
  /** A few words beside a key, for example `{ "tea": "used 2 times" }`. */
  notes?: Readonly<Record<string, Name>> | undefined
  /** Keys that carry a mark. */
  marks?: Marks<Name> | undefined
}

export interface CacheWords {
  /** Who asks. */
  app: string
  cache: string
  /** Where everything is, and where asking takes long. */
  store: string
  hit: string
  miss: string
  empty: string
  /** For assistive technology. */
  asks: (app: string, key: string) => string
  gone: (key: string) => string
  used: (count: number, places: number) => string
  takes: (name: string, time: string) => string
}

export interface CacheViewProps extends PictureProps<CacheFrame, Mark> {
  /** One picture for each step. */
  frames: readonly CacheFrame[]
  /** How long each of them takes to answer, for example `{ cache: '1 ms', store: '80 ms' }`. */
  times?: { cache?: string | undefined; store?: string | undefined } | undefined
  /** Its words, for another language. */
  words?: Partial<CacheWords> | undefined
}

const WORDS: CacheWords = {
  app: 'app',
  cache: 'cache',
  store: 'database',
  hit: 'hit',
  miss: 'miss',
  empty: 'empty',
  asks: (app, key) => `${app} asks for ${key}`,
  gone: (key) => `${key} has left`,
  used: (count, places) => `${count} of ${places}`,
  takes: (name, time) => `${name} takes ${time}`,
}
const LONGEST = 14
/** Places that are drawn at most. */
const MOST = 24

const keysIn = ({ slots }: CacheFrame) =>
  slots.flatMap((key) => (key === null ? [] : [String(key)]))

/** A cache in front of something slow: a hit, a miss, and what has to leave, one step at a time. */
export function CacheView({
  frames,
  step,
  times = {},
  words,
  markLabels,
  describe,
  className,
  style,
  ...rest
}: CacheViewProps) {
  const { frame, step: index, played } = useFrame(frames, step)
  const before = useBefore(frame)
  const say = { ...WORDS, ...words }

  const asked = frame?.asks === undefined ? undefined : String(frame.asks)
  const old = new Set(before && before !== frame ? keysIn(before) : [])
  const isNew = frame?.result === 'loaded' && asked !== undefined && !old.has(asked)
  const routes = new Map<string, Route>(isNew ? [[asked, { wires: [BACK], from: STORE }]] : [])
  const travel = useTravel(frame, routes)
  useProblems('CacheView', frames, (one) => {
    const known = new Set([...keysIn(one), ...(one.asks === undefined ? [] : [String(one.asks)])])
    const { asks, result, marks = {}, notes = {} } = one
    return [
      ...repeated(keysIn(one)),
      ...unknown(Object.keys(notes), known, 'in `notes`, key'),
      ...unknown(
        Object.values(marks).flatMap((some) => some ?? []),
        known,
        'in `marks`, key',
      ),
      ...(result && asks === undefined ? ['there is a `result`, but nothing `asks`'] : []),
      ...(result === 'hit' && asks !== undefined && !keysIn(one).includes(String(asks))
        ? [`"${asks}" is a hit, but it is not in \`slots\``]
        : []),
    ]
  })
  if (!frame) return null

  const { slots, result, notes = {} } = frame
  const marks = readMarks(frame.marks)
  const places = Math.min(
    MOST,
    largest(
      frames.map((one) => one.slots.length),
      1,
    ),
  )
  const keys = new Map(
    slots.slice(0, places).flatMap((key, i) => (key === null ? [] : [[String(key), i] as const])),
  )
  const last = frames[index - 1]
  const gone = last ? keysIn(last).filter((key) => !keysIn(frame).includes(key)) : []
  // It is drawn until it has left, and only while the picture moves on.
  const leaving = before === last ? gone.slice(0, 1) : []
  const all = frames.flatMap((one) => [...keysIn(one), String(one.asks ?? '')])
  const letters = Math.min(
    LONGEST,
    largest(
      all.map((key) => key.length),
      1,
    ),
  )
  const longest = frames
    .flatMap((one) => Object.values(one.notes ?? {}).map(String))
    .reduce((long, note) => (note.length > long.length ? note : long), '')

  const isAnswered = result === 'hit' || result === 'loaded'
  const hit = result === 'hit' && asked !== undefined ? keys.get(asked) : undefined
  const looks = (): [LinkLook, LinkLook] => {
    const idle: LinkLook = { signal: 'idle', strands: 3 }
    if (asked === undefined) return [idle, idle]
    const lit: LinkLook = { signal: 'lit', strands: 3, turn: index }
    if (result === 'miss')
      return [
        { ...lit, past: true },
        { signal: 'busy', strands: 3 },
      ]
    return [lit, result === 'loaded' ? lit : idle]
  }
  const [front, back] = looks()
  const links: DiagramLink[] = [
    {
      key: FRONT,
      ...(isAnswered ? { from: CACHE, to: APP } : { from: APP, to: CACHE }),
      look: front,
      arrow: true,
      label: times.cache,
    },
    {
      key: BACK,
      ...(result === 'loaded' ? { from: STORE, to: CACHE } : { from: CACHE, to: STORE }),
      look: back,
      arrow: true,
      label: times.store,
    },
  ]
  const word = result === 'hit' ? say.hit : result === undefined ? undefined : say.miss
  const nodes: DiagramNode[] = [
    { id: APP, content: say.app },
    {
      id: WISH,
      content: (
        <span
          className="dz-cache-key dz-picture-box"
          data-wish={!isAnswered || undefined}
          data-nothing={asked === undefined || undefined}
        >
          <span>{asked}</span>
        </span>
      ),
    },
    {
      id: CACHE,
      content: (
        <span className="dz-cache-box">
          {Array.from({ length: places }, (_, i) => `place ${i}`).map((key) => (
            <span key={key} className="dz-cache-row" data-room={longest || undefined}>
              <span className="dz-cache-place" />
            </span>
          ))}
        </span>
      ),
    },
    {
      id: HEAD,
      content: (
        <span className="dz-cache-head">
          {say.cache}
          {word === undefined ? null : (
            <strong data-miss={result !== 'hit' || undefined}>{word}</strong>
          )}
        </span>
      ),
    },
    { id: STORE, content: say.store },
    ...[
      ...[...keys.keys()].map((key) => [key, false] as const),
      ...leaving.map((key) => [key, true] as const),
    ].map(([key, isGone]) => ({
      id: keyOf(key),
      content: (
        <span ref={travel.ref(key)} className="dz-cache-row" data-gone={isGone || undefined}>
          <span
            className="dz-cache-key dz-picture-box"
            data-mark={
              marks.get(key) ?? (isAnswered && key === asked && !isGone ? 'active' : undefined)
            }
          >
            <span>{key}</span>
          </span>
          {isGone ? null : <small>{notes[key]}</small>}
        </span>
      ),
    })),
  ]

  const more = (key: string) => {
    const note = notes[key] ?? ''
    return `${key}${markText(marks.get(key), markLabels)}${note === '' ? '' : `, ${note}`}`
  }
  const lines = describe
    ? [describe(frame)]
    : [
        ...(asked === undefined
          ? []
          : [`${say.asks(say.app, asked)}${word === undefined ? '' : `: ${word}`}`]),
        `${say.cache}, ${say.used(keysIn(frame).length, slots.length)}`,
        ...slots.slice(0, places).map((key) => (key === null ? say.empty : more(String(key)))),
        ...gone.map(say.gone),
        ...(times.cache ? [say.takes(say.cache, times.cache)] : []),
        ...(times.store ? [say.takes(say.store, times.store)] : []),
      ]

  return (
    <Shell
      {...rest}
      className={className ? `dz-cache ${className}` : 'dz-cache'}
      style={{ ...style, '--dz-cache-letters': letters } as CSSProperties}
      caption={played ? undefined : frame.caption}
      legend={legendOf(frames, markLabels)}
    >
      <Diagram
        label={rest.label}
        nodes={nodes}
        links={links}
        place={(sizes, room) =>
          travel.keep(
            arrangeCache(
              {
                places,
                keys: new Map([...keys, ...leaving.map((key) => [key, places] as const)]),
                hit,
                answers: isAnswered,
                loads: result === 'loaded',
              },
              sizes,
              room,
            ),
          )
        }
      />
      <TextList lines={lines} />
    </Shell>
  )
}
