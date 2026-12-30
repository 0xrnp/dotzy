import {
  type ComponentPropsWithoutRef,
  type ReactNode,
  useEffect,
  useId,
  useMemo,
  useRef,
} from 'react'
import { useWidth } from '../chart/use-plot'
import type { Tone } from '../engine/wire'
import { useLocale } from '../look/locale'
import { useDotzy } from '../look/provider'
import { useLive } from '../look/use-live'
import { PlotData, PlotFigure } from '../plot/figure'
import { usePicked } from '../plot/picked'
import { writer } from '../plot/read'
import { Reader, Readout, type ReadoutRow } from '../plot/reader'
import { Bundles, type RingFrame } from './bundles'
import {
  BAND,
  type ChordDiagramFlow,
  type ChordDiagramTable,
  type CleanFlows,
  hitRing,
  NAME,
  type Names,
  placeNames,
  type RingModel,
  readFlows,
  readRing,
} from './ring'
import './chord-diagram.css'

export interface ChordDiagramLabels {
  /** Names what flows from one to another. */
  flow: (from: string, to: string) => string
  /** Names two that something flows between. */
  pair: (one: string, other: string) => string
  /** Said after what leaves a name, and what comes to it. */
  out: string
  in: string
  /** Said after what flows from a name to itself. */
  itself: string
  /** Names the smallest ones, which stand together when there are more than 12. */
  others: (count: string) => string
  /** Under the values of a name, when it has more neighbours than are listed. */
  more: (count: string) => string
  /** Headings of the table for assistive technology. */
  from: string
  to: string
  value: string
}

export interface ChordDiagramProps extends Omit<ComponentPropsWithoutRef<'figure'>, 'children'> {
  /** Names the chart. Say what flows, and in what it is counted. */
  label: ReactNode
  /**
   * What flows between the names: a square of numbers, or a list of flows. Of more than 12 names,
   * the 11 largest are drawn and the others stand together as one.
   */
  data: ChordDiagramTable | readonly ChordDiagramFlow[]
  /**
   * Colours of some names: of the theme, such as `good`, or any CSS colour. A bundle has that of the
   * side that more leaves from, which is also its wider end.
   */
  colors?: Readonly<Record<string, Tone>> | undefined
  /** Writes a value. */
  format?: ((value: number) => string) | undefined
  /** Width of the ring in pixels, without the names. It is smaller where there is less room. */
  size?: number | undefined
  /** Keeps what is shown. With nothing to show yet, a wire runs. */
  loading?: boolean | undefined
  loadingText?: string | undefined
  emptyText?: ReactNode
  labels?: Partial<ChordDiagramLabels> | undefined
}

const LABELS: ChordDiagramLabels = {
  flow: (from, to) => `${from} to ${to}`,
  pair: (one, other) => `${one} and ${other}`,
  out: 'out',
  in: 'in',
  itself: 'to itself',
  others: (count) => `${count} others`,
  more: (count) => `and ${count} more`,
  from: 'From',
  to: 'To',
  value: 'Value',
}
/** Width of a letter in the names, in pixels. Generous, so that few are cut off. */
const LETTER = 8.6
/** Share of the width that the names on one side take at most, and the most in pixels. */
const SIDE = 0.27
const LONGEST = 200
/** Space between the ring and the names on one side. */
const BESIDE = BAND + 8
/** With so much room after the ring, the values stand there, and otherwise under it. */
const ROOM = 230
/** The values of a name list so many neighbours. All are read out. */
const LISTED = 6
const TOTALS: readonly string[] = ['out', 'in', 'itself']
/** The table lists as many flows, the largest. */
const ROWS = 200

/** Of its own, because it is not there while there is nothing to show. */
function Drawing({ frame, lit }: { frame: RingFrame; lit: ReadonlySet<string> | null }) {
  const { motion, revision } = useDotzy()
  const canvas = useRef<HTMLCanvasElement>(null)
  const bundles = useRef<Bundles | null>(null)
  const first = useRef(motion)
  first.current = motion
  useEffect(() => {
    if (!canvas.current) return
    const made = new Bundles(canvas.current, first.current)
    bundles.current = made
    return () => {
      made.destroy()
      bundles.current = null
    }
  }, [])
  useEffect(() => bundles.current?.adapt(motion, revision), [motion, revision])
  useEffect(() => bundles.current?.update(frame), [frame])
  useEffect(() => bundles.current?.light(lit), [lit])
  return (
    <span className="dz-chord-canvas" aria-hidden="true">
      <canvas ref={canvas} />
    </span>
  )
}

