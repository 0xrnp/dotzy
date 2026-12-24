import { Board } from '../engine/board'
import { makeTrack, type Point, spotAt, type Track } from '../engine/geometry'
import type { Signal } from '../engine/signal'
import { type Motion, type Tone, Wire, type WireOptions } from '../engine/wire'
import { type Arrangement, place } from './layout'

/** Seconds a name takes to reach its new place. */
const GLIDE = 0.6
/** Seconds a new wire takes to draw itself. */
const GROW = 0.65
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

export interface LinkState {
  strands: WireOptions['strands']
  signal: Signal
  value: number | undefined
  rate: number
  color: Tone | undefined
}

interface Name {
  element: HTMLElement
  from: Point
  /** Null until it is placed for the first time. */
  at: Point | null
  to: Point
}

interface Line {
  wire: Wire
  /** Where it was when the glide began, with as many points as `to`. */
  from: readonly Point[]
  /** All of it, also while only the first part is drawn. */
  at: Track
  to: Track
  grown: number
  shown: LinkState | null
}

const NOTHING = makeTrack([])
const ease = (t: number) => 1 - (1 - t) ** 3
const between = ([ax, ay]: Point, [bx, by]: Point, t: number): Point => [
  ax + (bx - ax) * t,
  ay + (by - ay) * t,
]

/** `count` points at even distances along the first `share` of a track. */
function sample(track: Track, count: number, share = 1): Point[] {
  const spot = { x: 0, y: 0, nx: 0, ny: 0 }
  return Array.from({ length: count }, (_, i): Point => {
    spotAt(track, (track.length * share * i) / Math.max(1, count - 1), spot)
    return [spot.x, spot.y]
  })
}

export interface StageParts {
  /** The box that scrolls sideways. */
  view: HTMLElement
  /** Holds the names, and is as large as the drawing. */
  sheet: HTMLElement
  canvas: HTMLCanvasElement
}

/** Puts names and wires in their places, and moves both in one step when those change. */
export class Stage {
  readonly #parts: StageParts
  readonly #board: Board
  readonly #room = new ResizeObserver(() => this.#fitRoom())
  readonly #text = new ResizeObserver(() => this.#fitText())
  readonly #names = new Map<string, Name>()
  #lines = new Map<string, Line>()
  #arrangement: Arrangement = { columns: [], routes: [], skipped: [] }
  #motion: Motion
  /** Share of the glide that is behind us. */
  #progress = 1
  #available = 0
  #widths = new Map<string, number>()
  #request = 0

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

