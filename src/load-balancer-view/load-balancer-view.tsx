import { useEffect } from 'react'
import type { Signal } from '../engine/signal'
import { inDevelopment } from '../look/dev'
import { Icon } from '../look/icon'
import { useLocale } from '../look/locale'
import { Diagram, type DiagramLink, type DiagramNode } from '../picture/diagram'
import type { LinkLook } from '../picture/marks'
import { type PictureProps, Shell, TextList } from '../picture/picture'
import { repeated, unknown, useProblems } from '../picture/use-problems'
import { useFrame } from '../player'
import type { Route } from '../queue-view/spots'
import { useTravel } from '../queue-view/travel'
import {
  type BalancedServer,
  type BalanceRule,
  isDead,
  type LoadBalancerFrame,
  readWeight,
  type ServerLoad,
} from './balance'
import {
  arrangeBalancer,
  BALANCER,
  clientKey,
  requestKey,
  serverKey,
  wireIn,
  wireOut,
} from './layout'
import './load-balancer-view.css'

export interface LoadBalancerLabels {
  /** Names where requests come from, when they do not say it themselves. */
  clients: string
  /** Stands for the clients that are too many to draw. */
  otherClients: (count: number) => string
  balancer: string
  rules: Readonly<Record<BalanceRule, string>>
  weight: (weight: string) => string
  /** The requests that a server works on, and those that it has finished. */
  load: (open: string, done: string) => string
  /** Requests that broke off because their server failed. */
  lost: (count: string) => string
  /** Requests that no server could take. */
  refused: (count: string) => string
  /** Words for how a server is. The ones without words are fine. */
  signals: Partial<Record<Signal, string>>
  /** This step's request, for assistive technology. */
  goes: (from: string, server: string) => string
  /** The same, when no server can take it. */
  stays: (from: string) => string
}

export interface LoadBalancerViewProps
  extends Omit<PictureProps<LoadBalancerFrame, never>, 'markLabels'> {
  /** Who does the work, from top to bottom. */
  servers: readonly BalancedServer[]
  /** Written under the balancer. The frames already say who gets what. */
  rule?: BalanceRule | undefined
  /** Who sends requests. When left out, all that the frames name. */
  clients?: readonly string[] | undefined
  /** A story to play, for example from `balancerFrames`. */
  frames: readonly LoadBalancerFrame[]
  labels?: Partial<LoadBalancerLabels> | undefined
}

const ENGLISH: LoadBalancerLabels = {
  clients: 'clients',
  otherClients: (count) => `${count} more`,
  balancer: 'balancer',
  rules: {
    'round-robin': 'round robin',
    weighted: 'by weight',
    'least-connections': 'fewest open',
    random: 'random',
    hash: 'by key',
  },
  weight: (weight) => `weight ${weight}`,
  load: (open, done) => `${open} open, ${done} done`,
  lost: (count) => `${count} lost`,
  refused: (count) => `${count} refused`,
  signals: { failed: 'down', down: 'down', strained: 'slow', open: 'no new ones' },
  goes: (from, server) => `A request from ${from} goes to ${server}`,
  stays: (from) => `No server can take the request from ${from}`,
}
/** Open requests that are drawn at each server. All of them are counted. */
const MOST_DOTS = 8
const MOST_CLIENTS = 8
const NOTHING: ServerLoad = { open: 0 }
const countOf = (count: number | undefined) =>
  count !== undefined && Number.isFinite(count) ? Math.max(0, Math.round(count)) : 0

