import { DotBoard, type Move } from '../dot-board'
import { Board } from '../engine/board'
import { makeTrack, type Point, spotAt, type Track } from '../engine/geometry'
import { readSignal, type Signal } from '../engine/signal'
import { type Motion, type Tone, Wire, type WireOptions } from '../engine/wire'
import { bend } from '../picture/geometry'
import { FINEST, isOn, type LatLon, landUnder, type Projection } from './geography'
import { placeLabels } from './labels'

/** The same as in a `WireGraph`, so every picture of connected things looks like one family. */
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
/** Seconds a new wire takes to draw itself. */
const GROW = 0.8

/** Dots across the map, unless they would be closer than the eye likes or too far apart. */
const ACROSS = 175
const CLOSEST = 3
const WIDEST = 8
/** A part of the world has larger dots, or they would show the steps of the map behind them. */
const LARGEST = 12

const ARRIVE: Move = { seconds: 0.5, ease: 'pop', swell: 0.15 }
const CROSSING = 0.8
const CHANGE: Move = { seconds: 0.35, ease: 'settle' }
/** A ring that leaves a place that works. */
const RING: Move = { seconds: 0.42, ease: 'glide', swell: 0.24 }
/** Dots that it reaches, and seconds from one to the next. */
const RING_REACH = 5.5
const RING_STEP = 0.13
const RING_EVERY = 3.2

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

export interface MapScene {
  map: Projection
  places: readonly StagePlace[]
  routes: readonly StageRoute[]
  /** The names, by the id of their place. */
  names: ReadonlyMap<string, HTMLElement>
}

interface Line {
  wire: Wire
  track: Track
  /** Share that is drawn. Below zero it still waits for its turn. */
  grown: number
  shown: string
}

const NOTHING = makeTrack([])
const ease = (t: number) => 1 - (1 - t) ** 3

/** The first `share` of a track. */
function start(track: Track, share: number): Track {
  const spot = { x: 0, y: 0, nx: 0, ny: 0 }
  const count = Math.max(2, Math.ceil(track.points.length * share))
  return makeTrack(
    Array.from({ length: count }, (_, i): Point => {
      spotAt(track, (track.length * share * i) / (count - 1), spot)
      return [spot.x, spot.y]
    }),
  )
}

/** An arc to the north, higher for a longer way, and never over the edge of the map. */
export function arc([ax, ay]: Point, [bx, by]: Point): Point[] {
  const [dx, dy] = [bx - ax, by - ay]
  const far = Math.hypot(dx, dy)
  if (far === 0) return [[ax, ay]]
  const side = dx >= 0 ? 1 : -1
  const lift = Math.min(far * 0.36, 170)
  const x = (ax + bx) / 2 + (dy / far) * lift * side
  const y = (ay + by) / 2 - (dx / far) * lift * side
  return bend([ax, ay], [x, Math.max(y, (32 - ay - by) / 2)], [bx, by], 40)
}

/** Draws the land, the places and the wires between them, and finds room for the names. */
export class MapStage {
  readonly #view: HTMLElement
  readonly #land: DotBoard
  readonly #wires: Board
  readonly #resize = new ResizeObserver(() => this.#fit())
  #scene: MapScene | null = null
  /** A copy, because a component goes on using the same map. */
  #names: ReadonlyMap<string, HTMLElement> = new Map()
  #lines = new Map<string, Line>()
  #spots = new Map<string, { dot: number; x: number; y: number }>()
  #cover: Float32Array = new Float32Array(0)
  #cleared = new Uint8Array(0)
  #geometry = ''
  #size = ''
  #arrived = false
  #clock = 0

