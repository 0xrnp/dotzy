import {
  type ComponentPropsWithoutRef,
  type ReactNode,
  type RefObject,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useWidth } from '../chart/use-plot'
import type { Signal } from '../engine/signal'
import type { Tone } from '../engine/wire'
import { useLocale } from '../look/locale'
import { useDotzy } from '../look/provider'
import { useLive } from '../look/use-live'
import { reveal } from '../picture/stage'
import { PlotData, PlotFigure } from '../plot/figure'
import { type SignalLabels, wordOf } from '../plot/legend'
import { shareWriter, writer } from '../plot/read'
import { Reader, Readout, type ReadoutRow } from '../plot/reader'
import { Flows, type FlowsFrame, PAD } from './flows'
import {
  BAR,
  type CleanLink,
  columnAt,
  type FlowModel,
  hit,
  NAME,
  type NodeModel,
  readLinks,
  readNodes,
  readSankey,
  type SankeyLink,
  type SankeyModel,
  type SankeyNode,
} from './layout'
import './sankey.css'

export interface SankeyLabels {
  /** Names a flow. */
  flow: (from: string, to: string) => string
  /** Said for a flow. */
  shareOf: (share: string, from: string) => string
  /** What comes into a node, and what goes out of it. */
  in: string
  out: string
  /** What flows from a node into itself. It stands under the picture. */
  itself: string
  /** Under the picture, when the smallest flows are not drawn. */
  hidden: (count: string) => string
  /** Headings of the table for assistive technology. */
  from: string
  to: string
  value: string
}

export interface SankeyProps extends Omit<ComponentPropsWithoutRef<'figure'>, 'children'> {
  /** Names the chart. Say what flows, and in what it is counted. */
  label: ReactNode
  /** What flows from where to where. The 300 largest are drawn. */
  links: readonly SankeyLink[]
  /** Names and colours. Nodes that only a link names are there as well. */
  nodes?: readonly SankeyNode[] | undefined
  /** The flows move, except those with a `signal` of their own. */
  live?: boolean | undefined
  /** Colour of the flows that have none of their own: one of the theme, or any CSS colour. */
  color?: Tone | undefined
  /** Writes a value. */
  format?: ((value: number) => string) | undefined
  /** Height of the picture in pixels. Chosen by the number of nodes when left out. */
  height?: number | undefined
  /** Keeps what is shown. With nothing to show yet, a wire runs. */
  loading?: boolean | undefined
  loadingText?: string | undefined
  emptyText?: ReactNode
  /** Name the button that stops the flows and lets them go on. */
  pauseLabel?: string | undefined
  playLabel?: string | undefined
  labels?: Partial<SankeyLabels> | undefined
  signalLabels?: SignalLabels | undefined
}

const LABELS: SankeyLabels = {
  flow: (from, to) => `${from} to ${to}`,
  shareOf: (share, from) => `${share} of ${from}`,
  in: 'in',
  out: 'out',
  itself: 'to itself',
  hidden: (count) => `${count} small flows are not drawn.`,
  from: 'From',
  to: 'To',
  value: 'Value',
}
/** Narrower than this between two columns, and the picture scrolls instead. */
const NARROWEST = 72
/** When it scrolls, names of so many letters have room. A letter is so wide, in pixels. */
const LETTERS = 14
const LETTER = 8.6
/** Room beside the picture, in the style sheet as well. */
const EDGE = 10
/** The table lists as many flows. The rest are read one by one in the picture. */
const ROWS = 200
/** So many flows from a node into itself are named under the picture. */
const SELVES = 5

type Item = { kind: 'node'; node: NodeModel } | { kind: 'flow'; flow: FlowModel }

function useFlows(frame: FlowsFrame, lit: ReadonlySet<string> | null, paused: boolean) {
  const { motion, revision } = useDotzy()
  const canvas = useRef<HTMLCanvasElement>(null)
  const above = useRef<HTMLCanvasElement>(null)
  const flows = useRef<Flows | null>(null)
  const first = useRef(motion)
  first.current = motion
  useEffect(() => {
    if (!canvas.current || !above.current) return
    const made = new Flows(canvas.current, above.current, first.current)
    flows.current = made
    return () => {
      made.destroy()
      flows.current = null
    }
  }, [])
  useEffect(() => flows.current?.adapt(motion, revision, paused), [motion, revision, paused])
  useEffect(() => flows.current?.update(frame), [frame])
  useEffect(() => flows.current?.light(lit), [lit])
  return { canvas, above }
}

