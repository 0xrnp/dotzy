import { Button as BaseButton } from '@base-ui/react/button'
import {
  type ComponentPropsWithoutRef,
  memo,
  type ReactNode,
  useDeferredValue,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useLater, useWidth } from '../chart/use-plot'
import type { Tone } from '../engine/wire'
import { Field as TextField } from '../field'
import { inDevelopment } from '../look/dev'
import { useLocale } from '../look/locale'
import { useDotzy } from '../look/provider'
import { useLive } from '../look/use-live'
import { PlotData, PlotFigure } from '../plot/figure'
import { shareWriter, writer } from '../plot/read'
import { Reader } from '../plot/reader'
import { Wire } from '../wire'
import { Field, type FlameScene, GAP, LEVEL } from './field'
import {
  type Found,
  type Frame,
  findFrames,
  follow,
  isFound,
  layFrames,
  readFrames,
  sumNames,
  type Tile,
} from './frames'
import { type FlameFrame, readFoldedStacks } from './stacks'
import './flame-graph.css'

export interface FlameGraphLabels {
  /** Names the whole, at the start of the way back. */
  all: string
  /** Names the way back for assistive technology. */
  path: string
  /** Names the field that finds frames. */
  search: string
  /** Under that field. `share` is their time together. */
  found: (count: string, share: string) => string
  notFound: string
  /** Said for a frame that the search found. */
  isFound: string
  /** Frames that are too narrow to draw one by one. */
  joined: (count: string) => string
  /** Time with all that a frame called, and without. Headings of the table too. */
  whole: string
  own: string
  /** First heading of the table for assistive technology. */
  name: string
  /** Lines of folded stacks that could not be read. */
  skipped: (count: string) => string
}

export interface FlameGraphProps extends Omit<ComponentPropsWithoutRef<'figure'>, 'children'> {
  /** Names the chart. Say what ran, and what was counted. */
  label: ReactNode
  /**
   * What ran, and what that called: a tree, or the folded stacks that a profiler writes, with a line
   * such as `main;render;layout 42` for each stack.
   */
  frames: string | readonly FlameFrame[]
  /** Names from the outermost frame to the one that has the whole width, when the page keeps them. */
  path?: readonly string[] | undefined
  defaultPath?: readonly string[] | undefined
  onPathChange?: ((path: readonly string[]) => void) | undefined
  /** Lights all frames with this in their name, when the page keeps it. */
  search?: string | undefined
  defaultSearch?: string | undefined
  onSearchChange?: ((search: string) => void) | undefined
  /** `false` leaves out the field that finds frames. */
  searchable?: boolean | undefined
  /** The colour of what was found: one of the theme, such as `good`, or any CSS colour. */
  color?: Tone | undefined
  /** Writes a time or a number of samples. */
  format?: ((value: number) => string) | undefined
  /** Most height of the picture in pixels. Deeper stacks scroll inside. */
  height?: number | undefined
  /** Keeps what is shown. With nothing to show yet, a wire runs. */
  loading?: boolean | undefined
  loadingText?: string | undefined
  emptyText?: ReactNode
  labels?: Partial<FlameGraphLabels> | undefined
}

const LABELS: FlameGraphLabels = {
  all: 'all',
  path: 'Way back',
  search: 'Find frames',
  found: (count, share) => `${count} found, ${share} of the whole together`,
  notFound: 'No frame has this in its name',
  isFound: 'found',
  joined: (count) => `${count} small frames`,
  whole: 'whole',
  own: 'own',
  name: 'Name',
  skipped: (count) => `Lines that could not be read: ${count}`,
}
const JOIN = { strands: 1, taper: false, swell: 0, glow: 0, sparks: 0 } as const
/** Until the width is known, also in the HTML of a server. */
const USUAL = 640
/** Width of a character in the names, in pixels. */
const CHARACTER = 8
/** Names that are cut off keep at least this many letters. */
const LEAST = 4
const ROW = GAP * LEVEL
/** Levels that are ready above and below what can be seen, and how many come at once. */
const BEYOND = 8
const STEP = 4
/** Frames that a server draws. */
const STILL = 200
/** Names in the table. The rest are read one by one in the picture. */
const ROWS = 200
/** Frames before the shown one that the way back names. Those between them and the whole are left out. */
const NEAR = 2

