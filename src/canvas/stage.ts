import { Board } from '../engine/board'
import { makeTrack, type Point, spotAt, type Track } from '../engine/geometry'
import type { Painter } from '../engine/painters/shared'
import { stipple } from '../engine/painters/stipple'
import type { Signal } from '../engine/signal'
import { type Motion, SETTLED, type Tone, Wire, type WireOptions } from '../engine/wire'
import { arrange, type CanvasDirection } from './arrange'
import {
  around,
  type Box,
  betweenViews,
  type CanvasPoint,
  type CanvasView,
  clamp,
  fitView,
  intoView,
  keepNear,
  makeWay,
  middle,
  overlaps,
  type Size,
  union,
  type ZoomLimits,
  zoomAt,
} from './geometry'
import type { CanvasKind } from './labels'
import { type CanvasEnd, drawEnd, drawTraffic } from './marks'
import { type CanvasRoute, type Route, type RouteEnd, type RouteLink, Router } from './route'
import type { Side } from './way'

export interface CanvasLink {
  /** Id of a node. */
  from: string
  to: string
  /**
   * Where it leaves: the name of a row, which is an element in the node with `data-dz-port`, or a
   * side such as `right`. Left out, the best side is found.
   */
  fromPort?: Side | (string & {}) | undefined
  toPort?: Side | (string & {}) | undefined
  /** Three strands, two or one. Default `strong`. */
  kind?: CanvasKind | undefined
  signal?: Signal | undefined
  /** Its own colour: one of the theme, such as `good`, or any CSS colour. */
  color?: Tone | undefined
  /** A word or two, written on the link. */
  label?: string | undefined
  /** What is drawn at each end, such as a crow's foot. */
  ends?: { from?: CanvasEnd | undefined; to?: CanvasEnd | undefined } | undefined
}

export interface CanvasPlace extends CanvasPoint {
  id: string
}

export interface CanvasNodeBox extends Box {
  id: string
}

interface SceneNode {
  id: string
  x?: number | undefined
  y?: number | undefined
  group?: string | undefined
}

interface Scene {
  nodes: readonly SceneNode[]
  groups: readonly string[]
  links: readonly CanvasLink[]
  folded: ReadonlySet<string>
  selected: readonly string[]
  highlighted: readonly string[] | undefined
  color: Tone | undefined
  route: CanvasRoute
  direction: CanvasDirection | undefined
  snap: number
  movable: boolean
  limits: ZoomLimits
  /** Set when the app decides about the view. */
  view: CanvasView | undefined
  onMove: ((places: CanvasPlace[]) => void) | undefined
  onView: ((view: CanvasView) => void) | undefined
}

interface StageParts {
  root: HTMLElement
  /** Holds the areas of groups, under the links. */
  ground: HTMLElement
  /** Links at rest. */
  rest: HTMLCanvasElement
  /** Links that move, are lit or have light running along them. */
  live: HTMLCanvasElement
  /** Holds nodes and everything else that is content, over the links. */
  world: HTMLElement
}

/** What the arrow keys can go to: a node, or the name of a group. */
export type Stop = string
export const nodeStop = (id: string): Stop => `node ${id}`
export const groupStop = (id: string): Stop => `group ${id}`

interface StageNode {
  element: HTMLElement
  scene: SceneNode
  size: Size
  /** Middle of every named row, from the top of the node. */
  rows: ReadonlyMap<string, number>
  from: CanvasPoint
  at: CanvasPoint
  to: CanvasPoint
  fresh: boolean
}

interface StageGroup {
  head: HTMLElement
  area: HTMLElement
  /** Of its name. */
  size: Size
  from: Box
  at: Box
  to: Box
  fresh: boolean
}

/** A track, and the zoom it was made for. */
interface Trace {
  zoom: number
  track: Track
}

interface Line {
  key: string
  link: CanvasLink
  wire: Wire
  /** What it joins now: nodes, or the folded groups that stand for them. */
  ends: readonly [Stop, Stop]
  /** Null while both ends are in the same folded group. */
  route: Route | null
  /** Several links between the same two things are drawn as one. */
  joined: boolean
  covered: boolean
  path: readonly Point[]
  /** What is left of its last place, as a distance from every point of the new one. */
  behind: { target: readonly Point[]; by: readonly Point[] } | null
  /** Share of the way to the new place, and the seconds it takes. */
  t: number
  span: number
  box: Box
  rest: Trace | null
  live: Trace | null
  /** Drawn on the canvas for links at rest. */
  resting: boolean
}

/** The same wire as in a `WireGraph`. */
const WEIGHT = 1.25
const SWELL = 1.9
const WIRE: Partial<WireOptions> = {
  weight: WEIGHT,
  taper: true,
  swell: SWELL,
  sag: 13,
  gap: 9,
  every: 100,
  glow: 22,
  sparks: 1,
}
const STRANDS = { strong: 3, weak: 2, loose: 1 } as const
/** Being lit must not hide these. */
const TROUBLE: readonly Signal[] = ['failed', 'down', 'strained', 'open']
const SIDES: readonly string[] = ['left', 'right', 'top', 'bottom'] satisfies Side[]
const isSide = (port: string): port is Side => SIDES.includes(port)

/** Seconds for nodes to reach a new place, for a view to do so, and for light along a link. */
const TRAVEL = 0.6
const LOOK = 0.4
const RUN = 0.45
/** Share of the flowing links that is taken away while something else is lit. */
const DIM = 0.72
/** Milliseconds without movement after which a view counts as chosen. */
const REST = 160
/** Links at rest are drawn this much further than the window, as a share of it. */
const MARGIN = 0.25
/** Zoom below which columns, and then names, are too small to read. */
const FAR = { full: 0.5, names: 0.14 }
/** Zoom below which an end mark or a second strand would only be a blot. */
const COARSE = 0.4
/** With more links than this on the move, each is drawn with one strand. */
const MANY = 60
/** Dragged links beyond this number are led around nothing until the hand lets go. */
const EXACT = 20
/** Points of a line that turns into another one. */
const POINTS = 48
const EMPTY: Box = { x: 0, y: 0, width: 0, height: 0 }
const NOWHERE: CanvasPoint = { x: 0, y: 0 }
const ZERO: Size = { width: 0, height: 0 }

const ease = (t: number) => 1 - (1 - t) ** 3
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const mixPoint = (a: CanvasPoint, b: CanvasPoint, t: number): CanvasPoint =>
  t === 1 ? b : { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t) }
const mixBox = (a: Box, b: Box, t: number): Box =>
  t === 1
    ? b
    : {
        ...mixPoint(a, b, t),
        width: mix(a.width, b.width, t),
        height: mix(a.height, b.height, t),
      }
const samePoint = (a: CanvasPoint, b: CanvasPoint) => a.x === b.x && a.y === b.y
const sameSize = (a: Size, b: Size) => a.width === b.width && a.height === b.height
const sameBox = (a: Box, b: Box) => samePoint(a, b) && sameSize(a, b)
const sameView = (a: CanvasView, b: CanvasView) =>
  Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) < 0.01 && Math.abs(a.zoom - b.zoom) < 1e-4
