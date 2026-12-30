export interface FlameFrame {
  /** What ran. Frames of the same name in the same place are added up. */
  name: string
  /**
   * Its whole time or number of samples, with all that it called. Not needed when there are
   * `children`: then it is their sum, also when it says less than they do.
   */
  value?: number | null | undefined
  /** What it called. */
  children?: readonly FlameFrame[] | undefined
}

export interface FoldedStacks {
  frames: FlameFrame[]
  /** Numbers of the lines that could not be read, counted from 1. Empty lines are not among them. */
  skipped: number[]
}

interface Open {
  name: string
  value: number
  children: Open[]
  inside: Map<string, Open>
}

const COUNT = /^\d+(\.\d+)?(e[+-]?\d+)?$/i

/**
 * Reads folded stacks, which most profilers write: a line for each stack, such as
 * `main;render;layout 42`, from the outermost frame to the innermost, and then how often it was
 * seen. A name may have spaces in it.
 */
export function readFoldedStacks(text: string): FoldedStacks {
  const root: Open = { name: '', value: 0, children: [], inside: new Map() }
  const skipped: number[] = []
  let number = 0
  for (let start = 0; start <= text.length; ) {
    const found = text.indexOf('\n', start)
    const end = found < 0 ? text.length : found
    const line = text.slice(start, end).trim()
    start = end + 1
    number++
    if (!line) continue
    const space = Math.max(line.lastIndexOf(' '), line.lastIndexOf('\t'))
    const last = line.slice(space + 1)
    const count = COUNT.test(last) ? Number(last) : Number.NaN
    const names = line
      .slice(0, Math.max(0, space))
      .split(';')
      .map((name) => name.trim())
      .filter(Boolean)
    if (!Number.isFinite(count) || names.length === 0) {
      skipped.push(number)
      continue
    }
    if (count === 0) continue
    let at = root
    for (const name of names) {
      let next = at.inside.get(name)
      if (!next) {
        next = { name, value: 0, children: [], inside: new Map() }
        at.inside.set(name, next)
        at.children.push(next)
      }
      next.value += count
      at = next
    }
  }
  // The maps were only for finding a frame. A page may write the answer out as JSON.
  const open = [root]
  for (let one = open.pop(); one; one = open.pop()) {
    Reflect.deleteProperty(one, 'inside')
    for (const child of one.children) open.push(child)
  }
  return { frames: root.children, skipped }
}
