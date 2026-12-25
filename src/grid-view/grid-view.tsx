import { useRef } from 'react'
import { largest, type Point, smallest } from '../engine/geometry'
import { Diagram, type DiagramLink } from '../picture/diagram'
import { leave } from '../picture/geometry'
import { linkLook, type Mark, type Marks, readMarks } from '../picture/marks'
import { legendOf, markText, type PictureProps, Shell } from '../picture/picture'
import type { Plan } from '../picture/stage'
import { useProblems } from '../picture/use-problems'
import { type Frame, useFrame } from '../player'
import './grid-view.css'

/** Row and column, both counted from 0, without the headers. */
export type GridCell = readonly [row: number, column: number]

export interface GridArrow {
  from: GridCell
  to: GridCell
  mark?: Mark | undefined
}

/**
 * One step, as plain JSON. For example
 * `{ "caption": "1 + 1 = 2.", "values": [[1, 1], [1, 2]], "marks": { "active": [[1, 1]] },
 * "arrows": [{ "from": [0, 1], "to": [1, 1] }] }`.
 */
export interface GridFrame extends Frame {
  /**
   * All values in this step: rows from top to bottom, and in each row from left to right. `null` is
   * a cell that has no value yet. Every row needs the same number of values.
   */
  values: readonly (readonly (string | number | null)[])[]
  /** Cells that carry a mark, each as `[row, column]`. */
  marks?: Marks<GridCell> | undefined
  /** From the cell that a value came from to the cell it went to. */
  arrows?: readonly GridArrow[] | undefined
}

export interface GridViewProps extends PictureProps<GridFrame, Mark> {
  /** One picture for each step. */
  frames: readonly GridFrame[]
  /** Names in front of the rows. */
  rowHeaders?: readonly string[] | undefined
  /** Names above the columns. */
  columnHeaders?: readonly string[] | undefined
  /**
   * Fills every cell with a number as strongly as the number is large, between the smallest and the
   * largest one of all frames. Give the two ends to decide yourself, for example `[0, 1]`.
   */
  heat?: boolean | readonly [low: number, high: number] | undefined
  /** Cells that are closed in every frame, such as the walls of a maze. */
  walls?: readonly GridCell[] | undefined
  wallLabel?: string | undefined
  /** What assistive technology gets for a cell without a value. */
  emptyLabel?: string | undefined
  /** What assistive technology gets before the cells that arrows come from. */
  fromLabel?: string | undefined
}

const nameOf = ([row, column]: GridCell) => `${row},${column}`
const linkOf = ({ from, to }: GridArrow) => `${nameOf(from)} ${nameOf(to)}`

/** From 0 to 1, how strongly a cell is filled. */
function strength(value: string | number | null, [low, high]: readonly [number, number]) {
  if (typeof value !== 'number' || high <= low) return 0
  return Math.min(1, Math.max(0, (value - low) / (high - low)))
}

