import { Button as BaseButton } from '@base-ui/react/button'
import {
  type ComponentPropsWithoutRef,
  memo,
  type ReactNode,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'
import { markOf } from '../chart/marks'
import { useLater, useWidth } from '../chart/use-plot'
import type { Tone } from '../engine/wire'
import { useLocale } from '../look/locale'
import { useDotzy } from '../look/provider'
import { useLive } from '../look/use-live'
import { PlotData, PlotFigure } from '../plot/figure'
import { shareWriter, writer } from '../plot/read'
import { Reader, Readout } from '../plot/reader'
import { Wire } from '../wire'
import { Field, type FieldFrame, GAP } from './field'
import {
  type Branch,
  follow,
  HEAD,
  layTiles,
  mapTiles,
  readParts,
  type Tile,
  type TreemapPart,
} from './parts'
import './treemap.css'

export interface TreemapLabels {
  /** Names the whole, at the start of the way back. */
  all: string
  /** Names the way back for assistive technology. */
  path: string
  /** Said for something that can be pressed to go in. */
  inside: (count: string) => string
  /** Headings of the table for assistive technology. */
  part: string
  value: string
  share: string
}

export interface TreemapProps extends Omit<ComponentPropsWithoutRef<'figure'>, 'children'> {
  /** Names the chart. Say what is shared out, and in what. */
  label: ReactNode
  /** Drawn from the largest to the smallest. Up to about 5,000 stay quick. */
  parts: readonly TreemapPart[]
  /** Keys of the parts that are gone into, when the page keeps them. An empty list is the whole. */
  path?: readonly string[] | undefined
  defaultPath?: readonly string[] | undefined
  onPathChange?: ((path: readonly string[]) => void) | undefined
  /** Writes a value. */
  format?: ((value: number) => string) | undefined
  /** Height of the picture in pixels. */
  height?: number | undefined
  /** Keeps what is shown. With nothing to show yet, a wire runs. */
  loading?: boolean | undefined
  loadingText?: string | undefined
  emptyText?: ReactNode
  labels?: Partial<TreemapLabels> | undefined
}

const LABELS: TreemapLabels = {
  all: 'all',
  path: 'Way back',
  inside: (count) => `${count} parts`,
  part: 'Part',
  value: 'Value',
  share: 'Share',
}
const JOIN = { strands: 1, taper: false, swell: 0, glow: 0, sparks: 0 } as const
/** Until the width is known, also in the HTML of a server. */
const USUAL = 640
/** Width of a character and height of a line in the names, in pixels. */
const CHARACTER = 8
const LINE = 18
/** Names that are cut off keep at least this many letters. */
const LEAST = 7
/** The table lists as many parts. The rest are read one by one in the picture. */
const ROWS = 200

const percent = (share: number) => `${(share * 100).toFixed(3)}%`

interface Name {
  tile: Tile
  /** The value fits under it, or beside it when it names a group. */
  value: string | null
  cells: { left: number; top: number; right: number; bottom: number }
}

/** The names that fit in their tiles. The others are read by pointing. */
function namesOf(tiles: readonly Tile[], read: (value: number) => string): Name[] {
  return tiles.flatMap((tile): Name[] => {
    const { left, top, right, bottom } = tile.cells
    const wide = (right - left) * GAP
    const high = (bottom - top) * GAP
    const { label, value } = tile.branch
    const letters = Math.floor((wide - 10) / CHARACTER)
    if (high < LINE + 6 || letters < Math.min(label.length, LEAST)) return []
    const text = read(value)
    const both = label.length + text.length + 2
    const fits = tile.open ? both <= letters : high >= 2 * LINE + 8 && text.length <= letters
    const long = Math.min(
      letters,
      tile.open && fits ? both : Math.max(label.length, fits && !tile.open ? text.length : 0),
    )
    const lines = fits && !tile.open ? 2 : 1
    // A group has a line of its own for its name. Elsewhere the name stands between the dots.
    const inset = tile.open ? 0 : 1
    return [
      {
        tile,
        value: fits ? text : null,
        cells: {
          left: left + inset,
          top: top + inset,
          right: Math.min(right - inset, left + inset + Math.ceil((long * CHARACTER + 6) / GAP)),
          bottom: top + inset + (tile.open ? HEAD - 1 : Math.ceil((lines * LINE) / GAP)),
        },
      },
    ]
  })
}

/** Keeps the canvas showing the tiles. */
function useField(
  frame: FieldFrame,
  lit: number,
  from: { current: readonly [number, number] | null },
) {
  const { motion, revision } = useDotzy()
  const live = useLive()
  const canvas = useRef<HTMLCanvasElement>(null)
  const field = useRef<Field | null>(null)
  const latest = useRef({ frame, motion })
  latest.current = { frame, motion }
  useEffect(() => {
    // On a page from a server there is no canvas before scripts run.
    if (!live || !canvas.current) return
    const { frame: now, motion: speed } = latest.current
    const made = new Field(canvas.current, now.columns, now.rows, speed)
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
    if (!live) return
    field.current?.show(frame, from.current)
  }, [live, frame, from])
  useEffect(() => {
    if (live) field.current?.light(frame.tiles.length > 0 ? lit : -1)
  }, [live, frame, lit])
  return canvas
}

const Names = memo(function Names({
  names,
  columns,
  rows,
}: {
  names: readonly Name[]
  columns: number
  rows: number
}) {
  return names.map(({ tile, value, cells }) => (
    <span
      key={tile.key}
      className="dz-treemap-name"
      data-open={tile.open || undefined}
      style={{
        left: percent(cells.left / columns),
        top: percent(cells.top / rows),
        width: percent((cells.right - cells.left) / columns),
        height: percent((cells.bottom - cells.top) / rows),
      }}
    >
      <span>{tile.branch.label}</span>
      {value === null ? null : <span className="dz-treemap-value">{value}</span>}
    </span>
  ))
})

interface PictureProps {
  id: string
  branch: Branch
  /** Keys of the parts that were gone into. */
  way: readonly string[]
  /** Sum of the whole, for the share. */
  total: number
  height: number
  words: TreemapLabels
  read: (value: number) => string
  share: (share: number) => string
  count: (count: number) => string
  onEnter: (key: string) => void
  /** Null at the whole. */
  onLeave: (() => void) | null
  input: { current: HTMLInputElement | null }
}

function Picture(props: PictureProps) {
  const { id, branch, way, total, height, words, read, share, count, onEnter, onLeave, input } =
    props
  const live = useLive()
  const [box, measured] = useWidth<HTMLDivElement>()
  const [picked, setPicked] = useState<string | null>(null)
  const from = useRef<readonly [number, number] | null>(null)
  const columns = Math.max(8, Math.floor((measured || USUAL) / GAP))
  const rows = Math.max(8, Math.floor(height / GAP))

  const plan = useMemo(() => {
    const tiles = layTiles(branch, columns, rows)
    return {
      tiles,
      map: mapTiles(tiles, columns, rows),
      colors: tiles.map(
        ({ branch: { color }, look }): Tone =>
          color ?? (markOf(look) === 0 ? 'accent' : `series${markOf(look) + 1}`),
      ),
    }
  }, [branch, columns, rows])
  const { tiles, map } = plan
  const names = useMemo(() => namesOf(tiles, read), [tiles, read])
  // A page may write `format` anew in every render, which moves no dot.
  const dark = JSON.stringify(names.map(({ cells }) => cells))
  const frame = useMemo(
    (): FieldFrame => ({ ...plan, columns, rows, names: JSON.parse(dark) as FieldFrame['names'] }),
    [plan, columns, rows, dark],
  )
  const found = picked === null ? -1 : tiles.findIndex(({ key }) => key === picked)
  const index = found < 0 ? null : found
  const pick = (next: number | null) => setPicked(next === null ? null : (tiles[next]?.key ?? null))
  const canvas = useField(frame, index ?? -1, from)

  // With the focus in the picture, something in it is always shown: the first part after going in,
  // and after coming back the one that was left.
  const place = way.join('\n')
  const last = useRef(way)
  useEffect(() => {
    const before = last.current
    last.current = way
    if (before === way || document.activeElement !== input.current) return
    if (before.join('\n') === place) return
    const left = before.length > way.length ? before[way.length] : undefined
    const found = tiles.find(({ key }) => key === left) ?? tiles[0]
    setPicked(found?.key ?? null)
  }, [way, place, tiles, input])

  const textOf = (i: number) => {
    const tile = tiles[i]
    if (!tile) return ''
    const { label, value, parts } = tile.branch
    const parent = tiles[tile.parent]?.branch.label
    return [
      `${parent ? `${parent}, ` : ''}${label}: ${read(value)}`,
      share(value / total),
      parts.length > 0 ? words.inside(count(parts.length)) : '',
    ]
      .filter(Boolean)
      .join(', ')
  }
  /** The tile that a press goes into. */
  const doorOf = (i: number | null) => {
    const tile = i === null ? undefined : tiles[i]
    const top = tile && (tile.parent < 0 ? tile : tiles[tile.parent])
    return top && top.branch.parts.length > 0 ? top : undefined
  }
  const enter = (i: number) => {
    const top = doorOf(i)
    if (!top) return
    const { left, top: up, right, bottom } = top.cells
    from.current = [(left + right) / 2, (up + bottom) / 2]
    onEnter(top.branch.key)
  }
  const tile = index === null ? undefined : tiles[index]
  const cells = tile?.cells
  const late = cells !== undefined && cells.left + cells.right > columns
  return (
    <div ref={box} className="dz-treemap-box" style={{ minHeight: height }}>
      <div
        className="dz-treemap-board"
        data-live={live || undefined}
        data-enter={doorOf(index) ? '' : undefined}
        style={{ height: rows * GAP }}
      >
        {live ? (
          <span aria-hidden="true">
            <canvas ref={canvas} style={{ width: columns * GAP, height: rows * GAP }} />
          </span>
        ) : (
          <span aria-hidden="true">
            {tiles.slice(0, ROWS).map(({ key, open, cells: { left, top, right, bottom } }) =>
              open ? null : (
                <span
                  key={key}
                  className="dz-treemap-still"
                  style={{
                    left: percent(left / columns),
                    top: percent(top / rows),
                    width: percent((right - left) / columns),
                    height: percent((bottom - top) / rows),
                  }}
                />
              ),
            )}
          </span>
        )}
        <span aria-hidden="true">
          <Names names={names} columns={columns} rows={rows} />
        </span>
        {live && tiles.length > 0 ? (
          <Reader
            ref={input}
            labelledBy={id}
            count={tiles.length}
            index={index}
            onRead={pick}
            textOf={textOf}
            find={(x, y, { width, height: tall }) => {
              const column = Math.min(columns - 1, Math.max(0, Math.floor((x / width) * columns)))
              const row = Math.min(rows - 1, Math.max(0, Math.floor((y / tall) * rows)))
              const found = map[row * columns + column] ?? -1
              return found < 0 ? index : found
            }}
            onPress={enter}
            onKey={(event) => {
              const { key } = event
              if ((key === 'Escape' || key === 'Backspace') && onLeave) {
                // It leads one step back here, and does not close the dialog around it as well.
                event.stopPropagation()
                from.current = null
                onLeave()
                return true
              }
              if (key !== 'ArrowUp' && key !== 'ArrowDown') return false
              // From group to group. The other keys go through all that is shown.
              const step = key === 'ArrowDown' ? 1 : -1
              const group = (tiles[index ?? 0]?.group ?? 0) + step
              const next = tiles.findIndex((one) => one.parent < 0 && one.group === group)
              if (next >= 0) pick(next)
              return true
            }}
          >
            {tile && cells ? (
              <Readout
                className="dz-treemap-readout"
                title={
                  tile.parent < 0
                    ? tile.branch.label
                    : `${tiles[tile.parent]?.branch.label}, ${tile.branch.label}`
                }
                rows={[
                  {
                    key: 'value',
                    label: read(tile.branch.value),
                    text: share(tile.branch.value / total),
                  },
                ]}
                side={late ? 'end' : 'start'}
                distance={percent(late ? 1 - cells.left / columns : cells.right / columns)}
                style={
                  cells.top + cells.bottom > rows
                    ? { bottom: percent(1 - cells.bottom / rows) }
                    : { top: percent(cells.top / rows) }
                }
              />
            ) : null}
          </Reader>
        ) : null}
      </div>
    </div>
  )
}

/** Parts of a whole as areas, with their own parts inside them. */
export function Treemap({
  label,
  parts,
  path,
  defaultPath,
  onPathChange,
  format,
  height = 360,
  loading = false,
  loadingText = 'Loading',
  emptyText = 'Nothing to show',
  labels,
  ...rest
}: TreemapProps) {
  const id = useId()
  const locale = useLocale()
  const input = useRef<HTMLInputElement>(null)
  const [own, setOwn] = useState<readonly string[]>(defaultPath ?? [])
  const words = { ...LABELS, ...labels }
  // The parts are often written inline, so they are compared by what is in them.
  const known = useMemo(() => JSON.stringify(readParts(parts)), [parts])
  const root = useMemo((): Branch => {
    const all = JSON.parse(known) as Branch[]
    const value = all.reduce((sum, part) => sum + part.value, 0)
    return { key: '', label: '', value, color: undefined, parts: all }
  }, [known])
  const way = follow(root, path ?? own)
  const branch = way.at(-1) ?? root
  const later = useLater(branch, 300)

  const number = useMemo(() => writer(locale), [locale])
  const share = useMemo(() => shareWriter(locale), [locale])
  const read = format ?? number
  const go = (next: readonly string[]) => {
    setOwn(next)
    onPathChange?.(next)
  }
  const keys = way.slice(1).map(({ key }) => key)
  const nested = root.parts.some((part) => part.parts.length > 0)
  const empty = root.parts.length === 0
  return (
    <PlotFigure
      {...rest}
      id={id}
      label={label}
      empty={empty}
      height={height}
      loading={loading}
      loadingText={loadingText}
      emptyText={emptyText}
    >
      {nested ? (
        <nav className="dz-treemap-path" aria-label={words.path}>
          <ol>
            {way.map((one, i) => (
              <li key={keys.slice(0, i).join('\n')}>
                {i > 0 ? (
                  <span className="dz-treemap-join">
                    <Wire signal="lit" options={JOIN} />
                  </span>
                ) : null}
                {i === way.length - 1 ? (
                  <span aria-current="true" title={one.label || undefined}>
                    {i === 0 ? words.all : one.label}
                  </span>
                ) : (
                  <BaseButton
                    title={one.label || undefined}
                    onClick={() => {
                      go(keys.slice(0, i))
                      // The button is gone after this, and the keyboard goes on in the picture.
                      input.current?.focus({ preventScroll: true })
                    }}
                  >
                    {i === 0 ? words.all : one.label}
                  </BaseButton>
                )}
              </li>
            ))}
          </ol>
          <span className="dz-treemap-sum">{read(branch.value)}</span>
        </nav>
      ) : null}
      <Picture
        id={id}
        branch={branch}
        way={keys}
        total={root.value}
        height={height}
        words={words}
        read={read}
        share={share}
        count={number}
        input={input}
        onEnter={(key) => go([...keys, key])}
        onLeave={keys.length > 0 ? () => go(keys.slice(0, -1)) : null}
      />
      <PlotData>
        {later ? (
          <table>
            <caption>{label}</caption>
            <thead>
              <tr>
                <th scope="col">{words.part}</th>
                <th scope="col">{words.value}</th>
                <th scope="col">{words.share}</th>
              </tr>
            </thead>
            <tbody>
              {later.parts.slice(0, ROWS).map((part) => (
                <tr key={part.key}>
                  <th scope="row">{part.label}</th>
                  <td>{read(part.value)}</td>
                  <td>{share(part.value / root.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </PlotData>
    </PlotFigure>
  )
}
