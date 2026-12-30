import type { Point } from '../engine/geometry'
import { bend } from '../picture/geometry'
import type { Plan, Sizes } from '../picture/stage'

/** One card. Parents come before their children. */
export interface Twig {
  key: string
  parent: string | null
  level: number
}

/** Between cards beside each other, and between columns. */
const APART = 24
/** Between a card and the row below it, with the wires in the middle. */
const DROP = 48
/** Between cards under each other. */
const UNDER = 10
/** How far a card in a column stands in from its manager. */
const INDENT = 26
/** Room for the outline of a card at the edge. */
const EDGE = 2
const CORNER = 8
/** Below this many levels it is always columns. */
const DEEPEST = 6
const MOST_COLUMNS = 12

/** A card with everything below it, seen from its own top left corner. */
interface Block {
  width: number
  height: number
  /** The left side of the card itself. */
  card: number
  /** Its children stand in a row, each under a wire of its own, and not in columns beside a rail. */
  row: boolean
  columns: readonly { rail: number; left: number; keys: readonly string[] }[]
}

const NONE: Block = { width: 0, height: 0, card: 0, row: false, columns: [] }

interface Tree {
  twigs: readonly Twig[]
  children: ReadonlyMap<string | null, readonly string[]>
  sizes: ReadonlyMap<string, { width: number; height: number }>
}

/**
 * Levels above `spread` stand in rows, and the level itself in at most `most` columns. All that is
 * deeper hangs in one column under its manager.
 */
interface Form {
  spread: number
  most: number
  indent: number
}

function measure({ twigs, children, sizes }: Tree, { spread, most, indent }: Form) {
  const blocks = new Map<string | null, Block>()
  const read = (key: string | null, level: number) => {
    const { width, height } = (key === null ? undefined : sizes.get(key)) ?? NONE
    const keys = children.get(key) ?? []
    const count = level < spread ? keys.length : level === spread ? Math.min(most, keys.length) : 1
    if (keys.length === 0) {
      blocks.set(key, { ...NONE, width, height })
      return
    }
    const row = count > 1 && count === keys.length
    // Without a manager there is no rail to stand in from.
    const inset = row || key === null ? 0 : indent
    const all = keys.reduce((sum, child) => sum + (blocks.get(child)?.height ?? 0) + UNDER, 0)
    const parts: string[][] = Array.from({ length: count }, () => [])
    let before = 0
    keys.forEach((child, i) => {
      const tall = (blocks.get(child)?.height ?? 0) + UNDER
      const at = row ? i : Math.floor(((before + tall / 2) / all) * count)
      parts[Math.min(count - 1, at)]?.push(child)
      before += tall
    })
    let end = 0
    let low = 0
    const columns = parts
      .filter((part) => part.length > 0)
      .map((part) => {
        const left = end + inset
        const wide = part.reduce((max, child) => Math.max(max, blocks.get(child)?.width ?? 0), 0)
        const tall = part.reduce((sum, child) => sum + (blocks.get(child)?.height ?? 0) + UNDER, 0)
        const first = blocks.get(part[0] ?? '') ?? NONE
        const rail = row
          ? left + first.card + (sizes.get(part[0] ?? '')?.width ?? 0) / 2
          : end + inset / 2
        end = left + wide + APART
        low = Math.max(low, tall - UNDER)
        return { rail, left, keys: part }
      })
    end -= APART
    const [head, tail] = [columns[0], columns.at(-1)]
    const middle = row ? ((head?.rail ?? 0) + (tail?.rail ?? 0)) / 2 : end / 2
    const card = count > 1 ? middle - width / 2 : 0
    // A manager wider than the team moves the team in.
    const shift = Math.max(0, -card)
    blocks.set(key, {
      width: Math.max(card + shift + width, end + shift),
      height: height + (count > 1 ? DROP : UNDER) + low,
      card: card + shift,
      row,
      columns: columns.map(({ rail, left, keys: part }) => ({
        rail: rail + shift,
        left: left + shift,
        keys: part,
      })),
    })
  }
  for (const { key, level } of twigs.toReversed()) read(key, level)
  read(null, -1)
  return blocks
}

/** A line around corners, which are round. */
function around(corners: readonly Point[]): Point[] {
  const points: Point[] = []
  corners.forEach((corner, i) => {
    const [before, after] = [corners[i - 1], corners[i + 1]]
    if (!before || !after) {
      points.push(corner)
      return
    }
    const towards = ([x, y]: Point): Point => {
      const [dx, dy] = [x - corner[0], y - corner[1]]
      const far = Math.hypot(dx, dy)
      const share = far === 0 ? 0 : Math.min(CORNER, far / 2) / far
      return [corner[0] + dx * share, corner[1] + dy * share]
    }
    points.push(...bend(towards(before), corner, towards(after), 6))
  })
  return points
}

/**
 * As wide as the room and no wider: rows from the top for as many levels as fit, then columns, and
 * in a narrow room a list that steps in.
 */
