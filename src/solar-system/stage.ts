import { type Name, settle } from '../dot-globe/names'
import { Eye } from '../dot-globe/sphere'
import { Turn, turnByHand, turnByKey } from '../dot-globe/turn'
import { Board } from '../engine/board'
import type { Palette } from '../engine/palette'
import { type Motion, type Tone, Wire } from '../engine/wire'
import { type Pen, Picture, placeOf, project, reachOf, sizeOf, sunOf, type View } from './picture'
import { FIRST, fitIn } from './still'
import type { Planet } from './system'

const LIMITS = [0.1, 1.45] as const
const MOST_SPEED = 20
/** How fast time goes while the view is with one planet. */
const SLOW = 0.3
/** Narrower than this what is said about a planet goes under it, not beside it. The same as in the CSS. */
export const NARROW = 560
/** How quickly the view glides to a planet. */
const GLIDE = 5.2

export interface SystemScene {
  planets: readonly Planet[]
  /** The day that it begins with, if the page asks for one. */
  day: number | null
  belt: boolean
  light: Tone
  speed: number
  /** Shows all names, not only that of the planet that is pointed at. */
  names: boolean
  chosen: string | null
  buttons: ReadonlyMap<string, HTMLElement>
  /** The name of the middle. */
  center: HTMLElement | null
}

interface Label extends Name {
  /** `null` for the middle, which cannot be chosen. */
  id: string | null
  button: HTMLElement
  text: HTMLElement | null
  said: string
}

/** A number that follows another one like something with weight, and does not swing over it. */
class Follow {
  value: number
  #speed = 0

  constructor(value: number) {
    this.value = value
  }

