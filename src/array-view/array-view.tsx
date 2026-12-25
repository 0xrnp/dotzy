import { useLayoutEffect, useRef } from 'react'
import { largest } from '../engine/geometry'
import { useDotwork } from '../look/provider'
import { type Mark, type Marks, readMarks } from '../picture/marks'
import {
  legendOf,
  markText,
  type PictureProps,
  Scroller,
  Shell,
  TextList,
} from '../picture/picture'
import { reveal } from '../picture/stage'
import { useBefore } from '../picture/use-before'
import { useProblems } from '../picture/use-problems'
import { type Frame, useFrame } from '../player'
import './array-view.css'

export interface ArrayItem {
  value: string | number
  /** Stays with the item when it moves. Needed only when two items have the same value. */
  id?: string | undefined
}

export interface ArrayRange {
  /** Index of the first item. */
  from: number
  /** Index of the last item, which belongs to the range. A range that ends before it starts is empty. */
  to: number
  label?: string | undefined
  mark?: Mark | undefined
}

/**
 * One step, as plain JSON. A binary search could start with
 * `{ "caption": "Look in the middle.", "values": [2, 5, 9], "pointers": { "lo": 0, "mid": 1, "hi": 2 },
 * "marks": { "active": [1] }, "ranges": [{ "from": 0, "to": 2, "label": "still possible" }] }`.
 */
export interface ArrayFrame extends Frame {
  /**
   * All items in this step, in order. An item that is at another place in the next frame moves there.
   * In a stack the last item is on top. In a queue the first item is at the front.
   */
  values: readonly (string | number | ArrayItem)[]
  /**
   * Names and the index each one points at, counted from 0. -1 is the place before the first item,
   * and the number of items is the place after the last one.
   */
  pointers?: Readonly<Record<string, number>> | undefined
  /** Indexes, in this frame, of the items that carry a mark. */
  marks?: Marks<number> | undefined
  /** Stretches of neighbours, drawn as a bracket above them. */
  ranges?: readonly ArrayRange[] | undefined
}

export interface ArrayViewProps extends PictureProps<ArrayFrame, Mark> {
  /** One picture for each step. */
  frames: readonly ArrayFrame[]
  /** A stack stands up and names its top. A queue names its front and back. */
  kind?: 'array' | 'stack' | 'queue' | undefined
  /** Numbers under the items. An array has them unless you turn them off. */
  indexes?: boolean | undefined
  emptyLabel?: string | undefined
  topLabel?: string | undefined
  frontLabel?: string | undefined
  backLabel?: string | undefined
}

interface Cell {
  key: string
  text: string
  index: number
}

/** Longest value that a cell makes room for, in letters. */
const LONGEST = 14
const GAP = 6
/** A swap has to be seen, so its items pass each other this far apart. */
const HOP = 15
/** Height of what is drawn around the items: the floor of a stack, the pipe of a queue. */
const FRAME = { array: 0, stack: 7, queue: 16 } as const
/** Height of one row of ranges. */
const RANGE = 38

const textOf = (item: ArrayFrame['values'][number]) =>
  String(typeof item === 'object' ? item.value : item)

/** The first 7 is the same item in every frame, and so is the second 7, unless ids say otherwise. */
function cellsOf({ values }: ArrayFrame): Cell[] {
  const seen = new Map<string, number>()
  return values.map((item, index) => {
    const text = textOf(item)
    const name = typeof item === 'object' && item.id !== undefined ? `#${item.id}` : `=${text}`
    const nth = seen.get(name) ?? 0
    seen.set(name, nth + 1)
    return { key: nth ? `${name} ${nth}` : name, text, index }
  })
}

/** Ranges that overlap go in rows above each other. */
function rowsOf(ranges: readonly ArrayRange[]): number[] {
  const rows: number[] = []
  ranges.forEach((range, i) => {
    let row = 0
    while (
      ranges
        .slice(0, i)
        .some((other, j) => rows[j] === row && other.from <= range.to && range.from <= other.to)
    )
      row++
    rows.push(row)
  })
  return rows
}

/** Pointers at the same place stand under each other. */
function pilesOf(pointers: Readonly<Record<string, number>>) {
  const height = new Map<number, number>()
  return Object.entries(pointers).map(([name, index]) => {
    const row = height.get(index) ?? 0
    height.set(index, row + 1)
    return { name, index, row }
  })
}

