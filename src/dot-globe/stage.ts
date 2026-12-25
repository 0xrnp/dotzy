import { FINEST, type LatLon, landAt } from '../dot-map/geography'
import { Board } from '../engine/board'
import { makeTrack, type Point } from '../engine/geometry'
import { noise, smooth } from '../engine/painters/shared'
import { stipple } from '../engine/painters/stipple'
import type { Palette } from '../engine/palette'
import { readSignal, type Signal } from '../engine/signal'
import { type Motion, type Tone, Wire, type WireOptions } from '../engine/wire'
import { boxOf, type Name, settle } from './names'
import { arch, ball, Eye, facing, lightOn, toVector, type Vector, visible } from './sphere'
import { Turn, turnByHand, turnByKey, watchFor } from './turn'

/** The same as in a `DotMap`, so that both look like one family. */
const WIRE: Partial<WireOptions> = {
  strands: 2,
  weight: 1.25,
  taper: true,
  swell: 1.9,
  sag: 13,
  gap: 9,
  every: 100,
  glow: 22,
  sparks: 1,
}
/** The ball, as a share of the box. Around it is room for the wires and the names. */
export const RADIUS = 0.41
/** Pixels that a wire and its light need on each side. */
const WIRE_ROOM = 12
/** How high a wire may go over the ground, so that a long one is not cut at the edge of the box. */
export const highest = (width: number) => (width / 2 - WIRE_ROOM) / (width * RADIUS) - 1
/** Pixels between two dots, and how many there are at the most. */
const GAP = 4.3
const MOST_DOTS = 15_000
/** Radians a second that it turns by itself. */
const PACE = 0.085
/** Seconds that it waits after a finger has let go. */
const WAITS = 2.5
const LIMITS = [-1.25, 1.25] as const
/** Seconds for the land to appear, and for a wire to reach its end. */
const ARRIVE = 1.1
const GROW = 0.9
/** A ring that leaves a place that works: dots that it reaches, and its times in seconds. */
const RING_REACH = 5.5
const RING_STEP = 0.13
const RING_SWELL = 0.42
const RING_EVERY = 3.2
/** Pixels from a place to its name. */
const AWAY = 11
/** Pixels of one field in the list of what is covered by names. */
const FIELD = 4

export interface StagePlace {
  id: string
  at: LatLon
  signal: Signal
  color: Tone | undefined
}

export interface StageRoute {
  key: string
  from: string
  to: string
  signal: Signal
  color: Tone | undefined
}

export interface GlobeScene {
  places: readonly StagePlace[]
  routes: readonly StageRoute[]
  /** The names, by the id of their place. */
  names: ReadonlyMap<string, HTMLElement>
  focus: string | undefined
  turning: boolean
}

interface Spot extends Name {
  id: string
  vector: Vector
  z: number
  signal: Signal
  color: Tone | undefined
  element: HTMLElement | undefined
  /** What is written to the page, so that nothing is written twice. */
  said: string
}

interface Line {
  wire: Wire
  ends: readonly [Vector, Vector]
  way: readonly Vector[]
  /** Share that is drawn. Below zero it still waits for its turn. */
  grown: number
  shown: string
  parts: Point[][]
  /** All of it is in front. */
  whole: boolean
}

interface Ring {
  id: string
  age: number
}

/** Draws a world that turns, its places and the wires over it, and moves the names along. */
export class GlobeStage {
  readonly #view: HTMLElement
  readonly #board: Board
  readonly #ground = new Wire()
  readonly #turn: Turn
  readonly #eye = new Eye()
  readonly #resize = new ResizeObserver(() => this.#measure())
  readonly #ends: (() => void)[]
  #motion: Motion
  #scene: GlobeScene | null = null
  #names: ReadonlyMap<string, HTMLElement> = new Map()
  #spots = new Map<string, Spot>()
  #lines = new Map<string, Line>()
  #width = 0
  #radius = 0

