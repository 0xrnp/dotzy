/** Seconds that a light stays after it was as bright as this. So it can do that three times a second at most. */
const HOLDS = 0.35
/** What may change at any time, as a share of the whole light. Nobody sees that as a flash. */
const UNSEEN = 0.07
/** How fast it gets dark after that. */
const FALLS = 9

/**
 * Many lights that follow a sound, and never flash more than three times a second: that can hurt
 * people. In slower music they follow it, and in faster music they stay on. What moves need not
 * wait for this, only what gets brighter and darker.
 */
export class Glow {
  #now = new Float32Array(0)
  #until = new Float32Array(0)
  #clock = 0
  #sinks = 0
  #falls = 0

  /** Forgets everything, for this many lights. */
  fit(count: number): void {
    this.#now = new Float32Array(count)
    this.#until = new Float32Array(count)
    this.#clock = 0
  }

  tick(dt: number): void {
    this.#clock += dt
    this.#sinks = (dt * UNSEEN) / HOLDS
    this.#falls = 1 - Math.exp(-dt * FALLS)
  }

  /** The light of `one`, that would be `wanted`. Once for each frame. */
  at(one: number, wanted: number): number {
    const now = this.#now[one] ?? 0
    if (wanted >= now) {
      this.#now[one] = wanted
      this.#until[one] = this.#clock + HOLDS
      return wanted
    }
    const less =
      this.#clock < (this.#until[one] ?? 0) ? now - this.#sinks : now + (wanted - now) * this.#falls
    // All the way, or a picture in silence would never come to rest.
    const next = less - wanted < 0.004 ? wanted : less
    this.#now[one] = next
    return next
  }
}
