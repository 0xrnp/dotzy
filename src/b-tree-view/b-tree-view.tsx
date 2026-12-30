import { type CSSProperties, type ReactNode, useMemo } from 'react'
import { Diagram, type DiagramLink, type DiagramNode } from '../picture/diagram'
import { linkLook, MARK_WORDS, type Mark, readMarks } from '../picture/marks'
import { legendOf, markText, type PictureProps, Shell } from '../picture/picture'
import { unknown, useProblems } from '../picture/use-problems'
import { useFrame } from '../player'
import type { BTreeFrame, BTreeSpot } from './frames'
import { arrangeBTree, type BTreeShape, downKey, EMPTY, nextKey } from './layout'
import { type Box, readTree } from './tree'
import './b-tree-view.css'

export interface BTreeWords {
  empty: string
  root: string
  /** For assistive technology: places that are free in a node. */
  room: (count: number) => string
  /** For assistive technology: the leaves of a B+ tree are joined. */
  linked: string
}

export interface BTreeViewProps extends PictureProps<BTreeFrame, Mark> {
  /** One picture for each step. `bTreeFrames` makes them from a list of keys. */
  frames: readonly BTreeFrame[]
  /** Words for an empty tree and for assistive technology. */
  words?: Partial<BTreeWords> | undefined
}

const ENGLISH: BTreeWords = {
  empty: 'empty tree',
  root: 'root',
  room: (count) => `room for ${count} more`,
  linked: 'Each leaf leads to the next one.',
}
/** Letters of a key that are drawn at most. */
const LONGEST = 12
/** Free places that are drawn at most. */
const MOST_PLACES = 16

const nodeId = (name: string) => `node ${name}`
const isPair = (spot: BTreeSpot): spot is readonly [string, string | number] => Array.isArray(spot)
const spotName = (spot: BTreeSpot) => (isPair(spot) ? JSON.stringify(spot.map(String)) : `${spot}`)

/** The wires that a search took, and every node that it met. */
function walkOf({ path = [], linked }: BTreeFrame, boxes: readonly Box[]) {
  const byId = new Map(boxes.map((box) => [box.id, box]))
  const leaves = boxes.filter(({ leaf }) => leaf).map(({ id }) => id)
  const ids = path.map((name) => nodeId(String(name)))
  const walked = new Set<string>()
  ids.forEach((id, i) => {
    const before = ids[i - 1]
    if (before === undefined) return
    if (byId.get(id)?.parent === before) walked.add(downKey(id))
    else if (linked && byId.has(before) && leaves[leaves.indexOf(before) + 1] === id)
      walked.add(nextKey(id))
  })
  return { walked, last: ids.at(-1) }
}

