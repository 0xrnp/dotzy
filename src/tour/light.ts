import { forget, type Moving, wake } from '../engine/loop'
import type { Motion } from '../engine/wire'
import { Fence } from '../wire-beam/fence'
import { stageOf } from '../wire-beam/stage'

/** Pixels between the element and the edge of the light. */
const ROOM = 6
/** It goes on looking for this long after the last movement, for one that begins slowly. */
const LINGER = 0.4
const EVENTS = ['scroll', 'transitionrun', 'animationstart', 'load'] as const

type Box = readonly [left: number, top: number, right: number, bottom: number]
interface Size {
  width: number
  height: number
}

/** Room for the wire between the words and the element. */
export const APART = 56
/** Room between the words and the edge of the window. */
export const EDGE = 12

/** No side of the element has room for the words, so they have to stand on it. */
export function cramped([left, top, right, bottom]: Box, words: Size, view: Size): boolean {
  const [across, down] = [words.width + APART + EDGE, words.height + APART + EDGE]
  return Math.max(left, view.width - right) < across && Math.max(top, view.height - bottom) < down
}

/** The dark over the page, with a hole where the light is. It measures only while something moves. */
export class Light implements Moving {
  readonly #layer: HTMLElement
  readonly #sizes = new ResizeObserver(() => this.look())
  readonly #heard = () => this.look()
  #fence: Fence | null = null
  #target: Element | null = null
  #shown: Box | null = null
  #looking = 0
  /** Share of the way from one element to the next that is still to go. */
  #flying = 0
  motion: Motion = 'lively'
  /** Hears where the light has to be, in every frame in which something may move. */
  onLook: ((box: Box) => void) | null = null

  constructor(layer: HTMLElement) {
    this.#layer = layer
    for (const name of EVENTS)
      document.addEventListener(name, this.#heard, { capture: true, passive: true })
    window.addEventListener('resize', this.#heard)
    this.#sizes.observe(document.body)
    this.look()
  }

  destroy(): void {
    forget(this)
    for (const name of EVENTS) document.removeEventListener(name, this.#heard, { capture: true })
    window.removeEventListener('resize', this.#heard)
    this.#sizes.disconnect()
    this.#fence?.remove()
  }

  /** Goes to another element, or out when there is none. */
  on(target: Element | null): void {
    if (target === this.#target) return
    if (this.#target) this.#sizes.unobserve(this.#target)
    this.#fence?.remove()
    this.#target = target
    this.#fence = target ? new Fence(document.body, target, this.#heard) : null
    if (target) this.#sizes.observe(target)
    this.#flying = 1
    this.look()
  }

  look(): void {
    this.#looking = LINGER
    wake(this)
  }

  step(dt: number): boolean {
    this.#looking -= dt
    const want = this.#where()
    this.onLook?.(want)
    const old = this.#shown ?? shrunk(want)
    if (this.motion === 'off') this.#flying = 0
    // The page may scroll while it flies, so it follows what is left of the way.
    this.#flying = this.#flying < 0.004 ? 0 : this.#flying * Math.exp(-dt * 11)
    const left = this.#flying === 0 ? 0 : Math.exp(-dt * 11)
    const next = want.map((side, i) => side + ((old[i] ?? side) - side) * left) as unknown as Box
    if (!this.#shown || next.some((side, i) => Math.abs(side - (old[i] ?? 0)) > 0.05)) {
      this.#looking = Math.max(this.#looking, LINGER)
      this.#draw(next)
    }
    this.#shown = next
    if (this.#looking <= 0 && this.#flying === 0) {
      this.#fence?.set()
      return false
    }
    return true
  }

  /** Without an element it goes out in the middle of the window. */
  #where(): Box {
    const { clientWidth: width, clientHeight: height } = this.#layer
    const box = this.#target?.getBoundingClientRect()
    if (!box || (box.width === 0 && box.height === 0))
      return [width / 2, height / 2, width / 2, height / 2]
    return [box.left - ROOM, box.top - ROOM, box.right + ROOM, box.bottom + ROOM]
  }

  #draw([left, top, right, bottom]: Box): void {
    const { style } = this.#layer
    style.setProperty('--dz-tour-left', `${left}px`)
    style.setProperty('--dz-tour-top', `${top}px`)
    style.setProperty('--dz-tour-right', `${right}px`)
    style.setProperty('--dz-tour-bottom', `${bottom}px`)
    stageOf(this.#layer).look()
  }
}

const shrunk = ([left, top, right, bottom]: Box): Box => {
  const [x, y] = [(left + right) / 2, (top + bottom) / 2]
  return [x, y, x, y]
}
