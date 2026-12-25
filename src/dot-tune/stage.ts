import { Brush } from '../dot-beat/brush'
import { Sheet, sharpnessOf } from '../dot-morph/sheet'
import { forget, wake } from '../engine/loop'
import { type Palette, readPalette } from '../engine/palette'
import type { Motion, Tone } from '../engine/wire'
import { PageTurner } from './follow'
import type { Listener } from './listen'
import { BAR } from './play'
import { sameNote, type TuneNote } from './tune'

/** Pixels from one dot of a note to the next. */
const GAP = 5
/** The same in a wire. */
const WIRE = 3.4
/** Pixels from the beginning of a step to its note. */
const ROOM = 5
/** Pixels between the three strands of a note that is held. */
const STRAND = 4
/** Seconds that a ring of dots lives, and how far it gets. */
const RING = 0.7
const FAR = 58

interface Shown {
  note: TuneNote
  /** Where it is now, on its way to where it should be. In cells. */
  x: number
  y: number
  long: number
  /** From 0 to 1, and back when it goes. */
  size: number
  /** Seconds before it appears. */
  waits: number
  leaves: boolean
  /** 1 when it begins to sound, and then less. */
  glow: number
}

interface Speck {
  x: number
  y: number
  toX: number
  toY: number
  age: number
  waits: number
}

export interface TuneScene {
  tune: readonly TuneNote[]
  /** From the highest to the lowest. */
  rows: readonly number[]
  steps: number
  home: number
  color: Tone
}

/** Draws the board: notes of dots, joined by a wire, and the light that runs along it. */
export class TuneStage {
  readonly #box: HTMLElement
  readonly #canvas: HTMLCanvasElement
  readonly #sheet: Sheet
  readonly #brush: Brush
  readonly #resize: ResizeObserver
  readonly #visibility: IntersectionObserver
  readonly #pages: PageTurner | null
  readonly #player: { readonly plays: boolean; position: () => number | null }
  #scene: TuneScene
  #rowOf = new Map<number, number>()
  #shown: Shown[] = []
  #rings: { x: number; y: number; age: number }[] = []
  #specks: Speck[] = []
  #listener: Listener | null = null
  /** Keys that the line is moved by, to be on the board. */
  #lift: number | null = null
  #at: number | null = null
  #palette: Palette | null = null
  #revision = ''
  #motion: Motion
  #visible = true
  #width = 0
  #height = 0
  #density = 0
  #gone = false

