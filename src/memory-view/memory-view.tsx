import type { CSSProperties } from 'react'
import { Diagram, type DiagramLink, type DiagramNode } from '../picture/diagram'
import { type LinkLook, type Mark, type Marks, readMarks } from '../picture/marks'
import { legendOf, markText, type PictureProps, Shell, TextList } from '../picture/picture'
import { useBefore } from '../picture/use-before'
import { repeated, unknown, useProblems } from '../picture/use-problems'
import { type Frame, useFrame } from '../player'
import { arrangeMemory, headKey, type MemoryPointer, type Side } from './layout'
import { nameWires } from './pointers'
import './memory-view.css'

type Name = string | number

/** A variable, or a field of a block. */
export interface MemoryCell {
  name: string
  value?: Name | undefined
  /**
   * Makes it a pointer: the id of a block or a stack frame, or one cell in it, as in `main.count`.
   * `null` is a pointer to nothing.
   */
  to?: string | null | undefined
}

/** One function that is running. */
export interface MemoryStackFrame {
  /** Of the function. */
  name: string
  /** The name, when left out. A function that calls itself needs one for every call. */
  id?: string | undefined
  vars?: readonly MemoryCell[] | undefined
}

export interface MemoryBlock {
  id: string
  /** What is in it, for example `String` or an address. The id, when left out. */
  label?: string | undefined
  fields?: readonly MemoryCell[] | undefined
  /** Given back. What still points at it dangles. */
  freed?: boolean | undefined
}

/**
 * One step, as plain JSON. For example `{ "caption": "The text is on the heap.",
 * "stack": [{ "name": "main", "vars": [{ "name": "s", "to": "text" }] }],
 * "heap": [{ "id": "text", "fields": [{ "name": "bytes", "value": "hello" }] }] }`.
 */
export interface MemoryFrame extends Frame {
  /** The function that was called first comes first. The stack grows down. */
  stack: readonly MemoryStackFrame[]
  /** A block keeps its place in all frames. */
  heap?: readonly MemoryBlock[] | undefined
  /** Blocks by id, and variables and fields as in `main.count`. */
  marks?: Marks<string> | undefined
}

export interface MemoryWords {
  stack: string
  heap: string
  /** A pointer to nothing: `NULL` in C, `nil` in Go, `None` in Rust. */
  nothing: string
  freed: string
  /** For assistive technology. */
  points: (to: string) => string
  dangles: (to: string) => string
}

export interface MemoryViewProps extends PictureProps<MemoryFrame, Mark> {
  /** One picture for each step. */
  frames: readonly MemoryFrame[]
  /** Its words, for another language. */
  words?: Partial<MemoryWords> | undefined
}

const WORDS: MemoryWords = {
  stack: 'stack',
  heap: 'heap',
  nothing: 'null',
  freed: 'freed',
  points: (to) => `points to ${to}`,
  dangles: (to) => `points to ${to}, which is freed`,
}
/** Letters that a name and a value make room for. */
const LONGEST = 18

interface Box {
  id: string
  title: string
  cells: readonly MemoryCell[]
  freed: boolean
}
const stackOf = ({ stack }: MemoryFrame): Box[] =>
  stack.map(({ name, id = name, vars = [] }) => ({ id, title: name, cells: vars, freed: false }))
const heapOf = ({ heap = [] }: MemoryFrame): Box[] =>
  heap.map(({ id, label = id, fields = [], freed = false }) => ({
    id,
    title: label,
    cells: fields,
    freed,
  }))
const sideOf = { stack: stackOf, heap: heapOf }
const SIDES = ['stack', 'heap'] as const
/** Two with the same id would share one place, so the last one stays. */
const boxesOf = (side: Side, frame: MemoryFrame): Box[] => [
  ...new Map(sideOf[side](frame).map((box) => [box.id, box])).values(),
]
const cellKey = (box: string, cell: string) => `${box}.${cell}`
const boxKey = (side: Side, id: string) => `${side} ${id}`

interface Spot {
  box: string
  /** Undefined for the box itself. */
  row?: number
  freed: boolean
}

