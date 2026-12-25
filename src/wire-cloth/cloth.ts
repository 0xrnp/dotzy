import { noise } from '../engine/painters/shared'

export type WireClothHang = 'top' | 'side' | 'corners'

/** Seconds of one step. Larger ones would make it jump. */
const STEP = 1 / 90
const ROUNDS = 4
/** Pixels a second and second. */
const WEIGHT = 620
const DRAG = 0.9
/** Slower than this, in pixels a step, it stands. */
const STILL = 0.012

/** A net of knots that keep their distance from each other. It moves in three directions. */
export class Cloth {
  readonly columns: number
  readonly rows: number
  /** Where each knot is: x, y and z one after another. */
  readonly at: Float32Array
  readonly #before: Float32Array
  /** 1 for a knot that hangs on a hook. */
  readonly #fixed: Uint8Array
  readonly #across: number
  readonly #down: number
  #left = 0
  #held: { knot: number; x: number; y: number } | null = null

  /** Hangs between `left` and `left + width`, and is `height` long. */
  constructor(
    columns: number,
    rows: number,
    { left, top, width, height }: { left: number; top: number; width: number; height: number },
    readonly hang: WireClothHang,
    /** How much wider the cloth is than the way between its hooks, so that it has folds. */
    loose: number,
  ) {
    this.columns = columns
    this.rows = rows
    this.at = new Float32Array(columns * rows * 3)
    this.#fixed = new Uint8Array(columns * rows)
    this.#across = (width / (columns - 1)) * loose
    this.#down = height / (rows - 1)
    const hooks = Math.max(2, Math.round((columns - 1) / 6))
    for (let row = 0; row < rows; row++)
      for (let column = 0; column < columns; column++) {
        const i = row * columns + column
        const [u, v] = [column / (columns - 1), row / (rows - 1)]
        this.at[i * 3] = left + u * width
        this.at[i * 3 + 1] = top + v * height
        // Folds to begin with, wider and wider towards the foot.
        this.at[i * 3 + 2] =
          hang === 'side'
            ? 16 * u * Math.sin(u * 7 + v * 1.4)
            : 95 *
              (loose - 1) *
              (0.5 + v) *
              Math.sin(u * (hang === 'top' ? hooks * 6.28 : 9) + v * 1.1)
        const hook = Math.round(
          (Math.round((column / (columns - 1)) * hooks) / hooks) * (columns - 1),
        )
        if (hang === 'top') this.#fixed[i] = row === 0 && column === hook ? 1 : 0
        else if (hang === 'side') this.#fixed[i] = column === 0 ? 1 : 0
        else this.#fixed[i] = row === 0 && (column === 0 || column === columns - 1) ? 1 : 0
        if (this.#fixed[i] === 1 && hang !== 'side') this.at[i * 3 + 2] = 0
      }
    this.#before = this.at.slice()
  }

  isHook = (knot: number) => this.#fixed[knot] === 1

  /** The knot that is seen nearest to a place, if one is near. */
  nearest(x: number, y: number, reach: number): number | null {
    let found: number | null = null
    let least = reach
    for (let i = 0; i < this.#fixed.length; i++) {
      if (this.#fixed[i] === 1) continue
      const far = Math.hypot((this.at[i * 3] ?? 0) - x, (this.at[i * 3 + 1] ?? 0) - y)
      if (far < least) [found, least] = [i, far]
    }
    return found
  }

  hold(knot: number, x: number, y: number): void {
    this.#held = { knot, x, y }
  }

  letGo(): void {
    this.#held = null
  }

  get held(): number | null {
    return this.#held?.knot ?? null
  }

  /** A hand strokes over it. */
  stroke(x: number, y: number, byX: number, byY: number): void {
    const { at } = this
    for (let i = 0; i < at.length; i += 3) {
      const far = Math.hypot((at[i] ?? 0) - x, (at[i + 1] ?? 0) - y) / 86
      if (far >= 1) continue
      const much = (1 - far) ** 2
      at[i] = (at[i] ?? 0) + byX * much * 0.12
      at[i + 1] = (at[i + 1] ?? 0) + byY * much * 0.06
      at[i + 2] = (at[i + 2] ?? 0) - Math.min(9, Math.hypot(byX, byY)) * much * 0.5
    }
  }

  /** Lets time pass. Returns true while something still moves. */
  step(dt: number, time: number, wind: number): boolean {
    this.#left = Math.min(0.06, this.#left + dt)
    let moves = true
    while (this.#left >= STEP) {
      this.#left -= STEP
      moves = this.#move(time - this.#left, wind)
    }
    return moves
  }

  #move(time: number, wind: number): boolean {
    const { at, columns } = this
    const before = this.#before
    const drag = DRAG ** (STEP * 6)
    const flag = this.hang === 'side'
    // A flag is of a lighter wire, or it would only hang.
    const fall = WEIGHT * (flag ? 0.34 : 1) * STEP * STEP
    let most = 0
    for (let i = 0; i < at.length; i += 3) {
      const knot = i / 3
      if (this.#fixed[knot] === 1) continue
      const x = at[i] ?? 0
      const y = at[i + 1] ?? 0
      const z = at[i + 2] ?? 0
      const vx = (x - (before[i] ?? 0)) * drag
      const vy = (y - (before[i + 1] ?? 0)) * drag
      const vz = (z - (before[i + 2] ?? 0)) * drag
      before[i] = x
      before[i + 1] = y
      before[i + 2] = z
      let windX = 0
      let windY = 0
      let windZ = 0
      if (wind > 0) {
        // A stronger wind folds it more, and carries it no further, or it would leave its box.
        const carries = Math.min(wind, 1)
        // Gusts go over it from one side to the other.
        const gust =
          Math.sin(time * 1.15 - x * 0.0065) + 0.55 * Math.sin(time * 2.3 - x * 0.011 + 2)
        const small = Math.sin(time * 3.7 - x * 0.021 + y * 0.013)
        if (flag) {
          windX = wind * (980 + 190 * gust)
          windY = -carries * (102 + 50 * gust)
          windZ = wind * (690 * Math.sin(time * 4.4 - x * 0.024 + y * 0.007) + 160 * small)
        } else {
          windX = carries * (4 + 34 * gust)
          windZ = Math.min(wind, 1.4) * (150 * gust + 70 * small - 30)
        }
      }
      at[i] = x + vx + windX * STEP * STEP
      at[i + 1] = y + vy + fall + windY * STEP * STEP
      at[i + 2] = z + vz + windZ * STEP * STEP
    }
    const held = this.#held
    if (held) {
      const i = held.knot * 3
      // It follows the hand, and not at once, because it has weight.
      at[i] = (at[i] ?? 0) + (held.x - (at[i] ?? 0)) * 0.34
      at[i + 1] = (at[i + 1] ?? 0) + (held.y - (at[i + 1] ?? 0)) * 0.34
      at[i + 2] = (at[i + 2] ?? 0) + (46 - (at[i + 2] ?? 0)) * 0.2
    }
    for (let round = 0; round < ROUNDS; round++)
      for (let knot = 0; knot < columns * this.rows; knot++) {
        if (knot % columns < columns - 1) this.#pull(knot, knot + 1, this.#across)
        if (knot + columns < columns * this.rows) this.#pull(knot, knot + columns, this.#down)
        // A wire does not like to be bent, or the end of a flag would crumple.
        if (round === 0) {
          if (knot % columns < columns - 2) this.#pull(knot, knot + 2, this.#across * 1.72, true)
          if (knot + 2 * columns < columns * this.rows)
            this.#pull(knot, knot + 2 * columns, this.#down * 1.72, true)
        }
      }
    for (let i = 0; i < at.length; i++)
      most = Math.max(most, Math.abs((at[i] ?? 0) - (before[i] ?? 0)))
    return most > STILL
  }

  /** Brings two knots back to their distance. A wire can be loose, but it cannot be stretched much. */
  #pull(a: number, b: number, length: number, onlyApart = false): void {
    const { at } = this
    const i = a * 3
    const j = b * 3
    const dx = (at[j] ?? 0) - (at[i] ?? 0)
    const dy = (at[j + 1] ?? 0) - (at[i + 1] ?? 0)
    const dz = (at[j + 2] ?? 0) - (at[i + 2] ?? 0)
    const far = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1
    if (onlyApart && far > length) return
    const firm = far > length ? 0.92 : 0.36
    const stuckA = this.#fixed[a] === 1
    const stuckB = this.#fixed[b] === 1
    if (stuckA && stuckB) return
    const share = (((far - length) / far) * firm) / (stuckA || stuckB ? 1 : 2)
    if (!stuckA) {
      at[i] = (at[i] ?? 0) + dx * share
      at[i + 1] = (at[i + 1] ?? 0) + dy * share
      at[i + 2] = (at[i + 2] ?? 0) + dz * share
    }
    if (!stuckB) {
      at[j] = (at[j] ?? 0) - dx * share
      at[j + 1] = (at[j + 1] ?? 0) - dy * share
      at[j + 2] = (at[j + 2] ?? 0) - dz * share
    }
  }

  /** It has hung there for a while already, and stands. */
  settle(seconds: number, wind: number): void {
    const from = noise(this.columns) * 20
    for (let i = 0; i < seconds / STEP; i++) this.#move(from + i * STEP, wind)
    this.#before.set(this.at)
  }
}