  /** Returns true while it is on its way. */
  to(goal: number, dt: number, near: number): boolean {
    const away = this.value - goal
    const pull = (this.#speed + GLIDE * away) * dt
    const left = Math.exp(-GLIDE * dt)
    this.value = goal + (away + pull) * left
    this.#speed = (this.#speed - GLIDE * pull) * left
    if (Math.abs(this.value - goal) > near || Math.abs(this.#speed) > near) return true
    this.jump(goal)
    return false
  }

  jump(goal: number): void {
    this.value = goal
    this.#speed = 0
  }
}

/** Draws a system that moves, turns by hand, and glides to the planet that is chosen. */
export class SystemStage {
  readonly #view: HTMLElement
  readonly #board: Board
  readonly #picture = new Picture()
  readonly #eye = new Eye()
  readonly #turn = new Turn(FIRST.yaw, FIRST.pitch, LIMITS)
  readonly #resize = new ResizeObserver(() => this.#measure())
  readonly #ends: (() => void)[]
  readonly #pen: Pen
  #ctx: CanvasRenderingContext2D | null = null
  #palette: Palette | null = null
  #motion: Motion
  #scene: SystemScene | null = null
  #labels = new Map<string, Label>()
  #middle: Label | null = null
  #width = 0
  #height = 0
  #time = 0
  #pace = 1
  #pointed: string | null = null
  #focused: string | null = null
  #lit = new Map<string, number>()

  /**
   * What the view looks at, in pixels from the sun, how far that is on the screen from where the sun
   * rests, and how near. All rest at 0, so that the sun does not lag behind a hand that tilts it.
   */
  #atX = new Follow(0)
  #atY = new Follow(0)
  #onX = new Follow(0)
  #onY = new Follow(0)
  #zoom = new Follow(1)
  #alone = new Follow(0)

  constructor(view: HTMLElement, canvas: HTMLCanvasElement, scene: SystemScene, motion: Motion) {
    this.#view = view
    this.#motion = motion
    this.#pen = {
      dot: (x, y, size, strength, tone) => {
        const ctx = this.#ctx
        if (!ctx || strength < 0.015 || x < -4 || y < -4) return
        if (x > this.#width + 4 || y > this.#height + 4) return
        ctx.fillStyle = this.#palette?.solid(tone) ?? tone
        ctx.globalAlpha = Math.min(1, strength)
        if (size < 1.9) {
          ctx.fillRect(x - size / 2, y - size / 2, size, size)
          return
        }
        ctx.beginPath()
        ctx.arc(x, y, size / 2, 0, 6.2832)
        ctx.fill()
      },
      clear: (x, y, radius) => {
        const ctx = this.#ctx
        if (!ctx) return
        // Not taken out of the canvas, or what the page has behind it would shine through a planet.
        ctx.globalAlpha = 1
        ctx.fillStyle = this.#palette?.solid('ground') ?? 'ground'
        ctx.beginPath()
        ctx.arc(x, y, radius, 0, 6.2832)
        ctx.fill()
      },
    }
    // The board draws once for each wire, so one that is never seen stands for the system.
    this.#board = new Board(canvas, {
      wires: [new Wire()],
      motion,
      painter: (ctx, _, palette) => {
        this.#ctx = ctx
        this.#palette = palette
        if (this.#scene && this.#width > 0) this.#picture.draw(this.#now(this.#scene), this.#pen)
      },
      tracks: (width, height) => {
        this.#fit(width, height)
        return []
      },
      onStep: (dt, now) => this.#step(dt, now),
    })
    this.#ends = [
      turnByHand(view, this.#turn, {
        radius: () => this.#radius(),
        changed: () => this.#board.wake(),
        mine: (target) => !(target instanceof Element && target.closest('.dz-solar-said')),
      }),
      this.#listen(),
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

  show(scene: SystemScene): void {
    const old = this.#labels
    this.#labels = new Map()
    for (const { id } of scene.planets) {
      const button = scene.buttons.get(id)
      if (button) this.#labels.set(id, this.#labelOf(id, button, old.get(id)))
    }
    const middle = this.#middle
    this.#middle = scene.center && this.#labelOf(null, scene.center, middle ?? undefined)
    for (const [id, { text }] of old)
      if (text && this.#labels.get(id)?.text !== text) this.#resize.unobserve(text)
    // What has moved since another day does not count any more.
    if (this.#scene && this.#scene.day !== scene.day) this.#time = 0
    this.#scene = scene
    this.#measure()
  }

  #labelOf(id: string | null, button: HTMLElement, old: Label | undefined): Label {
    if (old?.button === button) return old
    const text = button.querySelector<HTMLElement>('span')
    if (text) this.#resize.observe(text)
    const nowhere = {
      x: 0,
      y: 0,
      front: false,
      width: 0,
      height: 0,
      away: 0,
      rests: 0,
      fading: null,
    }
    return { id, button, text, ...nowhere, side: null, said: '' }
  }

  destroy(): void {
    for (const end of this.#ends) end()
    this.#resize.disconnect()
    this.#board.destroy()
  }

  /** What is pointed at or has the focus of the keyboard shows its name, and waits. */
  #listen(): () => void {
    const view = this.#view
    const bodyOf = (target: EventTarget | null) => {
      const button = target instanceof Element ? target.closest('button') : null
      for (const label of this.#labels.values()) if (label.button === button) return label.id
      return null
    }
    const over = ({ target, pointerType }: PointerEvent) => {
      this.#pointed = pointerType === 'touch' ? null : bodyOf(target)
      this.#board.wake()
    }
    const leave = () => {
      this.#pointed = null
      this.#board.wake()
    }
    const focus = ({ target }: FocusEvent) => {
      const seen = target instanceof Element && target.matches(':focus-visible')
      this.#focused = seen ? bodyOf(target) : null
      this.#board.wake()
    }
    const blur = () => {
      this.#focused = null
      this.#board.wake()
    }
    const key = (event: KeyboardEvent) => {
      // Keys in what is said about a planet belong to it.
      const own = event.target === view || bodyOf(event.target) !== null
      if (!own || !turnByKey(this.#turn, event)) return
      event.preventDefault()
      this.#board.wake()
    }
    view.addEventListener('pointerover', over)
    view.addEventListener('pointerleave', leave)
    view.addEventListener('focusin', focus)
    view.addEventListener('focusout', blur)
    view.addEventListener('keydown', key)
    return () => {
      view.removeEventListener('pointerover', over)
      view.removeEventListener('pointerleave', leave)
      view.removeEventListener('focusin', focus)
      view.removeEventListener('focusout', blur)
      view.removeEventListener('keydown', key)
    }
  }

  #radius(): number {
    return fitIn(this.#width, this.#height, this.#turn.pitch).radius
  }

  #fit(width: number, height: number): void {
    const first = this.#width === 0
    this.#width = width
    this.#height = height
    if (first) {
      // A narrow box is as high as it is wide, so more of it is used when it is seen from above.
      // It tilts there from the picture that the server sent.
      if (width < NARROW) this.#turn.to(FIRST.yaw, FIRST.pitch + 0.3)
    }
    // At once, or the system would swim after a window that gets another size.
    this.#look(0, first || this.#scene?.chosen == null)
    this.#place(0)
  }

  #measure(): void {
    for (const label of [...this.#labels.values(), ...(this.#middle ? [this.#middle] : [])]) {
      label.width = label.text?.offsetWidth ?? 0
      label.height = label.text?.offsetHeight ?? 0
    }
    this.#place(0)
    this.#board.wake()
  }

  #now(scene: SystemScene): View {
    const { yaw, pitch } = this.#turn
    const zoom = this.#zoom.value
    const rest = fitIn(this.#width, this.#height, pitch)
    return {
      eye: this.#eye,
      seen: `${yaw} ${pitch}`,
      radius: rest.radius,
      x: rest.x + this.#onX.value - this.#atX.value * zoom,
      y: rest.y + this.#onY.value - this.#atY.value * zoom,
      zoom,
      time: this.#time,
      planets: scene.planets,
      belt: scene.belt,
      lit: (id) => this.#lit.get(id) ?? 0,
      alone: this.#alone.value,
      chosen: scene.chosen,
      light: scene.light,
    }
  }

  /** Lets the view go to where it should be. Returns true while it is on its way. */
  #look(dt: number, jump: boolean): boolean {
    const [width, height] = [this.#width, this.#height]
    this.#eye.look(this.#turn.yaw, this.#turn.pitch)
    const chosen = this.#scene?.planets.find(({ id }) => id === this.#scene?.chosen)
    const { x, y } = fitIn(width, height, this.#turn.pitch)
    let goals = [0, 0, 0, 0, 1, 0]
    if (chosen) {
      const radius = this.#radius()
      const at = project(this.#eye, placeOf(chosen, this.#time), radius)
      const narrow = width < NARROW
      const wanted = Math.min(width * 0.13, height * (narrow ? 0.13 : 0.19))
      // Room for rings and moons.
      const wide = reachOf(chosen, 1) > 1.8 ? 1.45 : 1
      const zoom = Math.min(4.5, Math.max(1.5, wanted / wide / (sizeOf(chosen, radius) * at.near)))
      const left = width * (narrow ? 0.5 : 0.27)
      const top = height * (narrow ? 0.29 : 0.5)
      goals = [at.x, at.y, left - x, top - y, zoom, 1]
    }
    let moving = false
    const all = [this.#atX, this.#atY, this.#onX, this.#onY, this.#zoom, this.#alone]
    all.forEach((follow, i) => {
      const goal = goals[i] ?? 0
      if (jump) follow.jump(goal)
      else if (follow.to(goal, dt, i < 4 ? 0.05 : 0.0005)) moving = true
    })
    return moving
  }

  #step(dt: number, now: Motion): boolean {
    const scene = this.#scene
    if (!scene || this.#width === 0) return false
    // Out of sight the board says that motion is off. Then it stands, and goes on from there.
    if (now === 'off' && this.#motion !== 'off') return false
    const still = this.#motion === 'off'
    const lively = this.#motion === 'lively'
    const turned = this.#turn.step(dt, this.#motion)

    // A planet that runs away is hard to press.
    const attended = this.#pointed !== null || this.#focused !== null
    const pace = attended ? 0 : scene.chosen === null ? 1 : SLOW
    this.#pace += (pace - this.#pace) * (1 - Math.exp(-dt * 5))
    if (Math.abs(pace - this.#pace) < 0.002) this.#pace = pace
    const speed = Number.isFinite(scene.speed) ? Math.min(MOST_SPEED, Math.max(0, scene.speed)) : 1
    if (lively) this.#time += dt * speed * this.#pace

    let lights = false
    for (const { id } of scene.planets) {
      const goal = id === this.#pointed || id === this.#focused || id === scene.chosen ? 1 : 0
      const before = this.#lit.get(id) ?? 0
      let next = before + (goal - before) * (still ? 1 : 1 - Math.exp(-dt * 5.5))
      if (Math.abs(goal - next) < 0.004) next = goal
      this.#lit.set(id, next)
      if (next !== goal) lights = true
    }
    const glides = this.#look(dt, still)
    const waits = this.#place(dt)
    const moves = lively && speed > 0 && (pace > 0 || this.#pace > 0)
    return moves || turned || lights || glides || waits
  }

  /** Puts the buttons over their planets. Returns true while a name waits for its turn. */
  #place(dt: number): boolean {
    const scene = this.#scene
    const [width, height] = [this.#width, this.#height]
    if (!scene || width === 0) return false
    const { eye, radius, x, y, zoom } = this.#now(scene)
    const order: Label[] = []
    for (const planet of scene.planets) {
      const label = this.#labels.get(planet.id)
      if (!label) continue
      const at = project(eye, placeOf(planet, this.#time), radius * zoom)
      const r = sizeOf(planet, radius) * at.near * zoom
      label.x = x + at.x
      label.y = y + at.y
      label.away = reachOf(planet, r) + 8
      const asked = planet.id === this.#pointed || planet.id === this.#focused
      label.front = (scene.names || asked) && planet.id !== scene.chosen
      const size = Math.round(Math.max(24, 2 * r + 12))
      this.#write(label, size)
      // The one that is asked for finds a side before the others.
      if (asked) order.unshift(label)
      else order.push(label)
    }
    const middle = this.#middle
    if (middle) {
      middle.x = x
      middle.y = y
      // Beside the light around it.
      middle.away = sunOf(radius) * zoom ** 0.6 * 1.75
      middle.front = scene.names && scene.chosen === null
      this.#write(middle, 0)
      order.push(middle)
    }
    settle(order, { width, height, dt, wires: () => [] })
    for (const { button, side, front, id, fading } of order) {
      // Somebody points at it, so its name is shown even if there is no good place for it.
      const asked = id !== null && (id === this.#pointed || id === this.#focused)
      const shown = side ?? (front && asked ? 'right' : (fading?.side ?? 'none'))
      if (button.dataset.side !== shown) button.dataset.side = shown
      button.toggleAttribute('data-fading', fading !== null)
    }
    if (this.#view.dataset.placed === undefined) this.#view.dataset.placed = ''
    return order.some(({ front, side, rests, fading }) => fading || (front && !side && rests > 0))
  }

  #write(label: Label, size: number): void {
    const { button, x, y, away } = label
    const said = `translate(${(x - size / 2).toFixed(1)}px, ${(y - size / 2).toFixed(1)}px)|${size}|${away.toFixed(0)}`
    if (label.said === said) return
    label.said = said
    button.style.transform = said.slice(0, said.indexOf('|'))
    button.style.width = button.style.height = `${size}px`
    button.style.setProperty('--dz-solar-away', `${away.toFixed(0)}px`)
  }
}