const percent = (share: number) => `${(share * 100).toFixed(3)}%`

/** Columns that the name of a frame takes, 0 when there is no room for it. */
function nameWidth({ left, right }: Tile, name: string): number {
  const letters = Math.floor(((right - left - 2) * GAP - 4) / CHARACTER)
  if (letters < Math.min(name.length, LEAST)) return 0
  return Math.ceil((Math.min(letters, name.length) * CHARACTER + 4) / GAP)
}

/** Keeps the canvas showing the frames. */
function useField(
  scene: FlameScene,
  lit: number,
  from: { current: readonly [number, number] | null },
) {
  const { motion, revision } = useDotzy()
  const live = useLive()
  const canvas = useRef<HTMLCanvasElement>(null)
  const field = useRef<Field | null>(null)
  const latest = useRef({ scene, motion })
  latest.current = { scene, motion }
  useEffect(() => {
    // On a page from a server there is no canvas before scripts run.
    if (!live || !canvas.current) return
    const { scene: now, motion: speed } = latest.current
    const made = new Field(canvas.current, now.columns, now.levels, speed)
    field.current = made
    return () => {
      made.destroy()
      field.current = null
    }
  }, [live])
  useEffect(() => {
    if (live) field.current?.adapt(motion, revision)
  }, [live, motion, revision])
  useEffect(() => {
    if (live) field.current?.show(scene, from.current)
  }, [live, scene, from])
  useEffect(() => {
    if (live) field.current?.light(scene.areas.length > 0 ? lit : -1)
  }, [live, scene, lit])
  return canvas
}

interface NamePlace {
  key: number
  text: string
  left: number
  level: number
  wide: number
}

const Names = memo(function Names({
  names,
  columns,
}: {
  names: readonly NamePlace[]
  columns: number
}) {
  return names.map(({ key, text, left, level, wide }) => (
    <span
      key={key}
      className="dz-flame-graph-name"
      style={{
        left: percent((left + 1) / columns),
        top: level * ROW,
        width: percent(wide / columns),
      }}
    >
      {text}
    </span>
  ))
})

interface PictureProps {
  id: string
  frames: readonly Frame[]
  /** Place of the frame that has the whole width, or -1. */
  base: number
  /** Time of the whole program, for the shares. */
  total: number
  found: Found | null
  color: Tone
  height: number
  words: FlameGraphLabels
  read: (value: number) => string
  share: (share: number) => string
  count: (count: number) => string
  onEnter: (at: number) => void
  /** Null at the whole. */
  onLeave: (() => void) | null
  input: { current: HTMLInputElement | null }
}