  constructor(
    box: HTMLElement,
    canvas: HTMLCanvasElement,
    scene: TuneScene,
    motion: Motion,
    player: { readonly plays: boolean; position: () => number | null },
  ) {
    this.#box = box
    this.#canvas = canvas
    this.#sheet = new Sheet(canvas)
    this.#brush = new Brush(this.#sheet)
    this.#scene = scene
    this.#motion = motion
    this.#player = player
    const scroll = box.closest<HTMLElement>('.dz-dot-tune-scroll')
    this.#pages = scroll && new PageTurner(scroll, box)
    this.#place()
    this.#shown = scene.tune.map((note) => this.#new(note, 1, 0))
    this.#resize = new ResizeObserver(() => this.#fit())
    try {
      this.#resize.observe(canvas, { box: 'device-pixel-content-box' })
    } catch {
      this.#resize.observe(canvas)
    }
    this.#visibility = new IntersectionObserver((entries) => {
      this.#visible = entries.at(-1)?.isIntersecting ?? true
      this.wake()
    })
    this.#visibility.observe(canvas)
    this.#fit()
  }

  show(scene: TuneScene): void {
    const old = this.#scene
    this.#scene = scene
    if (scene.color !== old.color) this.#palette = null
    if (scene.rows !== old.rows) this.#place()
    if (scene.tune !== old.tune) this.#match(scene.tune)
    this.#fit()
    this.wake()
  }

  setMotion(motion: Motion): void {
    this.#motion = motion
    if (motion === 'off') this.#arrive()
    this.wake()
  }

  refresh(revision: string): void {
    if (revision === this.#revision) return
    this.#revision = revision
    this.#palette = null
    this.wake()
  }

  listen(listener: Listener | null): void {
    this.#listener = listener
    if (listener) this.#lift = null
    this.wake()
  }

  /** The line that was sung gathers in the notes that were made of it. */
  gather(listener: Listener, from: readonly number[]): void {
    const { tune } = this.#scene
    if (this.#motion !== 'lively') return
    tune.forEach((note, i) => {
      const shown = this.#shown.find((one) => !one.leaves && sameNote(one.note, note))
      if (!shown) return
      const begin = from[i] ?? 0
      const end = from[i + 1] ?? Number.POSITIVE_INFINITY
      shown.waits = 0.22 + i * 0.05
      shown.size = 0
      for (const { time, key } of listener.line) {
        if (key === null || time < begin || time >= end) continue
        const share = Math.min(1, (time - begin) / 0.5)
        this.#specks.push({
          ...this.#lineAt(listener, time, key),
          toX: note.step + share * Math.max(0.35, note.length - 0.5),
          toY: shown.y,
          age: 0,
          waits: i * 0.05,
        })
      }
    })
    this.wake()
  }

  /** The tune begins. */
  begin(): void {
    this.#pages?.begin()
    this.wake()
  }

  /** Something begins to sound. */
  strike(notes: readonly TuneNote[]): void {
    for (const note of notes) {
      const shown = this.#shown.find((one) => !one.leaves && sameNote(one.note, note))
      if (!shown) continue
      shown.glow = 1
      if (this.#motion === 'lively')
        this.#rings.push({
          x: shown.x * this.#cell.wide + ROOM + this.#body.wide / 2,
          y: shown.y,
          age: 0,
        })
    }
    this.wake()
  }

  wake(): void {
    if (!this.#gone) wake(this)
  }

  step(dt: number): boolean {
    if (!this.#visible) {
      this.#arrive()
      return false
    }
    this.#at = this.#player.position()
    const { steps } = this.#scene
    if (this.#at !== null) this.#pages?.show(this.#at / steps, 1 / steps, this.#motion === 'lively')
    else if (!this.#player.plays) this.#pages?.end()
    // Also in the moment before the first note, or nobody would wake it for that.
    let moves = this.#player.plays || this.#listener !== null
    if (this.#motion === 'off') this.#arrive()
    const share = 1 - Math.exp(-dt * 17)
    for (const one of this.#shown) {
      const toY = this.#rowOf.get(one.note.note) ?? one.y
      one.glow = one.glow < 0.01 ? 0 : one.glow * Math.exp(-dt * 3.2)
      if (one.waits > 0) one.waits -= dt
      else one.size += ((one.leaves ? 0 : 1) - one.size) * share
      one.x += (one.note.step - one.x) * share
      one.y += (toY - one.y) * share
      one.long += (one.note.length - one.long) * share
      const rests =
        one.waits <= 0 &&
        one.glow === 0 &&
        Math.abs(one.x - one.note.step) + Math.abs(one.y - toY) < 0.004 &&
        Math.abs(one.long - one.note.length) < 0.004 &&
        Math.abs(one.size - (one.leaves ? 0 : 1)) < 0.01
      if (!rests) moves = true
    }
    this.#shown = this.#shown.filter((one) => !one.leaves || one.size > 0.03)
    for (const ring of this.#rings) ring.age += dt
    this.#rings = this.#rings.filter(({ age }) => age < RING)
    for (const speck of this.#specks) {
      if (speck.waits > 0) speck.waits -= dt
      else speck.age += dt / 0.42
    }
    this.#specks = this.#specks.filter(({ age }) => age < 1)
    this.#paint()
    return moves || this.#rings.length > 0 || this.#specks.length > 0
  }

  destroy(): void {
    this.#gone = true
    forget(this)
    this.#pages?.destroy()
    this.#resize.disconnect()
    this.#visibility.disconnect()
  }

  #place(): void {
    this.#rowOf = new Map(this.#scene.rows.map((note, row) => [note, row]))
  }

  #new(note: TuneNote, size: number, waits: number): Shown {
    const y = this.#rowOf.get(note.note) ?? 0
    return { note, x: note.step, y, long: note.length, size, waits, leaves: false, glow: 0 }
  }

  /** Finds out which note became which, so that one that was moved also moves in the picture. */
  #match(tune: readonly TuneNote[]): void {
    const left = new Set(this.#shown.filter((one) => !one.leaves))
    const fresh: TuneNote[] = []
    for (const note of tune) {
      const same = [...left].find((one) => sameNote(one.note, note))
      if (same) left.delete(same)
      else fresh.push(note)
    }
    // More than a few at once is another tune.
    const moved = fresh.length <= 3
    for (const note of fresh) {
      let nearest: Shown | null = null
      let least = Number.POSITIVE_INFINITY
      if (moved)
        for (const one of left) {
          const away =
            Math.abs(one.note.step - note.step) + Math.abs(one.note.note - note.note) * 0.5
          if (away < least) {
            least = away
            nearest = one
          }
        }
      if (nearest) {
        left.delete(nearest)
        nearest.note = note
      } else this.#shown.push(this.#new(note, 0, 0))
    }
    for (const one of left) one.leaves = true
  }

  /** Puts everything where it goes. */
  #arrive(): void {
    this.#shown = this.#shown.filter((one) => !one.leaves)
    for (const one of this.#shown) {
      Object.assign(one, { x: one.note.step, long: one.note.length, size: 1, waits: 0 })
      one.y = this.#rowOf.get(one.note.note) ?? one.y
    }
    this.#rings = []
    this.#specks = []
  }

  #fit(): void {
    const { clientWidth: width, clientHeight: height } = this.#box
    const density = sharpnessOf(this.#box)
    if (width === 0 || height === 0) return
    if (width === this.#width && height === this.#height && density === this.#density) return
    this.#sheet.fit(width, height, density)
    this.#width = width
    this.#height = height
    this.#density = density
    this.#paint()
    this.wake()
  }

  /** Where a moment of the line is on the board, in cells. */
  #lineAt(listener: Listener, time: number, key: number): { x: number; y: number } {
    const { rows, steps } = this.#scene
    const high = rows[0] ?? key
    const low = rows.at(-1) ?? key
    // Whole octaves, so that a whistle and a deep voice are both on the board.
    if (this.#lift === null || key + this.#lift > high + 3 || key + this.#lift < low - 3)
      this.#lift =
        key > low - 1 && key < high + 1 ? 0 : Math.round(((high + low) / 2 - key) / 12) * 12
    const at = Math.min(high, Math.max(low, key + this.#lift))
    let row = rows.length - 1
    while (row > 0 && (rows[row] ?? 0) < at) row--
    const [here = at, below = at] = [rows[row], rows[row + 1]]
    const y = here === below ? row : row + (here - at) / (here - below)
    return { x: ((time - (listener.begin ?? time)) / listener.room) * steps, y }
  }

  #paint(): void {
    if (this.#width === 0 || !this.#sheet.draws) return
    if (!this.#palette) {
      this.#palette = readPalette(this.#canvas)
      this.#brush.color(this.#palette, this.#scene.color)
    }
    this.#sheet.clear()
    this.#grid()
    // What was there steps back for the voice, and is still there if nothing comes of it.
    this.#brush.strength = this.#listener ? 0.22 : 1
    this.#wires()
    for (const one of this.#shown) this.#note(one)
    this.#brush.strength = 1
    this.#flying()
    this.#sheet.show()
  }

  get #cell(): { wide: number; high: number } {
    const { steps, rows } = this.#scene
    return { wide: this.#width / steps, high: this.#height / Math.max(1, rows.length) }
  }

  /** The places that are free, and the rings that pass over them. */
  #grid(): void {
    const { steps, rows, home, tune } = this.#scene
    const taken = new Set<number>()
    for (const { step, note, length } of tune)
      for (let i = 0; i < length; i++) taken.add(note * 100 + step + i)
    const { wide, high } = this.#cell
    const listens = this.#listener !== null
    const middle = this.#body.wide / 2
    const at = this.#motion === 'lively' ? this.#at : null
    rows.forEach((note, row) => {
      const isHome = (note - home) % 12 === 0
      for (let step = 0; step < steps; step++) {
        if (taken.has(note * 100 + step)) continue
        const x = step * wide + ROOM + middle
        const y = (row + 0.5) * high
        let up = at === null ? 0 : Math.exp(-(((step + 0.15 - at) * 1.7) ** 2)) * 0.5
        for (const ring of this.#rings) {
          const share = ring.age / RING
          const far = Math.hypot(x - ring.x, y - (ring.y + 0.5) * high)
          up += (1 - share) * Math.exp(-(((far - share * FAR * 1.7) / 13) ** 2))
        }
        const strong = (isHome ? 0.16 : 0) + (step % BAR === 0 ? 0.14 : 0)
        this.#brush.dot(
          x,
          y,
          0.95 + strong * 1.6 + up * 1.3,
          (0.27 + strong) * (listens ? 0.6 : 1) + up * 0.6,
          up,
        )
      }
    })
  }

  /** The box of a note in dots. It is at the beginning of its step, and leaves room for a wire. */
  get #body(): { across: number; down: number; wide: number } {
    const { wide, high } = this.#cell
    const across = Math.max(2, Math.min(5, Math.floor((wide - ROOM - 9) / GAP) + 1))
    const down = Math.max(2, Math.min(4, Math.floor((high - 6) / GAP) + 1))
    return { across, down, wide: (across - 1) * GAP }
  }

  /** From each note to the next, as between all things that belong together. */
  #wires(): void {
    const { wide, high } = this.#cell
    const body = this.#body
    const line = this.#shown
      .filter((one) => !one.leaves)
      .sort((a, b) => a.note.step - b.note.step || b.note.note - a.note.note)
      .filter((one, i, all) => one.note.step !== all[i - 1]?.note.step)
    const at = this.#motion === 'lively' && this.#at !== null ? this.#at * wide + ROOM : null
    for (let i = 1; i < line.length; i++) {
      const [from, to] = [line[i - 1], line[i]]
      if (!from || !to) continue
      // A chord can go on while the next note begins.
      const long = Math.min(from.long, to.x - from.x)
      const fromX = (from.x + long - 1) * wide + ROOM + body.wide + 5
      const toX = to.x * wide + ROOM - 5
      if (toX - fromX < 2) continue
      const fromY = (from.y + 0.5) * high
      const toY = (to.y + 0.5) * high
      const seen = Math.min(from.size, to.size)
      // Two steps along the curve at a time would leave holes where it is steep.
      const count = Math.ceil((toX - fromX + Math.abs(toY - fromY)) * 1.5)
      let lastX = fromX - WIRE
      let lastY = fromY
      for (let dot = 0; dot <= count; dot++) {
        const t = dot / count
        const x = fromX + (toX - fromX) * t
        const y = fromY + (toY - fromY) * t * t * (3 - 2 * t)
        if (Math.hypot(x - lastX, y - lastY) < WIRE) continue
        lastX = x
        lastY = y
        const behind = at === null ? -1 : (at - x) / 18
        const light = behind >= 0 && behind < 1 ? 1 - behind : 0
        this.#brush.dot(x, y, 0.85 + light * 0.95, (0.5 + light * 0.5) * seen, light)
      }
    }
  }

  /** A box of dots, and three strands for as long as it is held. They light up as it sounds. */
  #note({ note, x, y, long, size, glow }: Shown): void {
    if (size < 0.02) return
    const { wide, high } = this.#cell
    const { across, down, wide: bodyWide } = this.#body
    const left = x * wide + ROOM
    const middle = (y + 0.5) * high
    const top = middle - ((down - 1) * GAP) / 2
    const at = this.#at
    const sounds = at !== null && at >= note.step && at < note.step + note.length
    const light = Math.max(sounds ? 0.8 : 0, glow)
    for (let column = 0; column < across; column++)
      for (let row = 0; row < down; row++)
        this.#brush.dot(
          left + column * GAP,
          top + row * GAP,
          (1.7 + light * 0.3 + glow * 0.45) * size,
          (0.8 + light * 0.2) * size,
          light,
        )
    const end = (x + long - 1) * wide + ROOM + bodyWide
    const here = at === null ? 0 : at * wide + ROOM
    for (let dot = left + bodyWide + STRAND; dot <= end + 0.5; dot += WIRE) {
      const passed = sounds && (this.#motion !== 'lively' || dot <= here)
      const head = passed && this.#motion === 'lively' ? Math.max(0, 1 - (here - dot) / 18) : 0
      for (let strand = -1; strand <= 1; strand++)
        this.#brush.dot(
          dot,
          middle + strand * STRAND,
          0.9 + (passed ? 0.25 : 0) + head * 0.5,
          (passed ? 1 : 0.62) * size,
          passed ? 1 : glow,
        )
    }
  }

  /** The line of the voice, what flies from it to the notes, and the rings of what sounds. */
  #flying(): void {
    const { wide, high } = this.#cell
    for (const { x, y, age } of this.#rings) {
      const share = age / RING
      const left = 1 - share
      const far = FAR * (1 - left * left)
      const dots = Math.max(8, Math.round(far / 1.5))
      for (let i = 0; i < dots; i++) {
        const angle = (i / dots) * 2 * Math.PI
        this.#brush.dot(
          x + Math.cos(angle) * far,
          (y + 0.5) * high + Math.sin(angle) * far,
          0.7 + 0.9 * left,
          left * 0.75,
          1,
        )
      }
    }
    const listener = this.#listener
    if (listener) {
      const last = listener.line.length - 1
      listener.line.forEach(({ time, key, loud }, i) => {
        if (key === null) return
        const { x, y } = this.#lineAt(listener, time, key)
        const fresh = i > last - 8 ? 1 - (last - i) / 8 : 0
        this.#brush.dot(
          x * wide,
          (y + 0.5) * high,
          1.3 + Math.min(1.4, loud * 5) + fresh * 1.4,
          0.85,
          1,
        )
      })
    }
    for (const { x, y, toX, toY, age } of this.#specks) {
      const share = age * age * (3 - 2 * age)
      this.#brush.dot(
        (x + (toX - x) * share) * wide,
        (y + (toY - y) * share + 0.5) * high,
        1.9 - share * 0.5,
        0.9,
        1 - share * 0.6,
      )
    }
  }
}
