import type { DiagramLink } from '../picture/diagram'
import type { RegexPart, RegexWay } from './parse'
import { type RegexLabels, type Said, sayGroup, sayPart, sayRepeat } from './words'

/** The drawing as boxes in boxes. Every `id` is its place in there, so it is the same when typing. */
export type Cell =
  | ({ kind: 'box'; id: string } & Said)
  | { kind: 'dot'; id: string; isEnd: boolean }
  | { kind: 'row'; id: string; cells: readonly Cell[] }
  | { kind: 'ways'; id: string; cells: readonly Cell[] }
  | { kind: 'frame'; id: string; title: string; cell: Cell }
  /** Tracks around a cell: `back` to do it again, `skip` to leave it out. */
  | { kind: 'loop'; id: string; cell: Cell; label: string; back: boolean; skip: boolean }

export const titleKey = (id: string) => `${id} title`
/** The two points of a cell where tracks part and meet again. */
export const inKey = (id: string) => `${id} in`
export const outKey = (id: string) => `${id} out`
/** The wires of a cell. */
export const wireKey = (id: string, name: string | number) => `${id} wire ${name}`

export function toCell(ways: readonly RegexWay[], words: RegexLabels, flags: string): Cell {
  const cellOf = (part: RegexPart, id: string): Cell => {
    if (part.kind === 'group') {
      const cell = waysOf(part.ways, `${id}g`)
      const title = sayGroup(part, words)
      return title === undefined ? cell : { kind: 'frame', id: `${id} frame`, title, cell }
    }
    if (part.kind !== 'repeat') return { kind: 'box', id, ...sayPart(part, words, flags) }
    const cell = cellOf(part.part, `${id}r`)
    const { least, most } = part
    if (least === 1 && most === 1) return cell
    const label = sayRepeat(part, words)
    return { kind: 'loop', id, cell, label, back: most > 1, skip: least === 0 }
  }
  const wayOf = (way: RegexWay, id: string): Cell => {
    const cells = way.map((part, i) => cellOf(part, `${id}.${i}`))
    if (cells.length === 0) return { kind: 'box', id: `${id}.0`, text: words.nothing, look: 'edge' }
    return cells.length === 1 && cells[0] ? cells[0] : { kind: 'row', id, cells }
  }
  const waysOf = (ways: readonly RegexWay[], id: string): Cell => {
    const cells = ways.map((way, i) => wayOf(way, `${id}/${i}`))
    return cells.length === 1 && cells[0] ? cells[0] : { kind: 'ways', id, cells }
  }
  const main = waysOf(ways, '')
  return {
    kind: 'row',
    id: 'all',
    cells: [
      { kind: 'dot', id: 'first', isEnd: true },
      ...(main.kind === 'row' ? main.cells : [main]),
      { kind: 'dot', id: 'last', isEnd: true },
    ],
  }
}

export type Shown = Exclude<Cell, { kind: 'row' | 'ways' | 'loop' }>

/** The box or point where the track enters a cell, or leaves it. */
function endOf(cell: Cell, end: 'first' | 'last'): string {
  let here = cell
  for (;;) {
    if (here.kind === 'frame') here = here.cell
    else if (here.kind === 'row') {
      const next: Cell | undefined = here.cells.at(end === 'first' ? 0 : -1)
      if (!next) return here.id
      here = next
    } else if (here.kind === 'ways' || here.kind === 'loop')
      return end === 'first' ? inKey(here.id) : outKey(here.id)
    else return here.id
  }
}

const TRACK = { signal: 'idle', strands: 2 } as const

/** Everything that is drawn, frames before what stands in them. */
export function partsOf(cell: Cell): { shown: Shown[]; links: DiagramLink[] } {
  const shown: Shown[] = []
  const links: DiagramLink[] = []
  const link = (key: string, from: string, to: string, more: Partial<DiagramLink> = {}) =>
    links.push({ key, from, to, look: TRACK, ...more })
  const visit = (cell: Cell) => {
    switch (cell.kind) {
      case 'box':
      case 'dot':
        shown.push(cell)
        return
      case 'frame':
        shown.push(cell)
        visit(cell.cell)
        return
      case 'row':
        cell.cells.forEach((next, i) => {
          visit(next)
          const last = cell.cells[i - 1]
          if (last) link(wireKey(cell.id, i), endOf(last, 'last'), endOf(next, 'first'))
        })
        return
      default: {
        const { id } = cell
        shown.push(
          { kind: 'dot', id: inKey(id), isEnd: false },
          { kind: 'dot', id: outKey(id), isEnd: false },
        )
        const inside = cell.kind === 'loop' ? [cell.cell] : cell.cells
        inside.forEach((way, i) => {
          visit(way)
          link(wireKey(id, `in ${i}`), inKey(id), endOf(way, 'first'))
          link(wireKey(id, `out ${i}`), endOf(way, 'last'), outKey(id))
        })
        if (cell.kind !== 'loop') return
        const { back, skip, label } = cell
        if (back) link(wireKey(id, 'back'), outKey(id), inKey(id), { arrow: true, label })
        if (skip)
          link(wireKey(id, 'skip'), inKey(id), outKey(id), {
            arrow: true,
            ...(back ? {} : { label }),
          })
      }
    }
  }
  visit(cell)
  return { shown, links }
}