const samePath = (a: readonly Point[], b: readonly Point[]) =>
  a.length === b.length && a.every(([x, y], i) => x === b[i]?.[0] && y === b[i]?.[1])
/** Like `overlaps`, but a straight line has no height and still counts. */
const touches = (a: Box, b: Box) =>
  a.x <= b.x + b.width && b.x <= a.x + a.width && a.y <= b.y + b.height && b.y <= a.y + a.height

/** The same number of points on every line, so one can turn into another. */
function even(path: readonly Point[]): Point[] {
  const track = makeTrack(path)
  const spot = { x: 0, y: 0, nx: 0, ny: 0 }
  return Array.from({ length: POINTS }, (_, i): Point => {
    spotAt(track, (track.length * i) / (POINTS - 1), spot)
    return [spot.x, spot.y]
  })
}

const boundsOf = (path: readonly Point[]): Box =>
  union(path.map(([x, y]) => ({ x, y, width: 0, height: 0 }))) ?? EMPTY

/** A name for every link that stays the same as long as it joins the same things. */
export function linkKeys(links: readonly CanvasLink[]): string[] {
  const seen = new Map<string, number>()
  return links.map(({ from, to, fromPort, toPort }) => {
    const name = JSON.stringify([from, fromPort ?? null, to, toPort ?? null])
    const count = seen.get(name) ?? 0
    seen.set(name, count + 1)
    return count === 0 ? name : `${name} ${count}`
  })
}

/** The place that the app gives, unless it is broken: a way to nowhere would never be found. */
const givenTo = ({ x, y }: SceneNode): CanvasPoint | undefined =>
  x !== undefined && y !== undefined && Number.isFinite(x) && Number.isFinite(y)
    ? { x, y }
    : undefined

const setData = (element: HTMLElement, name: string, on: boolean) => {
  if (element.hasAttribute(name) !== on) element.toggleAttribute(name, on)
}

/**
 * Holds the places of everything and the view, and moves them without React. React tells it what
 * there is, and hears about it when something has come to rest.
 */
export class Stage {
  readonly #nodes = new Map<string, StageNode>()
  readonly #groups = new Map<string, StageGroup>()
  #lines = new Map<string, Line>()
  readonly #router = new Router()
  #parts: StageParts | null = null
  #boards: { rest: Board; live: Board } | null = null
  #scene: Scene | null = null
  #motion: Motion = 'lively'

  /** Both are made when it is attached, because a server has none. */
  #sizes: ResizeObserver | null = null
  /** A node whose rows change places can be as large as before. */
  #rows: MutationObserver | null = null
  /** Elements whose size has to be read again. */
  readonly #unread = new Set<HTMLElement>()
  #stale = true
  #placed = false
  /** Places worked out for nodes without one, with the sizes they had, and what it was done for. */
  #arranged: ReadonlyMap<string, Box> = new Map()
  #shape = ''
  /** Places that a person gave to nodes without one of their own. */
  readonly #hand = new Map<string, CanvasPoint>()
  /** Share of the way to the new places that is behind us. */
  #progress = 1
  #span = 0
  #pace = TRAVEL

  #size: Size = ZERO
  #view: CanvasView = { x: 0, y: 0, zoom: 1 }
  #way: { from: CanvasView; to: CanvasView; t: number; span: number } | null = null
  /** Nobody has moved the view yet, so it goes on showing everything. */
  #untouched = true
  #told: CanvasView | null = null
  #recheck = false
  /** Someone asked for the view that is on its way, so the app hears of it. */
  #asked = false
  #wish: { reveal: string } | 'fit' | null = null
  #restTimer: ReturnType<typeof setTimeout> | undefined
  #moving = false
  #changed = true

  #held: { from: Map<string, CanvasPoint>; lead: string; by: CanvasPoint } | null = null
  #pointed: Stop | null = null
  /** What is under the pointer. While the view moves, nodes only pass by there. */
  #under: Stop | null = null
  #focused: Stop | null = null
  #revealed: Stop | null = null
  /** What is lit now, as one string, so that nothing starts again without a reason. */
  #lighting = ''
  #lit = new Map<string, { line: Line; wire: Wire; look: string }>()
  #dim = 0

  /** The view that the links at rest were drawn for. */
  #drawn: CanvasView = this.#view
  #redraw = true
  /** The first one moves the drawing to the view. The veil makes what was drawn before it fainter. */
  readonly #start = new Wire()
  readonly #veil = new Wire()
  readonly #restWires: Wire[] = []
  readonly #liveWires: Wire[] = []
  readonly #lineOf = new WeakMap<Wire, { line: Line; lit: boolean }>()

  readonly #listeners = new Set<() => void>()
  readonly #followers = new Set<() => void>()

  constructor(start?: CanvasView) {
    if (!start) return
    this.#view = start
    this.#told = start
    this.#untouched = false
  }

