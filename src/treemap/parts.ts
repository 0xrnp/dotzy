import type { Tone } from '../engine/wire'
import { amountOf, field, uniqueKeys } from '../plot/read'

export interface TreemapPart {
  key: string
  label: string
  /** Not needed when there are `parts`: then it is their sum. */
  value?: number | null | undefined
  /** What it is made of. Press it to go in. */
  parts?: readonly TreemapPart[] | undefined
  /** Its own colour, also for its parts: one of the theme, such as `good`, or any CSS colour. */
  color?: Tone | undefined
}

export interface Branch {
  key: string
  label: string
  value: number
  color: Tone | undefined
  /** Largest first. What is nothing or missing has no room, and is not among them. */
  parts: readonly Branch[]
}

/** Deeper than this is a part that holds itself. */
const DEEPEST = 24

/** Reads the page's own objects once, adds them up, and sorts them. */
export function readParts(parts: unknown, color?: Tone, depth = 0): Branch[] {
  if (!Array.isArray(parts) || depth > DEEPEST) return []
  const list: readonly unknown[] = parts
  const keys = uniqueKeys(list.map((part, i) => String(field(part, 'key') ?? i)))
  return list
    .flatMap((part, i): Branch[] => {
      const own = field(part, 'color')
      const tone = typeof own === 'string' ? own : color
      const inside = readParts(field(part, 'parts'), tone, depth + 1)
      const sum = inside.reduce((all, { value }) => all + value, 0)
      const value = inside.length > 0 ? sum : (amountOf(field(part, 'value')) ?? 0)
      if (!(value > 0) || !Number.isFinite(value)) return []
      const label = field(part, 'label')
      const key = keys[i] ?? ''
      return [{ key, label: String(label ?? key), value, color: tone, parts: inside }]
    })
    .sort((a, b) => b.value - a.value)
}

/** The branches from the whole to the one that a path leads to, as far as it leads. */
export function follow(root: Branch, path: readonly string[]): Branch[] {
  const way = [root]
  for (const key of path) {
    const next = way.at(-1)?.parts.find((part) => part.key === key)
    if (!next || next.parts.length === 0) break
    way.push(next)
  }
  return way
}

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

/**
 * Shares a box out by value, in boxes that are as square as they can be: a row is filled for as long
 * as that makes its worst box better (Bruls, Huizing and van Wijk, 2000). Values come largest first.
 */
export function squarify(values: readonly number[], box: Box): Box[] {
  const total = values.reduce((sum, value) => sum + value, 0)
  if (!(total > 0) || box.width <= 0 || box.height <= 0)
    return values.map(() => ({ ...box, width: 0, height: 0 }))
  const boxes: Box[] = []
  let { x, y, width, height } = box
  let left = total
  let i = 0
  while (i < values.length) {
    // Divided first, so that values near the largest number there is do not grow past it.
    const scale = (width * height) / left
    const side = Math.min(width, height)
    const first = (values[i] ?? 0) * scale
    let sum = 0
    let worst = Number.POSITIVE_INFINITY
    let end = i
    for (; end < values.length; end++) {
      const area = (values[end] ?? 0) * scale
      const next = sum + area
      const thick = next / side
      const now = Math.max(first / (thick * thick), (thick * thick) / (area || Number.MIN_VALUE))
      if (end > i && now > worst) break
      worst = now
      sum = next
    }
    const across = width < height
    const last = end >= values.length
    const thick = last ? (across ? height : width) : sum / side
    let at = across ? x : y
    let used = 0
    for (let k = i; k < end; k++) {
      const long = sum > 0 ? (((values[k] ?? 0) * scale) / sum) * side : 0
      boxes.push(
        across
          ? { x: at, y, width: long, height: thick }
          : { x, y: at, width: thick, height: long },
      )
      at += long
      used += values[k] ?? 0
    }
    left -= used
    if (across) {
      y += thick
      height -= thick
    } else {
      x += thick
      width -= thick
    }
    i = end
    // What rounding leaves over is no room for anybody.
    if (width <= 0 || height <= 0 || left <= 0) break
  }
  while (boxes.length < values.length) boxes.push({ x, y, width: 0, height: 0 })
  return boxes
}

/** Places on the grid of dots. */
export interface Cells {
  left: number
  top: number
  /** One past the last. */
  right: number
  bottom: number
}

export interface Tile {
  key: string
  branch: Branch
  /** Its number among what is shown at the top level. */
  group: number
  /** The tile that it is a part of, or -1. */
  parent: number
  cells: Cells
  /** Its parts are drawn inside it, and its own room is only the line with its name. */
  open: boolean
  /** Too small for a dark dot beside it, so its own dots are small. */
  tiny: boolean
  /** Which pattern of dots it has. */
  look: number
}

/** Dots of the line with the name of a group. */
export const HEAD = 6
/** A group with less room than this, in dots, shows no parts. */
const ROOM = { wide: 14, high: 13 }

/** With more parts than this, and nothing in them, all look the same. */
const MOST_LOOKS = 12

const isTiny = ({ width, height }: Box) => width < 1.9 || height < 1.9
const snap = ({ x, y, width, height }: Box, gutter: number): Cells => {
  const left = Math.round(x)
  const top = Math.round(y)
  // The dots between two tiles stay dark. A very small one keeps its only dot instead.
  const end = (from: number, to: number) => Math.max(from + (to - from >= 1 ? 1 : 0), to - gutter)
  return {
    left,
    top,
    right: end(left, Math.round(x + width)),
    bottom: end(top, Math.round(y + height)),
  }
}

/** All tiles of one branch: its parts, and the parts of those that have room for them. */
export function layTiles(branch: Branch, columns: number, rows: number): Tile[] {
  const tiles: Tile[] = []
  // So many colours would only say that they repeat.
  const plain =
    branch.parts.length > MOST_LOOKS && branch.parts.every(({ parts }) => parts.length === 0)
  const boxes = squarify(
    branch.parts.map(({ value }) => value),
    // One more, because the last gutter lies outside.
    { x: 0, y: 0, width: columns + 1, height: rows + 1 },
  )
  branch.parts.forEach((part, i) => {
    const box = boxes[i]
    if (!box) return
    const cells = snap(box, 1)
    const wide = cells.right - cells.left
    const high = cells.bottom - cells.top
    const open = part.parts.length > 0 && wide >= ROOM.wide && high >= ROOM.high
    const parent = tiles.length
    tiles.push({
      key: part.key,
      branch: part,
      group: i,
      parent: -1,
      cells,
      open,
      tiny: isTiny(box),
      look: plain ? 0 : i,
    })
    if (!open) return
    const inside = squarify(
      part.parts.map(({ value }) => value),
      { x: cells.left, y: cells.top + HEAD, width: wide + 1, height: high - HEAD + 1 },
    )
    part.parts.forEach((one, k) => {
      const inner = inside[k]
      if (!inner) return
      tiles.push({
        key: `${part.key}\n${one.key}`,
        branch: one,
        group: i,
        parent,
        cells: snap(inner, 1),
        open: false,
        tiny: isTiny(inner),
        look: i,
      })
    })
  })
  return tiles
}

/** Which tile is at every dot, or -1 for none. The line with a name belongs to its group. */
export function mapTiles(tiles: readonly Tile[], columns: number, rows: number): Int32Array {
  const map = new Int32Array(columns * rows).fill(-1)
  tiles.forEach(({ cells }, i) => {
    const right = Math.min(columns, cells.right)
    for (let row = cells.top; row < Math.min(rows, cells.bottom); row++)
      map.fill(i, row * columns + cells.left, row * columns + Math.max(cells.left, right))
  })
  return map
}