/** How a load balancer shares requests among servers, and what a slow or dead one does to that. */
export function LoadBalancerView({
  servers: given,
  rule,
  clients: named,
  frames,
  step,
  labels,
  describe,
  className,
  ...rest
}: LoadBalancerViewProps) {
  const { frame, step: at, played } = useFrame(frames, step)
  const say = { ...ENGLISH, ...labels }
  const states = { ...ENGLISH.signals, ...labels?.signals }
  const number = new Intl.NumberFormat(useLocale())
  const write = (count: number | undefined) => number.format(countOf(count))

  const servers = [...new Map(given.map((one) => [one.id, one])).values()]
  const known = new Set(servers.map(({ id }) => id))
  const senders = [...new Set(named ?? frames.flatMap(({ request }) => request?.from ?? []))]
  const told = JSON.stringify(
    inDevelopment()
      ? [
          ...repeated(given.map(({ id }) => id)),
          ...given.flatMap(({ id, weight = 1 }) =>
            readWeight(weight) === weight
              ? []
              : [`the weight of "${id}" is ${weight}, so it counts as 1`],
          ),
        ]
      : [],
  )
  useEffect(() => {
    for (const problem of JSON.parse(told) as string[])
      console.warn(`LoadBalancerView: ${problem}.`)
  }, [told])
  useProblems('LoadBalancerView', frames, ({ loads = {}, request, signals = {} }) => [
    ...unknown(Object.keys(loads), known, 'in `loads`, server'),
    ...unknown(Object.keys(signals), known, 'in `signals`, server'),
    ...unknown([request?.server], known, 'in `request`, server'),
    ...unknown([request?.from], new Set(senders), 'in `request`, client'),
  ])

  const drawn = senders.length > MOST_CLIENTS ? senders.slice(0, MOST_CLIENTS - 1) : senders
  const others =
    senders.length > drawn.length ? say.otherClients(senders.length - drawn.length) : undefined
  const clients = [...drawn, ...(others === undefined ? [] : [others])]
  if (clients.length === 0) clients.push(say.clients)

  const request = frame?.request
  const server =
    request?.server !== undefined && known.has(request.server) ? request.server : undefined
  const from = request?.from ?? say.clients
  const sender = clients.includes(from) ? from : (others ?? clients[0] ?? say.clients)
  const key = requestKey(at)
  const routes = new Map<string, Route>(
    request
      ? [
          [
            key,
            {
              wires: [wireIn(sender), ...(server === undefined ? [] : [wireOut(server)])],
              from: clientKey(sender),
            },
          ],
        ]
      : [],
  )
  const travel = useTravel(frame, routes)
  if (!frame) return null

  const signalOf = ({ id, signal }: BalancedServer) => frame.signals?.[id] ?? signal ?? 'idle'
  const lookOf = (one: BalancedServer): LinkLook => {
    const signal = signalOf(one)
    if (isDead(signal)) return { signal: 'failed', strands: 3 }
    if (one.id === server) return { signal: 'lit', strands: 3, turn: at }
    return { signal: signal === 'strained' || signal === 'open' ? signal : 'idle', strands: 3 }
  }
  const links: DiagramLink[] = [
    ...clients.map((name) => ({
      key: wireIn(name),
      from: clientKey(name),
      to: BALANCER,
      look: (request && name === sender
        ? { signal: 'lit', strands: 3, turn: at }
        : { signal: 'idle', strands: 3 }) satisfies LinkLook,
      arrow: true,
    })),
    ...servers.map((one) => ({
      key: wireOut(one.id),
      from: BALANCER,
      to: serverKey(one.id),
      look: lookOf(one),
      arrow: true,
    })),
  ]

  const isWeighed = (weight: number) => rule === 'weighted' || weight === 0
  const loadOf = (id: string) => frame.loads?.[id] ?? NOTHING
  const dotsOf = (id: string) => Math.min(MOST_DOTS, countOf(loadOf(id).open))
  /** Place of the dot that the request becomes when it arrives. */
  const landed = server === undefined ? 0 : dotsOf(server) - 1
  // Room for a line that comes later, so that nothing moves when it does.
  const everRefused = frames.some(({ refused }) => countOf(refused) > 0)
  const nodes: DiagramNode[] = [
    ...clients.map((name) => ({
      id: clientKey(name),
      content: <span className="dz-balancer-client">{name}</span>,
    })),
    {
      id: BALANCER,
      content: (
        <span className="dz-balancer-middle">
          <strong>{say.balancer}</strong>
          {rule ? <small>{say.rules[rule]}</small> : null}
          {everRefused ? (
            <small data-wrong="">
              {countOf(frame.refused) > 0 ? say.refused(write(frame.refused)) : '\u00a0'}
            </small>
          ) : null}
        </span>
      ),
    },
    ...servers.map((one) => {
      const { open, done, lost } = loadOf(one.id)
      const signal = signalOf(one)
      const weight = readWeight(one.weight)
      return {
        id: serverKey(one.id),
        content: (
          <span
            className="dz-balancer-server"
            data-state={isDead(signal) ? 'dead' : signal === 'strained' ? 'slow' : undefined}
          >
            <span className="dz-balancer-name">
              <strong>{one.label ?? one.id}</strong>
              {isDead(signal) ? <Icon name="close" /> : null}
              {states[signal] ? <small data-state="">{states[signal]}</small> : null}
              {isWeighed(weight) ? <small>{say.weight(number.format(weight))}</small> : null}
            </span>
            <span className="dz-balancer-dots">
              {Array.from({ length: dotsOf(one.id) }, (_, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: one dot is like the other
                <span key={i} data-coming={(one.id === server && i === landed) || undefined} />
              ))}
              {countOf(lost) > 0 ? <small data-wrong="">{say.lost(write(lost))}</small> : null}
            </span>
            <small>{say.load(write(open), write(done))}</small>
          </span>
        ),
      }
    }),
    ...(request
      ? [
          {
            id: key,
            content: (
              <span
                ref={travel.ref(key)}
                className="dz-balancer-request"
                data-wrong={server === undefined || undefined}
              >
                {server === undefined ? <Icon name="close" /> : null}
              </span>
            ),
          },
        ]
      : []),
  ]

  const nameOf = (id: string) => servers.find((one) => one.id === id)?.label ?? id
  const lines = describe
    ? [describe(frame)]
    : [
        ...(request
          ? [server === undefined ? say.stays(from) : say.goes(from, nameOf(server))]
          : []),
        ...servers.map((one) => {
          const { open, done, lost } = loadOf(one.id)
          const weight = readWeight(one.weight)
          return `${nameOf(one.id)}: ${[
            say.load(write(open), write(done)),
            ...(countOf(lost) > 0 ? [say.lost(write(lost))] : []),
            ...(isWeighed(weight) ? [say.weight(number.format(weight))] : []),
            ...(states[signalOf(one)] ? [states[signalOf(one)]] : []),
          ].join(', ')}`
        }),
        ...(countOf(frame.refused) > 0 ? [say.refused(write(frame.refused))] : []),
      ]

  return (
    <Shell
      {...rest}
      className={className ? `dz-balancer ${className}` : 'dz-balancer'}
      caption={played ? undefined : frame.caption}
      legend={[]}
    >
      <Diagram
        label={rest.label}
        nodes={nodes}
        links={links}
        place={(sizes, room) =>
          travel.keep(
            arrangeBalancer(
              {
                clients,
                servers: servers.map(({ id }) => id),
                request: request ? { key, server, nth: Math.max(0, landed) } : undefined,
              },
              sizes,
              room,
            ),
          )
        }
        focus={server === undefined ? [] : [serverKey(server)]}
      />
      <TextList lines={lines} />
    </Shell>
  )
}