/** A B-tree or a B+ tree: nodes with several keys, how they fill up and split, and how a search runs. */
export function BTreeView({
  frames,
  step,
  markLabels,
  describe,
  words,
  className,
  style,
  ...rest
}: BTreeViewProps) {
  const { frame, step: at, played } = useFrame(frames, step)
  const all = useMemo(
    () =>
      frames.map((one) => {
        const { boxes, problems } = readTree(one.root, one.linked)
        const free = Math.floor(one.capacity ?? 0) || 0
        const shape: BTreeShape = {
          boxes,
          capacity: Math.min(MOST_PLACES, Math.max(0, free)),
          linked: one.linked ?? false,
          walked: walkOf(one, boxes).walked,
        }
        return { shape, problems }
      }),
    [frames],
  )
  useProblems('BTreeView', frames, (one) => {
    const { shape, problems = [] } = all[frames.indexOf(one)] ?? {}
    const boxes = shape?.boxes ?? []
    const nodes = new Set(boxes.map(({ name }) => name))
    const keys = new Set(
      boxes.flatMap(({ name, keys }) =>
        keys.flatMap(({ value }) => [spotName(value), spotName([name, value])]),
      ),
    )
    return [
      ...problems,
      ...unknown(one.path ?? [], nodes, 'in `path`, node'),
      ...unknown(
        Object.values(one.nodeMarks ?? {}).flatMap((some) => some ?? []),
        nodes,
        'in `nodeMarks`, node',
      ),
      ...unknown(
        Object.values(one.marks ?? {}).flatMap((some) => (some ?? []).map(spotName)),
        keys,
        'in `marks`, key',
      ),
    ]
  })
  const letters = useMemo(() => {
    let most = 1
    for (const { shape } of all)
      for (const { keys } of shape.boxes)
        for (const { value } of keys) most = Math.max(most, String(value).length)
    return Math.min(LONGEST, most)
  }, [all])
  const shape = all[at]?.shape
  if (!frame || !shape) return null

  const say = { ...ENGLISH, ...words }
  const { boxes, capacity, linked } = shape
  const { walked, last } = walkOf(frame, boxes)
  const marks = readMarks(frame.marks, spotName)
  const nodeMarks = readMarks(frame.nodeMarks)
  const markOf = ({ id, name }: Box) => nodeMarks.get(name) ?? (id === last ? 'active' : undefined)
  const keyMark = (box: Box, value: string | number) =>
    marks.get(spotName([box.name, value])) ?? marks.get(spotName(value))

  const asked = boxes.filter((box) => ['active', 'wrong'].includes(markOf(box) ?? ''))
  // Without a search the step is about a key, such as one that has just moved up.
  const focus =
    asked.length > 0
      ? asked.map(({ id }) => id)
      : boxes.flatMap((box) =>
          box.keys.filter(({ value }) => keyMark(box, value) === 'active').map(({ id }) => id),
        )

  const links: DiagramLink[] = boxes.flatMap((box) =>
    box.parent === null
      ? []
      : [
          {
            key: downKey(box.id),
            from: box.parent,
            to: box.id,
            look: linkLook(
              walked.has(downKey(box.id))
                ? 'active'
                : markOf(box) === 'muted'
                  ? 'muted'
                  : undefined,
            ),
          },
        ],
  )
  if (linked) {
    const leaves = boxes.filter(({ leaf }) => leaf)
    leaves.slice(1).forEach(({ id }, i) => {
      links.push({
        key: nextKey(id),
        from: leaves[i]?.id ?? id,
        to: id,
        look: linkLook(walked.has(nextKey(id)) ? 'active' : undefined),
        arrow: true,
      })
    })
  }

  const nodes: DiagramNode[] = [
    ...boxes.map((box) => ({
      id: box.id,
      content: (
        <span
          className="dz-b-tree-node"
          data-mark={markOf(box)}
          style={{ '--dz-b-tree-places': Math.max(1, capacity, box.keys.length) } as CSSProperties}
        />
      ),
    })),
    // After all nodes, so a key passes over them on its way.
    ...boxes.flatMap((box) =>
      box.keys.map(({ id, value }) => ({
        id,
        content: (
          <span className="dz-b-tree-key dz-picture-box" data-mark={keyMark(box, value)}>
            <span>{value}</span>
          </span>
        ),
      })),
    ),
    ...(boxes.length > 0
      ? []
      : [{ id: EMPTY, content: <span className="dz-b-tree-empty">{say.empty}</span> }]),
    // Gives the size of a key, also when there is none.
    {
      id: 'size',
      content: <span className="dz-b-tree-key dz-picture-box" data-size="" />,
    },
  ]

  const below = new Map<string | null, Box[]>()
  for (const box of boxes) {
    const others = below.get(box.parent)
    if (others) others.push(box)
    else below.set(box.parent, [box])
  }
  const names: Partial<Record<string, string>> = markLabels ?? {}
  const tell = (parent: string | null): ReactNode => {
    const some = below.get(parent)
    if (!some) return null
    return (
      <ul>
        {some.map((box) => {
          const mark = markOf(box)
          const about = [
            ...(parent === null ? [say.root] : []),
            ...(mark ? [names[mark] ?? MARK_WORDS[mark]] : []),
          ].join(', ')
          const free = capacity - box.keys.length
          return (
            <li key={box.id}>
              {about ? `${about}: ` : ''}
              {[
                ...box.keys.map(
                  ({ value }) => `${value}${markText(keyMark(box, value), markLabels)}`,
                ),
                ...(free > 0 ? [say.room(free)] : []),
              ].join('; ')}
              {tell(box.id)}
            </li>
          )
        })}
      </ul>
    )
  }

  return (
    <Shell
      {...rest}
      className={className ? `dz-b-tree ${className}` : 'dz-b-tree'}
      style={{ ...style, '--dz-b-tree-letters': letters } as CSSProperties}
      caption={played ? undefined : frame.caption}
      legend={legendOf(
        [...frames, ...frames.map(({ nodeMarks }) => ({ marks: nodeMarks }))],
        markLabels,
      )}
    >
      <Diagram
        label={rest.label}
        nodes={nodes}
        links={links}
        place={(sizes, room) =>
          arrangeBTree(
            shape,
            all.map(({ shape }) => shape),
            { width: sizes.node('size').width / 10, height: sizes.node('size').height },
            room,
          )
        }
        focus={focus}
      />
      {describe ? (
        <p className="dz-hidden">{describe(frame)}</p>
      ) : (
        <div className="dz-hidden">
          {tell(null) ?? <p>{say.empty}</p>}
          {linked && boxes.length > 1 ? <p>{say.linked}</p> : null}
        </div>
      )}
    </Shell>
  )
}