/** An array, stack or queue, shown one step at a time. */
export function ArrayView({
  frames,
  step,
  kind = 'array',
  indexes = kind === 'array',
  markLabels,
  describe,
  emptyLabel = 'empty',
  topLabel = 'top',
  frontLabel = 'front',
  backLabel = 'back',
  ...rest
}: ArrayViewProps) {
  const { frame, played } = useFrame(frames, step)
  const before = useBefore(frame)
  useProblems('ArrayView', frames, ({ values, pointers = {}, marks = {} }) => {
    const inside = (index: number) => index >= 0 && index < values.length
    return [
      ...Object.values(marks)
        .flatMap((indexes) => indexes ?? [])
        .filter((index) => !inside(index))
        .map((index) => `a mark is at index ${index}, but there are ${values.length} values`),
      ...Object.entries(pointers)
        .filter(([, index]) => !inside(index) && index !== -1 && index !== values.length)
        .map(([name, index]) => `pointer "${name}" is at index ${index}, far outside the values`),
    ]
  })
  const view = useRef<HTMLDivElement>(null)
  const elements = useRef(new Map<string, HTMLElement>())
  const places = useRef(new Map<string, number>())
  const { motion } = useDotwork()
  const upright = kind === 'stack'

  const pointersOf = ({ pointers = {}, values }: ArrayFrame): Record<string, number> => {
    const end = values.length - 1
    if (end < 0) return pointers
    if (kind === 'stack') return { [topLabel]: end, ...pointers }
    if (kind === 'queue') return { [frontLabel]: 0, [backLabel]: end, ...pointers }
    return pointers
  }
  const cells = frame ? cellsOf(frame) : []
  const pointers = frame ? pointersOf(frame) : {}
  const marks = readMarks(frame?.marks)
  const ranges = (frame?.ranges ?? []).filter(({ from, to }) => from <= to)
  const rows = rowsOf(ranges)

  // Every frame gets the same amount of room, so the page does not move while it plays.
  const all = frames.map((one) => pilesOf(pointersOf(one)))
  const ahead = all.flat().some(({ index }) => index < 0) ? 1 : 0
  const count = largest(
    all.flat().map(({ index }) => index + 1),
    largest(
      frames.map(({ values }) => values.length),
      1,
    ),
  )
  const pointerRows = largest(
    all.flat().map(({ row }) => row + 1),
    0,
  )
  const rangeRows =
    largest(
      frames.flatMap(({ ranges = [] }) => rowsOf(ranges)),
      0,
    ) + 1
  const hasRanges = frames.some(({ ranges = [] }) => ranges.length > 0)
  const letters = Math.min(
    LONGEST,
    largest(
      frames.flatMap(({ values }) => values.map((item) => textOf(item).length)),
      1,
    ),
  )
  // A stack is one item wide, so its items get room to look like a pile.
  const size = `(max(${upright ? '72px' : 'var(--dw-control)'}, ${letters}ch + 20px) + ${GAP}px)`
  const along = (index: number) => `calc(${index + ahead} * ${size})`
  const place = (index: number) =>
    upright
      ? `translateY(calc(${count - 1 - index} * (var(--dw-control) + ${GAP}px)))`
      : `translateX(${along(index)})`

  const old = before && before !== frame ? cellsOf(before) : []
  const kept = new Set(cells.map(({ key }) => key))
  const known = new Set(old.map(({ key }) => key))
  const leaving = old.filter(({ key }) => !kept.has(key))

  useLayoutEffect(() => {
    const was = places.current
    const now = new Map(cells.map(({ key, index }) => [key, index]))
    places.current = now
    if (was.size === 0 || motion === 'off') return
    const moved = [...now].flatMap(([key, to]) => {
      const from = was.get(key)
      return from === undefined || from === to ? [] : [{ key, from, to }]
    })
    const passed = (one: { from: number; to: number }) =>
      moved.filter((other) => (one.from - other.from) * (one.to - other.to) < 0).length
    for (const one of moved) {
      const many = passed(one)
      const up = one.to < one.from
      // Of two neighbours that change places only one has to step aside.
      if (many === 0 || (many === 1 && !up)) continue
      const element = elements.current.get(one.key)
      const time = Number.parseFloat(element ? getComputedStyle(element).transitionDuration : '0')
      if (!element || !(time > 0)) continue
      const aside = up ? -HOP : HOP
      const over = { zIndex: 1 }
      const beside = upright ? `${aside}px 0` : `0 ${aside}px`
      element.animate([{ translate: '0 0', ...over }, { translate: beside, ...over }, over], {
        duration: time * 1000,
        easing: 'ease-out',
      })
    }
  })

  const seen = [...(frame?.marks?.active ?? []), ...Object.values(frame?.pointers ?? {})]
  const [first, last] = [Math.min(...seen), Math.max(...seen)]
  useLayoutEffect(() => {
    const box = view.current
    const cell = box?.querySelector<HTMLElement>('.dw-array-cell')
    if (!box || !cell || upright || !Number.isFinite(first)) return
    const width = cell.offsetWidth + GAP
    reveal(box, (first + ahead) * width, (last + ahead + 1) * width, motion)
  }, [first, last, ahead, upright, motion])

  if (!frame) return null

  const lines = describe
    ? [describe(frame)]
    : [
        ...(cells.length === 0 ? [emptyLabel] : []),
        ...cells.map(({ index, text }) => {
          const here = Object.entries(pointers).flatMap(([name, at]) =>
            at === index ? [name] : [],
          )
          const names = here.length > 0 ? `, ${here.join(' and ')}` : ''
          return `${kind === 'array' ? `${index}: ` : ''}${text}${names}${markText(marks.get(String(index)), markLabels)}`
        }),
        ...Object.entries(pointers).flatMap(([name, at]) => {
          if (at < 0) return [`${name} is before the first item`]
          return at >= cells.length ? [`${name} is after the last item`] : []
        }),
        ...ranges.map(({ from, to, label = 'range', mark }) => {
          return `${label}: ${from} to ${to}${markText(mark, markLabels)}`
        }),
      ]
  // The top of a stack comes first, as it does for the eye.
  if (upright && !describe) lines.reverse()

  return (
    <Shell
      {...rest}
      caption={played ? undefined : frame.caption}
      legend={legendOf(frames, markLabels)}
    >
      <Scroller label={rest.label} box={view}>
        <div
          className="dw-array"
          data-kind={kind}
          aria-hidden="true"
          style={upright ? undefined : { width: `calc(${count + ahead} * ${size})` }}
        >
          {hasRanges ? (
            <div className="dw-array-ranges" style={{ height: `${rangeRows * RANGE}px` }}>
              {ranges.map(({ from, to, label, mark }, i) => (
                <span
                  // A range has no name of its own, and its place in the list is what stays the same.
                  key={label ?? `${rows[i]}`}
                  className="dw-array-range"
                  data-mark={mark}
                  style={{
                    bottom: `${(rows[i] ?? 0) * RANGE}px`,
                    left: along(from),
                    width: `calc(${to - from + 1} * ${size} - ${GAP}px)`,
                  }}
                >
                  {label}
                </span>
              ))}
            </div>
          ) : null}
          <div
            className="dw-array-cells"
            style={{
              height: `calc(${upright ? count : 1} * (var(--dw-control) + ${GAP}px) + ${FRAME[kind] - (upright ? 0 : GAP)}px)`,
              ...(upright ? { width: `calc(${size} + 12px)` } : {}),
            }}
          >
            {cells.length === 0 ? <span className="dw-array-empty">{emptyLabel}</span> : null}
            {[...cells, ...leaving].map((cell) => (
              <span
                key={cell.key}
                ref={(element) => {
                  if (element) elements.current.set(cell.key, element)
                  return () => {
                    elements.current.delete(cell.key)
                  }
                }}
                className="dw-array-cell"
                data-change={
                  leaving.includes(cell)
                    ? 'out'
                    : old.length > 0 && !known.has(cell.key)
                      ? 'in'
                      : undefined
                }
                style={{ width: `calc(${size} - ${GAP}px)`, transform: place(cell.index) }}
              >
                <span
                  className="dw-picture-box"
                  data-mark={leaving.includes(cell) ? undefined : marks.get(String(cell.index))}
                >
                  <span className="dw-array-value">{cell.text}</span>
                </span>
              </span>
            ))}
          </div>
          {indexes && !upright ? (
            <div className="dw-array-indexes">
              {cells.map(({ index }) => (
                <span key={index} style={{ left: along(index), width: `calc(${size} - ${GAP}px)` }}>
                  {index}
                </span>
              ))}
            </div>
          ) : null}
          {pointerRows > 0 ? (
            <div
              className="dw-array-pointers"
              style={upright ? undefined : { height: `calc(${pointerRows} * 1.3em + 10px)` }}
            >
              {pilesOf(pointers).map(({ name, index, row }) => (
                <span
                  key={name}
                  className="dw-array-pointer"
                  data-first={row === 0 || undefined}
                  style={
                    upright
                      ? { transform: `${place(index)} translateX(${row * 5}em)` }
                      : {
                          width: `calc(${size} - ${GAP}px)`,
                          transform: `${place(index)} translateY(calc(${row} * 1.3em))`,
                        }
                  }
                >
                  <span>{name}</span>
                </span>
              ))}
            </div>
          ) : null}
        </div>
      </Scroller>
      <TextList lines={lines} />
    </Shell>
  )
}
