import { useMemo } from 'react'
import { Diagram, type DiagramLink } from '../picture/diagram'
import { type GraphMark, linkLook, type Mark, type Marks, readMarks } from '../picture/marks'
import { legendOf, markText, type PictureProps, Shell, TextList } from '../picture/picture'
import { repeated, unknown, useProblems } from '../picture/use-problems'
import { type Frame, useFrame } from '../player'
import { arrangeByLinks, arrangeFree, hasPlaces } from './layout'

export interface GraphNode {
  id: string
  /** The id, when left out. */
  label?: string | undefined
  /**
   * Its place, in any unit, for example 0 to 100. Only proportions count, because the picture is
   * scaled to fit. When any node has no place, all of them are arranged from left to right.
   */
  x?: number | undefined
  /** Larger is further down. */
  y?: number | undefined
}

export interface GraphLink {
  from: string
  to: string
  /** A length, cost or time, written on the link. */
  weight?: string | number | undefined
}

/**
 * One step, as plain JSON. The graph itself does not change, so it is not in the frames. For example
 * `{ "caption": "B is 4 away.", "marks": { "active": ["A"], "waiting": ["B"] },
 * "linkMarks": { "active": [["A", "B"]] }, "notes": { "A": 0, "B": 4 } }`.
 */
export interface GraphFrame extends Frame {
  /**
   * Ids of the nodes that carry a mark: `active` is being visited now or is on the path that was
   * found, `done` was visited, `waiting` was found but not visited yet, `muted` and `wrong` as always.
   */
  marks?: Marks<string, GraphMark> | undefined
  /** Links that carry a mark, each as `[from, to]`. The light runs from the first to the second. */
  linkMarks?: Marks<readonly [from: string, to: string]> | undefined
  /** A few letters under a node by its id, such as a distance. */
  notes?: Readonly<Record<string, string | number>> | undefined
}

export interface GraphViewProps extends PictureProps<GraphFrame, GraphMark> {
  /** The same in every step, so they stay where they are. */
  nodes: readonly GraphNode[]
  /** The same in every step. */
  links: readonly GraphLink[]
  /** What is marked and written at each step. */
  frames: readonly GraphFrame[]
  /** Links go one way, and get an arrow. */
  directed?: boolean | undefined
  /** Comes before the neighbours of a node, for assistive technology. */
  neighboursLabel?: string | undefined
}

const keyOf = (from: string, to: string) => JSON.stringify([from, to])

/** A graph, for searches and shortest paths, shown one step at a time. */
export function GraphView({
  nodes,
  links,
  frames,
  step,
  directed = false,
  markLabels,
  describe,
  neighboursLabel = directed ? 'leads to' : 'next to',
  ...rest
}: GraphViewProps) {
  const { frame, played } = useFrame(frames, step)
  const ids = new Set(nodes.map(({ id }) => id))
  useProblems('GraphView', frames, ({ marks = {}, linkMarks = {}, notes = {} }) => {
    const pairs = Object.values(linkMarks).flatMap((some) => some ?? [])
    const joined = ([a, b]: readonly [string, string]) =>
      links.some(
        ({ from, to }) => (from === a && to === b) || (!directed && from === b && to === a),
      )
    return [
      ...repeated(nodes.map(({ id }) => id)),
      ...unknown(
        links.flatMap(({ from, to }) => [from, to]),
        ids,
        'in `links`, node',
      ),
      ...unknown(
        Object.values(marks).flatMap((some) => some ?? []),
        ids,
        'in `marks`, node',
      ),
      ...unknown(Object.keys(notes), ids, 'in `notes`, node'),
      ...pairs
        .filter((pair) => !joined(pair))
        .map(([from, to]) => `in \`linkMarks\`, there is no link from "${from}" to "${to}"`),
    ]
  })

  // Apps pass new arrays on every render, and the order of the columns takes a while to work out.
  const shape = JSON.stringify([
    nodes.map(({ id, x, y }) => ({ id, x, y })),
    links.map(({ from, to }) => ({ key: keyOf(from, to), from, to })),
  ])
  const place = useMemo(() => {
    const [spots, joins] = JSON.parse(shape) as [
      Parameters<typeof arrangeByLinks>[0],
      Parameters<typeof arrangeByLinks>[1],
    ]
    return hasPlaces(spots)
      ? (...space: Parameters<ReturnType<typeof arrangeByLinks>>) =>
          arrangeFree(spots, joins, directed, ...space)
      : arrangeByLinks(spots, joins, directed)
  }, [shape, directed])

  if (!frame) return null

  const marks = readMarks(frame.marks)
  const linkMarks = readMarks<readonly [string, string], Mark>(frame.linkMarks, ([from, to]) =>
    keyOf(from, to),
  )
  const labelOf = new Map(nodes.map(({ id, label = id }) => [id, label]))
  const nameOf = (id: string) => labelOf.get(id) ?? id

  const known = links.filter(({ from, to }) => labelOf.has(from) && labelOf.has(to))
  const wires = known.map(({ from, to, weight }): DiagramLink => {
    const key = keyOf(from, to)
    const back = directed ? undefined : linkMarks.get(keyOf(to, from))
    const mark = linkMarks.get(key) ?? back
    // Without directions the light may have to run from the second node to the first.
    const ends = back && !linkMarks.has(key) ? { from: to, to: from } : { from, to }
    return {
      key,
      ...ends,
      look: linkLook(mark, directed),
      arrow: directed,
      ...(weight === undefined ? {} : { label: weight }),
    }
  })
  const backwards = new Set(
    wires.filter(({ key, from, to }) => key !== keyOf(from, to)).map(({ key }) => key),
  )

  const lines = describe
    ? [describe(frame)]
    : [
        ...nodes.map(({ id, label = id }) => {
          const note = frame.notes?.[id]
          const beside = known.flatMap(({ from, to, weight }) => {
            const other = from === id ? to : !directed && to === id ? from : undefined
            if (other === undefined) return []
            return [`${nameOf(other)}${weight === undefined ? '' : ` (${weight})`}`]
          })
          const about = `${label}${note === undefined ? '' : `, ${note}`}${markText(marks.get(id), markLabels)}`
          return beside.length > 0 ? `${about}; ${neighboursLabel} ${beside.join(', ')}` : about
        }),
        ...wires.flatMap(({ key, from, to }) => {
          const mark = linkMarks.get(key) ?? linkMarks.get(keyOf(from, to))
          return mark ? [`${nameOf(from)} → ${nameOf(to)}${markText(mark, markLabels)}`] : []
        }),
      ]

  return (
    <Shell
      {...rest}
      caption={played ? undefined : frame.caption}
      legend={legendOf(frames, markLabels)}
    >
      <Diagram
        label={rest.label}
        nodes={nodes.map(({ id, label = id }) => {
          const note = frame.notes?.[id]
          return {
            id,
            content: (
              <span className="dz-picture-box" data-mark={marks.get(id)}>
                <span>{label}</span>
                {note === undefined ? null : <small>{note}</small>}
              </span>
            ),
          }
        })}
        links={wires}
        place={(sizes, room) => {
          const plan = place(sizes, room)
          const paths = new Map(
            [...plan.paths].map(([key, path]) => [
              key,
              backwards.has(key) ? path.toReversed() : path,
            ]),
          )
          return { ...plan, paths }
        }}
        focus={frame.marks?.active ?? []}
      />
      <TextList lines={lines} />
    </Shell>
  )
}