/** Where the part of a wide picture that is seen begins, in pixels from the left of the picture. */
function useSeen(view: RefObject<HTMLDivElement | null>): number {
  const [left, setLeft] = useState(0)
  useLayoutEffect(() => {
    const box = view.current
    if (!box) return
    const measure = () => {
      const picture = box.firstElementChild?.getBoundingClientRect().left ?? 0
      setLeft(Math.max(0, box.getBoundingClientRect().left + EDGE - picture))
    }
    measure()
    box.addEventListener('scroll', measure, { passive: true })
    return () => box.removeEventListener('scroll', measure)
  }, [view])
  return left
}

interface BesideProps {
  view: RefObject<HTMLDivElement | null>
  /** Width of what is seen. */
  width: number
  height: number
  spot: { x: number; y: number }
  title: string
  rows: readonly ReadoutRow[]
}

/** The box with values, inside what is seen of the picture. */
function Beside({ view, width, height, spot, title, rows }: BesideProps) {
  const seen = useSeen(view)
  const x = Math.min(width, Math.max(0, spot.x - seen))
  const late = x > width / 2
  return (
    <Readout
      title={title}
      rows={rows}
      side={late ? 'end' : 'start'}
      distance={`${(late ? width - x : x) + 14}px`}
      style={{
        left: seen,
        width,
        ...(spot.y > height / 2 ? { bottom: height - spot.y + 10 } : { top: spot.y + 10 }),
      }}
    />
  )
}

interface PictureProps {
  id: string
  model: SankeyModel
  live: boolean
  paused: boolean
  color: Tone | undefined
  words: SankeyLabels
  signalLabels: SignalLabels | undefined
  read: (value: number) => string
  share: (share: number) => string
}

