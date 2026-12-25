/**
 * Where every row begins, when only the rows that were seen have a known height. The sums are kept
 * in a Fenwick tree, so one new height among 100,000 costs 17 steps and not 100,000.
 */
export class Heights<Item> {
  readonly keys: string[] = []
  readonly #places = new Map<string, number>()
  /** By key, so a row keeps its height when it moves, or is filtered away and comes back. */
  readonly #known = new Map<string, number>()
  #tree: number[] = [0]
  #items: readonly Item[] = []
  #guess = 0

  get count(): number {
    return this.keys.length
  }

  get total(): number {
    return this.offset(this.count)
  }

  /** Takes the rows as they are now. Does nothing when they are the same list. */
  sync(
    items: readonly Item[],
    keyOf: (item: Item, index: number) => string | number,
    guess: number,
  ): void {
    const old = this.#items
    if (items === old && guess === this.#guess) return
    // Output that only grows is the usual case, and must not start over at every line.
    const grows =
      guess === this.#guess &&
      items.length >= old.length &&
      old.every((item, i) => item === items[i])
    if (!grows) {
      this.keys.length = 0
      this.#places.clear()
      this.#tree = [0]
    }
    this.#items = items
    this.#guess = guess
    const start = this.count
    items.slice(start).forEach((item, i) => {
      const own = String(keyOf(item, start + i))
      let key = own
      // Two rows with one key would share one place.
      for (let n = 1; this.#places.has(key); n++) key = `${own} ${n}`
      this.#places.set(key, start + i)
      this.keys.push(key)
      this.#push(this.#known.get(key) ?? guess)
    })
  }

  indexOf(key: string): number {
    return this.#places.get(key) ?? -1
  }

  /** Room above a row. */
  offset(index: number): number {
    let sum = 0
    for (let i = Math.min(index, this.count); i > 0; i -= i & -i) sum += this.#tree[i] ?? 0
    return sum
  }

  height(index: number): number {
    return this.#known.get(this.keys[index] ?? '') ?? this.#guess
  }

  /** The row at a distance from the top. */
  at(distance: number): number {
    let index = 0
    let left = distance
    for (let step = 1 << (31 - Math.clz32(this.count || 1)); step > 0; step >>= 1) {
      const next = index + step
      const sum = this.#tree[next]
      if (next <= this.count && sum !== undefined && sum <= left) {
        index = next
        left -= sum
      }
    }
    return Math.min(index, Math.max(0, this.count - 1))
  }

  /** Returns true when the height is another one than before. */
  measure(key: string, height: number): boolean {
    const index = this.indexOf(key)
    // Nothing has no height until it is on a page.
    if (index < 0 || height <= 0) return false
    const change = height - this.height(index)
    this.#known.set(key, height)
    if (Math.abs(change) < 0.1) return false
    for (let i = index + 1; i <= this.count; i += i & -i) {
      this.#tree[i] = (this.#tree[i] ?? 0) + change
    }
    return true
  }

  /** Text wraps at other places in another width, so every height is a guess again. */
  forget(): void {
    this.#known.clear()
    this.#tree = [0]
    for (const _ of this.keys) this.#push(this.#guess)
  }

  #push(height: number) {
    const i = this.#tree.length
    let sum = height
    // The sums of the smaller blocks that end just before it.
    for (let step = 1; step < (i & -i); step <<= 1) sum += this.#tree[i - step] ?? 0
    this.#tree.push(sum)
  }
}