export function arrangePeople(
  twigs: readonly Twig[],
  sizes: Sizes,
  room: number,
  /** The way to the chosen person. These wires run all the way, and others only from the last fork. */
  lit: ReadonlySet<string>,
  mirrored = false,
): Plan {
  const children = new Map<string | null, string[]>()
  for (const { key, parent } of twigs) {
    const list = children.get(parent)
    if (list) list.push(key)
    else children.set(parent, [key])
  }
  const tree: Tree = {
    twigs,
    children,
    sizes: new Map(twigs.map(({ key }) => [key, sizes.node(key)])),
  }
  const deepest = twigs.reduce((most, { level }) => Math.max(most, level), 0)
  const widest = Math.max(0, ...[...tree.sizes.values()].map(({ width }) => width))
  const top = (children.get(null)?.length ?? 0) > 1 ? -1 : 0
  const tried = (form: Form) => {
    const blocks = measure(tree, form)
    return (blocks.get(null)?.width ?? 0) + 2 * EDGE <= room ? blocks : null
  }

  const narrow = Math.min(INDENT, Math.max(0, (room - 2 * EDGE - widest) / Math.max(1, deepest)))
  let form: Form = { spread: top, most: 1, indent: narrow }
  let blocks = measure(tree, form)
  for (let spread = Math.min(deepest, DEEPEST); spread >= top; spread--) {
    const found = tried({ spread, most: 1, indent: INDENT })
    if (!found) continue
    form = { spread, most: 1, indent: INDENT }
    blocks = found
    break
  }
  // The most columns that fit, and then no more than it takes to be that short.
  for (let most = MOST_COLUMNS; most > 1; most--) {
    const wider = { ...form, most }
    const found = tried(wider)
    if (!found) continue
    const tall = blocks.get(null)?.height ?? 0
    if (form.most > 1 && (found.get(null)?.height ?? 0) > tall) break
    form = wider
    blocks = found
  }

  const full = (blocks.get(null)?.width ?? 0) + 2 * EDGE
  const width = Math.max(room, full)
  // A list begins at the side of the page. A tree stands in the middle.
  const listed = form.spread === top && form.most === 1
  const start = listed ? EDGE : (width - full) / 2 + EDGE

  const rows: number[] = []
  for (const { key, level } of twigs)
    if (level <= form.spread)
      rows[level] = Math.max(rows[level] ?? 0, tree.sizes.get(key)?.height ?? 0)

  const flip = ([x, y]: Point): Point => [mirrored ? width - x : x, y]
  const nodes = new Map<string, Point>()
  const paths = new Map<string, readonly Point[]>()
  const corners = new Map<string | null, Point>([[null, [start, EDGE]]])
  let bottom = EDGE
  const put = (key: string | null, level: number) => {
    const block = blocks.get(key) ?? NONE
    const [left, y] = corners.get(key) ?? [0, 0]
    const size = (key === null ? undefined : tree.sizes.get(key)) ?? NONE
    const center = left + block.card + size.width / 2
    if (key !== null) nodes.set(key, flip([center, y + size.height / 2]))
    bottom = Math.max(bottom, y + size.height)
    const { columns, row } = block
    const apart = columns.length > 1
    // All cards of a row begin at the same height, also below managers that are not.
    const edge = y + (apart ? Math.max(size.height, rows[level] ?? 0) : size.height)
    const next = key === null ? y : edge + (apart ? DROP : UNDER)
    const from: Point = [center, y + size.height + 1]
    const bus = next - DROP / 2
    const rails = columns.map(({ rail }) => rail + left)
    const [far, near] = [Math.min(...rails), Math.max(...rails)]

    columns.forEach((column, i) => {
      const rail = rails[i] ?? 0
      let down = next
      let fork: Point = [rail, apart ? bus : y + size.height + 1]
      column.keys.forEach((child, nth) => {
        const at: Point = [left + column.left, down]
        corners.set(child, at)
        const own = tree.sizes.get(child) ?? NONE
        down += (blocks.get(child)?.height ?? 0) + UNDER
        if (key === null) return
        const whole = lit.has(child) || (nth === 0 && (rail === far || rail === near))
        const trunk: Point[] = !whole
          ? [fork]
          : apart
            ? [from, [center, bus], [rail, bus]]
            : [[rail, y + size.height + 1]]
        if (row) {
          paths.set(child, around([...trunk, [rail, at[1] - 1]]).map(flip))
          return
        }
        const side: Point = [rail, at[1] + own.height / 2]
        const card = at[0] + (blocks.get(child)?.card ?? 0)
        paths.set(child, around([...trunk, side, [card - 1, side[1]]]).map(flip))
        fork = [rail, side[1]]
      })
    })
  }
  put(null, -1)
  for (const { key, level } of twigs) put(key, level)
  return { width, height: bottom + EDGE, nodes, paths }
}
