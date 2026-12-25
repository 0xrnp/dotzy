import { DotBoard, type Move } from '../dot-board'
import { noise } from '../engine/painters/shared'
import type { Motion, Tone } from '../engine/wire'
import { AHEAD, type Animal, type Beat, compose, type Movement } from './animal'
import { ACCENT, NOTHING, SHADE } from './picture'
import { drawSpark, type Spark, sparksOf } from './sparks'

export const MOODS = ['happy', 'busy', 'worried', 'asleep'] as const

export type DotPetMood = (typeof MOODS)[number]

/** Rows of dots over the animal, for hearts and the like. They take no room on the page. */
export const ABOVE = 10

/** Sizes of the dots, for the picture of a server as well. */
export const BIG = 0.86
export const SMALL = 0.5
export const FAINT = 0.8

/** Dots appear from the feet up when a pet comes to a page. */
const ARRIVES: Move = { seconds: 0.4, ease: 'pop' }

const FLIES: Move = { seconds: 0.1, ease: 'settle' }

/** Seconds without anybody before it falls asleep. */
const TIRED_AFTER = 40
/** It loses interest in a pointer that rests for so many seconds. */
const BORED_AFTER = 6
/** It opens one eye for somebody far away, but not more often than this. */
const PEEK_EVERY = 12
/** Milliseconds. The eyes are quick, and the head comes after them. */
const EYES_AFTER = 80
const HEAD_AFTER = 260
/** Seconds that a pet without movement shows that it was stroked. */
const SMILES_FOR = 1.6

const BLINK: Movement = [['sit', 0.12, { eyes: 'line' }]]
const BLINKS_TWICE: Movement = [
  ['sit', 0.1, { eyes: 'line' }],
  ['sit', 0.14],
  ['sit', 0.1, { eyes: 'line' }],
]

/** The pose for a mood where nothing moves, and on a server. */
export const posterOf = (animal: Animal, mood: DotPetMood | undefined): Beat =>
  (mood && animal.movements[mood][0]) || ['sit', 1]

export interface PetOptions {
  animal: Animal
  color: Tone
  mood: DotPetMood | undefined
  /** Pixels between dots. */
  gap: number
  motion: Motion
  walks: boolean
}

/** The life of one animal: what it does next, and where. */
export class Pet {
  readonly #board: DotBoard
  readonly #canvas: HTMLCanvasElement
  /** What goes from side to side, inside of its box. */
  readonly #body: HTMLElement
  readonly #box: HTMLElement
  readonly #sight: IntersectionObserver
  readonly #size: ResizeObserver
  readonly #seed: number
  #options: PetOptions
  #coat: number
  readonly #accent: number
  #chance = 0

  #beat: Beat = ['sit', 1]
  /** Seconds since the pose began. */
  #age = 0
  #timer: ReturnType<typeof setTimeout> | undefined
  #sparks: Spark[] = []
  /** Until somebody sees it, it has not come to the page yet. */
  #here = false
  #paused = false
  #inSight = true

  #sleeps = false
  #nextHabit = 0
  #rests = 0
  /** Seconds since anybody was there. */
  #alone = 0
  #lastPeek = Number.NEGATIVE_INFINITY

  #pointer: readonly [x: number, y: number] | null = null
  #eyesTimer: ReturnType<typeof setTimeout> | undefined
  #headTimer: ReturnType<typeof setTimeout> | undefined
  #look = { x: 0, y: 0, head: 0 }
  #flipped = false

  /** Pixels from the left side of the box, and how many there are. */
  #x = 0
  #room = 0
  #goesTo: number | null = null
  #jumpedFor = ''