function Picture(props: PictureProps) {
  const { id, frames, base, total, found, color, height, words, read, share, count, input } = props
  const { onEnter, onLeave } = props
  const live = useLive()
  const [box, measured] = useWidth<HTMLDivElement>()
  /** Place of the frame that is read, which stays the same when another one gets the width. */
  const [picked, setPicked] = useState<number | null>(null)
  const [scrolled, setScrolled] = useState(0)
  const from = useRef<readonly [number, number] | null>(null)
  const columns = Math.max(8, Math.floor((measured || USUAL) / GAP))

  const { tiles, rows } = useMemo(() => {
    const tiles = layFrames(frames, base, columns)
    const rows: number[][] = []
    for (const [i, { level }] of tiles.entries()) {
      rows[level] ??= []
      rows[level].push(i)
    }
    return { tiles, rows }
  }, [frames, base, columns])
  // The box does not become lower for a frame with little in it, or the page would jump.
  const deepest = useMemo(
    () =>
      base < 0
        ? rows.length
        : layFrames(frames, -1, columns).reduce((most, { level }) => Math.max(most, level + 1), 1),
    [frames, base, columns, rows],
  )
  const tall = Math.min(Math.max(ROW, height), deepest * ROW)

  const levels = Math.min(rows.length, Math.ceil(tall / ROW) + 2 * BEYOND)
  const first = Math.min(rows.length - levels, scrolled)
  const drawn = useMemo(() => rows.slice(first, first + levels).flat(), [rows, first, levels])
  const scene = useMemo(
    (): FlameScene => ({
      columns,
      levels,
      first,
      color,
      areas: drawn.flatMap((i) => {
        const tile = tiles[i]
        if (!tile) return []
        const { left, right, level, joined, at } = tile
        const name = joined ? 0 : nameWidth(tile, frames[at]?.name ?? '')
        const area = { level: level - first, left, right, joined: joined > 0, name }
        return [{ ...area, found: isFound(found, tile) }]
      }),
    }),
    [tiles, drawn, frames, columns, levels, first, color, found],
  )
  const names = useMemo(
    () =>
      drawn.flatMap((i): NamePlace[] => {
        const tile = tiles[i]
        const text = frames[tile?.at ?? -1]?.name
        if (!tile || tile.joined || text === undefined) return []
        const wide = nameWidth(tile, text)
        return wide > 0 ? [{ key: tile.at, text, left: tile.left, level: tile.level, wide }] : []
      }),
    [tiles, drawn, frames],
  )

  const known = useMemo(() => new Map(tiles.map(({ at }, i) => [at, i])), [tiles])
  const index = picked === null ? null : (known.get(picked) ?? null)
  const tile = index === null ? undefined : tiles[index]
  const pick = (next: number | null) => setPicked(next === null ? null : (tiles[next]?.at ?? null))
  const canvas = useField(scene, index === null ? -1 : drawn.indexOf(index), from)

  const reveal = (level: number) => {
    const view = box.current
    if (!view) return
    const top = level * ROW
    if (top < view.scrollTop) view.scrollTop = top
    else if (top + ROW > view.scrollTop + view.clientHeight)
      view.scrollTop = top + ROW - view.clientHeight
  }
  const go = (next: number | undefined) => {
    if (next === undefined || next < 0) return
    pick(next)
    reveal(tiles[next]?.level ?? 0)
  }

  // With the focus in the picture something in it is always read: after going in the frame that has
  // the width, and after coming back the one that was left.
  const last = useRef(base)
  useEffect(() => {
    const before = last.current
    last.current = base
    if (before === base) return
    const place = known.get(before) ?? 0
    const view = box.current
    if (view) {
      view.scrollTop = 0
      const bottom = ((tiles[place]?.level ?? 0) + 1) * ROW
      if (bottom > view.clientHeight) view.scrollTop = bottom - view.clientHeight / 2
    }
    if (document.activeElement === input.current) setPicked(tiles[place]?.at ?? null)
  }, [base, known, tiles, input, box])

  const nameOf = ({ at, joined }: Tile) =>
    joined ? words.joined(count(joined)) : (frames[at]?.name ?? '')
  const ownOf = ({ at, joined }: Tile) => (joined ? null : (frames[at]?.own ?? 0))
  const textOf = (i: number) => {
    const one = tiles[i]
    if (!one) return ''
    const own = ownOf(one)
    return [
      nameOf(one),
      `${words.whole} ${read(one.whole)}, ${share(one.whole / total)}`,
      own === null ? '' : `${words.own} ${read(own)}, ${share(own / total)}`,
      isFound(found, one) ? words.isFound : '',
    ]
      .filter(Boolean)
      .join(', ')
  }
  /** The frame that a press gives the whole width. For small ones it is the one that called them. */
  const doorOf = (i: number | null) => {
    const one = i === null ? undefined : tiles[i]
    const at = one?.joined ? tiles[one.parent]?.at : one?.at
    return at === undefined || at === base ? undefined : at
  }
  const enter = (i: number) => {
    const at = doorOf(i)
    const one = tiles[i]
    if (at === undefined || !one) return
    from.current = [(one.left + one.right) / 2, (one.level - first) * LEVEL]
    onEnter(at)
  }

  const shown = tile ?? tiles[0]
  const own = tile ? ownOf(tile) : null
  return (
    <>
      <div
        ref={box}
        className="dz-flame-graph-box"
        style={{ height: tall }}
        onScroll={({ currentTarget }) => {
          const top = Math.floor(currentTarget.scrollTop / ROW / STEP) * STEP
          setScrolled(Math.max(0, top - STEP))
        }}
      >
        <div
          className="dz-flame-graph-sheet"
          data-live={live || undefined}
          data-enter={doorOf(index) === undefined ? undefined : ''}
          style={{ height: rows.length * ROW }}
        >
          <span aria-hidden="true">
            {live ? (
              <canvas
                ref={canvas}
                style={{ top: first * ROW, width: columns * GAP, height: levels * ROW }}
              />
            ) : (
              tiles.slice(0, STILL).map(({ at, level, left, right }) => (
                <span
                  key={at}
                  className="dz-flame-graph-still"
                  style={{
                    left: percent(left / columns),
                    top: level * ROW,
                    width: percent((right - left) / columns),
                  }}
                />
              ))
            )}
          </span>
          <span aria-hidden="true">
            <Names names={live ? names : names.slice(0, STILL)} columns={columns} />
          </span>
          {tile ? (
            <span
              aria-hidden="true"
              className="dz-flame-graph-now"
              style={{
                left: percent(tile.left / columns),
                top: tile.level * ROW,
                width: percent((tile.right - tile.left) / columns),
              }}
            />
          ) : null}
          {live ? (
            <Reader
              ref={input}
              labelledBy={id}
              count={tiles.length}
              index={index}
              onRead={pick}
              onStep={(next) => reveal(tiles[next]?.level ?? 0)}
              textOf={textOf}
              find={(x, y, { width }) => {
                const column = (x / width) * columns
                const row = rows[Math.floor(y / ROW)] ?? []
                const at = row.find((i) => {
                  const one = tiles[i]
                  return one && column >= one.left && column < one.right
                })
                return at ?? null
              }}
              onPress={enter}
              onKey={(event) => {
                const now = tiles[index ?? 0]
                const row = rows[now?.level ?? 0] ?? []
                const beside = row.indexOf(index ?? 0)
                switch (event.key) {
                  case 'Escape':
                  case 'Backspace':
                    if (!onLeave) return false
                    // It leads back here, and does not close the dialog around it as well.
                    event.stopPropagation()
                    from.current = null
                    onLeave()
                    return true
                  case 'ArrowUp':
                    go(now?.parent)
                    return true
                  case 'ArrowDown':
                    // What a frame called comes right after it, with the largest first.
                    if (tiles[(index ?? 0) + 1]?.parent === (index ?? 0)) go((index ?? 0) + 1)
                    return true
                  case 'ArrowLeft':
                    go(row[beside - 1])
                    return true
                  case 'ArrowRight':
                    go(row[beside + 1])
                    return true
                }
                return false
              }}
            />
          ) : null}
        </div>
      </div>
      <p className="dz-flame-graph-facts" aria-hidden="true">
        {shown && tile ? (
          <>
            <strong>{nameOf(shown)}</strong>
            <span>
              {words.whole} {read(shown.whole)}, {share(shown.whole / total)}
            </span>
            {own === null ? null : (
              <span>
                {words.own} {read(own)}, {share(own / total)}
              </span>
            )}
          </>
        ) : null}
      </p>
    </>
  )
}

