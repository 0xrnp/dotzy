import type { CanvasPoint, Size } from './geometry'

/** Something with a place in a layer: a node, seen from the way its links run. */
export interface Item extends Size {
  id: string
}

/** A link, with the height at which it leaves one item and reaches the other. */
export interface Edge {
  from: string
  to: string
  out: number
  in: number
}

/** Places inside a rectangle that starts at 0, 0. */
export interface Sheet extends Size {
  places: ReadonlyMap<string, CanvasPoint>
}

interface LayerOptions {
  gap: number
  layerGap: number
  /** How much wider than high the result should be. */
  aspect: number
  /** Where narrow items stand in a layer of wide ones. */
  align: 'start' | 'end'
}

/** One place in a layer: an item, or the passage of a long link, which keeps its way clear. */
interface Slot {
  item: Item | null
  height: number
  /** To the slots of the layer before and the layer after. */
  before: Join[]
  after: Join[]
  /** Its turn in the layer, and its top once it is placed. */
  at: number
  count: number
  y: number
}

/** Both heights are from the top of their own slot. */
interface Join {
  slot: Slot
  own: number
  other: number
}

const PASSAGE = 16
/** Space that one more link beside the others takes between two layers. */
const LANE = 14
/** Space for the ends of links, on both sides of a gap. */
const ENDS = 88
const SWEEPS = 14
/** With this many items that lead only to one, half of them stand on its other side. */
const CROWD = 6

export function push<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const known = map.get(key)
  if (known) known.push(value)
  else map.set(key, [value])
}

/** Every item after all that lead to it. Links that would close a circle are left out. */
function inOrder(items: readonly Item[], edges: readonly Edge[]) {
  const next = new Map<string, Edge[]>()
  const reached = new Set<string>()
  for (const edge of edges) {
    push(next, edge.from, edge)
    reached.add(edge.to)
  }
  const forward: Edge[] = []
  const open = new Set<string>()
  const finished = new Set<string>()
  // A list instead of recursion, because a long chain would overflow the call stack.
  const trail: { id: string; todo: Edge[] }[] = []
  const enter = (id: string) => {
    open.add(id)
    trail.push({ id, todo: (next.get(id) ?? []).toReversed() })
  }
  const ids = items.map(({ id }) => id)
  for (const id of [...ids.filter((id) => !reached.has(id)), ...ids]) {
    if (!finished.has(id)) enter(id)
    for (let here = trail.at(-1); here; here = trail.at(-1)) {
      const edge = here.todo.pop()
      if (!edge) {
        trail.pop()
        open.delete(here.id)
        finished.add(here.id)
      } else if (!open.has(edge.to)) {
        forward.push(edge)
        if (!finished.has(edge.to)) enter(edge.to)
      }
    }
  }
  return { order: [...finished].reverse(), forward }
}

/** Layers in which every link leads forward, with items close to what they are linked to. */
function findLayers(items: readonly Item[], edges: readonly Edge[]): string[][] {
  const { order, forward } = inOrder(items, edges)
  const layer = new Map(order.map((id) => [id, 0]))
  const at = (id: string) => layer.get(id) ?? 0
  const before = new Map<string, string[]>()
  const after = new Map<string, string[]>()
  for (const { from, to } of forward) {
    push(after, from, to)
    push(before, to, from)
  }
  for (const id of order)
    for (const to of after.get(id) ?? []) layer.set(to, Math.max(at(to), at(id) + 1))
  // The longest way decided so far, which leaves short chains far from where they lead.
  for (let pass = 0; pass < 4; pass++) {
    for (const id of pass % 2 === 0 ? order.toReversed() : order) {
      const [coming, leaving] = [before.get(id) ?? [], after.get(id) ?? []]
      if (coming.length > leaving.length) layer.set(id, Math.max(...coming.map(at)) + 1)
      if (leaving.length > coming.length) layer.set(id, Math.min(...leaving.map(at)) - 1)
    }
  }
  const layers = new Map<number, string[]>()
  // In the order of the items, so that what the app lists first comes first.
  for (const { id } of items) push(layers, at(id), id)
  return [...layers].sort(([a], [b]) => a - b).map(([, ids]) => ids)
}

