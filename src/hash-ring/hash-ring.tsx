import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { inDevelopment } from '../look/dev'
import { Diagram, type DiagramLink, type DiagramNode } from '../picture/diagram'
import {
  type GraphMark,
  type LinkLook,
  linkLook,
  MARK_WORDS,
  type Mark,
  type Marks,
  readMarks,
} from '../picture/marks'
import { legendOf, type PictureProps, Shell } from '../picture/picture'
import { useBefore } from '../picture/use-before'
import { unknown, useProblems } from '../picture/use-problems'
import { type Frame, useFrame } from '../player'
import { Toggle } from '../toggle'
import { arcKey, arrangeRing, markKey, nameKey, type RingName } from './layout'
import {
  clockwise,
  keyPlace,
  movedKeys,
  ownersOf,
  type Ring,
  type RingKey,
  type RingServer,
  readCount,
  readRing,
  spotKey,
  spotsOf,
} from './ring'
import './hash-ring.css'

/**
 * One step, as plain JSON. For example
 * `{ "caption": "C is lost.", "servers": ["A", "B"], "marks": { "active": ["tea"] } }`.
 */
export interface HashRingFrame extends Frame {
  /** Ids of the servers that stand on the ring in this step. */
  servers: readonly string[]
  /** Ids of the keys in this step. All of them, when left out. */
  keys?: readonly string[] | undefined
  /** Places of each server in this step, when it is not `virtualNodes`. */
  virtualNodes?: number | undefined
  /** Ids of servers and keys that carry a mark. The wires to a `wrong` server break. */
  marks?: Marks<string> | undefined
}

export interface HashRingLabels {
  /** Names the buttons that add and remove a server. */
  servers: string
  /** Stands beside the ring until a server comes or goes. */
  size: (keys: number, servers: number) => string
  /** How many keys have another server than before. */
  moved: (moved: number, keys: number) => string
  /** Stands after a key that moved. */
  from: (server: string) => string
  /** For a server without keys. */
  nothing: string
  /** Before the keys, when no server is there. */
  nobody: string
  /** After the names of a server's keys, when it has more of them. */
  more: (count: number) => string
  /** Keys that are counted, but too many to draw. */
  undrawn: (count: number) => string
}

export interface HashRingProps extends PictureProps<HashRingFrame, Mark> {
  /** Every server that can stand on the ring, also those that come later. */
  servers: readonly RingServer[]
  /** What the servers share among them. */
  keys: readonly RingKey[]
  /** A story to play. Without it the reader adds and removes servers with buttons. */
  frames?: readonly HashRingFrame[] | undefined
  /** Ids of the servers that stand on the ring, when the page keeps them. Use it with `onRunningChange`. */
  running?: readonly string[] | undefined
  /** Ids of the servers at the start. All of them, when left out. */
  defaultRunning?: readonly string[] | undefined
  /** Called with the ids of the servers when the reader adds or removes one. */
  onRunningChange?: ((ids: string[]) => void) | undefined
  /** Places of each server on the ring, up to 32. More of them share the keys more evenly. */
  virtualNodes?: number | undefined
  labels?: Partial<HashRingLabels> | undefined
}

const spotId = (key: string) => `spot ${key}`
const keyId = (id: string) => `key ${id}`
const wireId = (id: string) => `wire ${id}`

const many = (count: number, one: string) => `${count} ${one}${count === 1 ? '' : 's'}`
const ENGLISH: HashRingLabels = {
  servers: 'Servers',
  size: (keys, servers) => `${many(keys, 'key')} on ${many(servers, 'server')}`,
  moved: (moved, keys) => `${moved} of ${many(keys, 'key')} moved`,
  from: (server) => `from ${server}`,
  nothing: 'no keys',
  nobody: 'no server',
  more: (count) => `and ${count} more`,
  undrawn: (count) => `${count} of them not drawn`,
}
/** Keys that are drawn at most. All of them are counted. */
const MOST_KEYS = 80
/** Keys that one server names at most. */
const MOST_NAMES = 40

/** Who stands on the ring in one step. */
interface Standing {
  servers: readonly string[]
  keys?: readonly string[] | undefined
  virtualNodes?: number | undefined
}

