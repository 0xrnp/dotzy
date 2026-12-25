/** Distances are in pixels, from the top left corner of what holds all the lists. */
export interface Row {
  key: string
  left: number
  top: number
  width: number
  height: number
}

export interface Lane {
  key: string
  left: number
  top: number
  width: number
  height: number
  /** Top of its first row, also when it has none. */
  start: number
  gap: number
  rows: readonly Row[]
}

/** `index` counts the rows of a list without the one that is held. */
export interface Place {
  list: string
  index: number
}

export const samePlace = (a: Place, b: Place) => a.list === b.list && a.index === b.index

/** Takes a row out, makes room for it at a place, and says where every other row goes. */
export function arrange(lanes: readonly Lane[], held: string, to: Place) {
  const height = lanes.flatMap(({ rows }) => rows).find(({ key }) => key === held)?.height ?? 0
  const tops = new Map<string, number>()
  let slot: Omit<Row, 'key'> | null = null
  for (const lane of lanes) {
    const others = lane.rows.filter(({ key }) => key !== held)
    const index = lane.key === to.list ? Math.min(to.index, others.length) : -1
    let top = lane.start
    const put = () => {
      slot = { left: lane.rows[0]?.left ?? lane.left, top, width: lane.rows[0]?.width ?? 0, height }
      top += height + lane.gap
    }
    others.forEach((row, i) => {
      if (i === index) put()
      tops.set(row.key, top)
      top += row.height + lane.gap
    })
    if (index === others.length) put()
  }
  return { tops, slot: slot as Omit<Row, 'key'> | null }
}

const outside = (at: number, start: number, length: number) =>
  Math.max(start - at, 0, at - start - length)

/** The place that a row, held somewhere over the lists, is closest to. */
export function closest(
  lanes: readonly Lane[],
  held: string,
  over: Omit<Row, 'key'>,
  allows: (list: string) => boolean,
): Place | null {
  const x = over.left + over.width / 2
  const y = over.top + over.height / 2
  const away = ({ left, top, width, height }: Lane) =>
    Math.hypot(outside(x, left, width), outside(y, top, height))
  const [lane] = lanes.filter(({ key }) => allows(key)).sort((a, b) => away(a) - away(b))
  if (!lane) return null
  const others = lane.rows.filter(({ key }) => key !== held)
  let index = 0
  let least = Math.abs(lane.start - over.top)
  let top = lane.start
  others.forEach((row, i) => {
    top += row.height + lane.gap
    const distance = Math.abs(top - over.top)
    if (distance < least) {
      least = distance
      index = i + 1
    }
  })
  return { list: lane.key, index }
}

/** The same list with one row at another place. */
export function moveTo<Item>(items: readonly Item[], from: number, to: number): Item[] {
  const rest = items.filter((_, i) => i !== from)
  return [...rest.slice(0, to), ...items.slice(from, from + 1), ...rest.slice(to)]
}

/** A name for each row. Two rows with one name would move as one. */
export function namesOf<Item>(
  items: readonly Item[],
  keyOf: (item: Item, index: number) => string | number,
  taken: Set<string> = new Set(),
): string[] {
  /** The next number of each key, so that a thousand of one key are not counted from 1 each time. */
  const next = new Map<string, number>()
  return items.map((item, i) => {
    const own = String(keyOf(item, i))
    let name = own
    for (let n = next.get(own) ?? 1; taken.has(name); n++) {
      name = `${own} ${n}`
      next.set(own, n + 1)
    }
    taken.add(name)
    return name
  })
}
