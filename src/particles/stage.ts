import { RING_SECONDS } from '../dot-field/pattern'
import { Board } from '../engine/board'
import { type Motion, type Tone, Wire } from '../engine/wire'
import { Flow } from './flow'
import { Net } from './net'
import { Pen } from './pen'
import { Snow } from './snow'
import { Stars } from './stars'
import { Hush, linesIn } from './words'
import type { Pattern, Wave, World } from './world'

const PATTERNS = { net: Net, stars: Stars, snow: Snow, flow: Flow }
export type ParticlePattern = keyof typeof PATTERNS

/** More would be too many to draw sixty times a second on a phone. */
const MOST = 400
const MOST_SPEED = 5
const MOST_WAVES = 4
/** Milliseconds between two looks at where the words are, at the least. */
const READ_EVERY = 250
/** Seconds that a new pattern has moved already when it is first seen. */
const BEFORE = 6

export interface ParticleLook {
  pattern: ParticlePattern
  count: number | undefined
  speed: number
  reach: number | undefined
  color: Tone | undefined
}

/** A number from a page, within what makes sense, or `other` when it is none. */
const within = (value: number | undefined, most: number, other: number) =>
  value === undefined || Number.isNaN(value) ? other : Math.min(most, Math.max(0, value))

/** Moving dots behind something. */
export class ParticleStage {
  readonly #box: HTMLElement
  readonly #canvas: HTMLCanvasElement
  readonly #board: Board
  readonly #pen = new Pen()
  readonly #words = new MutationObserver((changes) => {
    if (changes.some(({ target }) => !this.#canvas.contains(target))) this.#read()
  })
  readonly #resize = new ResizeObserver(() => this.#read())
  readonly #scrolled = () => this.#read()
  #look: ParticleLook
  #pattern: Pattern
  #world: World = {
    width: 0,
    height: 0,
    time: 0,
    reach: 0,
    pointer: { x: 0, y: 0, on: 0 },
    waves: [],
  }
  #count = -1
  #waves: Wave[] = []
  #pointer: { x: number; y: number } | null = null
  #request = 0
  #timer: ReturnType<typeof setTimeout> | undefined
  #waits = false
  #lastRead = Number.NEGATIVE_INFINITY

  constructor(box: HTMLElement, canvas: HTMLCanvasElement, look: ParticleLook, motion: Motion) {
    this.#box = box
    this.#canvas = canvas
    this.#look = look
    this.#pattern = new PATTERNS[look.pattern]()
    // The board draws once for each wire, so one that is never seen stands for all the dots.
    this.#board = new Board(canvas, {
      wires: [new Wire()],
      motion,
      painter: (ctx, _, palette) => {
        this.#pen.begin(ctx, palette, this.#look.color)
        if (this.#count >= 0) this.#pattern.draw(this.#world, this.#pen)
      },
      tracks: (width, height) => {
        this.#fit(width, height)
        return []
      },
      onStep: (dt, now) => this.#step(dt, now),
    })
    this.#words.observe(box, {
      childList: true,
      characterData: true,
      subtree: true,
      // Words are also shown, hidden and moved without another text, as in tabs.
      attributeFilter: ['hidden', 'open', 'class', 'style'],
    })
    this.#resize.observe(box)
    box.addEventListener('scroll', this.#scrolled, { capture: true, passive: true })
    // Text has another width once its font is there.
    void document.fonts?.ready.then(() => this.#read())
  }

  setLook(look: ParticleLook): void {
    if (look.pattern !== this.#look.pattern) {
      this.#pattern = new PATTERNS[look.pattern]()
      this.#count = -1
    }
    this.#look = look
    this.#fit(this.#world.width, this.#world.height)
    this.#board.wake()
  }

  setMotion(motion: Motion): void {
    this.#board.update({ motion })
  }

  refresh(revision: string): void {
    this.#board.refresh(revision)
  }

  point(at: { x: number; y: number } | null): void {
    const { pointer } = this.#world
    // It appears where the pointer is, and does not fly there from where it last was.
    if (at && pointer.on < 0.02) Object.assign(pointer, this.#inside(at))
    this.#pointer = at
    this.#board.wake()
  }

  press(at: { x: number; y: number }): void {
    this.#waves = [...this.#waves.slice(1 - MOST_WAVES), { ...this.#inside(at), age: 0 }]
    this.#board.wake()
  }

  destroy(): void {
    clearTimeout(this.#timer)
    cancelAnimationFrame(this.#request)
    this.#box.removeEventListener('scroll', this.#scrolled, { capture: true })
    this.#words.disconnect()
    this.#resize.disconnect()
    this.#board.destroy()
  }

  #inside({ x, y }: { x: number; y: number }) {
    const { left, top } = this.#canvas.getBoundingClientRect()
    return { x: x - left, y: y - top }
  }

  #fit(width: number, height: number): void {
    const world = this.#world
    if (width === 0 || height === 0) return
    world.width = width
    world.height = height
    world.reach = within(this.#look.reach, 1000, 0)
    const usual = this.#pattern.usual(width, height)
    const count = Math.round(within(this.#look.count, MOST, usual))
    if (count === this.#count) return
    const isNew = this.#count < 0
    this.#count = count
    this.#pattern.resize(count, world)
    if (!isNew) return
    // Otherwise it would begin with a net without lights and a stream without tails.
    const before = { ...world, pointer: { x: 0, y: 0, on: 0 }, waves: [] }
    for (let left = BEFORE; left > 0; left -= 0.05) this.#pattern.step(before, 0.05, 0.05)
    // What still swings or glows comes to rest, or a still picture would move at first.
    for (let i = 0; i < 80 && this.#pattern.step(before, 0, 0.05); i++);
  }

  /**
   * Finds the words. Waits a frame, because many things can change at once, and longer after the
   * last time, because what moves inside changes its style in every frame.
   */
  #read(): void {
    if (this.#waits) return
    this.#waits = true
    this.#timer = setTimeout(
      () => {
        this.#request = requestAnimationFrame(() => {
          this.#waits = false
          this.#lastRead = performance.now()
          this.#pen.hush = new Hush(linesIn(this.#box), this.#canvas.getBoundingClientRect())
          this.#board.wake()
        })
      },
      Math.max(0, this.#lastRead + READ_EVERY - performance.now()),
    )
  }

  #step(dt: number, motion: Motion): boolean {
    const world = this.#world
    if (this.#count < 0) return false
    const off = motion === 'off'
    const speed = motion === 'lively' ? within(this.#look.speed, MOST_SPEED, 1) : 0
    const drift = dt * speed
    world.time += drift

    const { pointer } = world
    const wanted = this.#pointer && !off ? 1 : 0
    pointer.on += (wanted - pointer.on) * (off ? 1 : 1 - Math.exp(-dt * (wanted ? 7 : 4)))
    if (Math.abs(wanted - pointer.on) < 0.01) pointer.on = wanted
    let follows = pointer.on !== wanted
    if (this.#pointer && !off) {
      const to = this.#inside(this.#pointer)
      const share = 1 - Math.exp(-dt * 14)
      follows ||= Math.hypot(to.x - pointer.x, to.y - pointer.y) > 0.4
      pointer.x += (to.x - pointer.x) * share
      pointer.y += (to.y - pointer.y) * share
    }
    for (const wave of this.#waves) wave.age += dt
    if (this.#waves.length > 0)
      this.#waves = off ? [] : this.#waves.filter(({ age }) => age < RING_SECONDS)
    world.waves = this.#waves

    const answers = this.#pattern.step(world, drift, off ? 0 : dt)
    return !off && (speed > 0 || follows || answers || this.#waves.length > 0)
  }
}