/**
 * Servers and keys on one ring. The next server clockwise serves a key, so when one comes or goes
 * only the keys next to it move.
 */
export function HashRing({
  servers,
  keys,
  frames,
  step,
  running,
  defaultRunning,
  onRunningChange,
  virtualNodes,
  markLabels,
  labels,
  describe,
  className,
  ...rest
}: HashRingProps) {
  const { frame, step: at, played } = useFrame(frames ?? [], step)
  const words = { ...ENGLISH, ...labels }
  // Pages often write these inside JSX, so they are new objects in every render.
  const source = JSON.stringify({ servers, keys })
  const parts = useMemo(() => readRing(JSON.parse(source) as Ring), [source])
  useEffect(() => {
    if (!inDevelopment()) return
    for (const problem of parts.problems) console.warn(`HashRing: ${problem}.`)
  }, [parts])
  const serverIds = new Set(servers.map(({ id }) => id))
  const keyIds = new Set(keys.map(({ id }) => id))
  useProblems(
    'HashRing',
    frames ?? [],
    ({ servers: standing = [], keys: held = [], marks = {} }) => [
      ...unknown(standing, serverIds, 'in `servers`, server'),
      ...unknown(held, keyIds, 'in `keys`, key'),
      ...unknown(
        Object.values(marks).flatMap((some) => some ?? []),
        new Set([...serverIds, ...keyIds]),
        'in `marks`, server or key',
      ),
    ],
  )

  const [own, setOwn] = useState(defaultRunning)
  const onRing = running ?? own ?? servers.map(({ id }) => id)

  /** Which key is whose in one step. */
  const share = ({ servers, keys, virtualNodes: count = virtualNodes }: Standing) => {
    const [stands, held] = [new Set(servers), keys && new Set(keys)]
    const now = {
      count: readCount(count),
      servers: parts.servers.filter(({ id }) => stands.has(id)),
      keys: held ? parts.keys.filter(({ id }) => held.has(id)) : parts.keys,
    }
    return { ...now, owners: ownersOf(now, now.count) }
  }
  type Share = ReturnType<typeof share>
  const setupOf = ({ count, servers }: Share) =>
    JSON.stringify([count, servers.map(({ id }) => id)])

  const now = share(frame ?? { servers: onRing })
  const setup = setupOf(now)
  const seen = useBefore(setup)
  const told = frames?.[at - 1]
  let before: Share | undefined
  if (frame) before = told && share(told)
  else if (!frames && seen !== undefined) {
    const [virtualNodes, servers] = JSON.parse(seen) as [number, string[]]
    before = share({ servers, virtualNodes })
  }
  const changed = before !== undefined && setupOf(before) !== setup
  const moved = before && changed ? movedKeys(before.owners, now.owners) : new Map<string, string>()

  const marks = readMarks(frame?.marks)
  const labelOf = new Map(
    [...parts.servers, ...parts.keys].map(({ id, label = id }) => [id, label]),
  )
  const nameOf = (id: string) => labelOf.get(id) ?? id

  const most = Math.max(
    now.count,
    ...(frames ?? []).map((one) => readCount(one.virtualNodes ?? virtualNodes)),
  )
  // The first place of every server, then the second ones, so each has one name before any has two.
  const places = parts.servers.map((server) => spotsOf(server, most))
  const spots = Array.from({ length: most }, (_, nth) =>
    places.flatMap((all) => all[nth] ?? []),
  ).flat()
  const drawn = parts.keys.slice(0, MOST_KEYS)
  const stands = new Set(now.servers.map(({ id }) => id))
  const placed = new Set(
    now.servers.flatMap(({ id }) =>
      Array.from({ length: now.count }, (_, nth) => spotKey(id, nth)),
    ),
  )
  const held = new Set(now.keys.map(({ id }) => id))
  const standing = spots
    .filter(({ key }) => placed.has(key))
    .map(({ key, at }): RingName => ({ id: spotId(key), at }))
    .toSorted((a, b) => a.at - b.at)

  const lookOf = (key: string, server: string): LinkLook => {
    const mark = marks.get(key) ?? (marks.get(server) === 'wrong' ? 'wrong' : undefined)
    if (mark) return linkLook(mark)
    return moved.has(key)
      ? { signal: 'lit', strands: 3, turn: frame ? at : undefined }
      : { signal: 'idle', strands: 1 }
  }
  const wires = drawn.flatMap(({ id }) => {
    const owner = held.has(id) ? now.owners.get(id) : undefined
    return owner
      ? [
          {
            key: wireId(id),
            from: keyId(id),
            to: spotId(owner.key),
            look: lookOf(id, owner.server),
          },
        ]
      : []
  })
  const links: DiagramLink[] = [
    ...standing.map(({ id }, i) => ({
      key: arcKey(id),
      from: markKey(standing.at(i - 1)?.id ?? id),
      to: markKey(id),
      look: { signal: 'idle', strands: 1 } as const,
    })),
    ...wires.map(({ from, to, ...wire }) => ({
      ...wire,
      from: markKey(from),
      to: markKey(to),
      arrow: true,
    })),
  ]

  const names = useRef(new Map<string, HTMLElement>())
  const nodesOf = (id: string, kind: 'server' | 'key', text: string, look: Look): DiagramNode[] => {
    const state = {
      'data-kind': kind,
      'data-gone': !look.on || undefined,
      'data-mark': look.mark,
      'data-moved': look.moved || undefined,
    }
    const keep = (element: HTMLElement | null) => {
      if (element) names.current.set(id, element)
      return () => {
        names.current.delete(id)
      }
    }
    return [
      { id: markKey(id), content: <span {...state} className="dz-hash-ring-mark" /> },
      {
        id: nameKey(id),
        content: (
          <span {...state} ref={keep} className="dz-hash-ring-name">
            {text}
          </span>
        ),
      },
    ]
  }
  const nodes = [
    ...drawn.flatMap(({ id, label = id }) =>
      nodesOf(keyId(id), 'key', label, {
        on: held.has(id),
        mark: marks.get(id),
        moved: moved.has(id),
      }),
    ),
    ...spots.flatMap(({ key, server }) =>
      nodesOf(spotId(key), 'server', nameOf(server), {
        on: placed.has(key),
        mark: marks.get(server),
        moved: false,
      }),
    ),
  ]

  const rowsOf = ({ servers, keys, owners }: Share, moved: ReadonlyMap<string, string>): Row[] => {
    const byServer = new Map<string | undefined, RingKey[]>()
    // In the order in which one meets them on the ring.
    for (const key of keys.toSorted((a, b) => keyPlace(a) - keyPlace(b))) {
      const server = owners.get(key.id)?.server
      const own = byServer.get(server)
      if (own) own.push(key)
      else byServer.set(server, [key])
    }
    for (const server of servers) {
      const [first] = spotsOf(server, 1)
      const after = (key: RingKey) => clockwise(first?.at ?? 0, keyPlace(key))
      byServer.get(server.id)?.sort((a, b) => after(a) - after(b))
    }
    const itemsOf = (server: string | undefined) =>
      (byServer.get(server) ?? []).map(({ id, label = id }) => {
        const from = moved.get(id)
        return { id, label, from: from === undefined ? undefined : words.from(nameOf(from)) }
      })
    return servers.length > 0
      ? servers.map(({ id, label = id }) => ({ id, label, items: itemsOf(id) }))
      : [{ id: '', label: words.nobody, items: itemsOf(undefined) }]
  }
  // The rows of every step stand there and cannot be seen, so the page does not move while it plays.
  const shares = (frames ?? []).map(share)
  const room = shares.map((one, i) => {
    const last = shares[i - 1]
    return rowsOf(one, last ? movedKeys(last.owners, one.owners) : new Map())
  })
  const rooms = [...new Map(room.map((rows) => [JSON.stringify(rows), rows]))]
  const status = changed
    ? words.moved(moved.size, now.keys.length)
    : words.size(now.keys.length, now.servers.length)
  const undrawn = now.keys.length - drawn.filter(({ id }) => held.has(id)).length

  const toggle = (id: string, on: boolean) => {
    const next = parts.servers
      .map(({ id }) => id)
      .filter((one) => (one === id ? on : stands.has(one)))
    setOwn(next)
    onRunningChange?.(next)
  }

  return (
    <Shell
      {...rest}
      className={className ? `dz-hash-ring ${className}` : 'dz-hash-ring'}
      caption={played ? undefined : frame?.caption}
      legend={legendOf(frames ?? [], markLabels)}
    >
      <div className="dz-hash-ring-parts">
        <Diagram
          label={rest.label}
          nodes={nodes}
          links={links}
          place={(sizes, room) => {
            const plan = arrangeRing(
              {
                servers: spots.map(({ key, at }) => ({ id: spotId(key), at })),
                keys: drawn.map((key) => ({ id: keyId(key.id), at: keyPlace(key) })),
                standing,
                wires,
                first: [...(frame?.marks?.active ?? []), ...moved.keys()].map(keyId),
              },
              sizes,
              room,
            )
            for (const [id, element] of names.current)
              element.toggleAttribute('data-away', !plan.named.has(id))
            return plan
          }}
        />
        <div className="dz-hash-ring-side">
          {frames ? null : (
            <fieldset className="dz-hash-ring-buttons" aria-label={words.servers}>
              {parts.servers.map(({ id, label = id }) => (
                <Toggle key={id} pressed={stands.has(id)} onPressedChange={(on) => toggle(id, on)}>
                  {label}
                </Toggle>
              ))}
            </fieldset>
          )}
          <p className="dz-hash-ring-status" role={frames ? undefined : 'status'}>
            {status}
            {undrawn > 0 ? <small>{`, ${words.undrawn(undrawn)}`}</small> : null}
          </p>
          <div className="dz-hash-ring-rows">
            <Rows
              rows={rowsOf(now, moved)}
              words={words}
              hidden={Boolean(frame && describe)}
              markOf={(id) => marks.get(id)}
              markLabels={markLabels}
            />
            {rooms.map(([key, rows]) => (
              <Rows key={key} rows={rows} words={words} hidden room />
            ))}
          </div>
          {frame && describe ? <p className="dz-hidden">{describe(frame)}</p> : null}
        </div>
      </div>
    </Shell>
  )
}