  /** Takes a new arrangement. Names and wires that were here already glide to their new places. */
  arrange(arrangement: Arrangement, elements: ReadonlyMap<string, HTMLElement>): void {
    this.#arrangement = arrangement
    for (const id of this.#names.keys()) if (!elements.has(id)) this.#names.delete(id)
    for (const [id, element] of elements) {
      const name = this.#names.get(id)
      if (name) name.element = element
      else this.#names.set(id, { element, from: [0, 0], at: null, to: [0, 0] })
    }

    const lines = new Map<string, Line>()
    arrangement.routes.forEach(({ key }, i) => {
      const line = this.#lines.get(key)
      if (line) {
        lines.set(key, line)
        return
      }
      const wire = new Wire(WIRE)
      // Spread, so the traffic of neighbours does not march in step.
      wire.phase = (i * 0.618) % 1
      lines.set(key, {
        wire,
        from: [],
        at: NOTHING,
        to: NOTHING,
        grown: 0,
        shown: null,
      })
    })
    this.#lines = lines

    this.#text.disconnect()
    for (const element of elements.values()) this.#text.observe(element)
    this.#measure()
    this.#place(true)
    this.#board.update({ wires: [...lines.values()].map(({ wire }) => wire) })
    this.#board.wake()
  }

  /** Shows the state of every link. A wire whose state is the same is left alone. */
  signal(links: ReadonlyMap<string, LinkState>): void {
    let changed = false
    for (const [key, line] of this.#lines) {
      const next = links.get(key)
      if (!next) continue
      const { wire, shown } = line
      wire.rate = next.rate
      if (next.strands !== shown?.strands) {
        wire.options.strands = next.strands
        changed = true
      }
      if (next.color !== shown?.color) {
        wire.color = next.color
        changed = true
      }
      if (next.signal !== shown?.signal || next.value !== shown.value) {
        wire.show(next.signal, next.value)
        changed = true
      }
      line.shown = next
    }
    if (changed) this.#board.wake()
  }

  /** Scrolls sideways until a name is in the middle. Never scrolls the page. */
  reveal(id: string): void {
    const name = this.#names.get(id)
    if (!name) return
    const { view } = this.#parts
    view.scrollTo({
      left: name.to[0] + (this.#widths.get(id) ?? 0) / 2 - view.clientWidth / 2,
      behavior: this.#motion === 'off' ? 'instant' : 'smooth',
    })
  }

  destroy(): void {
    this.#board.destroy()
    this.#room.disconnect()
    this.#text.disconnect()
    cancelAnimationFrame(this.#request)
  }

  /** Reads the sizes that the places depend on. */
  #measure(): void {
    this.#available = this.#parts.view.clientWidth
    this.#widths = this.#readWidths()
  }

  #readWidths(): Map<string, number> {
    return new Map([...this.#names].map(([id, { element }]) => [id, element.offsetWidth]))
  }

  /** While someone resizes the window a glide would always be late, so this jumps. */
  #fitRoom(): void {
    if (this.#parts.view.clientWidth === this.#available) return
    this.#measure()
    this.#place(false)
    this.#board.layout()
  }

  /** Names change width when a font loads, the look changes or an app renames them. */
  #fitText(): void {
    cancelAnimationFrame(this.#request)
    // Waits a frame, because resizing the canvas here would be a resize observer loop.
    this.#request = requestAnimationFrame(() => {
      if ([...this.#readWidths()].every(([id, width]) => width === this.#widths.get(id))) return
      this.#measure()
      this.#place(true)
      this.#board.wake()
    })
  }

  #place(glide: boolean): void {
    const { view, sheet, canvas } = this.#parts
    const { width, height, names, paths } = place(this.#arrangement, this.#widths, this.#available)

    for (const [id, name] of this.#names) {
      name.to = names.get(id) ?? [0, 0]
      name.from = name.at ?? name.to
    }
    const behind = (id: string): Point => {
      const { from, to } = this.#names.get(id) ?? { from: [0, 0], to: [0, 0] }
      return [from[0] - to[0], from[1] - to[1]]
    }
    for (const { key, from, to } of this.#arrangement.routes) {
      const line = this.#lines.get(key)
      if (!line) continue
      line.to = makeTrack(paths.get(key) ?? [])
      const { points } = line.to
      if (line.at !== NOTHING) {
        line.from = sample(line.at, points.length)
        continue
      }
      // A new wire starts where its names are now, and arrives together with them.
      const [start, end] = [behind(from), behind(to)]
      line.from = points.map(([x, y], i): Point => {
        const [dx, dy] = between(start, end, i / (points.length - 1))
        return [x + dx, y + dy]
      })
    }

    // Until the glide ends the drawing must cover the old places as well as the new ones.
    canvas.style.width = `${glide ? Math.max(width, canvas.clientWidth) : width}px`
    canvas.style.height = `${glide ? Math.max(height, canvas.clientHeight) : height}px`
    sheet.style.width = `${width}px`
    sheet.style.height = `${height}px`
    sheet.dataset.placed = ''
    // Something to press already takes the focus, and with it the arrow keys that scroll.
    if (width > this.#available && !sheet.querySelector('button')) view.tabIndex = 0
    else view.removeAttribute('tabindex')

    this.#progress = 0
    this.#move(0, glide ? this.#motion : 'off')
  }

  /** Advances the glide and the new wires. Returns true while more frames are needed. */
  #move(dt: number, motion: Motion): boolean {
    const off = motion === 'off'
    const gliding = this.#progress < 1
    if (gliding) this.#progress = off ? 1 : Math.min(1, this.#progress + dt / GLIDE)
    const t = ease(this.#progress)

    if (gliding) {
      for (const name of this.#names.values()) {
        const [x, y] = between(name.from, name.to, t)
        name.at = [x, y]
        name.element.style.transform = `translate(${x}px, ${y}px) translateY(-50%)`
      }
    }
    let busy = this.#progress < 1
    for (const line of this.#lines.values()) {
      if (gliding) {
        // Points and names move by the same share, so a wire never leaves its names.
        line.at =
          t === 1
            ? line.to
            : makeTrack(line.to.points.map((to, i) => between(line.from[i] ?? to, to, t)))
      }
      if (line.grown < 1) {
        line.grown = off ? 1 : Math.min(1, line.grown + dt / GROW)
        if (line.grown < 1) {
          busy = true
          // Traffic would jump about while the wire gets longer.
          line.wire.value.flow = 0
          const share = ease(line.grown)
          const count = Math.max(2, Math.ceil(line.at.points.length * share))
          line.wire.track = makeTrack(sample(line.at, count, share))
          continue
        }
        line.wire.track = line.at
      } else if (gliding) line.wire.track = line.at
    }

    if (gliding && this.#progress === 1) {
      const { sheet, canvas } = this.#parts
      canvas.style.width = sheet.style.width
      canvas.style.height = sheet.style.height
    }
    return busy
  }
}