/** Turns every second link of those that are the only one of their item. */
function spreadCrowds(items: readonly Item[], edges: readonly Edge[]): readonly Edge[] {
  const links = new Map<string, Edge[]>()
  for (const edge of edges) {
    push(links, edge.from, edge)
    push(links, edge.to, edge)
  }
  const crowds = new Map<string, Edge[]>()
  for (const { id } of items) {
    const own = links.get(id) ?? []
    const others = new Set(own.map(({ from, to }) => (from === id ? to : from)))
    const [first] = own
    if (first && others.size === 1) push(crowds, first.from === id ? first.to : first.from, first)
  }
  const turned = new Set<string>()
  for (const [hub, crowd] of crowds) {
    if (crowd.length < CROWD) continue
    crowd.forEach(({ from, to }, i) => {
      if (i % 2 === 1) turned.add(from === hub ? to : from)
    })
  }
  if (turned.size === 0) return edges
  return edges.map((edge) =>
    turned.has(edge.from) || turned.has(edge.to)
      ? { from: edge.to, to: edge.from, out: edge.in, in: edge.out }
      : edge,
  )
}

/** Breaks layers that are too high into several. Nothing inside a layer is linked, so any cut is fine. */
function cut(
  layers: readonly string[][],
  sizes: ReadonlyMap<string, Item>,
  most: number,
  gap: number,
) {
  const high = (id: string) => (sizes.get(id)?.height ?? 0) + gap
  return layers.flatMap((ids) => {
    const parts = Math.ceil(ids.reduce((sum, id) => sum + high(id), 0) / most)
    if (parts <= 1) return [ids]
    const total = ids.reduce((sum, id) => sum + high(id), 0)
    const cuts: string[][] = [[]]
    let used = 0
    for (const id of ids) {
      if (used >= (total / parts) * cuts.length) cuts.push([])
      cuts.at(-1)?.push(id)
      used += high(id)
    }
    return cuts
  })
}

const spotOf = (slot: Slot, height: number) =>
  (slot.at + (slot.height === 0 ? 0.5 : height / slot.height)) / slot.count

function number(column: readonly Slot[]): void {
  column.forEach((slot, i) => {
    slot.at = i
    slot.count = column.length
  })
}

/** Pairs of links that cross between one layer and the next. */
function crossings(columns: readonly (readonly Slot[])[]): number {
  let count = 0
  for (const column of columns) {
    const ends = column.flatMap((slot) =>
      slot.after.map(({ slot: to, own, other }) => [spotOf(slot, own), spotOf(to, other)] as const),
    )
    ends.sort((a, b) => a[0] - b[0] || a[1] - b[1])
    // Ends that were already passed, in order. Each one below this end is a crossing.
    const passed: number[] = []
    for (const [, end] of ends) {
      let [low, high] = [0, passed.length]
      while (low < high) {
        const half = (low + high) >> 1
        if ((passed[half] ?? 0) <= end) low = half + 1
        else high = half
      }
      count += passed.length - low
      passed.splice(low, 0, end)
    }
  }
  return count
}

/** How often the links of two neighbours cross while the first one is above the second. */
function crossed(above: Slot, below: Slot): number {
  let count = 0
  for (const side of ['before', 'after'] as const) {
    const ends = below[side].map(({ slot, other }) => spotOf(slot, other))
    for (const { slot, other } of above[side]) {
      const end = spotOf(slot, other)
      for (const one of ends) if (one < end) count++
    }
  }
  return count
}

/** Barycentre method: every slot moves to the average height of its neighbours, back and forth. */
function untangle(columns: Slot[][]): number {
  for (const column of columns) number(column)
  let best = columns.map((column) => [...column])
  let fewest = crossings(columns)
  for (let sweep = 0; sweep < SWEEPS && fewest > 0; sweep++) {
    const side = sweep % 2 === 0 ? 'before' : 'after'
    for (const column of side === 'before' ? columns : columns.toReversed()) {
      const want = new Map(
        column.map((slot) => {
          const near = slot[side]
          const sum = near.reduce((total, { slot: to, other }) => total + spotOf(to, other), 0)
          return [slot, near.length > 0 ? sum / near.length : spotOf(slot, slot.height / 2)]
        }),
      )
      column.sort((a, b) => (want.get(a) ?? 0) - (want.get(b) ?? 0))
      number(column)
    }
    const count = crossings(columns)
    if (count < fewest) {
      fewest = count
      best = columns.map((column) => [...column])
    }
  }
  best.forEach((column, i) => {
    columns[i] = column
    number(column)
  })
  // Averages miss the last few, which two neighbours can settle between themselves.
  for (let round = 0, better = fewest > 0; better && round < 10; round++) {
    better = false
    for (const column of columns) {
      for (let i = 1; i < column.length; i++) {
        const [above, below] = [column[i - 1], column[i]]
        if (!above || !below || crossed(above, below) <= crossed(below, above)) continue
        column[i - 1] = below
        column[i] = above
        below.at = i - 1
        above.at = i
        better = true
      }
    }
  }
  return crossings(columns)
}

