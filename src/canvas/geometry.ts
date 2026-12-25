export interface CanvasPoint {
  x: number
  y: number
}

export interface Size {
  width: number
  height: number
}

/** `x` and `y` are the top left corner. */
export interface Box extends CanvasPoint, Size {}

/** What part of the canvas is shown. `x` and `y` are the place in the middle of the window. */
export interface CanvasView extends CanvasPoint {
  /** 1 is life size, 0.5 is half as large. */
  zoom: number
}

export interface ZoomLimits {
  min: number
  max: number
}

export type Heading = 'left' | 'right' | 'up' | 'down'

/** Space around everything, in pixels of the window, when it is made to fit. */
const ROOM = 24
/** So much of the content stays in the window, in pixels, so nobody gets lost. */
const KEEP = 80
/** Space inside the edge of a group, and for its name at the top. */
export const GROUP = { side: 24, head: 48 }

export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

export const middle = ({ x, y, width, height }: Box): CanvasPoint => ({
  x: x + width / 2,
  y: y + height / 2,
})

/** The place on the canvas under a point of the window. */
export const under = (view: CanvasView, size: Size, at: CanvasPoint): CanvasPoint => ({
  x: view.x + (at.x - size.width / 2) / view.zoom,
  y: view.y + (at.y - size.height / 2) / view.zoom,
})

/** Zooms, and keeps what is under this point of the window where it is. */
export function zoomAt(
  view: CanvasView,
  size: Size,
  at: CanvasPoint,
  zoom: number,
  { min, max }: ZoomLimits,
): CanvasView {
  const next = clamp(zoom, min, max)
  const held = under(view, size, at)
  return {
    x: held.x - (at.x - size.width / 2) / next,
    y: held.y - (at.y - size.height / 2) / next,
    zoom: next,
  }
}

/** Shows all of a box. A small one is not blown up beyond life size. */
export function fitView(box: Box, size: Size, { min, max }: ZoomLimits): CanvasView {
  const zoom = Math.min(
    1,
    (size.width - 2 * ROOM) / box.width,
    (size.height - 2 * ROOM) / box.height,
  )
  return { ...middle(box), zoom: clamp(zoom, min, max) }
}

/** Stops a view from leaving the content behind. */
export function keepNear(view: CanvasView, size: Size, box: Box): CanvasView {
  const across = Math.max(0, (size.width / 2 - KEEP) / view.zoom)
  const down = Math.max(0, (size.height / 2 - KEEP) / view.zoom)
  return {
    x: clamp(view.x, box.x - across, box.x + box.width + across),
    y: clamp(view.y, box.y - down, box.y + box.height + down),
    zoom: view.zoom,
  }
}

/** The view on the way from one to another. One place stays still when only the zoom changes. */
export function betweenViews(from: CanvasView, to: CanvasView, t: number): CanvasView {
  if (t >= 1) return to
  const zoom = from.zoom * (to.zoom / from.zoom) ** t
  const grown = to.zoom - from.zoom
  const share = Math.abs(grown) < 1e-6 ? t : (zoom - from.zoom) / grown
  const mix = (a: number, b: number) => (a * from.zoom * (1 - share) + b * to.zoom * share) / zoom
  return { x: mix(from.x, to.x), y: mix(from.y, to.y), zoom }
}

/** The view that shows a box, moved only as far as needed. */
export function intoView(view: CanvasView, size: Size, box: Box): CanvasView {
  const move = (at: number, room: number, start: number, length: number) => {
    const half = Math.max(0, room / 2 - ROOM) / view.zoom
    if (length > 2 * half) return start + length / 2
    return clamp(at, start + length - half, start + half)
  }
  return {
    x: move(view.x, size.width, box.x, box.width),
    y: move(view.y, size.height, box.y, box.height),
    zoom: view.zoom,
  }
}

export function union(boxes: readonly Box[]): Box | null {
  if (boxes.length === 0) return null
  let [left, top, right, bottom] = [
    Number.POSITIVE_INFINITY,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
  ]
  for (const { x, y, width, height } of boxes) {
    left = Math.min(left, x)
    top = Math.min(top, y)
    right = Math.max(right, x + width)
    bottom = Math.max(bottom, y + height)
  }
  return { x: left, y: top, width: right - left, height: bottom - top }
}

/** The area of a group, around what is in it. */
export const around = ({ x, y, width, height }: Box): Box => ({
  x: x - GROUP.side,
  y: y - GROUP.head,
  width: width + 2 * GROUP.side,
  height: height + GROUP.head + GROUP.side,
})

export const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

/** How far what starts at a height is moved, by all that has grown above it. */
function pushes(spans: readonly { start: number; end: number; more: number }[]) {
  const grown: { end: number; by: number }[] = []
  const shift = (at: number) =>
    grown.reduce((most, { end, by }) => (end <= at ? Math.max(most, by) : most), 0)
  for (const { start, end, more } of spans.toSorted((a, b) => a.start - b.start))
    if (more > 0) grown.push({ end, by: shift(start) + more })
  return shift
}

/**
 * Places for boxes of which some have grown. What was beside or under one of them makes way, by no
 * more than needed, and is back where it was when the box is as small as before.
 */
export function makeWay(
  boxes: ReadonlyMap<string, Box>,
  sizes: ReadonlyMap<string, Size>,
): Map<string, CanvasPoint> {
  const all = [...boxes].map(([id, box]) => ({ box, size: sizes.get(id) ?? box }))
  const right = pushes(
    all.map(({ box: { x, width }, size }) => ({
      start: x,
      end: x + width,
      more: size.width - width,
    })),
  )
  const down = pushes(
    all.map(({ box: { y, height }, size }) => ({
      start: y,
      end: y + height,
      more: size.height - height,
    })),
  )
  return new Map([...boxes].map(([id, { x, y }]) => [id, { x: x + right(x), y: y + down(y) }]))
}

const STEPS: Record<Heading, readonly [number, number]> = {
  left: [-1, 0],
  right: [1, 0],
  up: [0, -1],
  down: [0, 1],
}

/**
 * The closest one in a direction. Each direction looks a little wider than a quarter of the way
 * round, so two of them always cover every other one.
 */
export function nextIn(
  heading: Heading,
  from: Box,
  stops: Iterable<readonly [id: string, box: Box]>,
): string | undefined {
  const [ax, ay] = STEPS[heading]
  const start = middle(from)
  let best: string | undefined
  let least = Number.POSITIVE_INFINITY
  for (const [id, box] of stops) {
    const { x, y } = middle(box)
    const [dx, dy] = [x - start.x, y - start.y]
    const along = dx * ax + dy * ay
    const aside = Math.abs(dx * ay) + Math.abs(dy * ax)
    if (along <= 0 || aside > 2 * along) continue
    const far = along + 2 * aside
    if (far < least) {
      least = far
      best = id
    }
  }
  return best
}
