import { Diagram, type DiagramLink, type DiagramNode } from '../picture/diagram'
import { linkLook, type Mark, type Marks, readMarks } from '../picture/marks'
import { legendOf, markText, type PictureProps, Shell, TextList } from '../picture/picture'
import { repeated, unknown, useProblems } from '../picture/use-problems'
import { type Frame, useFrame } from '../player'
import { arrangeList, nullKey, pointerKey, type Row, wireKey } from './layout'
import './linked-list-view.css'

export interface LinkedListNode {
  value: string | number
  /** Tells which node is the same one in the next frame. The value, when left out. */
  id?: string | undefined
  /** Id of the node that the next link goes to. `null` is drawn as a link to null. */
  next?: string | number | null | undefined
  /** Id of the node that the previous link goes to. Leave it out in a singly linked list. */
  prev?: string | number | null | undefined
  /** Stands below the row, because it is not in the list yet, or not any more. */
  aside?: boolean | undefined
}

/**
 * One step, as plain JSON. For example
 * `{ "caption": "Point 2 back at 1.", "nodes": [{ "value": 1, "next": null }, { "value": 2, "next": 1 }],
 * "pointers": { "curr": 2 }, "linkMarks": { "active": [[2, 1]] } }`.
 */
export interface LinkedListFrame extends Frame {
  /**
   * All nodes in this step, in the order they stand in from left to right. That is a place in the
   * picture, so keep it when only links change, and the reader sees the link turn around.
   */
  nodes: readonly LinkedListNode[]
  /** Names and the id of the node each one points at, for example `{ "head": 1, "prev": null }`. */
  pointers?: Readonly<Record<string, string | number | null>> | undefined
  /** Ids of the nodes that carry a mark. */
  marks?: Marks<string | number> | undefined
  /** Links that carry a mark, each as `[from, to]`. Change one link in a frame and mark it `active`. */
  linkMarks?: Marks<readonly [from: string | number, to: string | number | null]> | undefined
}

export interface LinkedListViewProps extends PictureProps<LinkedListFrame, Mark> {
  /** One picture for each step. */
  frames: readonly LinkedListFrame[]
  /** Words for the drawing and for assistive technology. */
  nullLabel?: string | undefined
  nextLabel?: string | undefined
  previousLabel?: string | undefined
}

const WAYS = ['next', 'prev'] as const
const pairOf = (from: string | number, to: string | number | null) =>
  JSON.stringify([String(from), to === null ? null : String(to)])
const nameOf = (id: string | number | null | undefined) =>
  id === null || id === undefined ? id : String(id)
const idOf = ({ id, value }: LinkedListNode) => id ?? String(value)

const rowOf = ({ nodes, pointers = {} }: LinkedListFrame): Row => ({
  items: nodes.map((node) => ({
    id: idOf(node),
    next: nameOf(node.next),
    prev: nameOf(node.prev),
    aside: node.aside ?? false,
  })),
  pointers: Object.entries(pointers).map(([name, id]) => [name, id === null ? null : String(id)]),
})

/** A singly or doubly linked list whose links can be seen changing, one step at a time. */
export function LinkedListView({
  frames,
  step,
  nullLabel = 'null',
  nextLabel = 'next',
  previousLabel = 'previous',
  markLabels,
  describe,
  ...rest
}: LinkedListViewProps) {
  const { frame, played } = useFrame(frames, step)
  useProblems('LinkedListView', frames, ({ nodes, pointers = {}, marks = {}, linkMarks = {} }) => {
    const ids = nodes.map(idOf)
    const known = new Set(ids)
    const goes = ([from, to]: readonly [string | number, string | number | null]) =>
      nodes.some(
        (node) =>
          idOf(node) === String(from) &&
          [node.next, node.prev].some((id) => id !== undefined && nameOf(id) === nameOf(to)),
      )
    return [
      ...repeated(ids),
      ...unknown(
        nodes.flatMap(({ next, prev }) => [next, prev]),
        known,
        'in a link, node',
      ),
      ...unknown(Object.values(pointers), known, 'in `pointers`, node'),
      ...unknown(
        Object.values(marks).flatMap((some) => some ?? []),
        known,
        'in `marks`, node',
      ),
      ...Object.values(linkMarks)
        .flatMap((some) => some ?? [])
        .filter((pair) => !goes(pair))
        .map(([from, to]) => `in \`linkMarks\`, there is no link from "${from}" to "${to}"`),
    ]
  })
  if (!frame) return null

  const row = rowOf(frame)
  const marks = readMarks(frame.marks)
  const linkMarks = readMarks(frame.linkMarks, ([from, to]) => pairOf(from, to))
  const valueById = new Map(frame.nodes.map((node) => [idOf(node), String(node.value)]))
  const wayLabels = { next: nextLabel, prev: previousLabel }

  const links = row.items.flatMap((item) =>
    WAYS.flatMap((way): DiagramLink[] => {
      const to = item[way]
      if (to === undefined || (to !== null && !valueById.has(to))) return []
      return [
        {
          key: wireKey(item.id, way),
          from: item.id,
          to: to ?? nullKey(item.id, way),
          look: linkLook(linkMarks.get(pairOf(item.id, to)), true),
          arrow: true,
        },
      ]
    }),
  )
  const nodes: DiagramNode[] = [
    ...frame.nodes.map((node) => ({
      id: idOf(node),
      content: (
        <span className="dw-picture-box" data-mark={marks.get(idOf(node))}>
          {node.value}
        </span>
      ),
    })),
    ...row.items.flatMap((item) =>
      WAYS.filter((way) => item[way] === null).map((way) => ({
        id: nullKey(item.id, way),
        content: <span className="dw-list-null">{nullLabel}</span>,
      })),
    ),
    ...row.pointers.map(([name, id]) => ({
      id: pointerKey(name),
      content: (
        <span className="dw-list-pointer" data-nothing={id === null || undefined}>
          {name}
          {id === null ? ` = ${nullLabel}` : null}
        </span>
      ),
    })),
  ]

  const lines = describe
    ? [describe(frame)]
    : [
        ...row.items.map((item) => {
          const ways = WAYS.flatMap((way) => {
            const to = item[way]
            if (to === undefined) return []
            const mark = markText(linkMarks.get(pairOf(item.id, to)), markLabels)
            return [
              `; ${wayLabels[way]}: ${to === null ? nullLabel : (valueById.get(to) ?? to)}${mark}`,
            ]
          })
          const here = row.pointers.flatMap(([name, id]) => (id === item.id ? [name] : []))
          const names = here.length > 0 ? `, ${here.join(' and ')}` : ''
          return `${valueById.get(item.id)}${names}${markText(marks.get(item.id), markLabels)}${ways.join('')}`
        }),
        ...row.pointers.flatMap(([name, id]) => (id === null ? [`${name}: ${nullLabel}`] : [])),
      ]

  return (
    <Shell
      {...rest}
      caption={played ? undefined : frame.caption}
      legend={legendOf(frames, markLabels)}
    >
      <Diagram
        label={rest.label}
        nodes={nodes}
        links={links}
        place={(sizes, room) => arrangeList(row, frames.map(rowOf), sizes, room)}
        focus={(frame.marks?.active ?? []).map(String)}
      />
      <TextList lines={lines} />
    </Shell>
  )
}