interface Look {
  on: boolean
  mark: GraphMark | undefined
  moved: boolean
}

interface Row {
  id: string
  label: string
  items: readonly { id: string; label: string; from: string | undefined }[]
}

interface RowsProps {
  rows: readonly Row[]
  words: HashRingLabels
  /** Not read out. */
  hidden: boolean
  /** Only holds the height. */
  room?: boolean
  markOf?: (id: string) => GraphMark | undefined
  markLabels?: HashRingProps['markLabels']
}

function Rows({ rows, words, hidden, room = false, markOf, markLabels = {} }: RowsProps) {
  const names: Partial<Record<GraphMark, string>> = markLabels
  /** The drawing shows the mark, so here it is only for assistive technology. */
  const said = (id: string) => {
    const mark = markOf?.(id)
    return mark ? (
      <span className="dz-hidden">{` (${names[mark] ?? MARK_WORDS[mark]})`}</span>
    ) : null
  }
  return (
    <ul
      className="dz-hash-ring-list"
      aria-hidden={hidden || undefined}
      data-room={room || undefined}
    >
      {rows.map(({ id, label, items }) => (
        <li key={id}>
          <strong data-mark={markOf?.(id)}>
            {label}
            {said(id)}:
          </strong>{' '}
          {items.length === 0 ? words.nothing : null}
          {items.slice(0, MOST_NAMES).map(({ id, label, from }, i) => (
            <Fragment key={id}>
              {i > 0 ? ' ' : null}
              <span
                className="dz-hash-ring-item"
                data-mark={markOf?.(id)}
                data-moved={from !== undefined || undefined}
              >
                {label}
                {from === undefined ? null : <small>{` ${from}`}</small>}
                {said(id)}
                {i < items.length - 1 ? ',' : null}
              </span>
            </Fragment>
          ))}
          {items.length > MOST_NAMES ? ` ${words.more(items.length - MOST_NAMES)}` : null}
        </li>
      ))}
    </ul>
  )
}
