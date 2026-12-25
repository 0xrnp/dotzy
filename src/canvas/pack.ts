import type { CanvasPoint, Size } from './geometry'
import { type Edge, type Item, push, type Sheet } from './layers'

interface PackOptions {
  gap: number
  /** How much wider than high the result should be. */
  aspect: number
}

/** With more groups than this, trying every one in every place would take too long. */
const FEW = 16
const NOTHING: Sheet = { width: 0, height: 0, places: new Map() }

/** The items that hang together through links, each list in the order they were given. */
export function connected<T extends { id: string }>(
  items: readonly T[],
  edges: readonly { from: string; to: string }[],
): T[][] {
  const leader = new Map(items.map(({ id }) => [id, id]))
  const find = (id: string): string => {
    let at = id
    for (let up = leader.get(at) ?? at; up !== at; up = leader.get(at) ?? at) at = up
    leader.set(id, at)
    return at
  }
  for (const { from, to } of edges)
    if (leader.has(from) && leader.has(to)) leader.set(find(from), find(to))
  const found = new Map<string, T[]>()
  for (const item of items) push(found, find(item.id), item)
  return [...found.values()]
}

/** Fills rows of a width. */
function inRows(sizes: readonly Size[], room: number, gap: number) {
  const spots: CanvasPoint[] = []
  let [x, y, high, width] = [0, 0, 0, 0]
  for (const size of sizes) {
    if (x > 0 && x + size.width > room) {
      x = 0
      y += high + gap
      high = 0
    }
    spots.push({ x, y })
    width = Math.max(width, x + size.width)
    high = Math.max(high, size.height)
    x += size.width + gap
  }
  return { spots, width, height: y + high }
}

/** Rows of the width that lets everything be shown as large as possible. */
function fitRows(sizes: readonly Size[], { gap, aspect }: PackOptions) {
  const all = sizes.reduce((sum, { width }) => sum + width + gap, -gap)
  const widest = Math.max(0, ...sizes.map(({ width }) => width))
  let best = inRows(sizes, all, gap)
  const size = ({ width, height }: Size) => Math.max(width / aspect, height)
  for (let step = 0; step < 16; step++) {
    const rows = inRows(sizes, widest + ((all - widest) * step) / 16, gap)
    if (size(rows) < size(best)) best = rows
  }
  return best
}

const join = (sheets: readonly Sheet[], spots: readonly CanvasPoint[]) =>
  new Map(
    sheets.flatMap(({ places }, i) => {
      const { x, y } = spots[i] ?? { x: 0, y: 0 }
      return [...places].map(([id, spot]) => [id, { x: x + spot.x, y: y + spot.y }] as const)
    }),
  )

/** Lays out what is linked, and puts what has no link at all in rows under it. */
export function packParts(
  items: readonly Item[],
  edges: readonly Edge[],
  lay: (items: readonly Item[], edges: readonly Edge[]) => Sheet,
  options: PackOptions,
): Sheet {
  const parts = connected(items, edges)
  const linked = parts
    .filter((part) => part.length > 1)
    .map((part) => {
      const ids = new Set(part.map(({ id }) => id))
      return lay(
        part,
        edges.filter(({ from }) => ids.has(from)),
      )
    })
    // Sorting keeps the order of equal ones, so the result never varies.
    .sort((a, b) => b.height - a.height)
  const main = linked.length > 0 ? fitRows(linked, options) : null
  const loose = parts.filter((part) => part.length === 1).flat()
  if (loose.length === 0) return main ? { ...main, places: join(linked, main.spots) } : NOTHING

  const rest = main
    ? inRows(loose, Math.max(main.width, ...loose.map(({ width }) => width)), options.gap)
    : fitRows(loose, options)
  const top = main ? main.height + options.gap * 1.5 : 0
  const places = new Map<string, CanvasPoint>(main ? join(linked, main.spots) : [])
  loose.forEach(({ id }, i) => {
    const { x, y } = rest.spots[i] ?? { x: 0, y: 0 }
    places.set(id, { x, y: y + top })
  })
  return { width: Math.max(main?.width ?? 0, rest.width), height: top + rest.height, places }
}

/** Starts with what has the most links, and goes on with what is linked most to what is there. */
function byLinks(
  names: readonly string[],
  links: Iterable<{ from: string; to: string; weight: number }>,
): string[] {
  const near = new Map(names.map((name) => [name, new Map<string, number>()]))
  const pull = new Map(names.map((name) => [name, 0]))
  for (const { from, to, weight } of links) {
    for (const [one, other] of [
      [from, to],
      [to, from],
    ] as const) {
      near.get(one)?.set(other, (near.get(one)?.get(other) ?? 0) + weight)
      // Counts far less than a link to what is there already.
      pull.set(one, (pull.get(one) ?? 0) + weight / 1000)
    }
  }
  const order: string[] = []
  while (pull.size > 0) {
    const [first] = [...pull].reduce((best, one) => (one[1] > best[1] ? one : best))
    pull.delete(first)
    order.push(first)
    for (const [other, weight] of near.get(first) ?? [])
      if (pull.has(other)) pull.set(other, (pull.get(other) ?? 0) + weight)
  }
  return order
}