  constructor(
    { view, land, wires }: { view: HTMLElement; land: HTMLCanvasElement; wires: HTMLCanvasElement },
    motion: Motion,
  ) {
    this.#view = view
    this.#land = new DotBoard(land, {
      columns: 1,
      rows: 1,
      gap: 1,
      motion,
      onStep: (dt, now) => this.#pulse(dt, now),
      // The names and the wires stand where the dots are, and those are a little elsewhere now.
      onScreen: () => this.#fit(),
    })
    this.#wires = new Board(wires, {
      wires: [],
      motion,
      tracks: () => [...this.#lines.values()].map(({ wire }) => wire.track ?? NOTHING),
      onStep: (dt, now) => this.#grow(dt, now),
    })
    this.#resize.observe(view)
  }

  setMotion(motion: Motion): void {
    this.#land.update({ motion })
    this.#wires.update({ motion })
  }

  refresh(revision: string): void {
    this.#land.refresh(revision)
    this.#wires.refresh(revision)
  }

  show(scene: MapScene): void {
    for (const [id, element] of this.#names) {
      if (scene.names.get(id) === element) continue
      this.#resize.unobserve(element)
      this.#size = ''
    }
    for (const [id, element] of scene.names) {
      if (this.#names.get(id) === element) continue
      this.#resize.observe(element)
      this.#size = ''
    }
    this.#names = new Map(scene.names)
    this.#scene = scene
    const lines = new Map<string, Line>()
    scene.routes.forEach(({ key }, i) => {
      const line = this.#lines.get(key)
      if (line) lines.set(key, line)
      else {
        const wire = new Wire(WIRE)
        // Spread, so the traffic of neighbours does not march in step.
        wire.phase = (i * 0.618) % 1
        lines.set(key, { wire, track: NOTHING, grown: 0, shown: '' })
        this.#size = ''
      }
    })
    if (lines.size !== this.#lines.size) this.#size = ''
    this.#lines = lines
    for (const { key, signal, color } of scene.routes) {
      const line = lines.get(key)
      const state = `${signal} ${color}`
      if (!line || line.shown === state) continue
      line.shown = state
      line.wire.color = color
      line.wire.show(signal)
    }
    this.#fit()
    this.#draw(CHANGE)
    // Also when no dot is different: a place that works sends out rings from now on.
    this.#land.wake()
    this.#wires.wake()
  }

  /** Sends a ring out from a place that is pressed. */
  ring(id: string): void {
    this.#ringFrom([id])
  }

  destroy(): void {
    this.#resize.disconnect()
    this.#land.destroy()
    this.#wires.destroy()
  }

  /** Places everything for the width there is now. */
  #fit(): void {
    const scene = this.#scene
    const width = this.#view.clientWidth
    if (!scene || width === 0) return
    const screen = Math.min(3, devicePixelRatio || 1)
    const usual = Math.min(WIDEST, Math.max(CLOSEST, width / ACROSS))
    const wanted = Math.max(usual, Math.min(LARGEST, (width / scene.map.wide) * FINEST * 0.8))
    const gap = Math.floor(wanted * screen) / screen
    const columns = Math.floor(width / gap)
    const rows = Math.max(1, Math.round(columns * scene.map.height))
    const sizes = [...scene.names.values()].map(
      (name) => `${name.offsetWidth} ${name.offsetHeight}`,
    )
    const geometry = `${columns} ${rows} ${gap} ${scene.map.toMap([10, 10])}`
    const size = `${geometry} ${sizes} ${scene.places.map(({ at }) => at)}`
    if (size === this.#size) return
    this.#size = size

    const land = this.#land
    if (geometry !== this.#geometry) {
      this.#geometry = geometry
      land.update({ columns, rows, gap })
      this.#cover = landUnder(scene.map, columns, rows)
    }

    this.#spots.clear()
    for (const { id, at } of scene.places) {
      const [x, y] = scene.map.toMap(at)
      const inside = isOn(scene.map, at)
      const column = Math.floor(x * columns)
      // The map ends in the middle of a row.
      const row = Math.min(rows - 1, Math.floor(y * columns))
      this.#spots.set(id, {
        dot: inside ? row * columns + column : -1,
        x: (column + 0.5) * gap,
        y: (row + 0.5) * gap,
      })
    }
    for (const { key, from, to } of scene.routes) {
      const [a, b] = [this.#spots.get(from), this.#spots.get(to)]
      const line = this.#lines.get(key)
      if (!line || !a || !b) continue
      const known = Number.isFinite(a.x + a.y + b.x + b.y)
      line.track = known ? makeTrack(arc([a.x, a.y], [b.x, b.y])) : NOTHING
      line.wire.track = line.grown === 1 ? line.track : NOTHING
    }
    this.#placeNames(scene, columns, rows, gap)
    this.#wires.update({ wires: [...this.#lines.values()].map(({ wire }) => wire) })
    if (this.#arrived) this.#draw()
    else {
      land.whenSeen(() => {
        this.#arrived = true
        const { delay } = land.next
        for (let dot = 0; dot < delay.length; dot++)
          delay[dot] = ((dot % columns) / columns) * CROSSING
        this.#draw(ARRIVE)
        delay.fill(0)
        this.#wires.wake()
      })
    }
  }

  #placeNames(scene: MapScene, columns: number, rows: number, gap: number): void {
    const inside = scene.places.flatMap(({ id }) => {
      const spot = this.#spots.get(id)
      const element = scene.names.get(id)
      if (!spot || !element) return []
      if (spot.dot < 0) {
        element.dataset.side = 'outside'
        return []
      }
      const { offsetWidth: width, offsetHeight: height } = element
      return [{ element, x: spot.x, y: spot.y, width, height }]
    })
    const away = 3 + gap
    const found = placeLabels(inside, {
      width: columns * gap,
      height: rows * gap,
      away,
      wires: [...this.#lines.values()].flatMap(({ track }) => track.points),
    })
    this.#cleared = new Uint8Array(columns * rows)
    inside.forEach(({ element, x, y }, i) => {
      const label = found[i]
      element.dataset.side = label?.side ?? 'crowded'
      const box = label?.box ?? { left: x + away, top: y - element.offsetHeight / 2 }
      const left = Math.min(box.left, columns * gap - element.offsetWidth)
      element.style.transform = `translate(${left}px, ${box.top}px)`
      if (!label) return
      // The land steps aside for the name.
      const { width, height } = label.box
      for (let row = Math.floor((box.top + 3) / gap); row * gap < box.top + height - 3; row++) {
        for (let column = Math.floor((left - 1) / gap); column * gap < left + width + 1; column++)
          if (row >= 0 && row < rows && column >= 0 && column < columns)
            this.#cleared[row * columns + column] = 1
      }
    })
    this.#view.dataset.placed = ''
  }

  #draw(move?: Move): void {
    if (!this.#arrived || !this.#scene) return
    const land = this.#land
    const { size, strength, tone } = land.next
    const ink = land.tone('ink')
    for (let dot = 0; dot < size.length; dot++) {
      const share = this.#cleared[dot] ? 0 : (this.#cover[dot] ?? 0)
      const seen = share > 0.12
      size[dot] = seen ? 0.32 + 0.4 * share : 0
      strength[dot] = seen ? 0.42 : 0
      tone[dot] = ink
    }
    for (const { id } of this.#scene.places) {
      const dot = this.#spots.get(id)?.dot ?? -1
      if (dot < 0) continue
      // Nothing around it, so that it stands out from the land.
      const column = dot % land.columns
      for (const near of [-land.columns, 0, land.columns]) {
        for (const x of [-1, 0, 1]) {
          const beside = column + x
          if (beside >= 0 && beside < land.columns && dot + near >= 0 && dot + near < size.length)
            size[dot + near + x] = strength[dot + near + x] = 0
        }
      }
    }
    for (const { id, signal, color } of this.#scene.places) {
      const dot = this.#spots.get(id)?.dot ?? -1
      if (dot < 0) continue
      const { tone: said } = readSignal(signal)
      const damaged = said === 'hot' || said === 'strain'
      size[dot] = signal === 'open' ? 0.6 : 1
      strength[dot] = signal === 'open' ? 0.7 : 1
      tone[dot] =
        signal === 'idle' || signal === 'open' ? ink : land.tone(damaged ? said : (color ?? said))
    }
    land.go(move)
  }

  /** What works sends out a ring from time to time. In calm motion only what is loading does. */
  #pulse(dt: number, motion: Motion): boolean {
    if (!this.#arrived || motion === 'off') return false
    const working = (this.#scene?.places ?? []).filter(({ signal }) => {
      const { essential, levels } = readSignal(signal)
      return essential || (motion === 'lively' && levels.flow > 0)
    })
    if (working.length === 0) return false
    this.#clock += dt
    if (this.#clock > RING_EVERY) {
      this.#clock = 0
      this.#ringFrom(working.map(({ id }) => id))
    }
    return true
  }

  #ringFrom(ids: readonly string[]): void {
    const land = this.#land
    const { columns, rows, next } = land
    next.delay.fill(Number.POSITIVE_INFINITY)
    ids.forEach((id, i) => {
      const dot = this.#spots.get(id)?.dot ?? -1
      if (dot < 0) return
      const column = dot % columns
      const row = (dot - column) / columns
      for (
        let y = Math.max(0, Math.ceil(row - RING_REACH));
        y <= Math.min(rows - 1, row + RING_REACH);
        y++
      ) {
        for (
          let x = Math.max(0, Math.ceil(column - RING_REACH));
          x <= Math.min(columns - 1, column + RING_REACH);
          x++
        ) {
          const far = Math.hypot(x - column, y - row)
          const at = y * columns + x
          if (far < 0.5 || far > RING_REACH || this.#cleared[at]) continue
          next.delay[at] = Math.min(next.delay[at] ?? 0, i * 0.17 + far * RING_STEP)
        }
      }
    })
    land.go(RING)
    next.delay.fill(0)
  }

  #grow(dt: number, motion: Motion): boolean {
    if (!this.#arrived) return false
    let busy = false
    let i = 0
    for (const line of this.#lines.values()) {
      // One after the other, once the land is there.
      const wait = i++ * 0.12 + 0.75
      if (line.grown === 1) continue
      line.grown =
        motion === 'off' ? 1 : Math.min(1, Math.max(-wait, line.grown || -wait) + dt / GROW)
      if (line.grown === 0) line.grown = 0.001
      if (line.grown === 1) line.wire.track = line.track
      else {
        busy = true
        // Traffic would jump about while the wire gets longer.
        line.wire.value.flow = 0
        line.wire.track = line.grown > 0 ? start(line.track, ease(line.grown)) : NOTHING
      }
    }
    return busy
  }
}