type Item = { kind: 'arc' | 'pair'; at: number }

/** Every name, and after it what flows between it and those that come later. */
function itemsOf({ arcs, pairs }: RingModel): { items: Item[]; keys: string[] } {
  const items = arcs.flatMap((_, at): Item[] => [
    { kind: 'arc', at },
    ...pairs.flatMap(({ a }, i): Item[] => (a === at ? [{ kind: 'pair', at: i }] : [])),
  ])
  const keyOf = ({ kind, at }: Item) => (kind === 'arc' ? arcs[at] : pairs[at])?.key ?? ''
  return { items, keys: items.map((item) => `${item.kind} ${keyOf(item)}`) }
}

interface PictureProps {
  id: string
  model: RingModel
  names: Names
  radius: number
  /** Width of the picture, and of what is left beside it. */
  width: number
  rest: number
  colors: ChordDiagramProps['colors']
  words: ChordDiagramLabels
  read: (value: number) => string
  whole: (count: number) => string
}

function Picture(props: PictureProps) {
  const { id, model, names, radius, width, rest, colors, words, read, whole } = props
  const live = useLive()
  const { arcs, pairs } = model
  const { items, keys } = useMemo(() => itemsOf(model), [model])
  const [index, setPicked] = usePicked(keys)
  const item = index === null ? undefined : items[index]

  // Usually written inline, so it is compared by what is in it.
  const colorsKey = JSON.stringify(colors ?? {})
  const frame = useMemo((): RingFrame => {
    const own = new Map(Object.entries(JSON.parse(colorsKey) as Record<string, Tone>))
    return {
      model,
      radius,
      colors: arcs.map(({ name, label }) => (name === null ? undefined : own.get(label))),
    }
  }, [model, arcs, radius, colorsKey])
  const lit = useMemo(() => {
    if (!item) return null
    const some =
      item.kind === 'pair'
        ? pairs.slice(item.at, item.at + 1)
        : pairs.filter(({ a, b }) => a === item.at || b === item.at)
    const both = some.flatMap(({ key, a, b }) => [key, arcs[a]?.key ?? '', arcs[b]?.key ?? ''])
    return new Set(item.kind === 'arc' ? [...both, arcs[item.at]?.key ?? ''] : both)
  }, [item, arcs, pairs])

  const both = (out: number, back: number) => `${read(out)} ${words.out}, ${read(back)} ${words.in}`
  const tell = ({ kind, at }: Item): { title: string; rows: ReadoutRow[] } => {
    if (kind === 'pair') {
      const { a = 0, b = 0, there = 0, back = 0 } = pairs[at] ?? {}
      const [one, other] = [arcs[a]?.label ?? '', arcs[b]?.label ?? '']
      if (a === b)
        return { title: one, rows: [{ key: 'itself', label: words.itself, text: read(there) }] }
      return {
        title: words.pair(one, other),
        rows: [
          { key: 'there', label: words.flow(one, other), text: read(there) },
          { key: 'back', label: words.flow(other, one), text: read(back) },
        ],
      }
    }
    const arc = arcs[at]
    if (!arc) return { title: '', rows: [] }
    const beside = pairs
      .filter(({ a, b }) => a !== b && (a === at || b === at))
      .sort((x, y) => y.there + y.back - x.there - x.back)
    return {
      title: arc.label,
      rows: [
        { key: 'out', label: words.out, text: read(arc.out) },
        { key: 'in', label: words.in, text: read(arc.in) },
        ...(arc.self > 0 ? [{ key: 'itself', label: words.itself, text: read(arc.self) }] : []),
        ...beside.map(({ key, a, b, there, back }) => ({
          key,
          label: arcs[a === at ? b : a]?.label ?? '',
          text: a === at ? both(there, back) : both(back, there),
        })),
      ],
    }
  }
  const textOf = (i: number) => {
    const one = items[i]
    if (!one) return ''
    const { title, rows } = tell(one)
    return `${title}: ${rows.map(({ label, text }) => `${label} ${text}`).join('; ')}`
  }
  /** The largest neighbours, after what leaves and comes in all. */
  const shorten = (rows: ReadoutRow[]) => {
    const most = LISTED + rows.filter(({ key }) => TOTALS.includes(key)).length
    return rows.length > most
      ? [
          ...rows.slice(0, most),
          { key: 'dz-more', label: words.more(whole(rows.length - most)), text: '' },
        ]
      : rows
  }

  const told = item && tell(item)
  const beside = rest >= ROOM
  return (
    <div className="dz-chord-sheet" style={{ width: width || undefined, height: names.height }}>
      <Drawing frame={frame} lit={lit} />
      {width > 0
        ? arcs.map(({ key, label }, i) => {
            const { x = 0, y = 0, left = false } = names.places[i] ?? {}
            return (
              <span
                key={key}
                className="dz-chord-name"
                aria-hidden="true"
                data-back={(lit !== null && !lit.has(key)) || undefined}
                data-picked={(item?.kind === 'arc' && item.at === i) || undefined}
                title={label}
                style={{
                  [left ? 'right' : 'left']: width / 2 + x,
                  marginTop: y,
                  maxWidth: Math.max(0, width / 2 - x),
                }}
              >
                {label}
              </span>
            )
          })
        : null}
      {live && items.length > 0 ? (
        <Reader
          labelledBy={id}
          count={items.length}
          index={index}
          onRead={setPicked}
          textOf={textOf}
          find={(x, y, box) => {
            const under = hitRing(model, names, radius, x - box.width / 2, y - box.height / 2)
            const i = items.findIndex(({ kind, at }) => kind === under?.kind && at === under.at)
            return i < 0 ? null : i
          }}
          onKey={({ key }) => {
            if (key !== 'ArrowUp' && key !== 'ArrowDown') return false
            // From name to name. The other keys go through what flows between two as well.
            const start = index ?? 0
            const next =
              key === 'ArrowDown'
                ? items.findIndex(({ kind }, i) => kind === 'arc' && i > start)
                : items.findLastIndex(({ kind }, i) => kind === 'arc' && i < start)
            if (next >= 0) setPicked(next)
            return true
          }}
        >
          {told ? (
            <Readout
              className="dz-chord-readout"
              title={told.title}
              rows={shorten(told.rows)}
              side="start"
              distance="0px"
              style={
                beside
                  ? { left: width + 16, width: rest - 16, top: NAME }
                  : { top: names.height + 8 }
              }
            />
          ) : null}
        </Reader>
      ) : null}
    </div>
  )
}