function Picture(props: PictureProps) {
  const { id, model, live, paused, color, words, signalLabels, read, share } = props
  const scripts = useLive()
  const { motion } = useDotzy()
  const [view, seen] = useWidth<HTMLDivElement>()
  const [sheet, width] = useWidth<HTMLDivElement>()
  const [picked, setPicked] = useState<string | null>(null)
  const { nodes, flows, columns, height, named } = model

  const labelOf = useMemo(() => new Map(nodes.map(({ id: one, label }) => [one, label])), [nodes])
  const outOf = useMemo(() => new Map(nodes.map((node) => [node.id, node.out])), [nodes])
  // Every node, and after it what goes out of it.
  const { items, keys } = useMemo(() => {
    const leaving = new Map<string, FlowModel[]>()
    for (const flow of flows) {
      const list = leaving.get(flow.from)
      if (list) list.push(flow)
      else leaving.set(flow.from, [flow])
    }
    const all = nodes.flatMap((node): Item[] => [
      { kind: 'node', node },
      ...(leaving.get(node.id) ?? []).map((flow): Item => ({ kind: 'flow', flow })),
    ])
    return {
      items: all,
      keys: all.map((item) => (item.kind === 'node' ? `n ${item.node.id}` : `f ${item.flow.key}`)),
    }
  }, [nodes, flows])
  const found = picked === null ? -1 : keys.indexOf(picked)
  const index = found < 0 ? null : found
  const item = index === null ? undefined : items[index]

  const frame = useMemo(
    (): FlowsFrame => ({
      model,
      looks: new Map(
        flows.map((flow) => {
          const signal: Signal = flow.signal ?? (live ? 'live' : 'idle')
          return [flow.key, { signal, color: flow.color ?? color }]
        }),
      ),
    }),
    [model, flows, live, color],
  )
  const lit = useMemo(() => {
    if (!item) return null
    if (item.kind === 'flow') return new Set([item.flow.key, item.flow.from, item.flow.to])
    const beside = flows.filter(({ from, to }) => from === item.node.id || to === item.node.id)
    return new Set(beside.flatMap(({ key, from, to }) => [key, from, to]))
  }, [item, flows])
  const { canvas, above } = useFlows(frame, lit, paused)

  const tell = (one: Item) => {
    if (one.kind === 'node') {
      const { label, in: into, out, self } = one.node
      const rows = [
        { key: 'in', label: words.in, text: read(into), some: into > 0 },
        { key: 'out', label: words.out, text: read(out), some: out > 0 },
        { key: 'itself', label: words.itself, text: read(self), some: self > 0 },
      ].filter(({ some }) => some)
      return { title: label, rows, said: rows.map((row) => `${row.text} ${row.label}`) }
    }
    const { from, to, value, signal } = one.flow
    const start = labelOf.get(from) ?? from
    const word = wordOf(signal, signalLabels)
    const part = words.shareOf(share(value / (outOf.get(from) || 1)), start)
    return {
      title: words.flow(start, labelOf.get(to) ?? to),
      rows: [
        { key: 'value', label: part, text: read(value) },
        ...(word ? [{ key: 'word', label: word, text: '', signal }] : []),
      ],
      said: [read(value), part, ...(word ? [word] : [])],
    }
  }
  const textOf = (i: number) => {
    const one = items[i]
    if (!one) return ''
    const { title, said } = tell(one)
    return `${title}: ${said.join(', ')}`
  }
  const pick = (next: number | null) => setPicked(next === null ? null : (keys[next] ?? null))
  const at = (column: number) => columnAt(column, columns, width)
  /** Shows the part of a wide picture that the keyboard has come to. */
  const show = (next: number) => {
    const one = items[next]
    if (!view.current || !one) return
    const stops = one.kind === 'node' ? [one.node] : one.flow.stops
    const places = stops.map(({ column }) => at(column))
    reveal(view.current, Math.min(...places), Math.max(...places), motion)
  }

  const told = item && tell(item)
  const spot = !item
    ? null
    : item.kind === 'node'
      ? { x: at(item.node.column), y: item.node.top + item.node.height / 2 }
      : {
          x: (at(item.flow.stops[0]?.column ?? 0) + at(item.flow.stops.at(-1)?.column ?? 0)) / 2,
          y: ((item.flow.stops[0]?.y ?? 0) + (item.flow.stops.at(-1)?.y ?? 0)) / 2,
        }
  const across = Math.max(0, seen - 2 * EDGE)
  // It scrolls anyway then, so there is room for the names as well.
  const longest = nodes.reduce((most, { label }) => Math.max(most, label.length), 0)
  const apart =
    seen > 0 && (columns - 1) * NARROWEST > across
      ? Math.max(NARROWEST, Math.min(LETTERS, longest) * LETTER + 14)
      : NARROWEST
  const amountOf = ({ in: into, out }: NodeModel) =>
    into > 0 && out > 0 && into !== out
      ? `${read(into)} ${words.in}, ${read(out)} ${words.out}`
      : into + out > 0
        ? read(Math.max(into, out))
        : ''
  return (
    <div ref={view} className="dz-sankey-view">
      <div
        ref={sheet}
        className="dz-sankey-sheet"
        style={{ height, minWidth: (columns - 1) * apart }}
      >
        <span className="dz-sankey-canvas" style={{ inset: -PAD }} aria-hidden="true">
          <canvas ref={canvas} />
          <canvas ref={above} />
        </span>
        {named
          ? nodes.map((node) => {
              const { id: one, label, column, top } = node
              const share = column / Math.max(1, columns - 1)
              const last = column > 0 && share === 1
              // Names in the last two columns grow towards each other.
              const meets =
                column >= columns - 2 &&
                nodes.some(
                  (other) =>
                    other.column >= columns - 2 &&
                    other.column !== column &&
                    Math.abs(other.top - top) < NAME,
                )
              const room = (meets ? 50 : 100) / Math.max(1, columns - 1)
              return (
                <span
                  key={one}
                  className="dz-sankey-name"
                  aria-hidden="true"
                  data-last={last || undefined}
                  data-back={(lit !== null && !lit.has(one)) || undefined}
                  title={label}
                  style={{
                    top: top - NAME,
                    height: NAME,
                    left: last
                      ? undefined
                      : `calc(${(share * 100).toFixed(3)}% - ${(share * 2 * BAR).toFixed(1)}px)`,
                    maxWidth: `calc(${room.toFixed(3)}% - ${meets ? 4 : 12}px)`,
                  }}
                >
                  <span className="dz-sankey-label">{label}</span>
                  <span className="dz-sankey-value">{amountOf(node)}</span>
                </span>
              )
            })
          : null}
        {scripts && items.length > 0 ? (
          <Reader
            labelledBy={id}
            count={items.length}
            index={index}
            onRead={pick}
            textOf={textOf}
            find={(x, y, box) => {
              const under = hit(model, box.width, x, y)
              if (!under) return null
              const i = keys.indexOf(`${under.kind === 'node' ? 'n' : 'f'} ${under.key}`)
              return i < 0 ? null : i
            }}
            onStep={show}
            onKey={({ key }) => {
              if (key !== 'ArrowUp' && key !== 'ArrowDown') return false
              // From node to node. The other keys go through the flows as well.
              const start = index ?? 0
              const isNode = (one: Item, i: number) =>
                one.kind === 'node' && (key === 'ArrowDown' ? i > start : i < start)
              const next =
                key === 'ArrowDown' ? items.findIndex(isNode) : items.findLastIndex(isNode)
              if (next >= 0) {
                pick(next)
                show(next)
              }
              return true
            }}
          >
            {told && spot ? (
              <Beside
                view={view}
                width={across}
                height={height}
                spot={spot}
                title={told.title}
                rows={told.rows}
              />
            ) : null}
          </Reader>
        ) : null}
      </div>
    </div>
  )
}