  constructor(
    canvas: HTMLCanvasElement,
    {
      body,
      box,
      seed,
      wasThere,
    }: {
      body: HTMLElement
      box: HTMLElement
      /** Two pets on a page with other seeds do not blink together. */
      seed: string
      /** The page already showed the same dots, without scripts. */
      wasThere: boolean
    },
    options: PetOptions,
  ) {
    this.#canvas = canvas
    this.#body = body
    this.#box = box
    this.#options = options
    this.#seed = [...seed].reduce((sum, sign) => (sum * 31 + sign.charCodeAt(0)) % 9973, 7)
    this.#nextHabit = this.#seed
    const { animal, gap, motion, color } = options
    this.#board = new DotBoard(canvas, {
      columns: animal.columns,
      rows: animal.rows + ABOVE,
      gap,
      motion,
      grain: 0,
      onStep: (dt, now) => this.#step(dt, now),
      onScreen: () => this.#place(),
    })
    this.#coat = this.#board.tone(color)
    this.#accent = this.#board.tone('accent')
    this.#beat = posterOf(animal, options.mood)
    this.#sleeps = options.mood === 'asleep'
    this.#fill()
    if (wasThere || motion === 'off') {
      this.#here = true
      this.#board.go()
      this.#board.settle()
    } else this.#board.whenSeen(() => this.#arrive())

    this.#sight = new IntersectionObserver((entries) => {
      this.#inSight = entries.at(-1)?.isIntersecting ?? true
      this.#rouse()
    })
    this.#sight.observe(box)
    this.#size = new ResizeObserver(() => this.#place())
    this.#size.observe(box)
    document.addEventListener('visibilitychange', this.#rouse)
    this.#place(true)
    this.#live()
  }

  update(options: PetOptions): void {
    const old = this.#options
    const { animal, gap, motion, color, mood, walks } = options
    if (Object.entries(old).every(([key, value]) => Reflect.get(options, key) === value)) return
    this.#options = options
    this.#coat = this.#board.tone(color)
    this.#board.update({
      columns: animal.columns,
      rows: animal.rows + ABOVE,
      gap,
      motion,
    })
    this.#place(walks !== old.walks)
    if (mood === old.mood && motion === old.motion && animal === old.animal) {
      this.#draw()
      return
    }
    this.#sparks = []
    this.#goesTo = null
    this.#sleeps = mood === 'asleep'
    this.#alone = 0
    if (this.#paused) {
      // For the moment when it comes back into sight.
      this.#beat = posterOf(animal, mood)
      this.#draw()
    }
    if (mood === old.mood || motion !== 'lively') this.#live()
    else this.#enter(mood, old.mood)
  }

  refresh(revision: string): void {
    this.#board.refresh(revision)
  }

  /** Somebody points at the page, here. */
  notice(clientX: number, clientY: number): void {
    this.#pointer = [clientX, clientY]
    this.#alone = 0
    if (this.#paused || this.#options.motion !== 'lively') return
    this.#eyesTimer ??= setTimeout(() => {
      this.#eyesTimer = undefined
      this.#see()
    }, EYES_AFTER)
  }

  stroke(): void {
    const { animal, mood, motion } = this.#options
    this.#alone = 0
    this.#goesTo = null
    const stroked = animal.movements.stroked
    if (motion !== 'lively') {
      const first = stroked[0]
      if (!first) return
      clearTimeout(this.#timer)
      if (mood !== 'asleep') this.#beat = first
      this.#sparks = []
      this.#send(first, 0.35)
      this.#draw()
      this.#later(SMILES_FOR, () => {
        this.#sparks = []
        this.#live()
      })
      return
    }
    if (mood === 'asleep') {
      // It purrs, and goes on sleeping.
      const heart = stroked.find(([, , glance]) => glance?.sends)
      if (heart) this.#send(heart)
      this.#board.wake()
      return
    }
    const joy = () => this.#play(stroked, () => this.#live())
    if (!this.#sleeps) {
      joy()
      return
    }
    this.#sleeps = false
    this.#play(animal.movements.wakes.slice(0, 2), joy)
  }

  destroy(): void {
    this.#stop()
    this.#sight.disconnect()
    this.#size.disconnect()
    document.removeEventListener('visibilitychange', this.#rouse)
    this.#board.destroy()
  }

  /** Always other numbers from 0 to 1, but the same for the same pet. */
  #any(): number {
    return noise(this.#seed + this.#chance++)
  }

  #stop(): void {
    clearTimeout(this.#timer)
    clearTimeout(this.#eyesTimer)
    clearTimeout(this.#headTimer)
    this.#eyesTimer = this.#headTimer = undefined
  }

  /** Nothing runs while nobody can see it. */
  readonly #rouse = (): void => {
    const paused = !this.#inSight || document.visibilityState === 'hidden'
    if (paused === this.#paused) return
    this.#paused = paused
    this.#stop()
    this.#sparks = []
    this.#goesTo = null
    if (!paused) this.#live()
  }

  #later(seconds: number, act: () => void): void {
    clearTimeout(this.#timer)
    this.#timer = setTimeout(act, seconds * 1000)
  }

  /** Shows a movement, one pose after the other. */
  #play(movement: Movement, then: () => void, at = 0): void {
    const beat = movement[at]
    if (!beat) {
      then()
      return
    }
    this.#show(beat)
    this.#later(beat[1], () => this.#play(movement, then, at + 1))
  }

  #loop(movement: Movement): void {
    // One without a pose would go round for ever, in no time.
    if (movement.length > 0) this.#play(movement, () => this.#loop(movement))
  }

  /** What it does when nothing else is going on. */
  #live(): void {
    if (this.#paused) return
    const { animal, mood, motion } = this.#options
    if (motion !== 'lively') {
      this.#stop()
      this.#look = { x: 0, y: 0, head: 0 }
      this.#show(posterOf(animal, mood))
    } else if (this.#sleeps) this.#loop(animal.movements.asleep)
    else if (mood) this.#loop(animal.movements[mood])
    else this.#sit()
  }

  /** From one mood to the next. */
  #enter(mood: DotPetMood | undefined, old: DotPetMood | undefined): void {
    if (this.#paused) return
    const { cheers, frightened, liesDown, wakes } = this.#options.animal.movements
    const way =
      mood === 'happy'
        ? cheers
        : mood === 'worried'
          ? frightened
          : mood === 'asleep'
            ? liesDown
            : !mood && old === 'asleep'
              ? wakes
              : []
    this.#play(way, () => this.#live())
  }

  /** Sits and looks. Now and then it blinks, or does something of its own. */
  #sit(): void {
    const { habits, movements } = this.#options.animal
    const seconds = 1.2 + 2.6 * this.#any()
    this.#rests++
    this.#show(['sit', seconds])
    this.#later(seconds, () => {
      this.#alone += seconds
      if (this.#alone > BORED_AFTER) this.#look = { x: 0, y: 0, head: 0 }
      if (this.#alone > TIRED_AFTER) {
        this.#sleeps = true
        this.#play(movements.liesDown, () => this.#live())
      } else if (this.#rests % 2 > 0 || habits.length === 0) {
        this.#play(this.#any() < 0.25 ? BLINKS_TWICE : BLINK, () => this.#sit())
      } else if (this.#room > 0 && this.#alone > BORED_AFTER && this.#any() < 0.4) {
        this.#go(this.#any() * this.#room)
      } else this.#play(habits[this.#nextHabit++ % habits.length] ?? BLINK, () => this.#sit())
    })
    // The pointer may have moved while it was doing something else.
    if (this.#alone < BORED_AFTER) this.#see()
  }

  #show(beat: Beat): void {
    this.#beat = beat
    this.#age = 0
    this.#send(beat)
    this.#draw()
    if (this.#canvas.style.transform) this.#canvas.style.transform = ''
    if (beat[2]?.jump) this.#board.wake()
  }

  #send([, , glance]: Beat, held?: number): void {
    if (!glance?.sends || (held === undefined && this.#options.motion !== 'lively')) return
    const [name, column, row] = glance.sends
    const { columns } = this.#options.animal
    const left = this.#flipped ? columns - 1 - column : column
    for (const spark of sparksOf(name, left, row, this.#flipped)) {
      if (held !== undefined) spark.age = held * spark.drawing.seconds
      this.#sparks.push(spark)
    }
  }

  /** What every dot is next. */
  #fill(): void {
    const { animal } = this.#options
    const [pose, , glance = {}] = this.#beat
    const free = pose.startsWith('sit') && !glance.look && glance.head === undefined
    const { cells } = compose(animal, pose, {
      eyes: glance.eyes ?? AHEAD.eyes,
      x: free ? this.#look.x : (glance.look?.[0] ?? 0) * (this.#flipped ? -1 : 1),
      y: free ? this.#look.y : (glance.look?.[1] ?? 0),
      head: free ? this.#look.head : (glance.head ?? 0) * (this.#flipped ? -1 : 1),
      flipped: this.#flipped,
    })
    const { size, strength, tone } = this.#board.next
    const first = ABOVE * animal.columns
    for (let dot = 0; dot < size.length; dot++) {
      const code = cells[dot - first] ?? NOTHING
      size[dot] = code === NOTHING ? 0 : code === SHADE ? SMALL : BIG
      strength[dot] = code === NOTHING ? 0 : code === SHADE ? FAINT : 1
      if (code !== NOTHING) tone[dot] = code === ACCENT ? this.#accent : this.#coat
    }
    for (const spark of this.#sparks) {
      drawSpark(spark, (x, y, light, plain) => {
        if (x < 0 || x >= animal.columns || y < -ABOVE || y >= animal.rows) return
        const dot = (y + ABOVE) * animal.columns + x
        // What flies about never makes a hole in the animal.
        if ((cells[dot - first] ?? NOTHING) !== NOTHING) return
        size[dot] = BIG * light
        strength[dot] = light
        tone[dot] = plain ? this.#coat : this.#accent
      })
    }
  }

  #draw(): void {
    this.#fill()
    if (!this.#here) return
    const [, seconds, glance] = this.#beat
    this.#board.next.delay.fill(0)
    this.#board.go(
      glance?.slow
        ? { seconds: seconds * 0.65, ease: 'glide' }
        : { seconds: Math.min(0.12, seconds * 0.8), ease: 'settle' },
    )
  }

  #arrive(): void {
    this.#here = true
    const { columns, rows } = this.#board
    const { delay } = this.#board.next
    for (let dot = 0; dot < delay.length; dot++)
      delay[dot] = (rows - Math.floor(dot / columns)) * 0.018 + noise(dot) * 0.12
    this.#fill()
    this.#board.go(ARRIVES)
  }

  /** Runs only while something flies, jumps or walks. */
  #step(dt: number, motion: Motion): boolean {
    if (motion !== 'lively') return false
    this.#age += dt
    const [, seconds, glance] = this.#beat
    const jump = glance?.jump ?? 0
    if (jump > 0) {
      const share = Math.min(1, this.#age / seconds)
      const high = 4 * jump * this.#options.gap * share * (1 - share)
      this.#canvas.style.transform = share < 1 ? `translateY(${-this.#whole(high)}px)` : ''
    }
    if (this.#goesTo !== null) this.#move(dt)
    if (this.#sparks.length > 0) {
      for (const spark of this.#sparks) spark.age += dt
      this.#sparks = this.#sparks.filter(({ age, drawing }) => age < drawing.seconds)
      this.#fill()
      // Quick, also in the middle of a slow breath, or they would be gone before they are there.
      this.#board.go(FLIES)
    }
    return this.#sparks.length > 0 || this.#goesTo !== null || (jump > 0 && this.#age < seconds)
  }

  /** Whole pixels of the screen, or the dots get blurred on the way. */
  #whole(pixels: number): number {
    return Math.round(pixels * devicePixelRatio) / devicePixelRatio
  }

  // From here on: where the pointer is, and going there.

  #see(): void {
    const { animal, mood, walks, gap } = this.#options
    if (!this.#pointer || this.#paused) return
    const { left, top, width, height } = this.#body.getBoundingClientRect()
    if (width === 0) return
    const x = this.#pointer[0] - left - width / 2
    const y = this.#pointer[1] - top - height * 0.35
    if (this.#sleeps) {
      if (mood) return
      const now = performance.now() / 1000
      if (Math.hypot(x, y) < height * 1.3) {
        this.#sleeps = false
        this.#play(animal.movements.wakes, () => this.#live())
      } else if (now - this.#lastPeek > PEEK_EVERY) {
        this.#lastPeek = now
        const pose = animal.movements.asleep[0]?.[0] ?? 'sit'
        this.#play([[pose, 1.1, { eyes: 'peek' }]], () => this.#live())
      }
      return
    }
    const far = Math.hypot(x, y)
    const eyesX = Math.abs(x) > Math.max(width * 0.22, far * 0.3) ? Math.sign(x) : 0
    const eyesY = Math.abs(y) > Math.max(height * 0.3, far * 0.35) ? Math.sign(y) : 0
    if (eyesX !== this.#look.x || eyesY !== this.#look.y) {
      this.#look = { ...this.#look, x: eyesX, y: eyesY }
      this.#draw()
    }
    clearTimeout(this.#headTimer)
    const head = Math.abs(x) > width ? Math.sign(x) : 0
    if (head !== this.#look.head) {
      this.#headTimer = setTimeout(() => {
        this.#look = { ...this.#look, head }
        this.#draw()
      }, HEAD_AFTER)
    }
    if (walks && !mood && this.#isFree()) this.#follow(x, y, width, gap)
  }

  /** It sits, or is on its way already. It never runs away from the keyboard. */
  #isFree(): boolean {
    const held = this.#body.matches(':focus-visible')
    return !held && (this.#goesTo !== null || this.#beat[0].startsWith('sit'))
  }

  #follow(x: number, y: number, width: number, gap: number): void {
    const to = Math.min(this.#room, Math.max(0, this.#x + x))
    if (this.#goesTo !== null) this.#goesTo = to
    else if (Math.abs(to - this.#x) > width * 0.9) this.#go(to)
    else if (Math.abs(x) < width * 0.6 && y < -14 * gap && y > -60 * gap) {
      // Once for each place, or it would not stop as long as somebody reads there.
      const place = this.#pointer?.map((n) => Math.round(n / 40)).join() ?? ''
      if (place === this.#jumpedFor) return
      this.#jumpedFor = place
      this.#play(this.#options.animal.movements.jumps, () => this.#sit())
    }
  }

  #go(to: number): void {
    this.#goesTo = to
    this.#look = { x: 0, y: 0, head: 0 }
    clearTimeout(this.#headTimer)
    const flipped = to < this.#x
    const turn: Movement = flipped === this.#flipped ? [] : [['sit', 0.1]]
    this.#play(turn, () => {
      this.#flipped = flipped
      this.#loop(this.#options.animal.movements.walks)
      this.#board.wake()
    })
  }

  #move(dt: number): void {
    const { animal, gap } = this.#options
    const { walks } = animal.movements
    // One that hops stands still between two hops, and lands before it sits.
    const hops = walks.some(([, , glance]) => glance?.jump)
    const flies = Boolean(this.#beat[2]?.jump)
    if (this.#goesTo === null || !walks.includes(this.#beat)) return
    const far = this.#goesTo - this.#x
    const step = !hops || flies ? animal.pace * gap * dt : 0
    if (Math.abs(far) > step && !this.#body.matches(':focus-visible')) {
      if (step === 0) return
      this.#x += Math.sign(far) * step
      this.#place()
      if (far < 0 !== this.#flipped) this.#go(this.#goesTo)
      return
    }
    if (Math.abs(far) <= step) this.#x = this.#goesTo
    this.#place()
    if (flies && this.#age < this.#beat[1]) return
    this.#goesTo = null
    this.#sit()
  }

  /** Puts it where it is in its box, also after the box got another size. */
  #place(begins = false): void {
    const { walks } = this.#options
    const room = walks ? Math.max(0, this.#box.clientWidth - this.#body.offsetWidth) : 0
    const start = walks && getComputedStyle(this.#box).direction === 'rtl' ? room : 0
    // Before the first width there was nowhere to go, so it stands where it begins.
    this.#x = begins || this.#room === 0 ? start : Math.min(this.#x, room)
    this.#room = room
    // A place that it cannot reach any more would let it tread against the wall for ever.
    if (this.#goesTo !== null) this.#goesTo = walks ? Math.min(this.#goesTo, room) : this.#x
    const x = this.#whole(this.#x - start)
    this.#body.style.transform = x === 0 ? '' : `translateX(${x}px)`
    // Whole pixels can leave a little room around the animal, on both sides the same.
    const drawn = Number.parseFloat(this.#canvas.style.width) || 0
    this.#canvas.style.left = `${this.#whole((this.#body.offsetWidth - drawn) / 2)}px`
  }
}