/** Puts groups in rows or columns, with linked ones close together and links that lead forward. */
export function packGroups(
  sheets: ReadonlyMap<string, Sheet>,
  edges: readonly Edge[],
  { gap, layerGap, aspect }: PackOptions & { layerGap: number },
): Map<string, CanvasPoint> {
  const names = [...sheets.keys()]
  const links = new Map<string, { from: string; to: string; weight: number }>()
  for (const { from, to } of edges) {
    const key = JSON.stringify([from, to])
    const known = links.get(key)
    if (known) known.weight++
    else links.set(key, { from, to, weight: 1 })
  }
  const total = Math.max(1, edges.length)

  const place = (rows: readonly (readonly string[])[], across: boolean) => {
    const spots = new Map<string, CanvasPoint>()
    // `along` runs through a row, `down` from one row to the next.
    const [along, down] = across ? [layerGap * 0.7, gap] : [gap, layerGap * 0.7]
    let [y, width] = [0, 0]
    for (const row of rows) {
      let [x, high] = [0, 0]
      for (const name of row) {
        const { width: w, height: h } = sheets.get(name) ?? NOTHING
        spots.set(name, across ? { x, y } : { x: y, y: x })
        x += (across ? w : h) + along
        high = Math.max(high, across ? h : w)
      }
      // Beside something much larger the middle is closer to its links than the edge.
      for (const name of row) {
        const { width: w, height: h } = sheets.get(name) ?? NOTHING
        const slack = high - (across ? h : w)
        const spot = spots.get(name)
        if (spot && slack > high / 2) spot[across ? 'y' : 'x'] += slack / 2
      }
      width = Math.max(width, x - along)
      y += high + down
    }
    const height = y - down
    return { spots, ...(across ? { width, height } : { width: height, height: width }) }
  }
  const cost = (rows: readonly (readonly string[])[], across: boolean) => {
    const { spots, width, height } = place(rows, across)
    let far = 0
    for (const { from, to, weight } of links.values()) {
      const [a, b] = [spots.get(from), spots.get(to)]
      const [one, other] = [sheets.get(from) ?? NOTHING, sheets.get(to) ?? NOTHING]
      if (!a || !b) continue
      const dx = Math.max(b.x - a.x - one.width, a.x - b.x - other.width, 0)
      const dy = Math.max(b.y - a.y - one.height, a.y - b.y - other.height, 0)
      const backwards = b.x + other.width <= a.x ? 0.15 * width : 0
      far += (weight / total) * (dx + dy + backwards)
    }
    return Math.max(width / aspect, height) + 0.6 * far
  }

  if (names.length > FEW) {
    const order = byLinks(names, links.values())
    const wide = (name: string) => (sheets.get(name)?.width ?? 0) + layerGap * 0.7
    const all = order.reduce((sum, name) => sum + wide(name), 0)
    let best = { rows: [order], least: cost([order], true) }
    for (let count = 2; count <= Math.min(names.length, 40); count++) {
      const rows: string[][] = [[]]
      let used = 0
      for (const name of order) {
        if (used >= (all / count) * rows.length) rows.push([])
        rows.at(-1)?.push(name)
        used += wide(name)
      }
      const least = cost(rows, true)
      if (least < best.least) best = { rows, least }
    }
    return place(best.rows, true).spots
  }

  const search = (across: boolean) => {
    let rows: string[][] = [[...names]]
    let least = cost(rows, across)
    for (let better = true; better; ) {
      better = false
      let next = rows
      for (const name of names) {
        const rest = rows.map((row) => row.filter((other) => other !== name))
        const ways: string[][][] = []
        rest.forEach((row, i) => {
          for (let at = 0; at <= row.length; at++)
            ways.push(rest.with(i, row.toSpliced(at, 0, name)))
        })
        for (let i = 0; i <= rest.length; i++) ways.push(rest.toSpliced(i, 0, [name]))
        for (const other of names) {
          if (other <= name) continue
          const swap = (one: string) => (one === name ? other : one === other ? name : one)
          ways.push(rows.map((row) => row.map(swap)))
        }
        for (const way of ways) {
          const filled = way.filter((row) => row.length > 0)
          const now = cost(filled, across)
          if (now < least - 0.5) {
            least = now
            next = filled
            better = true
          }
        }
      }
      rows = next
    }
    return { rows, least }
  }
  const [flat, upright] = [search(true), search(false)]
  return flat.least <= upright.least
    ? place(flat.rows, true).spots
    : place(upright.rows, false).spots
}