  /** Every dot of the ball, and where it is seen. */
  #dots: Float32Array = new Float32Array(0)
  #seen = new Float32Array(0)
  /** How much land there is under each dot. */
  #land = new Float32Array(0)
  /** How much a ring lifts each dot now, and which ones it does. */
  #lift = new Float32Array(0)
  #lifted: number[] = []
  /** The dots around a place, and how far away they are, in dots. */
  #around = new Map<string, readonly (readonly [dot: number, far: number])[]>()
  #rings: Ring[] = []
  #beat = RING_EVERY - 1.6
  #covered = new Uint8Array(0)

  #age = 0
  #pace = 0
  #waits = 0
  #attended = false
  #focus: string | undefined

  constructor(view: HTMLElement, canvas: HTMLCanvasElement, scene: GlobeScene, motion: Motion) {
    this.#view = view
    this.#motion = motion
    this.#turn = begin(scene)
    this.#focus = scene.focus
    this.#board = new Board(canvas, {
      wires: [this.#ground],
      motion,
      painter: (ctx, wire, palette) => this.#paint(ctx, wire, palette),
      tracks: (width) => {
        if (width !== this.#width) this.#fit(width)
        return []
      },
      onStep: (dt, now) => this.#step(dt, now),
    })
    const keys = (event: KeyboardEvent) => {
      if (!turnByKey(this.#turn, event)) return
      event.preventDefault()
      this.#board.wake()
    }
    view.addEventListener('keydown', keys)
    this.#ends = [
      () => view.removeEventListener('keydown', keys),
      watchFor(view, (attended) => {
        this.#attended = attended
        this.#board.wake()
      }),
      turnByHand(view, this.#turn, {
        radius: () => this.#radius,
        changed: () => {
          this.#waits = WAITS
          this.#board.wake()
        },
      }),
    ]
    this.show(scene)
  }

  setMotion(motion: Motion): void {
    this.#motion = motion
    this.#board.update({ motion })
  }

  refresh(revision: string): void {
    this.#board.refresh(revision)
  }

  /** Turns to a place. */
  face(id: string): void {
    const spot = this.#spots.get(id)
    if (!spot) return
    const { yaw, pitch } = facing(spot.vector)
    // A little from above, so that what is around it is seen as well.
    this.#turn.to(yaw, pitch * 0.85)
    this.#board.wake()
  }

  /** Sends a ring out from a place that is pressed. */
  ring(id: string): void {
    this.#rings.push({ id, age: 0 })
    this.#board.wake()
  }