/** What flows from where to where. Every flow is a bundle of wires, and more wires are more. */
export function Sankey({
  label,
  links,
  nodes,
  live = false,
  color,
  format,
  height,
  loading = false,
  loadingText = 'Loading',
  emptyText = 'Nothing to show',
  pauseLabel = 'Pause',
  playLabel = 'Play',
  labels,
  signalLabels,
  ...rest
}: SankeyProps) {
  const id = useId()
  const locale = useLocale()
  const { motion } = useDotzy()
  const scripts = useLive()
  const [paused, setPaused] = useState(false)
  // These lists are usually written inline, so they are compared by what is in them.
  const key = JSON.stringify([readNodes(nodes ?? []), readLinks(links)])
  const { model, clean, listed, names } = useMemo(() => {
    const [all, list] = JSON.parse(key) as [SankeyNode[], CleanLink[]]
    return {
      clean: list,
      listed: list.length > ROWS ? list.toSorted((a, b) => b.value - a.value).slice(0, ROWS) : list,
      model: readSankey(all, list, height),
      names: new Map(all.map((node) => [node.id, node.label])),
    }
  }, [key, height])
  const words = { ...LABELS, ...labels }
  const number = useMemo(() => writer(locale), [locale])
  const share = useMemo(() => shareWriter(locale), [locale])
  const read = format ?? number
  const empty = clean.length === 0
  // Loading goes on in calm motion as well.
  const moves = ({ signal = live ? 'live' : 'idle' }: CleanLink) =>
    signal === 'busy' ? motion !== 'off' : signal === 'live' && motion === 'lively'
  const flows = clean.some(moves)
  const selves = model.nodes.filter(({ self }) => self > 0).slice(0, SELVES)
  return (
    <PlotFigure
      {...rest}
      id={id}
      label={label}
      empty={empty}
      height={model.height}
      loading={loading}
      loadingText={loadingText}
      emptyText={emptyText}
      turn={
        flows && scripts
          ? { paused, label: paused ? playLabel : pauseLabel, onPress: () => setPaused(!paused) }
          : null
      }
    >
      <Picture
        id={id}
        model={model}
        live={live}
        paused={paused}
        color={color}
        words={words}
        signalLabels={signalLabels}
        read={read}
        share={share}
      />
      {selves.length > 0 ? (
        <p className="dz-sankey-note">
          {selves
            .map(({ label: name, self }) => `${name}: ${read(self)} ${words.itself}`)
            .join(', ')}
        </p>
      ) : null}
      {model.hidden > 0 ? (
        <p className="dz-sankey-note">{words.hidden(number(model.hidden))}</p>
      ) : null}
      <PlotData>
        <table>
          <caption>{label}</caption>
          <thead>
            <tr>
              <th scope="col">{words.from}</th>
              <th scope="col">{words.to}</th>
              <th scope="col">{words.value}</th>
            </tr>
          </thead>
          <tbody>
            {listed.map(({ from, to, value, signal }) => {
              const word = wordOf(signal, signalLabels)
              return (
                <tr key={JSON.stringify([from, to])}>
                  <th scope="row">{names.get(from) ?? from}</th>
                  <td>{names.get(to) ?? to}</td>
                  <td>{word ? `${read(value)}, ${word}` : read(value)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </PlotData>
    </PlotFigure>
  )
}