/** A matrix: tables of dynamic programming, attention maps and mazes, one step at a time. */
export function GridView({
  frames,
  step,
  rowHeaders,
  columnHeaders,
  heat = false,
  walls = [],
  wallLabel = 'wall',
  emptyLabel = 'empty',
  fromLabel = 'from',
  markLabels,
  describe,
  ...rest
}: GridViewProps) {
  const { frame, played } = useFrame(frames, step)
  const table = useRef<HTMLTableElement>(null)
  useProblems('GridView', frames, ({ values, marks = {}, arrows = [] }) => {
    const cells = [
      ...Object.values(marks).flatMap((some) => some ?? []),
      ...arrows.flatMap(({ from, to }) => [from, to]),
    ]
    const outside = cells.filter(([row, column]) => values[row]?.[column] === undefined)
    return [
      ...(new Set(values.map((row) => row.length)).size > 1
        ? ['not all rows are equally long']
        : []),
      ...outside.map((cell) => `there is no cell [${cell.join(', ')}]`),
    ]
  })
  if (!frame) return null

  const { arrows = [] } = frame
  const active = frame.marks?.active ?? []
  const marks = readMarks(frame.marks, nameOf)
  const closed = new Set(walls.map(nameOf))
  const all = frames.flatMap(({ values }) => values.flat())
  const numbers = all.filter((value) => typeof value === 'number')
  const scale = heat === true ? ([smallest(numbers), largest(numbers)] as const) : heat || undefined
  // Columns keep their width while values come in.
  const letters = largest(
    all.map((value) => String(value ?? '').length),
    1,
  )

  const titleOf = ([row, column]: GridCell) =>
    [rowHeaders?.[row], columnHeaders?.[column]].filter(Boolean).join(' ') ||
    `${row + 1}, ${column + 1}`
  const rows = frame.values.map((row, r) => ({
    key: `row ${r}`,
    header: rowHeaders?.[r],
    cells: row.map((value, c) => {
      const cell: GridCell = [r, c]
      const name = nameOf(cell)
      const from = arrows.filter(({ to }) => nameOf(to) === name).map(({ from }) => titleOf(from))
      const wall = closed.has(name)
      return {
        name,
        value,
        wall,
        mark: marks.get(name),
        fill: scale ? strength(value, scale) : 0,
        // What the eye gets from the drawing.
        more: `${wall ? wallLabel : value === null ? emptyLabel : ''}${markText(marks.get(name), markLabels)}${from.length > 0 ? `, ${fromLabel} ${from.join(' + ')}` : ''}`,
      }
    }),
  }))
  const columns = (columnHeaders ?? []).map((text, c) => ({ key: `column ${c}`, text }))

  const place = (): Plan => {
    const find = (cell: GridCell) =>
      table.current?.querySelector<HTMLElement>(`[data-cell="${nameOf(cell)}"]`)
    const middle = (cell: GridCell): Point | undefined => {
      const element = find(cell)
      if (!element) return undefined
      const { offsetLeft, offsetTop, offsetWidth, offsetHeight } = element
      return [offsetLeft + offsetWidth / 2, offsetTop + offsetHeight / 2]
    }
    const width = table.current?.offsetWidth ?? 0
    const height = table.current?.offsetHeight ?? 0
    // An arrow starts beside the value, and stops where the next cell begins.
    const value = { width: 14 + letters * 9, height: 26 }
    const box = (cell: GridCell) => {
      const { offsetWidth: width = 0, offsetHeight: height = 0 } = find(cell) ?? {}
      return { width, height }
    }
    const paths = arrows.flatMap((arrow): [string, Point[]][] => {
      const [a, b] = [middle(arrow.from), middle(arrow.to)]
      return a && b ? [[linkOf(arrow), [leave(a, value, b), leave(b, box(arrow.to), a, 1)]]] : []
    })
    const seen = active.flatMap((cell): [string, Point][] => {
      const at = middle(cell)
      return at ? [[nameOf(cell), at]] : []
    })
    const nodes = new Map<string, Point>([['table', [width / 2, height / 2]], ...seen])
    return { width, height, nodes, paths: new Map(paths) }
  }

  return (
    <Shell
      {...rest}
      caption={played ? undefined : frame.caption}
      legend={legendOf(frames, markLabels)}
    >
      <Diagram
        label={rest.label}
        spoken={!describe}
        links={arrows.map((arrow): DiagramLink => {
          const [from, to] = [nameOf(arrow.from), nameOf(arrow.to)]
          return { key: linkOf(arrow), from, to, look: linkLook(arrow.mark), arrow: true }
        })}
        place={place}
        focus={active.map(nameOf)}
        nodes={[
          {
            id: 'table',
            content: (
              <table
                ref={table}
                className="dz-grid"
                aria-label={rest.label}
                data-roomy={frames.some(({ arrows = [] }) => arrows.length > 0) || undefined}
              >
                {columns.length > 0 ? (
                  <thead>
                    <tr>
                      {rowHeaders ? <td /> : null}
                      {columns.map(({ key, text }) =>
                        // An empty heading is read out as a mistake.
                        text ? (
                          <th key={key} scope="col">
                            {text}
                          </th>
                        ) : (
                          <td key={key} />
                        ),
                      )}
                    </tr>
                  </thead>
                ) : null}
                <tbody>
                  {rows.map(({ key, header, cells }) => (
                    <tr key={key}>
                      {rowHeaders ? header ? <th scope="row">{header}</th> : <td /> : null}
                      {cells.map(({ name, value, wall, mark, fill, more }) => (
                        <td key={name} data-cell={name}>
                          <span
                            className="dz-picture-box dz-grid-cell"
                            data-mark={mark}
                            data-wall={wall || undefined}
                            data-heat={scale ? '' : undefined}
                            style={{ minWidth: `max(var(--dz-control), ${letters}ch + 18px)` }}
                          >
                            {scale ? (
                              <span className="dz-grid-heat dz-fill" style={{ opacity: fill }} />
                            ) : null}
                            <span className="dz-grid-value">{value}</span>
                            {more ? <span className="dz-hidden">{more}</span> : null}
                          </span>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            ),
          },
        ]}
      />
      {describe ? <p className="dz-hidden">{describe(frame)}</p> : null}
    </Shell>
  )
}
