import { Board } from '../engine/board'
import { makeTrack, type Point, spotAt, type Track } from '../engine/geometry'
import type { Signal } from '../engine/signal'
import { defaultWireOptions, type Motion, type Tone, Wire, type WireOptions } from '../engine/wire'
import { inDevelopment } from '../look/dev'
import { Fence } from './fence'
import {
  type Box,
  beam,
  type End,
  edgeAt,
  facing,
  outOf,
  spread,
  turnTo,
  type WireBeamSide,
} from './path'

/** The same as in a `WireGraph`, so that everything connected looks like one family. */
const WIRE: WireOptions = {
  ...defaultWireOptions,
  strands: 3,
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
const GROW = 0.65
/** It goes on looking for this long after the last movement, for one that begins slowly. */
const LINGER = 0.3
/** Room around the wires for what leaves the line: strands, light and sparks. */
const ROOM = 40
/** The canvas grows and shrinks in steps, so that a drag does not make a new one in every frame. */
const STEP = 96

export type Target = () => Element | null

export interface Beam {
  from: Target
  to: Target
  fromSide: WireBeamSide | undefined
  toSide: WireBeamSide | undefined
  /** 0 is a straight line. */
  bow: number
  both: boolean
  signal: Signal
  value: number | undefined
  rate: number
  color: Tone | undefined
  options: Partial<WireOptions> | undefined
}

/** What a beam draws on, if it is the one that draws for all in its box. */
export interface Sheet {
  element: HTMLElement
  canvas: HTMLCanvasElement
}

interface Tip {
  /** Where it is on the edge of its element, and the way it leaves it. */
  place: number
  angle: number
  side: WireBeamSide | undefined
  /** The element it is at, and how far it still is from there after it left another one. */
  element: unknown
  behind: Point
  at: Point
}

interface Line {
  wire: Wire
  beam: Beam
  back: boolean
  shown: Pick<Beam, 'signal' | 'value' | 'options'> | null
  /** Null until both elements are there. */
  tips: [start: Tip, end: Tip] | null
  /** All of it, from the corner of the box, also while only the first part is drawn. */
  points: readonly Point[]
  grown: number
  key: string
}

/** What is known of an element that a beam is tied to. */
interface Post {
  box: Box | null
  fence: Fence
  /** What is around it and scrolls or cuts off, up to the box that all are in. */
  windows: readonly Element[]
}

const NOTHING = makeTrack([])
const EVENTS = ['scroll', 'transitionrun', 'animationstart', 'pointerdown'] as const
const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n))

const stages = new WeakMap<Element, BeamStage>()

/** The stage of a box. All beams in it share one, so that they know of each other. */
export function stageOf(box: HTMLElement): BeamStage {
  const known = stages.get(box)
  if (known) return known
  const made = new BeamStage(box)
  stages.set(box, made)
  return made
}

