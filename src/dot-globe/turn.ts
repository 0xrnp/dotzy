import type { Motion } from '../engine/wire'

/** What is left of a swing after a second. */
const SWING = 0.12
/** Slower than this, in radians a second, it stands. */
const STILL = 0.004
/** A hand that rested this long before it let go does not throw. */
const RESTED = 80
/** Pixels that a pointer moves before it is a drag and no longer a press. */
const FIRM = 5

const whole = Math.PI * 2
/** The short way around, from one angle to another. */
export const shortWay = (from: number, to: number) => {
  const way = (((to - from) % whole) + whole) % whole
  return way > Math.PI ? way - whole : way
}

/** Two angles that something is seen from. A hand turns them, and they swing, or glide to others. */
export class Turn {
  /** To the east. */
  yaw: number
  /** To the north. */
  pitch: number
  held = false
  readonly #least: number
  readonly #most: number
  #swing = { yaw: 0, pitch: 0 }
  #glide: { yaw: number; pitch: number; byYaw: number; byPitch: number; at: number } | null = null

  constructor(yaw: number, pitch: number, [least, most]: readonly [number, number]) {
    this.#least = least
    this.#most = most
    this.yaw = yaw
    this.pitch = this.#inside(pitch)
  }

  /** Where it will stand once it has arrived. */
  get goal(): { yaw: number; pitch: number } {
    const g = this.#glide
    return g
      ? { yaw: g.yaw + g.byYaw, pitch: g.pitch + g.byPitch }
      : { yaw: this.yaw, pitch: this.pitch }
  }

  by(yaw: number, pitch: number): void {
    this.yaw += yaw
    this.pitch = this.#inside(this.pitch + pitch)
  }

  hold(): void {
    this.held = true
    this.#glide = null
    this.#swing = { yaw: 0, pitch: 0 }
  }

  /** Lets go of it, at so many radians a second. */
  release(yaw = 0, pitch = 0): void {
    this.held = false
    this.#swing = { yaw, pitch }
  }

  to(yaw: number, pitch: number): void {
    const byYaw = shortWay(this.yaw, yaw)
    const byPitch = this.#inside(pitch) - this.pitch
    this.#swing = { yaw: 0, pitch: 0 }
    this.#glide = { yaw: this.yaw, pitch: this.pitch, byYaw, byPitch, at: 0 }
  }

  /** Returns true while it moves by itself. */
  step(dt: number, motion: Motion): boolean {
    const glide = this.#glide
    if (glide) {
      const seconds = 0.55 + 0.35 * Math.hypot(glide.byYaw, glide.byPitch)
      glide.at = motion === 'off' ? 1 : Math.min(1, glide.at + dt / seconds)
      const t = glide.at
      const share = t < 0.5 ? 4 * t * t * t : 1 - (2 - 2 * t) ** 3 / 2
      this.yaw = glide.yaw + glide.byYaw * share
      this.pitch = glide.pitch + glide.byPitch * share
      if (t === 1) this.#glide = null
      return t < 1
    }
    const { yaw, pitch } = this.#swing
    if (this.held || (yaw === 0 && pitch === 0)) return false
    if (motion === 'off' || Math.hypot(yaw, pitch) < STILL) {
      this.#swing = { yaw: 0, pitch: 0 }
      return false
    }
    this.by(yaw * dt, pitch * dt)
    const left = SWING ** dt
    this.#swing = { yaw: yaw * left, pitch: pitch * left }
    return true
  }

  #inside(pitch: number): number {
    return Math.min(this.#most, Math.max(this.#least, pitch))
  }
}

/**
 * Lets a pointer turn something. A finger that moves up or down scrolls the page, for which the
 * element needs `touch-action: pan-y`. Returns a function that ends it.
 */