interface Wish {
  at: number
  weight: number
}

/** The wish in the middle. It is granted exactly, so at least one link of a run is straight. */
function median(wishes: readonly Wish[]): number {
  const sorted = wishes.toSorted((a, b) => a.at - b.at)
  const half = sorted.reduce((sum, { weight }) => sum + weight, 0) / 2
  let passed = 0
  for (const { at, weight } of sorted) {
    passed += weight
    if (passed >= half) return at
  }
  return 0
}

/** The closest places to the wanted ones that keep the order and the space between them. */
function spread(wanted: readonly Wish[], needed: readonly number[]): number[] {
  // Without the space needed before each, places only have to rise. Runs that fall share one place.
  let used = 0
  const before = needed.map((size) => {
    const start = used
    used += size
    return start
  })
  const runs: { wishes: Wish[]; at: number }[] = []
  wanted.forEach(({ at, weight }, i) => {
    const wish = { at: at - (before[i] ?? 0), weight }
    let run = { wishes: [wish], at: wish.at }
    for (let last = runs.at(-1); last && last.at > run.at; last = runs.at(-1)) {
      runs.pop()
      const wishes = [...last.wishes, ...run.wishes]
      run = { wishes, at: median(wishes) }
    }
    runs.push(run)
  })
  return runs
    .flatMap(({ wishes, at }) => wishes.map(() => at))
    .map((start, i) => start + (before[i] ?? 0))
}

/** Gives every slot a height at which as many links as possible run straight. */
function level(columns: readonly (readonly Slot[])[], gap: number): void {
  const settle = (column: readonly Slot[], wanted: readonly Wish[]) => {
    const needed = column.map(({ item, height }, i) => {
      // Passages beside each other stand closer than items do.
      const close = item === null && column[i + 1]?.item === null
      return height + (close ? 0 : gap)
    })
    const tops = spread(wanted, needed)
    column.forEach((slot, i) => {
      slot.y = tops[i] ?? 0
    })
  }
  for (const column of columns) {
    const high = column.reduce((sum, { height }) => sum + height + gap, -gap)
    settle(
      column,
      column.map(() => ({ at: -high / 2, weight: 1 })),
    )
  }
  for (let sweep = 0; sweep < 10; sweep++) {
    const back = sweep % 2 === 1
    for (const column of back ? columns.toReversed() : columns) {
      const wanted = column.map((slot): Wish => {
        const side = back ? slot.after : slot.before
        // The last times both sides count, or everything would lean one way.
        const seen = sweep < 8 && side.length > 0 ? side : [...slot.before, ...slot.after]
        if (seen.length === 0) return { at: slot.y, weight: 0.1 }
        const at = median(
          seen.map(({ slot: to, own, other }) => ({ at: to.y + other - own, weight: 1 })),
        )
        return { at, weight: slot.item ? 1 : 3 }
      })
      settle(column, wanted)
    }
  }
}

/** How many links have to run beside each other between a layer and the next. */
function lanes(column: readonly Slot[]): number {
  const spans = new Map<string, [number, number]>()
  for (const slot of column) {
    for (const { slot: to, own, other } of slot.after) {
      const [start, end] = [slot.y + own, to.y + other]
      if (Math.abs(start - end) < 2) continue
      // Links to one place share their way.
      const key = `${to.at} ${other}`
      const [top, bottom] = spans.get(key) ?? [end, end]
      spans.set(key, [Math.min(top, start), Math.max(bottom, start)])
    }
  }
  const turns = [...spans.values()].flatMap(([top, bottom]) => [
    [top, 1] as const,
    [bottom, -1] as const,
  ])
  let [now, most] = [0, 0]
  for (const [, step] of turns.sort((a, b) => a[0] - b[0] || a[1] - b[1])) {
    now += step
    most = Math.max(most, now)
  }
  return most
}

interface Drawing extends Sheet {
  crossings: number
}