export class BeamStage {
  readonly #box: HTMLElement
  readonly #sheets = new Map<object, Sheet>()
  readonly #beams = new Map<object, Line[]>()
  readonly #posts = new Map<Element, Post>()
  readonly #sizes = new ResizeObserver(() => this.look())
  readonly #parts = new MutationObserver((changes) => {
    // Reading a colour puts something into our own canvas for a moment.
    if (changes.every(({ target }) => target instanceof HTMLCanvasElement)) return
    this.#stale = true
    this.look()
  })
  readonly #notice = (event?: Event) => {
    if (event?.type === 'pointerdown') this.#held = true
    this.look()
  }
  readonly #released = () => {
    this.#held = false
  }
  #host: Sheet | null = null
  #board: Board | null = null
  #motion: Motion = 'lively'
  #revision = ''
  /** The elements have to be found again. */
  #stale = true
  /** Seconds left to look where everything is. At 0 nothing is measured. */
  #looking = LINGER
  /** Someone holds something in the box, and may be moving it. */
  #held = false
  #easing = false
  #view: Box = { left: 0, top: 0, right: 0, bottom: 0 }
  #resized = false
  /** A wire is new or gone, and the board does not know yet. */
  #others = false
  #born = 0
  #warned = false

  constructor(box: HTMLElement) {
    this.#box = box
  }

  join(key: object, sheet: Sheet, beam: Beam): void {
    if (this.#sheets.size === 0) this.#listen()
    this.#sheets.set(key, sheet)
    this.#beams.set(key, [])
    this.show(key, beam)
    this.#hosted()
  }

  show(key: object, beam: Beam): void {
    const lines = this.#beams.get(key)
    if (!lines) return
    const count = beam.both ? 2 : 1
    const before = lines.length
    while (lines.length > count) lines.pop()
    while (lines.length < count) lines.push(this.#line(beam, lines.length === 1))
    for (const line of lines) {
      const { from, to, fromSide, toSide, bow } = line.beam
      if (from !== beam.from || to !== beam.to) this.#stale = true
      if (fromSide !== beam.fromSide || toSide !== beam.toSide || bow !== beam.bow) line.key = ''
      line.beam = beam
      this.#light(line)
    }
    if (before !== count) this.#others = true
    // A page that renders again may have put other elements behind the same refs.
    this.#stale = true
    this.look()
  }

  leave(key: object): void {
    this.#sheets.delete(key)
    this.#beams.delete(key)
    if (this.#sheets.size === 0) {
      this.#destroy()
      return
    }
    this.#stale = true
    this.#others = true
    this.#hosted()
    this.look()
  }

  setMotion(motion: Motion): void {
    if (motion === this.#motion) return
    this.#motion = motion
    this.#board?.update({ motion })
  }

  refresh(revision: string): void {
    if (revision === this.#revision) return
    this.#revision = revision
    this.#board?.refresh(revision)
    // A theme can have another font, and with it other sizes.
    this.look()
  }

  /** Looks where everything is, until nothing moves any more. */
  look(): void {
    this.#looking = LINGER
    this.#board?.wake()
  }

  #listen(): void {
    const box = this.#box
    for (const name of EVENTS)
      box.addEventListener(name, this.#notice, { capture: true, passive: true })
    window.addEventListener('pointerup', this.#released, true)
    window.addEventListener('pointercancel', this.#released, true)
    document.fonts?.addEventListener('loadingdone', this.#notice)
    this.#sizes.observe(box)
    this.#parts.observe(box, { childList: true, subtree: true, attributeFilter: ['id'] })
  }

  #destroy(): void {
    const box = this.#box
    stages.delete(box)
    for (const name of EVENTS) box.removeEventListener(name, this.#notice, { capture: true })
    window.removeEventListener('pointerup', this.#released, true)
    window.removeEventListener('pointercancel', this.#released, true)
    document.fonts?.removeEventListener('loadingdone', this.#notice)
    this.#sizes.disconnect()
    this.#parts.disconnect()
    for (const { fence } of this.#posts.values()) fence.remove()
    this.#posts.clear()
    this.#board?.destroy()
    this.#board = null
    if (this.#host) delete this.#host.element.dataset.host
    this.#host = null
  }

  /** One beam lends its canvas to all of them. When it goes, the next one does. */
  #hosted(): void {
    const [next] = this.#sheets.values()
    if (!next || next === this.#host) return
    this.#board?.destroy()
    if (this.#host) delete this.#host.element.dataset.host
    this.#host = next
    next.element.dataset.host = ''
    this.#view = { left: 0, top: 0, right: 0, bottom: 0 }
    this.#board = new Board(next.canvas, {
      wires: this.#wires(),
      motion: this.#motion,
      tracks: () => this.#wires().map(({ track }) => track ?? NOTHING),
      onStep: (dt, motion) => this.#step(dt, motion),
    })
    this.#board.refresh(this.#revision)
    for (const line of this.#lines()) line.key = ''
    this.look()
  }

  #lines(): Line[] {
    return [...this.#beams.values()].flat()
  }

  #wires(): Wire[] {
    return this.#lines().map(({ wire }) => wire)
  }

  #line(beam: Beam, back: boolean): Line {
    const wire = new Wire(WIRE)
    // Spread, so the traffic of neighbours does not march in step.
    wire.phase = (this.#born++ * 0.618) % 1
    wire.track = NOTHING
    return { wire, beam, back, shown: null, tips: null, points: [], grown: 0, key: '' }
  }

  /** A wire whose state is the same is left alone. */
  #light(line: Line): void {
    const { wire, shown } = line
    const { signal, value, rate, color, options } = line.beam
    if (JSON.stringify(shown?.options) !== JSON.stringify(options)) {
      Object.assign(wire.options, WIRE, options)
      line.key = ''
    }
    wire.color = color
    wire.rate = rate
    if (shown?.signal !== signal || shown.value !== value) wire.show(signal, value)
    line.shown = { signal, value, options }
  }

  /** Finds the elements again. Refs change without telling anybody. */
  #find(): void {
    this.#stale = false
    const found = new Set<Element>()
    for (const { beam } of this.#lines()) {
      for (const target of [beam.from(), beam.to()]) {
        if (!target) continue
        if (this.#box.contains(target)) found.add(target)
        else if (inDevelopment() && !this.#warned) {
          this.#warned = true
          console.warn('WireBeam: both elements must be inside the positioned box around it.')
        }
      }
    }
    for (const [element, { fence }] of this.#posts) {
      if (found.has(element)) continue
      fence.remove()
      this.#sizes.unobserve(element)
      this.#posts.delete(element)
    }
    for (const element of found) {
      const windows: Element[] = []
      for (let up = element.parentElement; up && up !== this.#box; up = up.parentElement)
        if (/auto|scroll|hidden|clip/.test(getComputedStyle(up).overflow)) windows.push(up)
      const known = this.#posts.get(element)
      if (known) {
        known.windows = windows
        continue
      }
      const fence = new Fence(this.#box, element, () => this.look())
      this.#posts.set(element, { box: null, fence, windows })
      this.#sizes.observe(element)
    }
  }

  /** Reads where every element is, from the corner of the box. Returns true when one has moved. */
  #measure(): boolean {
    const sheet = this.#host?.element
    if (!sheet) return false
    const corner = sheet.getBoundingClientRect()
    // The box may be shown larger or smaller, as on a canvas with zoom.
    const zoom = corner.width / (sheet.offsetWidth || 1) || 1
    let moved = false
    for (const [element, post] of this.#posts) {
      const { left, top, right, bottom } = element.getBoundingClientRect()
      const part = { left, top, right, bottom }
      // Scrolled out of sight, the wire ends where the element went.
      for (const around of post.windows) {
        const edge = around.getBoundingClientRect()
        part.left = clamp(part.left, edge.left, edge.right)
        part.right = clamp(part.right, edge.left, edge.right)
        part.top = clamp(part.top, edge.top, edge.bottom)
        part.bottom = clamp(part.bottom, edge.top, edge.bottom)
      }
      const there = right > left || bottom > top
      const box = there
        ? {
            left: (part.left - corner.left) / zoom,
            top: (part.top - corner.top) / zoom,
            right: (part.right - corner.left) / zoom,
            bottom: (part.bottom - corner.top) / zoom,
            cut: part.right - part.left < 1 || part.bottom - part.top < 1,
          }
        : null
      const old = post.box
      const same =
        old && box
          ? (['left', 'top', 'right', 'bottom'] as const).every(
              (side) => Math.abs(old[side] - box[side]) < 0.05,
            )
          : old === box
      if (same) continue
      post.box = box
      moved = true
    }
    return moved
  }

  /** Runs in every frame in which a wire moves, but measures only while something may have moved. */
  #step(dt: number, motion: Motion): boolean {
    const off = motion === 'off'
    if (this.#others) {
      this.#others = false
      this.#board?.update({ wires: this.#wires() })
    }
    let aims = false
    if (this.#looking > 0) {
      if (this.#stale) {
        this.#find()
        aims = true
      }
      const moved = this.#measure()
      if (moved || this.#held) this.#looking = LINGER
      else this.#looking -= dt
      aims ||= moved
      if (this.#looking <= 0) for (const { fence } of this.#posts.values()) fence.set()
    }
    if (aims || this.#easing) this.#aim(dt, off)
    const growing = this.#grow(dt, off)
    return this.#looking > 0 || this.#easing || growing
  }

  /** Works out where every wire leaves and arrives, and goes there. */
  #aim(dt: number, off: boolean): void {
    const ends: End[] = []
    const there: Line[] = []
    for (const line of this.#lines()) {
      const { from, to, fromSide, toSide } = line.beam
      const [first, last] = line.back ? [to(), from()] : [from(), to()]
      const start = first ? this.#posts.get(first)?.box : null
      const end = last ? this.#posts.get(last)?.box : null
      if (!start || !end) {
        // It draws itself again when both are back.
        line.tips = null
        line.grown = 0
        line.key = ''
        line.points = []
        line.wire.track = NOTHING
        continue
      }
      const [startSide, endSide] = line.back ? [toSide, fromSide] : [fromSide, toSide]
      there.push(line)
      ends.push(
        {
          element: first,
          box: start,
          other: end,
          side: startSide ?? facing(start, end, line.tips?.[0].side),
        },
        {
          element: last,
          box: end,
          other: start,
          side: endSide ?? facing(end, start, line.tips?.[1].side),
        },
      )
    }
    const places = spread(ends)
    const share = off ? 1 : 1 - Math.exp(-dt * 13)
    this.#easing = false
    const reach = (end: End, place: number, tip: Tip | undefined): Tip => {
      const { element, box, side } = end
      const angle = outOf(side)
      if (!tip) {
        const at = edgeAt(box, place, angle)
        return { place, angle, side, element, behind: [0, 0], at }
      }
      // At another element it takes the new side at once, and flies there from where it is.
      const same = tip.element === element
      const next = {
        place: same ? turnTo(tip.place, place, 4, share) : place,
        angle: turnTo(tip.angle, angle, 2 * Math.PI, share),
      }
      const [x, y] = edgeAt(box, next.place, next.angle)
      const [dx, dy] = same ? tip.behind : [tip.at[0] - x, tip.at[1] - y]
      const left = off || Math.hypot(dx, dy) < 0.3 ? 0 : 1 - share
      const behind: Point = [dx * left, dy * left]
      if (next.place !== place || next.angle !== angle || left > 0) this.#easing = true
      return { ...next, side, element, behind, at: [x + behind[0], y + behind[1]] }
    }
    there.forEach((line, i) => {
      const [a, b] = [ends[2 * i], ends[2 * i + 1]]
      if (!a || !b) return
      const start = reach(a, places[2 * i] ?? 0, line.tips?.[0])
      const end = reach(b, places[2 * i + 1] ?? 0, line.tips?.[1])
      line.tips = [start, end]
      const key = [...start.at, start.angle, ...end.at, end.angle].map((n) => n.toFixed(2)).join()
      if (key === line.key) return
      line.key = key
      line.points = beam(start.at, start.angle, end.at, end.angle, line.beam.bow)
      line.wire.track = null
    })
    this.#fit()
  }

  /** Makes the canvas as large as the wires need, and no larger, because a page can be long. */
  #fit(): void {
    const canvas = this.#host?.canvas
    if (!canvas) return
    const need: Box = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity }
    for (const { points } of this.#lines()) {
      for (const [x, y] of points) {
        need.left = Math.min(need.left, x)
        need.top = Math.min(need.top, y)
        need.right = Math.max(need.right, x)
        need.bottom = Math.max(need.bottom, y)
      }
    }
    if (need.left > need.right) return
    const { clientWidth, clientHeight } = this.#box
    // Never past the box, unless a wire itself is there. It would make the page scroll.
    const low = (n: number) => Math.max(Math.min(0, n), STEP * Math.floor((n - ROOM) / STEP))
    const high = (n: number, end: number) =>
      Math.min(Math.max(end, n), STEP * Math.ceil((n + ROOM) / STEP))
    const next: Box = {
      left: Math.floor(low(need.left)),
      top: Math.floor(low(need.top)),
      right: Math.ceil(high(need.right, clientWidth)),
      bottom: Math.ceil(high(need.bottom, clientHeight)),
    }
    const old = this.#view
    const same =
      old.left === next.left &&
      old.top === next.top &&
      old.right === next.right &&
      old.bottom === next.bottom
    if (same) return
    this.#view = next
    canvas.style.left = `${next.left}px`
    canvas.style.top = `${next.top}px`
    canvas.style.width = `${next.right - next.left}px`
    canvas.style.height = `${next.bottom - next.top}px`
    for (const { wire } of this.#lines()) wire.track = null
    this.#resized = true
  }

  /** Puts the wires on the canvas. A new one draws itself from its start. */
  #grow(dt: number, off: boolean): boolean {
    const { left, top } = this.#view
    let growing = false
    for (const line of this.#lines()) {
      const { wire, points } = line
      if (points.length === 0) {
        wire.track = NOTHING
        continue
      }
      const grew = line.grown < 1
      if (grew) line.grown = off ? 1 : Math.min(1, line.grown + dt / GROW)
      if (!grew && wire.track) continue
      const whole = makeTrack(points.map(([x, y]): Point => [x - left, y - top]))
      if (line.grown === 1) {
        wire.track = whole
        continue
      }
      growing = true
      // Traffic would jump about while the wire gets longer.
      wire.value.flow = 0
      wire.track = part(whole, 1 - (1 - line.grown) ** 3)
    }
    if (this.#resized) {
      this.#resized = false
      this.#board?.layout()
    }
    return growing
  }
}

/** The first `share` of a track. */
function part(track: Track, share: number): Track {
  const spot = { x: 0, y: 0, nx: 0, ny: 0 }
  const count = Math.max(2, Math.ceil(track.points.length * share))
  return makeTrack(
    Array.from({ length: count }, (_, i): Point => {
      spotAt(track, (track.length * share * i) / (count - 1), spot)
      return [spot.x, spot.y]
    }),
  )
}