  show(scene: GlobeScene): void {
    for (const [id, element] of this.#names)
      if (scene.names.get(id) !== element) this.#resize.unobserve(element)
    for (const [id, element] of scene.names)
      if (this.#names.get(id) !== element) this.#resize.observe(element)
    this.#names = new Map(scene.names)
    this.#scene = scene

    const spots = new Map<string, Spot>()
    for (const { id, at, signal, color } of scene.places) {
      const vector = toVector(at)
      const element = scene.names.get(id)
      const old = this.#spots.get(id)
      if (!vector) {
        if (element) element.dataset.side = 'nowhere'
        continue
      }
      if (old?.vector.some((n, i) => n !== vector[i])) this.#around.delete(id)
      spots.set(id, {
        ...(old ?? {
          x: 0,
          y: 0,
          z: 0,
          front: false,
          side: null,
          rests: 0,
          fading: null,
          width: 0,
          height: 0,
          away: AWAY,
        }),
        said: old?.element === element ? (old?.said ?? '') : '',
        id,
        vector,
        signal,
        color,
        element,
      })
    }
    for (const id of this.#around.keys()) if (!spots.has(id)) this.#around.delete(id)
    this.#spots = spots

    const lines = new Map<string, Line>()
    scene.routes.forEach(({ key, from, to, signal, color }, i) => {
      const [a, b] = [spots.get(from), spots.get(to)]
      if (!a || !b) return
      const old = this.#lines.get(key)
      const line = old ?? {
        wire: new Wire(WIRE),
        ends: [a.vector, b.vector],
        way: [],
        grown: -i * 0.12,
        shown: '',
        parts: [],
        whole: true,
      }
      // Spread, so the traffic of neighbours does not march in step.
      if (!old) line.wire.phase = (i * 0.618) % 1
      line.ends = [a.vector, b.vector]
      line.way = this.#over(line)
      const state = `${signal} ${color}`
      if (line.shown !== state) {
        line.shown = state
        line.wire.color = color
        line.wire.show(signal)
      }
      lines.set(key, line)
    })
    this.#lines = lines
    if (scene.focus !== this.#focus) {
      this.#focus = scene.focus
      if (scene.focus !== undefined) this.face(scene.focus)
    }
    this.#place(0)
    this.#board.update({ wires: [this.#ground, ...[...lines.values()].map(({ wire }) => wire)] })
    this.#measure()
  }

  destroy(): void {
    for (const end of this.#ends) end()
    this.#resize.disconnect()
    this.#board.destroy()
  }

  #over({ ends }: Pick<Line, 'ends'>): Vector[] {
    return arch(...ends, Math.max(0.02, highest(this.#width || 640)))
  }

  #measure(): void {
    for (const spot of this.#spots.values()) {
      spot.width = spot.element?.offsetWidth ?? 0
      spot.height = spot.element?.offsetHeight ?? 0
    }
    this.#place(0)
    this.#board.wake()
  }

  #fit(width: number): void {
    this.#width = width
    this.#radius = width * RADIUS
    for (const line of this.#lines.values()) line.way = this.#over(line)
    const wanted = (4 * Math.PI * this.#radius ** 2) / GAP ** 2
    // In steps, so that a window that is made smaller does not start a new world in each frame.
    const count = Math.min(MOST_DOTS, Math.max(1500, Math.round(wanted / 1500) * 1500))
    const fields = Math.ceil(width / FIELD)
    this.#covered = new Uint8Array(fields * fields)
    if (count * 3 !== this.#dots.length) {
      this.#dots = ball(count)
      this.#seen = new Float32Array(count * 3)
      this.#lift = new Float32Array(count)
      this.#lifted = []
      this.#around.clear()
      this.#land = new Float32Array(count)
      for (let i = 0; i < count; i++) this.#land[i] = this.#landUnder(i)
    }
    this.#place(0)
  }

  /** From 0 to 1. Dots at a coast have less than those inland, and are smaller. */
  #landUnder(dot: number): number {
    const lat = (Math.asin(this.#dots[dot * 3 + 1] ?? 0) * 180) / Math.PI
    const lon = (Math.atan2(this.#dots[dot * 3] ?? 0, this.#dots[dot * 3 + 2] ?? 0) * 180) / Math.PI
    const stretch = 1 / Math.max(0.1, Math.cos((lat * Math.PI) / 180))
    let sum = landAt(lat, lon)
    for (const [up, across] of BESIDE) sum += landAt(lat + up, lon + across * stretch)
    return sum / (BESIDE.length + 1)
  }

  /** The nearest dots of a place. */
  #near(id: string): readonly (readonly [dot: number, far: number])[] {
    const known = this.#around.get(id)
    if (known) return known
    const vector = this.#spots.get(id)?.vector
    const found: [number, number][] = []
    if (vector) {
      const step = Math.sqrt((4 * Math.PI) / (this.#dots.length / 3))
      const least = Math.cos(step * RING_REACH)
      for (let i = 0; i < this.#land.length; i++) {
        const dot =
          (this.#dots[i * 3] ?? 0) * vector[0] +
          (this.#dots[i * 3 + 1] ?? 0) * vector[1] +
          (this.#dots[i * 3 + 2] ?? 0) * vector[2]
        if (dot > least) found.push([i, Math.acos(Math.min(1, dot)) / step])
      }
    }
    this.#around.set(id, found)
    return found
  }

  #step(dt: number, now: Motion): boolean {
    const scene = this.#scene
    if (!scene || this.#width === 0) return false
    // Out of sight the board says that motion is off. Then it stands, and goes on from there.
    if (now === 'off' && this.#motion !== 'off') return false
    const still = this.#motion === 'off'

    const begun = this.#age < ARRIVE
    this.#age = still ? ARRIVE : Math.min(ARRIVE, this.#age + dt)
    const moved = this.#turn.step(dt, this.#motion)

    this.#waits = this.#turn.held ? WAITS : Math.max(0, this.#waits - dt)
    const turns = scene.turning && this.#motion === 'lively' && !this.#spots.has(scene.focus ?? '')
    const stands = this.#attended || this.#waits > 0 || moved
    const pace = turns && !stands ? PACE : 0
    this.#pace += (pace - this.#pace) * (1 - Math.exp(-dt * 2.4))
    if (Math.abs(pace - this.#pace) < 0.0005) this.#pace = pace
    // The world turns to the east, so what is in front goes to the right.
    if (this.#pace > 0 && turns) this.#turn.by(-this.#pace * dt, 0)

    let grows = false
    for (const line of this.#lines.values()) {
      if (line.grown === 1) continue
      line.grown = still ? 1 : Math.min(1, line.grown + (this.#age < ARRIVE * 0.6 ? 0 : dt / GROW))
      if (line.grown < 1) {
        grows = true
        // Traffic would jump about while the wire gets longer.
        line.wire.value.flow = 0
      }
    }
    const rings = this.#pulse(dt, still)
    const fades = this.#place(dt)
    return (
      begun ||
      moved ||
      (turns && this.#waits + this.#pace > 0) ||
      (turns && !stands) ||
      grows ||
      rings ||
      fades
    )
  }

  /** What works sends out a ring from time to time. In calm motion only what is loading does. */
  #pulse(dt: number, still: boolean): boolean {
    for (const dot of this.#lifted) this.#lift[dot] = 0
    this.#lifted.length = 0
    if (still) {
      this.#rings = []
      return false
    }
    const working = [...this.#spots.values()].filter(({ signal }) => {
      const { essential, levels } = readSignal(signal)
      return essential || (this.#motion === 'lively' && levels.flow > 0)
    })
    if (working.length > 0) this.#beat += dt
    if (this.#beat > RING_EVERY) {
      this.#beat = 0
      working.forEach(({ id, front }, i) => {
        if (front) this.#rings.push({ id, age: -((i * 0.17) % 1.6) })
      })
    }
    const last = RING_REACH * RING_STEP + RING_SWELL
    for (const ring of this.#rings) {
      ring.age += dt
      for (const [dot, far] of this.#near(ring.id)) {
        const t = (ring.age - far * RING_STEP) / RING_SWELL
        if (t <= 0 || t >= 1) continue
        if (this.#lift[dot] === 0) this.#lifted.push(dot)
        this.#lift[dot] = Math.max(
          this.#lift[dot] ?? 0,
          4 * t * (1 - t) * (1 - far / RING_REACH / 1.6),
        )
      }
    }
    if (this.#rings.length > 0) this.#rings = this.#rings.filter(({ age }) => age < last)
    return working.length > 0 || this.#rings.length > 0
  }

  /** Finds out where everything is seen. Returns true while a name still waits for its turn. */
  #place(dt: number): boolean {
    const width = this.#width
    if (width === 0) return false
    const middle = width / 2
    const radius = this.#radius
    this.#eye.look(this.#turn.yaw, this.#turn.pitch)
    for (const spot of this.#spots.values()) {
      const [x, y, z] = this.#eye.see(spot.vector)
      spot.x = middle + x * radius
      spot.y = middle - y * radius
      spot.z = z
      // A name that is shown may stay a little longer.
      spot.front = z > (spot.side ? 0.1 : 0.16)
    }
    for (const line of this.#lines.values()) {
      const seen = line.way.map((point) => this.#eye.see(point))
      const until = Math.max(0, line.grown)
      const drawn = until === 1 ? seen : seen.slice(0, Math.ceil(seen.length * until))
      line.parts = visible(drawn, radius).map((part) =>
        part.map(([x, y]): Point => [middle + x, middle + y]),
      )
      line.whole = line.parts.length === 1 && line.parts[0]?.length === drawn.length
      line.wire.track =
        line.parts.length === 0
          ? null
          : makeTrack(drawn.map(([x, y]): Point => [middle + x * radius, middle - y * radius]))
    }
    const spots = [...this.#spots.values()]
    // The one that the page is about finds a side before the others.
    const order = [
      ...spots.filter(({ id }) => id === this.#focus),
      ...spots.filter(({ id }) => id !== this.#focus),
    ]
    settle(order, {
      width,
      height: width,
      dt,
      wires: () => [...this.#lines.values()].flatMap(({ parts }) => parts.flat()),
    })
    this.#covered.fill(0)
    for (const spot of spots) this.#write(spot)
    this.#view.dataset.placed = ''
    return spots.some(({ front, side, rests, fading }) => fading || (front && !side && rests > 0))
  }

  #write(spot: Spot): void {
    const { element, side, front, fading } = spot
    if (!element) return
    const box = boxOf(spot, side ?? fading?.side ?? 'right')
    const left = Math.max(0, Math.min(box.left, this.#width - spot.width))
    const state = side ?? (front ? 'crowded' : 'behind')
    const move = `translate(${left.toFixed(1)}px, ${box.top.toFixed(1)}px)`
    if (spot.said !== state + move) {
      spot.said = state + move
      element.dataset.side = state
      element.style.transform = move
    }
    if (!side) return
    // The land steps aside for the name.
    const fields = Math.ceil(this.#width / FIELD)
    const right = Math.min(fields - 1, Math.floor((box.left + box.width + 2) / FIELD))
    const bottom = Math.min(fields - 1, Math.floor((box.top + box.height - 3) / FIELD))
    for (let row = Math.max(0, Math.floor((box.top + 3) / FIELD)); row <= bottom; row++)
      this.#covered.fill(
        1,
        row * fields + Math.max(0, Math.floor((box.left - 2) / FIELD)),
        row * fields + right + 1,
      )
  }

  #paint(ctx: CanvasRenderingContext2D, wire: Wire, palette: Palette): void {
    if (wire === this.#ground) {
      this.#paintLand(ctx, palette)
      this.#paintPlaces(ctx, palette)
      return
    }
    for (const line of this.#lines.values())
      if (line.wire === wire && line.parts.length > 0) paintLine(ctx, line, palette)
  }

  #paintLand(ctx: CanvasRenderingContext2D, palette: Palette): void {
    const seen = this.#seen
    this.#eye.seeAll(this.#dots, seen)
    const count = this.#land.length
    const radius = this.#radius
    const middle = this.#width / 2
    const gap = radius * Math.sqrt((4 * Math.PI) / count)
    const fields = Math.ceil(this.#width / FIELD)
    const spots = [...this.#spots.values()].filter(({ z }) => z > 0)
    ctx.fillStyle = palette.solid('ink')
    for (let i = 0; i < count; i++) {
      const land = this.#land[i] ?? 0
      const lift = this.#lift[i] ?? 0
      const sea = land < 0.3
      const z = seen[i * 3 + 2] ?? 0
      if (z < 0.02) continue
      const x = seen[i * 3] ?? 0
      const y = seen[i * 3 + 1] ?? 0
      const arrived = smooth((this.#age / ARRIVE) * 1.7 - (1 - z) * 0.7)
      if (arrived === 0) continue
      const px = middle + x * radius
      const py = middle - y * radius
      if (this.#covered[Math.floor(py / FIELD) * fields + Math.floor(px / FIELD)]) continue
      if (spots.some((spot) => Math.abs(spot.x - px) + Math.abs(spot.y - py) < gap * 1.5)) continue
      const light = lightOn(x, y, z)
      const grain = 0.78 + 0.22 * noise(i * 3.7)
      const edge = smooth(z * 5)
      // Towards the edge the dots are seen closer together, so they are smaller there.
      const flat = Math.min(1, 0.24 + 1.05 * z)
      const size =
        gap *
        flat *
        (sea ? 0.16 + 0.05 * light + lift * 0.3 : 0.3 + 0.2 * land + 0.24 * light + lift * 0.24)
      const strength = sea ? 0.2 + 0.16 * light + lift * 0.4 : 0.2 + 0.4 * light + lift * 0.35
      ctx.globalAlpha = Math.min(1, strength * grain * edge * arrived)
      const wide = size * arrived
      if (wide < 2) ctx.fillRect(px - wide / 2, py - wide / 2, wide, wide)
      else {
        ctx.beginPath()
        ctx.arc(px, py, wide / 2, 0, 6.2832)
        ctx.fill()
      }
    }
  }

  #paintPlaces(ctx: CanvasRenderingContext2D, palette: Palette): void {
    const arrived = smooth((this.#age / ARRIVE) * 2 - 1)
    for (const { x, y, z, signal, color } of this.#spots.values()) {
      if (z <= 0) continue
      const { tone } = readSignal(signal)
      const damaged = tone === 'hot' || tone === 'strain'
      const plain = signal === 'idle' || signal === 'open'
      ctx.fillStyle = palette.solid(damaged ? tone : (color ?? (plain ? 'ink' : tone)))
      ctx.globalAlpha = smooth(z * 6) * arrived * (signal === 'open' ? 0.7 : 1)
      ctx.beginPath()
      ctx.arc(x, y, (signal === 'open' ? 2.4 : 3.6) * (0.7 + 0.3 * z) * arrived, 0, 6.2832)
      ctx.fill()
    }
  }
}

/** Places around a dot whose land is looked at as well, in degrees. */
const BESIDE = [
  [FINEST, 0],
  [-FINEST, 0],
  [0, FINEST],
  [0, -FINEST],
] as const

const paintLine = (
  ctx: CanvasRenderingContext2D,
  { wire, parts, whole }: Line,
  palette: Palette,
) => {
  if (whole) {
    stipple(ctx, wire, palette)
    return
  }
  // A wire is drawn whole, so what is behind the world is cut off: only a band along what is seen
  // is let through.
  ctx.save()
  ctx.beginPath()
  for (const part of parts) band(ctx, part, 14)
  ctx.clip()
  stipple(ctx, wire, palette)
  ctx.restore()
}

/** The outline of a broad line. */
function band(ctx: CanvasRenderingContext2D, points: readonly Point[], half: number): void {
  const sides = points.map(([x, y], i): readonly [Point, Point] => {
    const [ax, ay] = points[i - 1] ?? [x, y]
    const [bx, by] = points[i + 1] ?? [x, y]
    const size = Math.hypot(bx - ax, by - ay) || 1
    const [nx, ny] = [(-(by - ay) / size) * half, ((bx - ax) / size) * half]
    return [
      [x + nx, y + ny],
      [x - nx, y - ny],
    ]
  })
  sides.forEach(([[x, y]], i) => {
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  })
  for (const [, [x, y]] of [...sides].reverse()) ctx.lineTo(x, y)
  ctx.closePath()
}

/** It begins where most of the places are, or with the place that the page is about. */
function begin({ places, focus }: GlobeScene): Turn {
  const about = places.find(({ id }) => id === focus)
  const sum = [0, 0, 0] as [number, number, number]
  for (const { at } of about ? [about] : places)
    toVector(at)?.forEach((n, i) => {
      sum[i] = (sum[i] ?? 0) + n
    })
  const size = Math.hypot(...sum)
  if (size < 0.01) return new Turn(0.35, 0.35, LIMITS)
  const { yaw, pitch } = facing([sum[0] / size, sum[1] / size, sum[2] / size])
  return new Turn(yaw, about ? pitch * 0.85 : Math.min(0.5, Math.max(-0.3, pitch)), LIMITS)
}