  readonly subscribe = (listener: () => void) => {
    this.#listeners.add(listener)
    return () => {
      this.#listeners.delete(listener)
    }
  }
  readonly zoom = () => this.aim.zoom
  #tell(): void {
    for (const listener of this.#listeners) listener()
  }
  #wake(): void {
    this.#boards?.live.wake()
  }

  attach(parts: StageParts, motion: Motion): () => void {
    this.#parts = parts
    this.#motion = motion
    this.#sizes = new ResizeObserver((entries) => {
      for (const { target } of entries) if (target instanceof HTMLElement) this.#unread.add(target)
      this.#wake()
    })
    this.#rows = new MutationObserver((changes) => {
      for (const { target } of changes) {
        const node = target instanceof Element && target.closest<HTMLElement>('[data-dz-node]')
        if (node) this.#unread.add(node)
      }
      if (this.#unread.size > 0) this.#wake()
    })
    this.#rows.observe(parts.world, {
      childList: true,
      subtree: true,
      attributeFilter: ['data-dz-port'],
    })
    const tracks = (wires: readonly Wire[]) => () =>
      wires.map((wire) => wire.track ?? makeTrack([]))
    this.#boards = {
      rest: new Board(parts.rest, {
        wires: this.#restWires,
        painter: this.#paintRest,
        motion: 'off',
        tracks: tracks(this.#restWires),
      }),
      live: new Board(parts.live, {
        wires: this.#liveWires,
        painter: this.#paintLive,
        motion,
        tracks: tracks(this.#liveWires),
        onStep: (dt, now) => this.#step(dt, now),
      }),
    }
    const resize = new ResizeObserver(() => this.#fitRoom())
    resize.observe(parts.root)
    this.#fitRoom()
    return () => {
      resize.disconnect()
      this.#sizes?.disconnect()
      this.#rows?.disconnect()
      clearTimeout(this.#restTimer)
      this.#moving = false
      this.#boards?.rest.destroy()
      this.#boards?.live.destroy()
      this.#boards = null
      this.#parts = null
      this.#nodes.clear()
      this.#groups.clear()
    }
  }

  setMotion(motion: Motion): void {
    this.#motion = motion
    this.#boards?.live.update({ motion })
  }

  refresh(revision: string): void {
    this.#boards?.rest.refresh(revision)
    this.#boards?.live.refresh(revision)
  }

  /** Takes what a render brought. What was here already glides to its new place. */
  show(scene: Scene): void {
    const { root } = this.#parts ?? {}
    if (!root) return
    const before = this.#scene
    this.#scene = scene
    this.#keepNodes(scene, root)
    this.#keepGroups(scene, root)
    this.#join(scene, before)
    if (scene.route !== before?.route || scene.direction !== before.direction) this.#stale = true
    const { view } = scene
    if (view && !(before?.view && sameView(view, before.view)) && !sameView(view, this.aim)) {
      this.#untouched = false
      this.#obey(view, LOOK)
    }
    const looksFor = ({ selected, highlighted }: Scene) => JSON.stringify([selected, highlighted])
    if (before && looksFor(before) !== looksFor(scene)) this.#revealed = null
    this.#arrive(0, this.#motion === 'off')
    // A label can come to a link that stays where it is.
    if (scene.links !== before?.links) this.#placeLabels()
    this.#light()
    // First, or a link that has just changed would be drawn as if it had always been so.
    this.#sort()
    this.#show()
    this.#wake()
  }

  #keepNodes({ nodes }: Scene, root: HTMLElement): void {
    const found = new Map(
      [...root.querySelectorAll<HTMLElement>('[data-dz-node]')].map((element) => [
        element.dataset.dzNode ?? '',
        element,
      ]),
    )
    const kept = new Set<string>()
    for (const scene of nodes) {
      const element = found.get(scene.id)
      if (!element || kept.has(scene.id)) continue
      kept.add(scene.id)
      const known = this.#nodes.get(scene.id)
      const { x, y, group } = known?.scene ?? {}
      const isThere = Object.is(x, scene.x) && Object.is(y, scene.y) && group === scene.group
      if (!known || !isThere) this.#stale = true
      if (known?.element === element) {
        known.scene = scene
        continue
      }
      if (known) this.#sizes?.unobserve(known.element)
      this.#sizes?.observe(element)
      this.#unread.add(element)
      const place = known ?? { from: NOWHERE, at: NOWHERE, to: NOWHERE }
      const { from, at, to } = place
      const rows = new Map<string, number>()
      const size = known?.size ?? ZERO
      this.#nodes.set(scene.id, { element, scene, size, rows, from, at, to, fresh: true })
    }
    for (const [id, { element }] of this.#nodes) {
      if (kept.has(id)) continue
      this.#sizes?.unobserve(element)
      this.#unread.delete(element)
      this.#nodes.delete(id)
      this.#hand.delete(id)
      this.#forget(nodeStop(id))
    }
  }

  #keepGroups({ groups }: Scene, root: HTMLElement): void {
    for (const id of groups) {
      const name = CSS.escape(id)
      const head = root.querySelector<HTMLElement>(`[data-dz-group="${name}"]`)
      const area = root.querySelector<HTMLElement>(`[data-dz-area="${name}"]`)
      if (!head || !area) continue
      const known = this.#groups.get(id)
      // Its name is another size when it is folded.
      this.#unread.add(head)
      if (known?.head === head) continue
      this.#sizes?.observe(head)
      const place = { from: EMPTY, at: EMPTY, to: EMPTY }
      this.#groups.set(id, { head, area, size: ZERO, ...place, fresh: true })
    }
    for (const [id, { head }] of this.#groups) {
      if (groups.includes(id)) continue
      this.#sizes?.unobserve(head)
      this.#unread.delete(head)
      this.#groups.delete(id)
      this.#forget(groupStop(id))
    }
  }

  #forget(stop: Stop): void {
    if (this.#focused === stop) this.#focused = null
    if (this.#pointed === stop) this.#pointed = null
    if (this.#under === stop) this.#under = null
    if (this.#revealed === stop) this.#revealed = null
    this.#stale = true
  }

  #join({ links, color }: Scene, before: Scene | null): void {
    if (links === before?.links && color === before.color) return
    const keys = linkKeys(links)
    const lines = new Map<string, Line>()
    links.forEach((link, i) => {
      const key = keys[i] ?? ''
      const known = this.#lines.get(key)
      const { signal = 'idle' } = link
      const own = link.color ?? color
      if (known) {
        const old = known.link
        known.link = link
        if (signal !== (old.signal ?? 'idle')) known.wire.show(signal)
        if (own !== known.wire.color || old.kind !== link.kind) this.#redraw = true
        known.wire.color = own
        lines.set(key, known)
        return
      }
      const wire = new Wire({ ...WIRE })
      wire.color = own
      // Spread, so the traffic of neighbours does not march in step.
      wire.phase = (i * 0.618) % 1
      wire.show(signal)
      wire.jump()
      lines.set(key, {
        key,
        link,
        wire,
        ends: [nodeStop(link.from), nodeStop(link.to)],
        route: null,
        joined: false,
        covered: false,
        path: [],
        behind: null,
        t: 1,
        span: 0,
        box: EMPTY,
        rest: null,
        live: null,
        resting: false,
      })
    })
    this.#lines = lines
    this.#router.keep(new Set(keys))
    this.#stale = true
    this.#redraw = true
  }

  // Places.

  #foldedGroup({ scene: { group } }: StageNode): string | null {
    if (group === undefined || !this.#groups.has(group)) return null
    return this.#scene?.folded.has(group) ? group : null
  }

  /** Reads everything first and writes later, so the browser lays the page out once. */
  #measure(): void {
    if (this.#unread.size === 0) return
    let resized = 0
    for (const node of this.#nodes.values()) {
      const { element } = node
      if (!this.#unread.has(element)) continue
      const { offsetWidth: width, offsetHeight: height } = element
      if (!sameSize(node.size, { width, height })) resized++
      node.size = { width, height }
      const rows = element.querySelectorAll<HTMLElement>('[data-dz-port]')
      const box = element.getBoundingClientRect()
      const scale = height === 0 ? 1 : box.height / height || 1
      node.rows = new Map(
        [...rows].map((row) => {
          const { top, height: tall } = row.getBoundingClientRect()
          // A row that is scrolled out of its list ends at the edge of the node.
          const at = clamp((top + tall / 2 - box.top) / scale, 6, Math.max(6, height - 6))
          return [row.dataset.dzPort ?? '', Math.round(at)]
        }),
      )
      this.#stale = true
    }
    for (const group of this.#groups.values()) {
      const { head } = group
      if (!this.#unread.has(head)) continue
      const size = { width: head.offsetWidth, height: head.offsetHeight }
      if (sameSize(size, group.size)) continue
      group.size = size
      this.#stale = true
    }
    this.#unread.clear()
    // Another font, or every table folded at once: the old places say nothing any more.
    if (resized > this.#nodes.size / 2) this.#shape = ''
  }

  #direction(): CanvasDirection {
    const { width, height } = this.#size
    return this.#scene?.direction ?? (width < height * 0.9 ? 'down' : 'right')
  }

  /** Works out places for nodes that have none. */
  #arrange(): void {
    const { nodes, links } = this.#scene ?? { nodes: [], links: [] }
    const direction = this.#direction()
    const shape = JSON.stringify([
      direction,
      nodes.map(({ id, group }) => [id, group]),
      links.map(({ from, to, fromPort, toPort }) => [from, to, fromPort, toPort]),
    ])
    const lost = [...this.#nodes].filter(
      ([id, { scene }]) => !givenTo(scene) && !this.#hand.has(id),
    )
    if (shape === this.#shape && lost.every(([id]) => this.#arranged.has(id))) return
    this.#shape = shape
    if (nodes.every(givenTo)) {
      this.#arranged = new Map()
      return
    }
    const { width, height } = this.#size
    const items = [...this.#nodes.values()].map(({ scene: { id, group }, size, rows }) => ({
      id,
      ...size,
      rows,
      group: group !== undefined && this.#groups.has(group) ? group : undefined,
    }))
    const aspect = height > 0 ? clamp(width / height, 0.5, 2.4) : undefined
    const spots = arrange(items, links, { direction, aspect })
    // Nodes that came without a place join those that have one, where there is room.
    const given = [...this.#nodes].flatMap(([id, { scene, size }]) => {
      const at = givenTo(scene) ?? this.#hand.get(id)
      return at ? [{ id, ...at, ...size }] : []
    })
    let [dx, dy] = [0, 0]
    if (given.length > nodes.length / 2) {
      const [first] = given
      const own = first && spots.get(first.id)
      if (own) [dx, dy] = [first.x - own.x, first.y - own.y]
    }
    const taken: Box[] = [...given]
    const fixed = new Set(given.map(({ id }) => id))
    for (const [id, { size }] of given.length > 0 ? this.#nodes : []) {
      const spot = spots.get(id)
      if (!spot || fixed.has(id)) continue
      const box = { x: spot.x + dx, y: spot.y + dy, ...size }
      for (let hit = taken.find((one) => overlaps(one, box)); hit; ) {
        box.y = hit.y + hit.height + 44
        hit = taken.find((one) => overlaps(one, box))
      }
      taken.push(box)
      spots.set(id, { x: box.x, y: box.y })
    }
    this.#arranged = new Map(
      [...spots].map(([id, spot]) => [id, { ...(this.#nodes.get(id)?.size ?? ZERO), ...spot }]),
    )
  }

  #placeOf(
    id: string,
    { scene }: StageNode,
    arranged: ReadonlyMap<string, CanvasPoint>,
  ): CanvasPoint {
    const start = this.#held?.from.get(id)
    if (this.#held && start) return { x: start.x + this.#held.by.x, y: start.y + this.#held.by.y }
    return givenTo(scene) ?? this.#hand.get(id) ?? arranged.get(id) ?? NOWHERE
  }

  /** Decides where everything has to be. */
  #settle(): void {
    if (!this.#stale) return
    this.#stale = false
    this.#arrange()
    let moved = false
    const sizes = new Map([...this.#nodes].map(([id, { size }]) => [id, size]))
    const arranged = makeWay(this.#arranged, sizes)
    for (const [id, node] of this.#nodes) {
      const to = this.#placeOf(id, node, arranged)
      if (node.fresh && !this.#placed) node.at = to
      if (node.fresh || !samePoint(to, node.to)) moved = true
      // A new one appears where it belongs.
      if (node.fresh && samePoint(node.at, NOWHERE)) node.at = to
      node.to = to
    }
    for (const [id, group] of this.#groups) {
      const inside = [...this.#nodes.values()].filter(({ scene }) => scene.group === id)
      const area = around(union(inside.map(({ to, size }) => ({ ...to, ...size }))) ?? EMPTY)
      const to = this.#scene?.folded.has(id) ? { x: area.x, y: area.y, ...group.size } : area
      if (group.fresh) group.at = to
      if (group.fresh || !sameBox(to, group.to)) moved = true
      group.to = to
    }
    const glide = this.#placed && !this.#held && this.#motion !== 'off'
    if (this.#findRoutes(glide ? this.#pace : 0)) moved = true
    if (this.#untouched && !this.#scene?.view) this.#fitAll(this.#pace)
    if (!moved) return
    for (const node of this.#nodes.values()) node.from = node.at
    for (const group of this.#groups.values()) group.from = group.at
    this.#progress = 0
    this.#span = glide ? this.#pace : 0
    this.#pace = TRAVEL
  }

  /** What a link has to go around. */
  #obstacles(): Map<string, Box> {
    const boxes = new Map<string, Box>()
    for (const [id, node] of this.#nodes)
      if (this.#foldedGroup(node) === null) boxes.set(nodeStop(id), { ...node.to, ...node.size })
    for (const [id, { to, size }] of this.#groups)
      boxes.set(groupStop(id), { x: to.x, y: to.y, ...size })
    return boxes
  }

  /** Returns true when any link has to run differently. */
  #findRoutes(span: number): boolean {
    const { route: style = 'square' } = this.#scene ?? {}
    const direction = this.#direction()
    const held = this.#held?.from
    const wanted: RouteLink[] = []
    const pairs = new Map<string, Line[]>()
    const end = (
      node: StageNode,
      folded: string | null,
      port: string | undefined,
      mark: CanvasEnd | undefined,
    ): RouteEnd => {
      const group = folded === null ? undefined : this.#groups.get(folded)
      if (folded !== null && group) return { id: groupStop(folded), box: group.to, away: 2 }
      const row = port === undefined ? undefined : node.rows.get(port)
      return {
        id: nodeStop(node.scene.id),
        box: { ...node.to, ...node.size },
        row,
        side: row === undefined && port !== undefined && isSide(port) ? port : undefined,
        away: mark ? 1 : 4,
      }
    }
    for (const line of this.#lines.values()) {
      const { from, to, fromPort, toPort, ends } = line.link
      const [a, b] = [this.#nodes.get(from), this.#nodes.get(to)]
      line.covered = false
      line.joined = false
      if (!a || !b) {
        line.route = null
        continue
      }
      const [foldedA, foldedB] = [this.#foldedGroup(a), this.#foldedGroup(b)]
      const one = end(a, foldedA, fromPort, ends?.from)
      const other = end(b, foldedB, toPort, ends?.to)
      line.ends = [one.id, other.id]
      if (foldedA !== null && foldedA === foldedB) {
        line.route = null
        continue
      }
      if (foldedA !== null || foldedB !== null) {
        const pair = JSON.stringify([one.id, other.id].sort())
        const known = pairs.get(pair)
        if (known) {
          known.push(line)
          line.joined = true
          line.covered = true
          line.route = null
          continue
        }
        pairs.set(pair, [line])
      }
      // While nodes are dragged only their own links follow. The others make way at the end.
      if (held && !held.has(from) && !held.has(to) && line.route) continue
      wanted.push({ key: line.key, from: one, to: other })
    }
    for (const [first, ...others] of pairs.values()) {
      if (!first || others.length === 0) continue
      first.joined = true
    }
    const rough = held !== undefined && wanted.length > EXACT
    const routes = this.#router.route(wanted, this.#obstacles(), { style, direction, rough })
    let changed = false
    for (const line of this.#lines.values()) {
      const route = routes.get(line.key)
      if (!route) {
        if (!line.route && line.path.length > 0) {
          line.path = []
          changed = true
        }
        continue
      }
      if (samePath(route.path, line.route?.path ?? []) && line.path.length > 0) continue
      const turned = route.path.length !== line.route?.path.length
      line.route = route
      changed = true
      // A dragged link stays with its node, and only a new way around things takes a moment.
      const time = held ? (turned && this.#motion !== 'off' ? 0.18 : 0) : span
      if (time === 0 || line.path.length === 0) {
        if (line.behind && line.t < 1) line.behind = { ...line.behind, target: even(route.path) }
        else line.t = 1
        this.#lay(line)
        continue
      }
      const target = even(route.path)
      const from = even(line.path)
      line.behind = {
        target,
        by: target.map(([x, y], i): Point => {
          const [fx, fy] = from[i] ?? [x, y]
          return [fx - x, fy - y]
        }),
      }
      line.t = 0
      line.span = time
    }
    return changed
  }

  /** Works out the points of a line for this moment. */
  #lay(line: Line): void {
    const { route, behind, t } = line
    if (!route) return
    if (t >= 1 || !behind) {
      line.behind = null
      line.path = route.path
    } else {
      const left = 1 - ease(t)
      line.path = behind.target.map(([x, y], i): Point => {
        const [bx, by] = behind.by[i] ?? [0, 0]
        return [x + bx * left, y + by * left]
      })
    }
    line.box = boundsOf(line.path)
    line.rest = null
    line.live = null
    this.#redraw ||= line.resting
    this.#changed = true
  }

  /** Moves everything on by one frame. Returns true while it is still on its way. */
  #arrive(dt: number, off: boolean): boolean {
    this.#measure()
    this.#settle()
    if (!this.#parts) return false
    let busy = false
    let relabel = false
    for (const line of this.#lines.values()) {
      if (line.t >= 1) continue
      line.t = off || line.span === 0 ? 1 : Math.min(1, line.t + dt / line.span)
      this.#lay(line)
      relabel = true
      busy ||= line.t < 1
    }
    if (this.#progress < 1) {
      this.#progress = off || this.#span === 0 ? 1 : Math.min(1, this.#progress + dt / this.#span)
      const t = this.#progress === 1 ? 1 : ease(this.#progress)
      for (const node of this.#nodes.values()) {
        if (!node.fresh && samePoint(node.at, node.to)) continue
        node.fresh = false
        node.at = mixPoint(node.from, node.to, t)
        node.element.style.transform = `translate(${node.at.x}px, ${node.at.y}px)`
      }
      for (const group of this.#groups.values()) {
        const { area, head } = group
        if (!group.fresh && sameBox(group.at, group.to)) continue
        group.fresh = false
        group.at = mixBox(group.from, group.to, t)
        const { x, y, width, height } = group.at
        area.style.transform = `translate(${x}px, ${y}px)`
        area.style.width = `${width}px`
        area.style.height = `${height}px`
        head.style.transform = `translate(${x}px, ${y}px)`
      }
      relabel = true
      busy ||= this.#progress < 1
    }
    if (relabel) this.#placeLabels()
    if (!this.#placed && this.#nodes.size > 0) {
      this.#placed = true
      this.#parts.root.dataset.placed = ''
    }
    if (relabel) this.#changed = true
    return busy
  }

  #labels(): Iterable<HTMLElement> {
    return this.#parts?.world.querySelectorAll<HTMLElement>('[data-dz-link]') ?? []
  }

  #placeLabels(): void {
    for (const element of this.#labels()) {
      const line = this.#lines.get(element.dataset.dzLink ?? '')
      element.hidden = !line?.route || line.joined
      if (!line || line.path.length === 0) continue
      const track = makeTrack(line.path)
      const { x, y } = spotAt(track, track.length / 2, { x: 0, y: 0, nx: 0, ny: 0 })
      element.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`
    }
  }

  /** Works the places out again, also of nodes that were moved by hand. */
  tidy(): void {
    this.#hand.clear()
    this.#shape = ''
    this.#stale = true
    this.#wish = 'fit'
    this.#wake()
  }

  // The view.

  /** Where the view is going, or where it is. */
  get aim(): CanvasView {
    return this.#way?.to ?? this.#view
  }
  get limits(): ZoomLimits {
    return this.#scene?.limits ?? { min: 0.05, max: 2 }
  }
  /** Everything there is, at the places it is going to. */
  bounds(): Box {
    const boxes: Box[] = []
    for (const node of this.#nodes.values())
      if (this.#foldedGroup(node) === null) boxes.push({ ...node.to, ...node.size })
    for (const group of this.#groups.values()) boxes.push(group.to)
    return union(boxes) ?? EMPTY
  }

  #go(to: CanvasView, span: number): void {
    if (span > 0 && this.#motion !== 'off' && this.#placed)
      this.#way = { from: this.#view, to, t: 0, span }
    else {
      this.#way = null
      this.#view = to
    }
    this.#changed = true
    this.#stir()
    this.#wake()
  }

  /** Goes to a view that nobody has to be told of but the controls, and not while React renders. */
  #obey(view: CanvasView, span: number): void {
    this.#told = view
    this.#go(view, span)
    queueMicrotask(() => this.#tell())
  }

  /** Notes that the view moves, and says where it is once it has stopped. */
  #stir(): void {
    const { root } = this.#parts ?? {}
    if (!this.#placed || !root) return
    this.#moving = true
    setData(root, 'data-moving', true)
    clearTimeout(this.#restTimer)
    this.#restTimer = setTimeout(() => this.#rest(), REST)
  }

  #rest(): void {
    if (this.#way) {
      this.#stir()
      return
    }
    const { root } = this.#parts ?? {}
    if (root) setData(root, 'data-moving', false)
    this.#moving = false
    this.point(this.#under)
    // Drawn for exactly this view, now that there is time.
    if (!sameView(this.#drawn, this.#view)) this.#redraw = true
    this.#changed = true
    this.#wake()
    const asked = this.#asked
    this.#asked = false
    if (!asked && this.#told && sameView(this.#view, this.#told)) return
    this.#told = this.#view
    this.#scene?.onView?.(this.#view)
    this.#tell()
    // An app that keeps the view as it was gets it back.
    this.#recheck = true
  }

  /** Moves the view by pixels of the window. */
  pan(dx: number, dy: number, glide = false): void {
    const { x, y, zoom } = this.aim
    this.#untouched = false
    const next = { x: x + dx / zoom, y: y + dy / zoom, zoom }
    this.#go(keepNear(next, this.#size, this.bounds()), glide ? LOOK / 2 : 0)
  }

  /** `at` is a point of the window that stays where it is. Left out, it is the middle. */
  zoomTo(zoom: number, at?: CanvasPoint, glide = true): void {
    const { width, height } = this.#size
    const held = at ?? { x: width / 2, y: height / 2 }
    this.#untouched = false
    const next = zoomAt(this.aim, this.#size, held, zoom, this.limits)
    this.#go(keepNear(next, this.#size, this.bounds()), glide ? LOOK : 0)
    this.#tell()
  }

  /** Waits for the next frame, so it counts what the app is changing right now. */
  fit(): void {
    this.#wish = 'fit'
    this.#wake()
  }

  /** Shows a node large enough to read, and lights its links. */
  reveal(id: string): void {
    if (!this.#nodes.has(id)) return
    this.#wish = { reveal: id }
    this.#wake()
  }

  /** Moves the view no more than needed to show a stop. */
  bringIntoView(stop: Stop): void {
    const box = this.stops().get(stop)?.box
    if (!box || this.#size.width === 0) return
    const next = intoView(this.aim, this.#size, box)
    if (sameView(next, this.aim)) return
    this.#untouched = false
    this.#go(next, LOOK)
  }

  /** Puts a place of the canvas in the middle. */
  centre({ x, y }: CanvasPoint, glide: boolean): void {
    this.#untouched = false
    const next = { x, y, zoom: this.aim.zoom }
    this.#go(keepNear(next, this.#size, this.bounds()), glide ? LOOK : 0)
  }

  #fitAll(span: number, asked = false): void {
    const { width, height } = this.#size
    const all = this.bounds()
    if (width === 0 || height === 0 || all.width === 0) return
    const next = this.#clear(fitView(all, this.#size, this.limits), all)
    if (sameView(next, this.aim)) return
    if (asked) this.#asked = true
    this.#obey(next, span)
  }

  /** Moves everything up when controls or the small map would cover a node. */
  #clear(view: CanvasView, all: Box): CanvasView {
    const { root } = this.#parts ?? {}
    const { width, height } = this.#size
    const covers = [...(root?.querySelectorAll<HTMLElement>('[data-dz-over] > *') ?? [])].map(
      ({ offsetLeft, offsetTop, offsetWidth, offsetHeight }): Box => ({
        x: view.x + (offsetLeft - width / 2) / view.zoom,
        y: view.y + (offsetTop - height / 2) / view.zoom,
        width: offsetWidth / view.zoom,
        height: offsetHeight / view.zoom,
      }),
    )
    const nodes = [...this.#nodes.values()].map(({ to, size }) => ({ ...to, ...size }))
    const covered = covers.filter((cover) => nodes.some((node) => overlaps(node, cover)))
    if (covered.length === 0) return view
    const lost = Math.max(...covered.map((cover) => cover.height * view.zoom)) + 12
    const { x, y, zoom } = fitView(all, { width, height: height - lost }, this.limits)
    return { x, y: y + lost / 2 / zoom, zoom }
  }

  #fitRoom(): void {
    const { root, rest } = this.#parts ?? {}
    if (!root || !rest) return
    const { clientWidth: width, clientHeight: height } = root
    if (sameSize({ width, height }, this.#size)) return
    // The first size decides the shape of what is arranged. A window that is resized does not.
    if (this.#size.width === 0) this.#shape = ''
    this.#stale = true
    this.#size = { width, height }
    rest.style.width = `${Math.round(width * (1 + 2 * MARGIN))}px`
    rest.style.height = `${Math.round(height * (1 + 2 * MARGIN))}px`
    if (this.#untouched && !this.#scene?.view) this.#fitAll(0)
    this.#changed = true
    this.#redraw = true
    this.#wake()
  }

  #fulfil(): void {
    const wish = this.#wish
    this.#wish = null
    if (wish === 'fit') {
      this.#fitAll(LOOK, true)
      // It goes on showing everything until someone moves it, also when nodes are on their way.
      this.#untouched = true
    } else if (wish) {
      const node = this.#nodes.get(wish.reveal)
      if (!node) return
      const box = { ...node.to, ...node.size }
      const most = fitView(box, this.#size, this.limits).zoom
      const zoom = Math.min(Math.max(this.aim.zoom, 0.85), most)
      this.#untouched = false
      this.#revealed = nodeStop(wish.reveal)
      this.#pointed = this.#under = null
      this.#light()
      this.#go({ ...middle(box), zoom }, LOOK * 1.4)
      this.#tell()
    }
  }

  // Moving nodes.

  /** Takes nodes in hand. They follow `drag` without React hearing about it. */
  grab(ids: readonly string[], lead: string): boolean {
    const from = new Map(
      ids.flatMap((id): [string, CanvasPoint][] => {
        const node = this.#nodes.get(id)
        return node ? [[id, node.at]] : []
      }),
    )
    if (!this.#scene?.movable || !from.has(lead)) return false
    this.#held = { from, lead, by: NOWHERE }
    this.#untouched = false
    for (const id of from.keys()) this.#nodes.get(id)?.element.setAttribute('data-held', '')
    return true
  }

  /** By pixels of the window, since they were taken. */
  drag(dx: number, dy: number): void {
    const held = this.#held
    const start = held?.from.get(held.lead)
    if (!held || !start) return
    const { zoom } = this.#view
    const to = this.#snapped({ x: start.x + dx / zoom, y: start.y + dy / zoom })
    held.by = { x: to.x - start.x, y: to.y - start.y }
    this.#stale = true
    this.#wake()
  }

  #snapped({ x, y }: CanvasPoint): CanvasPoint {
    const step = this.#scene?.snap || 1
    return { x: Math.round(x / step) * step, y: Math.round(y / step) * step }
  }

  /** Lets go. Nodes whose place belongs to the app go back, unless it takes the new one. */
  drop(keep: boolean): void {
    const held = this.#held
    if (!held) return
    this.#held = null
    const places = [...held.from].map(([id, { x, y }]) => ({
      id,
      x: x + held.by.x,
      y: y + held.by.y,
    }))
    for (const { id } of places) this.#nodes.get(id)?.element.removeAttribute('data-held')
    this.#stale = true
    this.#pace = 0.25
    if (keep) this.#report(places)
    this.#wake()
  }

  #report(places: CanvasPlace[]): void {
    for (const { id, x, y } of places) {
      const { scene } = this.#nodes.get(id) ?? {}
      if (scene && !givenTo(scene)) this.#hand.set(id, { x, y })
    }
    this.#stale = true
    this.#scene?.onMove?.(places)
  }

  /** Moves nodes by steps, for the arrow keys. Returns where the first one goes. */
  nudge(ids: readonly string[], dx: number, dy: number): CanvasPoint | null {
    if (!this.#scene?.movable) return null
    const step = this.#scene.snap || 16
    const places = ids.flatMap((id) => {
      const node = this.#nodes.get(id)
      if (!node) return []
      return [{ id, ...this.#snapped({ x: node.to.x + dx * step, y: node.to.y + dy * step }) }]
    })
    const [first] = places
    if (!first) return null
    this.#pace = 0.12
    this.#untouched = false
    this.#report(places)
    this.#wake()
    return first
  }

  // Pointing and focus.

  /** Everything the arrow keys can go to. What is in a folded group is not there. */
  stops(): Map<Stop, { box: Box; element: HTMLElement }> {
    const stops = new Map<Stop, { box: Box; element: HTMLElement }>()
    for (const [id, { to, size, head }] of this.#groups)
      stops.set(groupStop(id), { box: { x: to.x, y: to.y, ...size }, element: head })
    for (const [id, node] of this.#nodes) {
      if (this.#foldedGroup(node) !== null) continue
      stops.set(nodeStop(id), { box: { ...node.to, ...node.size }, element: node.element })
    }
    return stops
  }

  membersOf(group: string): string[] {
    return [...this.#nodes].filter(([, { scene }]) => scene.group === group).map(([id]) => id)
  }

  point(stop: Stop | null): void {
    this.#under = stop
    if (this.#moving || stop === this.#pointed) return
    this.#pointed = stop
    this.#light()
  }

  focus(stop: Stop | null): void {
    this.#focused = stop
    if (stop) this.#revealed = null
    this.#light()
  }

  /** Forgets the node that `reveal` lit. */
  calm(): void {
    this.#revealed = null
    this.#light()
  }

  /** Lights the links of what is pointed at or chosen, and lets everything else step back. */
  #light(): void {
    const { selected = [], highlighted } = this.#scene ?? {}
    // What someone looks at now comes first, then what they search for, then an older choice.
    const active = this.#pointed ?? this.#focused ?? this.#revealed
    const here = selected.filter((id) => this.#nodes.has(id))
    const chosen = highlighted || here.length === 0 ? null : here.map(nodeStop)
    const stops = active ? [active] : chosen
    const about = new Set(stops ?? highlighted?.map(nodeStop))
    // The name of a group stands for all that is in it.
    for (const id of this.#groups.keys())
      if (about.has(groupStop(id)))
        for (const member of this.membersOf(id)) about.add(nodeStop(member))
    const lines = [...this.#lines.values()].filter(({ ends: [a, b], route, covered }) => {
      if (!route || covered || about.size === 0) return false
      // Among search results only what joins two of them is worth a light.
      return stops ? about.has(a) || about.has(b) : about.has(a) && about.has(b)
    })
    const calls = stops !== null || highlighted !== undefined
    const lookOf = ({ key, link, wire }: Line) => JSON.stringify([key, link.signal, wire.color])
    const lighting = calls ? JSON.stringify([[...about], lines.map(lookOf)]) : ''
    if (lighting === this.#lighting) return
    this.#lighting = lighting

    const before = this.#lit
    this.#lit = new Map()
    const near = new Set(about)
    for (const line of lines) {
      for (const stop of line.ends) near.add(stop)
      const known = before.get(line.key)
      const look = lookOf(line)
      if (known?.line === line && known.look === look) {
        this.#lit.set(line.key, known)
        continue
      }
      const { signal = 'idle' } = line.link
      const wire = new Wire({ ...WIRE })
      wire.color = line.wire.color
      wire.phase = line.wire.phase
      wire.rate = 1 / RUN
      if (TROUBLE.includes(signal)) wire.show(signal)
      else {
        wire.show('lit')
        // Work goes on under the light.
        wire.set({ flow: line.wire.target.flow })
        wire.essential = line.wire.essential
      }
      this.#lit.set(line.key, { line, wire, look })
    }
    const { root } = this.#parts ?? {}
    if (!root) return
    setData(root, 'data-active', calls)
    for (const [id, { element }] of this.#nodes)
      setData(element, 'data-near', calls && near.has(nodeStop(id)))
    for (const [id, { head, area }] of this.#groups) {
      const inside = this.membersOf(id).some((member) => near.has(nodeStop(member)))
      for (const element of [head, area])
        setData(element, 'data-near', calls && (inside || near.has(groupStop(id))))
    }
    for (const label of this.#labels())
      setData(label, 'data-near', this.#lit.has(label.dataset.dzLink ?? ''))
    this.#changed = true
    this.#wake()
  }

  // Drawing.

  #step(dt: number, motion: Motion): boolean {
    const off = motion === 'off'
    let busy = this.#arrive(dt, off)
    if (this.#recheck) {
      this.#recheck = false
      const { view } = this.#scene ?? {}
      if (view && !sameView(view, this.aim)) this.#obey(view, LOOK)
    }
    if (this.#wish) this.#fulfil()
    const way = this.#way
    if (way) {
      way.t = off ? 1 : Math.min(1, way.t + dt / way.span)
      this.#view = betweenViews(way.from, way.to, ease(way.t))
      if (way.t === 1) this.#way = null
      else busy = true
      this.#changed = true
    }
    const dim = this.#lighting ? 1 : 0
    if (this.#dim !== dim) {
      const left = dim - this.#dim
      this.#dim = off || Math.abs(left) < 0.02 ? dim : this.#dim + left * (1 - Math.exp(-dt * 12))
      busy = true
    }
    this.#sort()
    if (this.#changed) this.#show()
    return busy
  }

  /** Decides which canvas each link is drawn on. */
  #sort(): void {
    for (const line of this.#lines.values()) {
      const { value, target, head, age } = line.wire
      const still =
        line.t >= 1 &&
        head === 0 &&
        value.weave === 0 &&
        target.weave === 0 &&
        value.lit === target.lit &&
        value.bright === target.bright &&
        value.snap === target.snap &&
        (value.snap === 0 || age >= SETTLED) &&
        !this.#held?.from.has(line.link.from) &&
        !this.#held?.from.has(line.link.to)
      if (still === line.resting) continue
      line.resting = still
      this.#redraw = true
      this.#changed = true
    }
  }

  /** Applies the view to the page, and picks what is drawn. */
  #show(): void {
    this.#changed = false
    if (!this.#parts || this.#size.width === 0) return
    const { root, world, ground, rest } = this.#parts
    const { x, y, zoom } = this.#view
    const { width, height } = this.#size
    const [left, top] = this.#shift(this.#view)
    const move = `translate3d(${left}px, ${top}px, 0) scale(${zoom})`
    world.style.transform = move
    ground.style.transform = move
    const detail = zoom >= FAR.full ? 'full' : zoom >= FAR.names ? 'names' : 'blocks'
    if (root.dataset.detail !== detail) root.dataset.detail = detail
    // In steps, so that a zoom does not lay out every name in every frame.
    const far = zoom >= FAR.full ? 1 : 2 ** (Math.round(Math.log2(FAR.full / zoom) * 3) / 3)
    const value = far.toFixed(2)
    if (root.style.getPropertyValue('--dz-canvas-far') !== value)
      root.style.setProperty('--dz-canvas-far', value)

    // Links at rest were drawn a little further than the window, so most of the time their picture
    // only has to move with the view.
    const [mx, my] = [width * MARGIN, height * MARGIN]
    const fits = (scale: number, start: number, end: number) =>
      scale > 0.72 && scale < 1.4 && start <= 0.5 && end <= 0.5
    const placeRest = () => {
      const scale = zoom / this.#drawn.zoom
      const [dx, dy] = this.#shift(this.#drawn)
      const [tx, ty] = [left - (dx + mx) * scale, top - (dy + my) * scale]
      rest.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${scale})`
      return (
        fits(scale, tx, width - tx - width * (1 + 2 * MARGIN) * scale) &&
        fits(scale, ty, height - ty - height * (1 + 2 * MARGIN) * scale)
      )
    }
    if (!placeRest()) this.#redraw = true
    const window = (more: number): Box => ({
      x: x - (width / 2) * (more / zoom),
      y: y - (height / 2) * (more / zoom),
      width: width * (more / zoom),
      height: height * (more / zoom),
    })
    const visible = ({ route, covered, box }: Line, seen: Box) =>
      route !== null && !covered && touches(box, seen)

    if (this.#redraw) {
      this.#redraw = false
      this.#drawn = this.#view
      placeRest()
      this.#restWires.length = 0
      this.#restWires.push(this.#start)
      const seen = window(1 + 2 * MARGIN + 0.05)
      for (const line of this.#lines.values()) {
        if (!line.resting || !visible(line, seen)) continue
        this.#restWires.push(line.wire)
        this.#lineOf.set(line.wire, { line, lit: false })
      }
      this.#boards?.rest.wake()
    }

    const wires = this.#liveWires
    wires.length = 0
    wires.push(this.#start)
    const seen = window(1.05)
    for (const line of this.#lines.values()) {
      if (!visible(line, seen)) continue
      if (line.resting && line.wire.target.flow === 0 && line.wire.value.flow === 0) continue
      this.#lineOf.set(line.wire, { line, lit: false })
      line.wire.track = this.#trace(line, 'live', zoom)
      wires.push(line.wire)
    }
    if (wires.length > 1) wires.push(this.#veil)
    for (const { line, wire } of this.#lit.values()) {
      if (!visible(line, seen)) continue
      this.#lineOf.set(wire, { line, lit: true })
      wire.track = this.#trace(line, 'live', zoom)
      wires.push(wire)
    }
    for (const follower of this.#followers) follower()
  }

  /** Where the corner of the world lies in the window, on whole pixels of the screen. */
  #shift({ x, y, zoom }: CanvasView): Point {
    const ratio = globalThis.devicePixelRatio || 1
    const snap = (n: number) => Math.round(n * ratio) / ratio
    return [snap(this.#size.width / 2 - x * zoom), snap(this.#size.height / 2 - y * zoom)]
  }

  /** Lines keep their thickness when the canvas is zoomed, so they are made anew for every zoom. */
  #trace(line: Line, layer: 'rest' | 'live', zoom: number): Track {
    const known = line[layer]
    if (known?.zoom === zoom) return known.track
    const track = makeTrack(line.path.map(([x, y]): Point => [x * zoom, y * zoom]))
    line[layer] = { zoom, track }
    return track
  }

  #dress({ options }: Wire, { link }: Line, zoom: number, plain: boolean): void {
    options.strands = plain || zoom < COARSE ? 1 : STRANDS[link.kind ?? 'strong']
    options.weight = WEIGHT * clamp(Math.sqrt(zoom), 0.7, 1.15)
    options.swell = SWELL * clamp(zoom, 0.3, 1.3)
  }

  readonly #paintRest: Painter = (ctx, wire, palette) => {
    const { zoom } = this.#drawn
    if (wire === this.#start) {
      const [left, top] = this.#shift(this.#drawn)
      ctx.translate(left + this.#size.width * MARGIN, top + this.#size.height * MARGIN)
      return
    }
    const { line } = this.#lineOf.get(wire) ?? {}
    if (!line) return
    const { track, value } = wire
    const { flow } = value
    this.#dress(wire, line, zoom, false)
    wire.track = this.#trace(line, 'rest', zoom)
    // The light that runs along it is on the other canvas.
    value.flow = 0
    stipple(ctx, wire, palette)
    value.flow = flow
    wire.track = track
    this.#paintEnds(ctx, line, zoom, palette.solid(wire.color ?? 'ink'), 0.5)
  }

  readonly #paintLive: Painter = (ctx, wire, palette) => {
    const { zoom } = this.#view
    if (wire === this.#start) {
      ctx.translate(...this.#shift(this.#view))
      return
    }
    if (wire === this.#veil) {
      if (this.#dim === 0) return
      const [x, y] = this.#shift(this.#view)
      ctx.globalCompositeOperation = 'destination-out'
      ctx.globalAlpha = DIM * this.#dim
      ctx.fillRect(-x, -y, this.#size.width, this.#size.height)
      ctx.globalCompositeOperation = 'source-over'
      return
    }
    const { line, lit } = this.#lineOf.get(wire) ?? {}
    if (!line) return
    if (line.resting && !lit) {
      drawTraffic(ctx, wire, palette)
      return
    }
    this.#dress(wire, line, zoom, !lit && this.#liveWires.length > MANY)
    stipple(ctx, wire, palette)
    const color = palette.solid(wire.target.lit > 0 ? wire.light : (wire.color ?? 'ink'))
    this.#paintEnds(ctx, line, zoom, color, lit ? Math.max(0.5, wire.value.lit) : 0.5)
  }

  #paintEnds(
    ctx: CanvasRenderingContext2D,
    { route, path, link, joined }: Line,
    zoom: number,
    color: string,
    alpha: number,
  ): void {
    const { from, to } = link.ends ?? {}
    const [first, last] = [path[0], path.at(-1)]
    if (!route || joined || zoom < COARSE || !first || !last) return
    ctx.strokeStyle = ctx.fillStyle = color
    ctx.globalAlpha = alpha
    ctx.lineWidth = 1.25 * clamp(zoom, 0.75, 1.2)
    if (from) drawEnd(ctx, from, { x: first[0], y: first[1], side: route.from.side }, zoom)
    if (to) drawEnd(ctx, to, { x: last[0], y: last[1], side: route.to.side }, zoom)
  }

  // For a small map beside the canvas.

  /** Calls back whenever places or the view change, in the same frame. */
  follow(follower: () => void): () => void {
    this.#followers.add(follower)
    follower()
    return () => {
      this.#followers.delete(follower)
    }
  }

  /** What is there now, and the part of it that the window shows. */
  overview() {
    const { x, y, zoom } = this.#view
    const [width, height] = [this.#size.width / zoom, this.#size.height / zoom]
    return {
      nodes: [...this.#nodes.values()]
        .filter((node) => this.#foldedGroup(node) === null)
        .map(({ at, size, element }) => ({
          ...at,
          ...size,
          near: element.hasAttribute('data-near'),
        })),
      shown: { x: x - width / 2, y: y - height / 2, width, height },
      /** Changes only when something but the view does. */
      still: this.#progress === 1 && !this.#held,
    }
  }

  nodes(): CanvasNodeBox[] {
    return [...this.#nodes].map(([id, { to, size }]) => ({ id, ...to, ...size }))
  }
}