function draw(
  layers: readonly (readonly string[])[],
  sizes: ReadonlyMap<string, Item>,
  edges: readonly Edge[],
  { gap, layerGap, align }: LayerOptions,
): Drawing {
  const make = (item: Item | null): Slot => ({
    item,
    height: item?.height ?? PASSAGE,
    before: [],
    after: [],
    at: 0,
    count: 1,
    y: 0,
  })
  const slots = new Map<string, { slot: Slot; layer: number }>()
  const columns = layers.map((ids, layer) =>
    ids.flatMap((id) => {
      const item = sizes.get(id)
      if (!item) return []
      const slot = make(item)
      slots.set(id, { slot, layer })
      return [slot]
    }),
  )
  const join = (a: Slot, own: number, b: Slot, other: number) => {
    if (a.after.some((known) => known.slot === b && known.own === own && known.other === other))
      return
    a.after.push({ slot: b, own, other })
    b.before.push({ slot: a, own: other, other: own })
  }
  const passages = new Map<string, Slot>()
  for (const edge of edges) {
    const [from, to] = [slots.get(edge.from), slots.get(edge.to)]
    if (!from || !to || from.layer === to.layer) continue
    const forward = from.layer < to.layer
    const [start, end] = forward ? [from, to] : [to, from]
    const [own, other] = forward ? [edge.out, edge.in] : [edge.in, edge.out]
    let [last, height] = [start.slot, own]
    for (let layer = start.layer + 1; layer < end.layer; layer++) {
      // Links to one place share their way there.
      const key = JSON.stringify([edge.to, edge.in, layer])
      let passage = passages.get(key)
      if (!passage) {
        passage = make(null)
        passages.set(key, passage)
        columns[layer]?.push(passage)
      }
      join(last, height, passage, PASSAGE / 2)
      last = passage
      height = PASSAGE / 2
    }
    join(last, height, end.slot, other)
  }

  const count = untangle(columns)
  level(columns, gap)
  const places = new Map<string, CanvasPoint>()
  const items = columns.map((column) =>
    column.flatMap(({ item, y }) => (item ? [{ item, y }] : [])),
  )
  const top = Math.min(...items.flat().map(({ y }) => y))
  const bottom = Math.max(...items.flat().map(({ item, y }) => y + item.height))
  let x = 0
  let width = 0
  items.forEach((column, i) => {
    const wide = Math.max(0, ...column.map(({ item }) => item.width))
    for (const { item, y } of column)
      places.set(item.id, { x: x + (align === 'end' ? wide - item.width : 0), y: y - top })
    width = x + wide
    x = width + Math.max(layerGap, ENDS + LANE * lanes(columns[i] ?? []))
  })
  return { width, height: bottom - top, places, crossings: count }
}

/** Layers from left to right, for items that are all connected. Neither too wide nor too high. */
export function inLayers(
  items: readonly Item[],
  edges: readonly Edge[],
  options: LayerOptions,
): Sheet {
  const [first] = items
  if (!first) return { width: 0, height: 0, places: new Map() }
  const { gap, layerGap, aspect } = options
  const sizes = new Map(items.map((item) => [item.id, item]))
  const area = items.reduce(
    (sum, { width, height }) => sum + (width + layerGap) * (height + gap),
    0,
  )
  const ideal = Math.sqrt(area / aspect)
  const tallest = Math.max(...items.map(({ height }) => height + gap))

  let best: { drawing: Drawing; cost: number } | null = null
  const crowded = spreadCrowds(items, edges)
  for (const links of crowded === edges ? [edges] : [edges, crowded]) {
    const layers = findLayers(items, links)
    const tried = new Set<number>()
    for (const share of [Number.POSITIVE_INFINITY, 1.7, 1.2, 0.85]) {
      const cuts = cut(layers, sizes, Math.max(tallest, ideal * share), gap)
      if (tried.has(cuts.length)) continue
      tried.add(cuts.length)
      const drawing = draw(cuts, sizes, links, options)
      // The larger it can be shown the better, and links that cross are hard to follow.
      const size = Math.max(drawing.width / aspect, drawing.height)
      const cost = size * (1 + (0.35 * drawing.crossings) / (edges.length + 4))
      if (!best || cost < best.cost) best = { drawing, cost }
    }
  }
  return best?.drawing ?? { width: first.width, height: first.height, places: new Map() }
}
