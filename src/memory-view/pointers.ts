interface Pointing {
  /** The cell that points, and where to. */
  from: string
  to: string
}

/**
 * A name for the wire of every pointer in the last of these steps, by the cell it starts from. When
 * one cell gives its pointer to another, as in a move in Rust, the wire goes with it.
 */
export function nameWires(steps: readonly (readonly Pointing[])[]): Map<string, string> {
  let names = new Map<string, string>()
  let before: readonly Pointing[] = []
  steps.forEach((pointers, step) => {
    const cells = new Set(pointers.map(({ from }) => from))
    const free = before.filter(({ from }) => !cells.has(from))
    const next = new Map<string, string>()
    for (const { from, to } of pointers) {
      const own = names.get(from)
      const given = own ? -1 : free.findIndex((old) => old.to === to)
      const [old] = given < 0 ? [] : free.splice(given, 1)
      next.set(from, own ?? (old && names.get(old.from)) ?? `${from} ${step}`)
    }
    names = next
    before = pointers
  })
  return names
}
