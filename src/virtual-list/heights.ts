/**
 * Where every row begins, when only the rows that were seen have a known height. The sums are kept
 * in a Fenwick tree, so one new height among 100,000 costs 17 steps and not 100,000.
 */
export class Heights<Item> {
  readonly keys: string[] = []
  /** The place of each row in the tree, counted from 0. */
  readonly #places = new Map<string, number>()
  /** The next number of a key that more than one row has. */
  readonly #next = new Map<string, number>()
  /** By key, so a row keeps its height when it moves, or is filtered away and comes back. */
  readonly #known = new Map<string, number>()
  #tree: number[] = [0]
  /** Rows at the start of the tree that are no longer in the list. */
  #gone = 0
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
    // Output that grows, and may lose its oldest lines for that, is the usual case. It must not
    // start over at every line, only once more is gone than there is.
    const [first] = items
    const dropped = first !== undefined && guess === this.#guess ? old.indexOf(first) : -1
    const goesOn =
      dropped >= 0 &&
      items.length >= old.length - dropped &&
      items.length >= this.#gone + dropped &&
      old.every((item, i) => i < dropped || item === items[i - dropped])
    if (goesOn) {
      for (const key of this.keys.splice(0, dropped)) this.#places.delete(key)
      this.#gone += dropped
    } else {
      this.keys.length = 0
      this.#places.clear()
      this.#next.clear()
      this.#tree = [0]
      this.#gone = 0
    }
    this.#items = items
    this.#guess = guess
    const start = this.count
    items.slice(start).forEach((item, i) => {
      const own = String(keyOf(item, start + i))
      let key = own
      // Two rows with one key would share one place.
      for (let n = this.#next.get(own) ?? 1; this.#places.has(key); n++) {
        key = `${own} ${n}`
        this.#next.set(own, n + 1)
      }
      this.#places.set(key, this.#gone + start + i)
      this.keys.push(key)
      this.#push(this.#known.get(key) ?? guess)
    })
  }

  indexOf(key: string): number {
    const place = this.#places.get(key)
    return place === undefined ? -1 : place - this.#gone
  }

  /** Room above a row. */
  offset(index: number): number {
    return this.#sum(this.#gone + Math.min(index, this.count)) - this.#sum(this.#gone)
  }

  height(index: number): number {
    return this.#known.get(this.keys[index] ?? '') ?? this.#guess
  }

  /** The row at a distance from the top. */
  at(distance: number): number {
    let index = 0
    let left = distance + this.#sum(this.#gone)
    for (let step = 1 << (31 - Math.clz32(this.#tree.length)); step > 0; step >>= 1) {
      const next = index + step
      const sum = this.#tree[next]
      if (sum !== undefined && sum <= left) {
        index = next
        left -= sum
      }
    }
    return Math.min(Math.max(0, index - this.#gone), Math.max(0, this.count - 1))
  }

  /** Returns true when the height is another one than before. */
  measure(key: string, height: number): boolean {
    const index = this.indexOf(key)
    // Nothing has no height until it is on a page.
    if (index < 0 || height <= 0) return false
    const change = height - this.height(index)
    this.#known.set(key, height)
    if (Math.abs(change) < 0.1) return false
    for (let i = this.#gone + index + 1; i < this.#tree.length; i += i & -i) {
      this.#tree[i] = (this.#tree[i] ?? 0) + change
    }
    return true
  }

  /** Text wraps at other places in another width, so every height is a guess again. */
  forget(): void {
    this.#known.clear()
    this.#tree = [0]
    for (let n = this.#gone + this.count; n > 0; n--) this.#push(this.#guess)
  }

  /** Height of so many rows from the start of the tree. */
  #sum(rows: number): number {
    let sum = 0
    for (let i = rows; i > 0; i -= i & -i) sum += this.#tree[i] ?? 0
    return sum
  }

  #push(height: number) {
    const i = this.#tree.length
    let sum = height
    // The sums of the smaller blocks that end just before it.
    for (let step = 1; step < (i & -i); step <<= 1) sum += this.#tree[i - step] ?? 0
    this.#tree.push(sum)
  }
}