/** Where the time goes in a program: what called what, as wide as the time it took. */
export function FlameGraph({
  label,
  frames: given,
  path,
  defaultPath,
  onPathChange,
  search: givenSearch,
  defaultSearch = '',
  onSearchChange,
  searchable = true,
  color = 'accent',
  format,
  height = 420,
  loading = false,
  loadingText = 'Loading',
  emptyText = 'Nothing was recorded',
  labels,
  ...rest
}: FlameGraphProps) {
  const id = useId()
  const locale = useLocale()
  const input = useRef<HTMLInputElement>(null)
  const [ownPath, setOwnPath] = useState<readonly string[]>(defaultPath ?? [])
  const [ownSearch, setOwnSearch] = useState(defaultSearch)
  /** How long the path was before each step in, for the way back. */
  const steps = useRef<number[]>([])
  const words = { ...LABELS, ...labels }

  const { known, problems, skipped } = useMemo(() => {
    const stacks = typeof given === 'string' ? readFoldedStacks(given) : null
    const { frames, problems } = readFrames(stacks ? stacks.frames : given)
    return { known: JSON.stringify(frames), problems, skipped: stacks?.skipped ?? [] }
  }, [given])
  // The frames are often written inline, so they are compared by what is in them.
  const frames = useMemo(() => JSON.parse(known) as Frame[], [known])
  const total = useMemo(
    () => frames.reduce((sum, { parent, whole }) => (parent < 0 ? sum + whole : sum), 0),
    [frames],
  )
  useEffect(() => {
    if (!inDevelopment()) return
    for (const problem of problems) console.warn(`FlameGraph: ${problem}.`)
  }, [problems])

  const way = follow(frames, path ?? ownPath)
  const base = way.at(-1) ?? -1
  const search = givenSearch ?? ownSearch
  const wanted = useDeferredValue(search)
  const found = useMemo(() => findFrames(frames, wanted), [frames, wanted])
  const later = useLater(frames, 300)
  const sums = useMemo(() => (later ? sumNames(later).slice(0, ROWS) : []), [later])

  const number = useMemo(() => writer(locale), [locale])
  const share = useMemo(() => shareWriter(locale), [locale])
  const read = format ?? number
  const namesTo = (at: number) => {
    const names: string[] = []
    for (let one = frames[at]; one; one = frames[one.parent]) names.push(one.name)
    return names.reverse()
  }
  const go = (names: readonly string[]) => {
    setOwnPath(names)
    onPathChange?.(names)
  }
  const back = (length: number) => {
    go(namesTo(base).slice(0, length))
    // The button is gone after this, and the keyboard goes on in the picture.
    input.current?.focus({ preventScroll: true })
  }
  const leave = () => {
    let length = steps.current.pop() ?? 0
    // The page can have gone somewhere else in between.
    while (length >= way.length) length = steps.current.pop() ?? 0
    back(length)
  }
  const from = Math.max(0, way.length - NEAR - 1)
  const empty = frames.length === 0
  return (
    <PlotFigure
      {...rest}
      id={id}
      label={label}
      empty={empty}
      height={Math.min(height, 240)}
      loading={loading}
      loadingText={loadingText}
      emptyText={skipped.length > 0 ? words.skipped(number(skipped.length)) : emptyText}
    >
      {searchable ? (
        <TextField
          type="search"
          className="dz-flame-graph-search"
          label={words.search}
          description={
            <span role="status" className="dz-flame-graph-found">
              {found
                ? found.count > 0
                  ? words.found(number(found.count), share(found.whole / total))
                  : words.notFound
                : null}
            </span>
          }
          value={search}
          autoComplete="off"
          spellCheck={false}
          onValueChange={(next) => {
            setOwnSearch(next)
            onSearchChange?.(next)
          }}
        />
      ) : null}
      <nav className="dz-flame-graph-path" aria-label={words.path}>
        <ol>
          <li>
            {base < 0 ? (
              <span aria-current="true">{words.all}</span>
            ) : (
              <BaseButton onClick={() => back(0)}>{words.all}</BaseButton>
            )}
          </li>
          {way.slice(from).map((at, i) => {
            const name = frames[at]?.name ?? ''
            return (
              <li key={at}>
                <span className="dz-flame-graph-join" data-far={(i === 0 && from > 0) || undefined}>
                  <Wire signal="lit" options={JOIN} />
                </span>
                {at === base ? (
                  <span aria-current="true" title={name}>
                    {name}
                  </span>
                ) : (
                  <BaseButton title={name} onClick={() => back(from + i + 1)}>
                    {name}
                  </BaseButton>
                )}
              </li>
            )
          })}
        </ol>
        <span className="dz-flame-graph-sum">
          {read(base < 0 ? total : (frames[base]?.whole ?? 0))}
        </span>
      </nav>
      <Picture
        id={id}
        frames={frames}
        base={base}
        total={total}
        found={found}
        color={color}
        height={height}
        words={words}
        read={read}
        share={share}
        count={number}
        input={input}
        onEnter={(at) => {
          steps.current.push(way.length)
          go(namesTo(at))
        }}
        onLeave={base < 0 ? null : leave}
      />
      {skipped.length > 0 ? (
        <p className="dz-flame-graph-skipped">{words.skipped(number(skipped.length))}</p>
      ) : null}
      <PlotData>
        {sums.length > 0 ? (
          <table>
            <caption>{label}</caption>
            <thead>
              <tr>
                <th scope="col">{words.name}</th>
                <th scope="col">{words.whole}</th>
                <th scope="col">{words.own}</th>
              </tr>
            </thead>
            <tbody>
              {sums.map(({ name, whole, own }) => (
                <tr key={name}>
                  <th scope="row">{name}</th>
                  <td>
                    {read(whole)}, {share(whole / total)}
                  </td>
                  <td>
                    {read(own)}, {share(own / total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </PlotData>
    </PlotFigure>
  )
}
