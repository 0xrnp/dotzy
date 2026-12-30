import { Board } from '../engine/board'
import { makeTrack, type Point, spotAt, type Track } from '../engine/geometry'
import { type Motion, Wire, type WireOptions } from '../engine/wire'
import { between, type Size, swing } from './geometry'
import type { LinkLook } from './marks'

/** Seconds a part takes to reach its new place. */
const GLIDE = 0.6
/** Seconds a new wire takes to draw itself. */
const GROW = 0.45
/** Seconds the light takes to run along a whole wire. */
const RUN = 0.45
/** Room that stays visible beside the part a step is about. */
const MARGIN = 24
/** The same as in a `WireGraph`, so every picture of connected things looks like one family. */
const WIRE: Partial<WireOptions> = {
  weight: 1.25,
  taper: true,
  swell: 1.9,
  sag: 13,
  gap: 9,
  every: 100,
  glow: 22,
  sparks: 1,
}

export interface Sizes {
  node: (id: string) => Size
  label: (key: string) => Size
}

/** Where everything goes. Points are the middles of nodes and labels. */
export interface Plan {
  width: number
  height: number
  nodes: ReadonlyMap<string, Point>
  paths: ReadonlyMap<string, readonly Point[]>
  /** A label without a place here goes to the middle of its wire. */
  labels?: ReadonlyMap<string, Point> | undefined
}

export type Place = (sizes: Sizes, room: number) => Plan

export interface StageLink {
  /** The wire with the same key in the next scene is the same wire, and glides to its new ends. */
  key: string
  from: string
  to: string
  look: LinkLook
}

export interface Scene {
  place: Place
  nodes: ReadonlyMap<string, HTMLElement>
  labels: ReadonlyMap<string, HTMLElement>
  heads: ReadonlyMap<string, HTMLElement>
  links: readonly StageLink[]
  /** Nodes that must be in view, by scrolling the picture sideways. */
  focus: readonly string[]
}

export interface StageParts {
  /** The box that scrolls sideways. */
  view: HTMLElement
  /** Holds everything, and is as large as the drawing. */
  sheet: HTMLElement
  canvas: HTMLCanvasElement
}

interface Part {
  element: HTMLElement
  from: Point
  /** Null until it is placed for the first time. */
  at: Point | null
  to: Point
}

interface Line {
  wire: Wire
  link: StageLink
  /** Where it was when the glide began, with as many points as `to`. */
  from: readonly Point[]
  /** All of it, also while only the first part is drawn. */
  at: Track
  to: Track
  grown: number
  shown: LinkLook | null
  waiting: boolean
  /** It leaves the same node for another one, so it turns around that node. */
  swings: boolean
}

const NOTHING = makeTrack([])
const EMPTY: Plan = { width: 0, height: 0, nodes: new Map(), paths: new Map() }
const ease = (t: number) => 1 - (1 - t) ** 3

/** `count` points at even distances along the first `share` of a track. */
function sample(track: Track, count: number, share = 1): Point[] {
  const spot = { x: 0, y: 0, nx: 0, ny: 0 }
  return Array.from({ length: count }, (_, i): Point => {
    spotAt(track, (track.length * share * i) / Math.max(1, count - 1), spot)
    return [spot.x, spot.y]
  })
}

/** A wire that now runs the other way starts from the same place, and does not turn around. */
const follow = ({ at, link }: Pick<Line, 'at' | 'link'>, { from, to }: StageLink): Track =>
  at !== NOTHING && link.from === to && link.to === from
    ? { ...at, points: at.points.toReversed() }
    : at
const samePoint = (a: Point | undefined, b: Point | undefined) =>
  a?.[0] === b?.[0] && a?.[1] === b?.[1]
const samePoints = (a: ReadonlyMap<string, Point>, b: ReadonlyMap<string, Point>) =>
  a.size === b.size && [...a].every(([key, point]) => samePoint(point, b.get(key)))
const samePaths = (a: Plan['paths'], b: Plan['paths']) =>
  a.size === b.size &&
  [...a].every(([key, path]) => {
    const other = b.get(key)
    return other?.length === path.length && path.every((point, i) => samePoint(point, other[i]))
  })