/** Everything that can be pointed at. */
function spotsOf(frame: MemoryFrame): Map<string, Spot> {
  const spots = new Map<string, Spot>()
  for (const side of SIDES)
    for (const { id, cells, freed } of boxesOf(side, frame)) {
      const box = boxKey(side, id)
      spots.set(id, { box, freed })
      cells.forEach(({ name }, row) => {
        spots.set(cellKey(id, name), { box, row, freed })
      })
    }
  return spots
}

/** The pointers that lead somewhere, each with the key of its cell. */
function pointersOf(frame: MemoryFrame): { from: string; to: string }[] {
  const spots = spotsOf(frame)
  return SIDES.flatMap((side) =>
    boxesOf(side, frame).flatMap(({ id, cells }) =>
      cells.flatMap(({ name, to }) =>
        to !== undefined && to !== null && spots.has(to) ? [{ from: cellKey(id, name), to }] : [],
      ),
    ),
  )
}

/** The stack, the heap, and the pointers between them as wires, one step at a time. */
export function MemoryView({
  frames,
  step,
  words,
  markLabels,
  describe,
  className,
  style,
  ...rest
}: MemoryViewProps) {
  const { frame, step: index, played } = useFrame(frames, step)
  const before = useBefore(frame)
  const say = { ...WORDS, ...words }
  useProblems('MemoryView', frames, (one) => {
    const known = new Set(spotsOf(one).keys())
    const all = [...stackOf(one), ...heapOf(one)]
    return [
      ...repeated(all.map(({ id }) => id)),
      ...all.flatMap(({ id, cells }) => repeated(cells.map(({ name }) => cellKey(id, name)))),
      ...unknown(
        all.flatMap(({ cells }) => cells.map(({ to }) => to)),
        known,
        'in `to`, block or variable',
      ),
      ...unknown(
        Object.values(one.marks ?? {}).flatMap((some) => some ?? []),
        known,
        'in `marks`, block or variable',
      ),
    ]
  })
  if (!frame) return null

  const marks = readMarks(frame.marks)
  const spots = spotsOf(frame)
  const last = frames[index - 1]
  /** What has just gone is drawn until it has faded. */
  const leaving = (side: Side): Box[] => {
    if (!last || before !== last) return []
    const here = new Set(boxesOf(side, frame).map(({ id }) => id))
    return boxesOf(side, last).filter(({ id }) => !here.has(id))
  }
  const boxes = { stack: boxesOf('stack', frame), heap: boxesOf('heap', frame) }
  const gone = { stack: leaving('stack'), heap: leaving('heap') }
  const drawn = SIDES.flatMap((side) => [
    ...boxes[side].map((box) => ({ side, box, isGone: false })),
    ...gone[side].map((box) => ({ side, box, isGone: true })),
  ])

  // A block never moves in memory, so it has the same place in every step.
  const room = new Map<string, number>()
  const deepest = { boxes: 0, rows: 0 }
  for (const one of frames) {
    for (const { id, cells } of heapOf(one)) room.set(id, Math.max(room.get(id) ?? 0, cells.length))
    const stack = boxesOf('stack', one)
    deepest.boxes = Math.max(deepest.boxes, stack.length)
    deepest.rows = Math.max(
      deepest.rows,
      stack.reduce((sum, { cells }) => sum + cells.length, 0),
    )
  }
  const shapes = {
    stack: [...boxes.stack, ...gone.stack].map(({ id, cells }) => ({
      key: boxKey('stack', id),
      room: cells.length,
    })),
    heap: [...room].map(([id, rows]) => ({ key: boxKey('heap', id), room: rows })),
  }

  const textOf = ({ value, to }: MemoryCell) => String(value ?? (to === null ? say.nothing : ''))
  const letters = (side: Side): number => {
    const all = frames.flatMap(sideOf[side])
    const longest = (texts: readonly string[]) =>
      texts.reduce((most, { length }) => Math.min(LONGEST, Math.max(most, length)), 1)
    const cells = all.flatMap((box) => box.cells)
    return Math.max(
      longest(cells.map(({ name }) => name)) + 2 + longest(cells.map((cell) => textOf(cell))),
      longest(all.map(({ title }) => title)) +
        (all.some(({ freed }) => freed) ? say.freed.length + 2 : 0),
    )
  }

  const wires = nameWires(frames.slice(0, index + 1).map(pointersOf))
  const old = new Map((last ? pointersOf(last) : []).map(({ from, to }) => [from, to]))
  const links: DiagramLink[] = []
  const pointers: MemoryPointer[] = []
  for (const { from, to } of pointersOf(frame)) {
    const [start, end] = [spots.get(from), spots.get(to)]
    if (start?.row === undefined || !end) continue
    const key = wires.get(from) ?? from
    const isNew = last !== undefined && old.get(from) !== to
    let look: LinkLook = { signal: 'live', strands: 3 }
    if (end.freed) look = { signal: 'failed', strands: 3 }
    else if (isNew || marks.get(from) === 'active')
      look = { signal: 'lit', strands: 3, turn: isNew ? index : undefined }
    links.push({ key, from: start.box, to: end.box, look, arrow: true })
    pointers.push({ key, from: { box: start.box, row: start.row }, to: end })
  }

  const nodes: DiagramNode[] = [
    ...SIDES.map((side) => ({
      id: headKey(side),
      content: (
        <span className="dw-memory-side" data-side={side}>
          {say[side]}
        </span>
      ),
    })),
    ...drawn.map(({ side, box, isGone }) => ({
      id: boxKey(side, box.id),
      content: (
        <span className="dw-memory-place" data-side={side}>
          <span
            className="dw-memory-box"
            data-mark={marks.get(box.id)}
            data-freed={box.freed || undefined}
            data-gone={isGone || undefined}
          >
            <span className="dw-memory-title">
              <span>{box.title}</span>
              {box.freed ? <small>{say.freed}</small> : null}
            </span>
            {box.cells.map((cell) => (
              <span
                key={cell.name}
                className="dw-memory-cell"
                data-mark={marks.get(cellKey(box.id, cell.name))}
              >
                <span>{cell.name}</span>
                <span>{textOf(cell)}</span>
              </span>
            ))}
          </span>
        </span>
      ),
    })),
  ]

  const cellText = (box: string, cell: MemoryCell) => {
    const { name, to } = cell
    const where = to === undefined || to === null ? undefined : spots.get(to)
    const parts = [
      ...(textOf(cell) === '' ? [] : [textOf(cell)]),
      ...(where && to ? [where.freed ? say.dangles(to) : say.points(to)] : []),
    ]
    const text = parts.length > 0 ? ` ${parts.join(', ')}` : ''
    return `${name}${text}${markText(marks.get(cellKey(box, name)), markLabels)}`
  }
  const lines = describe
    ? [describe(frame)]
    : SIDES.flatMap((side) =>
        boxes[side].map(({ id, title, cells, freed }) => {
          const name = title === id ? title : `${title} (${id})`
          const all = cells.map((cell) => cellText(id, cell)).join('; ')
          const about = `${freed ? `, ${say.freed}` : ''}${markText(marks.get(id), markLabels)}`
          return `${say[side]}, ${name}${about}${all ? `: ${all}` : ''}`
        }),
      )

  return (
    <Shell
      {...rest}
      className={className ? `dw-memory ${className}` : 'dw-memory'}
      style={
        {
          ...style,
          '--dw-memory-stack': letters('stack'),
          '--dw-memory-heap': letters('heap'),
        } as CSSProperties
      }
      caption={played ? undefined : frame.caption}
      legend={legendOf(frames, markLabels)}
    >
      <Diagram
        label={rest.label}
        nodes={nodes}
        links={links}
        place={(sizes, room) => arrangeMemory({ ...shapes, pointers, deepest }, sizes, room)}
        focus={(frame.marks?.active ?? []).flatMap((name) => spots.get(name)?.box ?? [])}
      />
      <TextList lines={lines} />
    </Shell>
  )
}