export function turnByHand(
  element: HTMLElement,
  turn: Turn,
  {
    radius,
    changed,
    mine = () => true,
  }: {
    /** Pixels for one radian. */
    radius: () => number
    changed: () => void
    /** Whether a press on this turns it. What is written over it may want to be selected. */
    mine?: ((target: EventTarget | null) => boolean) | undefined
  },
): () => void {
  let pointer: number | null = null
  let before = turn.goal
  let [x, y, time] = [0, 0, 0]
  let speed = { yaw: 0, pitch: 0 }
  let dragged = false

  const down = (event: PointerEvent) => {
    if (event.button !== 0 || !mine(event.target)) return
    // Also when one is held already, because nobody tells when that is released outside.
    if (pointer === null) before = turn.goal
    pointer = event.pointerId
    dragged = false
    delete element.dataset.turning
    ;[x, y, time] = [event.clientX, event.clientY, event.timeStamp]
    speed = { yaw: 0, pitch: 0 }
    turn.hold()
    changed()
  }
  const move = (event: PointerEvent) => {
    if (event.pointerId !== pointer) return
    if (event.buttons === 0) {
      end(event)
      return
    }
    const [dx, dy] = [event.clientX - x, event.clientY - y]
    if (!dragged) {
      if (Math.hypot(dx, dy) < FIRM) return
      dragged = true
      // Not before, or a press would no longer reach what is under it.
      element.setPointerCapture(event.pointerId)
      element.dataset.turning = ''
    }
    const size = Math.max(1, radius())
    const [yaw, pitch] = [-dx / size, dy / size]
    const seconds = Math.max(1, event.timeStamp - time) / 1000
    // A little of the moves before, because a single one is uneven.
    speed = {
      yaw: speed.yaw * 0.6 + (yaw / seconds) * 0.4,
      pitch: speed.pitch * 0.6 + (pitch / seconds) * 0.4,
    }
    ;[x, y, time] = [event.clientX, event.clientY, event.timeStamp]
    turn.by(yaw, pitch)
    changed()
  }
  const end = (event: PointerEvent) => {
    if (event.pointerId !== pointer) return
    pointer = null
    delete element.dataset.turning
    if (event.type === 'pointercancel') {
      // The finger scrolls the page, and what it did until the browser knew that was no turn.
      turn.held = false
      turn.to(before.yaw, before.pitch)
      changed()
      return
    }
    const rested = event.type !== 'pointerup' || event.timeStamp - time > RESTED
    const limit = (n: number) => Math.min(5, Math.max(-5, n))
    turn.release(rested ? 0 : limit(speed.yaw), rested ? 0 : limit(speed.pitch))
    changed()
  }
  /** The end of a drag is not a press on what happens to be there. */
  const click = (event: MouseEvent) => {
    if (!dragged || event.detail === 0) return
    dragged = false
    event.stopPropagation()
    event.preventDefault()
  }
  element.addEventListener('pointerdown', down)
  element.addEventListener('pointermove', move)
  element.addEventListener('pointerup', end)
  element.addEventListener('pointercancel', end)
  element.addEventListener('click', click, true)
  return () => {
    element.removeEventListener('pointerdown', down)
    element.removeEventListener('pointermove', move)
    element.removeEventListener('pointerup', end)
    element.removeEventListener('pointercancel', end)
    element.removeEventListener('click', click, true)
  }
}

const KEYS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
}
/** Radians for one press of a key. */
const KEY_STEP = 0.26

/** Turns with the arrow keys. Returns false for every other key, and for those of the browser. */
export function turnByKey(
  turn: Turn,
  { key, altKey, ctrlKey, metaKey }: Pick<KeyboardEvent, 'key' | 'altKey' | 'ctrlKey' | 'metaKey'>,
): boolean {
  const way = KEYS[key]
  if (!way || altKey || ctrlKey || metaKey) return false
  // From where it is going, so that a key that is held does not wait for each step.
  const { yaw, pitch } = turn.goal
  turn.to(yaw + way[0] * KEY_STEP, pitch + way[1] * KEY_STEP)
  return true
}

/**
 * Tells when somebody is at an element: a pointer is over it, or the keyboard is in it. What moves
 * by itself stands still then, because a name that moves is hard to press. Returns a function that
 * ends it.
 */
export function watchFor(element: HTMLElement, changed: (attended: boolean) => void): () => void {
  let over = false
  let inside = false
  const tell = () => changed(over || inside)
  const enter = ({ pointerType }: PointerEvent) => {
    over = pointerType !== 'touch'
    tell()
  }
  const leave = () => {
    over = false
    tell()
  }
  const focus = ({ target }: FocusEvent) => {
    inside = target instanceof Element && target.matches(':focus-visible')
    tell()
  }
  const blur = () => {
    inside = false
    tell()
  }
  element.addEventListener('pointerenter', enter)
  element.addEventListener('pointerleave', leave)
  element.addEventListener('focusin', focus)
  element.addEventListener('focusout', blur)
  return () => {
    element.removeEventListener('pointerenter', enter)
    element.removeEventListener('pointerleave', leave)
    element.removeEventListener('focusin', focus)
    element.removeEventListener('focusout', blur)
  }
}