const samePlan = (a: Plan, b: Plan) =>
  a.width === b.width &&
  a.height === b.height &&
  samePoints(a.nodes, b.nodes) &&
  samePoints(a.labels ?? new Map(), b.labels ?? new Map()) &&
  samePaths(a.paths, b.paths)

/** Puts nodes, labels and wires in their places, and moves them in one step when those change. */
export class Stage {
  readonly #parts: StageParts
  readonly #board: Board
  readonly #room = new ResizeObserver(() => this.#fitRoom())
  readonly #text = new ResizeObserver(() => this.#fitText())
  readonly #nodes = new Map<string, Part>()
  readonly #labels = new Map<string, Part>()
  #heads: Scene['heads'] = new Map()
  #lines = new Map<string, Line>()
  #place: Place = () => EMPTY
  #plan = EMPTY
  #focus = ''
  #motion: Motion
  /** Share of the glide that is behind us. */
  #progress = 1
  #available = 0
  #request = 0
  /** As the board has them. */
  #wires: readonly Wire[] = []

  constructor(parts: StageParts, motion: Motion) {
    this.#parts = parts
    this.#motion = motion
    this.#board = new Board(parts.canvas, {
      wires: [],
      motion,
      tracks: () => [...this.#lines.values()].map(({ wire }) => wire.track ?? NOTHING),
      onStep: (dt, now) => this.#move(dt, now),
    })
    this.#room.observe(parts.view)
  }

  setMotion(motion: Motion): void {
    this.#motion = motion
    this.#board.update({ motion })
  }

  refresh(revision: string): void {
    this.#board.refresh(revision)
  }

  /** Takes the next scene. What was here already glides from where it is now. */
  show(scene: Scene): void {
    const nodes = this.#keep(this.#nodes, scene.nodes)
    const labels = this.#keep(this.#labels, scene.labels)
    if (nodes || labels) {
      this.#text.disconnect()
      for (const element of [...scene.nodes.values(), ...scene.labels.values()])
        this.#text.observe(element)
    }
    this.#heads = scene.heads
    this.#place = scene.place
    const lines = this.#join(scene.links)
    this.#arrange(true, nodes || labels || lines)
    const wires = [...this.#lines.values()].map(({ wire }) => wire)
    // The board finds the path of a wire by its place in the list, so another order counts too.
    if (lines || wires.some((wire, i) => wire !== this.#wires[i])) this.#board.update({ wires })
    this.#wires = wires
    for (const line of this.#lines.values()) this.#light(line)
    this.#board.wake()

    const focus = scene.focus.join('\n')
    if (focus !== this.#focus) this.#reveal(scene.focus)
    this.#focus = focus
  }

  destroy(): void {
    this.#board.destroy()
    this.#room.disconnect()
    this.#text.disconnect()
    cancelAnimationFrame(this.#request)
  }

  /** Returns true when an element is new or gone. */
  #keep(parts: Map<string, Part>, elements: ReadonlyMap<string, HTMLElement>): boolean {
    let changed = false
    for (const key of parts.keys()) {
      if (elements.has(key)) continue
      parts.delete(key)
      changed = true
    }
    for (const [key, element] of elements) {
      const part = parts.get(key)
      if (part?.element === element) continue
      changed = true
      if (part) part.element = element
      else parts.set(key, { element, from: [0, 0], at: null, to: [0, 0] })
    }
    return changed
  }

  /** Returns true when a wire is new or gone. */
  #join(links: readonly StageLink[]): boolean {
    const lines = new Map<string, Line>()
    const fresh: StageLink[] = []
    for (const link of links) {
      const line = this.#lines.get(link.key)
      if (line) {
        const at = follow(line, link)
        const { from, to } = line.link
        const swings = from === link.from ? to !== link.to || line.swings : false
        lines.set(link.key, { ...line, link, at, swings })
      } else fresh.push(link)
    }
    const gone = [...this.#lines].filter(([key]) => !lines.has(key)).map(([, line]) => line)
    for (const link of fresh) {
      // When parent and child change places, the wire between them stays.
      const at = gone.findIndex(
        ({ link: old }) =>
          (old.from === link.from && old.to === link.to) ||
          (old.from === link.to && old.to === link.from),
      )
      const [old] = at < 0 ? [] : gone.splice(at, 1)
      if (old) {
        lines.set(link.key, { ...old, link, at: follow(old, link) })
        continue
      }
      const wire = new Wire(WIRE)
      // Spread, so the traffic of neighbours does not march in step.
      wire.phase = (lines.size * 0.618) % 1
      lines.set(link.key, {
        wire,
        link,
        from: [],
        at: NOTHING,
        to: NOTHING,
        grown: 0,
        shown: null,
        waiting: false,
        swings: false,
      })
    }
    this.#lines = lines
    return fresh.length > 0 || gone.length > 0
  }

  #light(line: Line): void {
    const { wire, shown } = line
    const { look } = line.link
    line.shown = look
    wire.options.strands = look.strands
    wire.color = look.color
    if (
      shown?.signal === look.signal &&
      shown.value === look.value &&
      shown.past === look.past &&
      shown.after === look.after &&
      shown.turn === look.turn
    )
      return
    // The light starts again, also on a wire that is still lit from an earlier step.
    if (shown && (shown.turn !== look.turn || (shown.past && look.signal === 'lit' && !look.past)))
      wire.jump({ lit: 0, snap: 0, bright: 1 })
    wire.rate = 1 / RUN
    wire.show(look.signal, look.value)
    line.waiting = look.after !== undefined
    if (look.past) {
      wire.tone = 'ink'
      wire.set({ bright: 0.5 })
    }
  }

  #sizes(): Sizes {
    const read = (parts: ReadonlyMap<string, Part>) => (key: string) => {
      const element = parts.get(key)?.element
      return { width: element?.offsetWidth ?? 0, height: element?.offsetHeight ?? 0 }
    }
    return { node: read(this.#nodes), label: read(this.#labels) }
  }

  /** While someone resizes the window a glide would always be late, so this jumps. */
  #fitRoom(): void {
    if (this.#parts.view.clientWidth === this.#available) return
    this.#arrange(false)
    this.#board.layout()
  }

  /** Text changes size when a font loads or an app renames something. */
  #fitText(): void {
    cancelAnimationFrame(this.#request)
    // Waits a frame, because resizing the canvas here would be a resize observer loop.
    this.#request = requestAnimationFrame(() => {
      this.#arrange(true)
      this.#board.wake()
    })
  }

  #arrange(glide: boolean, force = false): void {
    const { view, sheet, canvas } = this.#parts
    this.#available = view.clientWidth
    const { paddingLeft, paddingRight } = getComputedStyle(view)
    const padding = (Number.parseFloat(paddingLeft) || 0) + (Number.parseFloat(paddingRight) || 0)
    const plan = this.#place(this.#sizes(), Math.max(0, this.#available - padding))
    if (!force && samePlan(plan, this.#plan)) return
    this.#plan = plan
    const { width, height } = plan

    for (const [id, part] of this.#nodes) {
      part.to = plan.nodes.get(id) ?? [0, 0]
      part.from = part.at ?? part.to
    }
    const behind = (id: string): Point => {
      const part = this.#nodes.get(id)
      return part ? [part.from[0] - part.to[0], part.from[1] - part.to[1]] : [0, 0]
    }
    for (const [key, line] of this.#lines) {
      line.to = makeTrack(plan.paths.get(key) ?? [])
      const { points } = line.to
      if (line.at !== NOTHING) {
        line.from = sample(line.at, points.length)
        continue
      }
      // A new wire starts where its nodes are now, and arrives together with them.
      const [start, end] = [behind(line.link.from), behind(line.link.to)]
      line.from = points.map(([x, y], i): Point => {
        const [dx, dy] = between(start, end, i / (points.length - 1))
        return [x + dx, y + dy]
      })
    }
    for (const [key, part] of this.#labels) {
      const track = this.#lines.get(key)?.to ?? NOTHING
      const spot = spotAt(track, track.length / 2, { x: 0, y: 0, nx: 0, ny: 0 })
      part.to = plan.labels?.get(key) ?? [spot.x, spot.y]
      part.from = part.at ?? part.to
    }

    // Until the glide ends the drawing must cover the old places as well as the new ones.
    canvas.style.width = `${glide ? Math.max(width, canvas.clientWidth) : width}px`
    canvas.style.height = `${glide ? Math.max(height, canvas.clientHeight) : height}px`
    sheet.style.width = `${width}px`
    sheet.style.height = `${height}px`
    sheet.dataset.placed = ''

    this.#progress = 0
    this.#move(0, glide ? this.#motion : 'off')
  }

  /** Scrolls the picture sideways, and only as far as needed. Never scrolls the page. */
  #reveal(ids: readonly string[]): void {
    const { view } = this.#parts
    const { node } = this.#sizes()
    const edges = ids.flatMap((id) => {
      const x = this.#plan.nodes.get(id)?.[0]
      return x === undefined ? [] : [x - node(id).width / 2, x + node(id).width / 2]
    })
    if (edges.length > 0) reveal(view, Math.min(...edges), Math.max(...edges), this.#motion)
  }

  /** Advances the glide and the new wires. Returns true while more frames are needed. */
  #move(dt: number, motion: Motion): boolean {
    const off = motion === 'off'
    const gliding = this.#progress < 1
    if (gliding) this.#progress = off ? 1 : Math.min(1, this.#progress + dt / GLIDE)
    const t = ease(this.#progress)

    if (gliding) {
      for (const part of [...this.#nodes.values(), ...this.#labels.values()]) {
        const [x, y] = between(part.from, part.to, t)
        part.at = [x, y]
        part.element.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`
      }
    }
    let busy = this.#progress < 1
    for (const [key, line] of this.#lines) {
      const { wire } = line
      if (gliding) {
        // Points and nodes move by the same share, so a wire never leaves its nodes.
        line.at = t === 1 ? line.to : makeTrack(this.#between(line, t))
      }
      const growing = line.grown < 1
      if (growing) line.grown = off ? 1 : Math.min(1, line.grown + dt / GROW)
      if (line.grown < 1) {
        busy = true
        const share = ease(line.grown)
        const count = Math.max(2, Math.ceil(line.at.points.length * share))
        wire.track = makeTrack(sample(line.at, count, share))
      } else if (gliding || growing) wire.track = line.at
      if (gliding || growing) this.#point(key, wire.track)
      if (line.waiting && line.grown === 1 && !wire.running && line.shown?.after) {
        line.waiting = false
        wire.show(line.shown.after, line.shown.value)
        if (off) wire.jump()
        busy = true
      }
    }

    if (gliding && this.#progress === 1) {
      for (const line of this.#lines.values()) line.swings = false
      const { sheet, canvas } = this.#parts
      canvas.style.width = sheet.style.width
      canvas.style.height = sheet.style.height
    }
    return busy
  }

  /** The points of a wire on its way to its new place. */
  #between({ from, to, link, swings }: Line, t: number): Point[] {
    const node = swings ? this.#nodes.get(link.from) : undefined
    if (!node?.at) return to.points.map((point, i) => between(from[i] ?? point, point, t))
    const seen = (points: readonly Point[], [x, y]: Point) =>
      points.map(([px, py]): Point => [px - x, py - y])
    const [x, y] = node.at
    return swing(seen(from, node.from), seen(to.points, node.to), t).map(([px, py]) => [
      px + x,
      py + y,
    ])
  }

  /** Turns the arrow head the way its wire arrives. */
  #point(key: string, track: Track | null): void {
    const head = this.#heads.get(key)
    if (!head || !track) return
    const spot = spotAt(track, track.length - 5, { x: 0, y: 0, nx: 0, ny: 0 })
    const [x, y] = track.points.at(-1) ?? [0, 0]
    const angle = Math.atan2(y - spot.y, x - spot.x)
    head.style.transform = `translate(${x}px, ${y}px) rotate(${angle}rad) translate(-100%, -50%)`
  }
}

/** Scrolls a box sideways until `left` to `right` is in view. */
export function reveal(view: HTMLElement, left: number, right: number, motion: Motion): void {
  const { scrollLeft, clientWidth, scrollWidth } = view
  if (scrollWidth <= clientWidth) return
  const seen = left >= scrollLeft + MARGIN && right <= scrollLeft + clientWidth - MARGIN
  if (seen) return
  view.scrollTo({
    left: (left + right - clientWidth) / 2,
    behavior: motion === 'off' ? 'instant' : 'smooth',
  })
}