/**
 * What flows between the members of one group, both ways. Each has an arc on a ring, as long as what
 * leaves it, and a bundle of wires joins two arcs.
 */
export function ChordDiagram({
  label,
  data,
  colors,
  format,
  size = 340,
  loading = false,
  loadingText = 'Loading',
  emptyText = 'Nothing to show',
  labels,
  ...rest
}: ChordDiagramProps) {
  const id = useId()
  const locale = useLocale()
  const [body, width] = useWidth<HTMLDivElement>()
  const words = { ...LABELS, ...labels }
  const number = useMemo(() => writer(locale), [locale])
  const read = format ?? number

  // Usually written inline, so it is compared by what is in it.
  const key = JSON.stringify(readFlows(data))
  const name = words.others('\n')
  const { model, listed, all } = useMemo(() => {
    const clean = JSON.parse(key) as CleanFlows
    return {
      model: readRing(clean, (count) => name.replace('\n', number(count))),
      all: clean.names,
      listed: clean.flows.toSorted((a, b) => b[2] - a[2]).slice(0, ROWS),
    }
  }, [key, name, number])

  const longest = model.arcs.reduce((so, { label: text }) => Math.max(so, text.length), 0)
  const side = Math.min(longest * LETTER + 8, LONGEST, width > 0 ? width * SIDE : LONGEST)
  const ring = Math.max(60, Math.min(size - 2 * BAND, (width || size) - 2 * (side + BESIDE)))
  const radius = ring / 2
  const sheet = Math.min(width, ring + 2 * (side + BESIDE))
  const names = useMemo(() => placeNames(model.arcs, radius), [model, radius])
  return (
    <PlotFigure
      {...rest}
      id={id}
      label={label}
      empty={model.arcs.length === 0}
      height={size}
      loading={loading}
      loadingText={loadingText}
      emptyText={emptyText}
    >
      <div ref={body} className="dz-chord-body">
        <Picture
          id={id}
          model={model}
          names={names}
          radius={radius}
          width={sheet}
          rest={width - sheet}
          colors={colors}
          words={words}
          read={read}
          whole={number}
        />
      </div>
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
            {listed.map(([from, to, value]) => (
              <tr key={`${from} ${to}`}>
                <th scope="row">{all[from]}</th>
                <td>{all[to]}</td>
                <td>{read(value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </PlotData>
    </PlotFigure>
  )
}
