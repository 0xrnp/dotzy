import { Icon } from '../look/icon'
import { Diagram, type DiagramLink } from '../picture/diagram'
import { linkLook, type Mark, type Marks, readMarks } from '../picture/marks'
import { legendOf, markText, type PictureProps, Shell } from '../picture/picture'
import { repeated, unknown, useProblems } from '../picture/use-problems'
import { type Frame, useFrame } from '../player'
import { arrangeTree, LOOSE, TIGHT, type Twig } from './layout'
import './tree-view.css'

export interface TreeNode {
  /**
   * Tells which node is the same one in the next frame, so that it moves there. Without it a node
   * goes by its value, and a node of a trie by the letters that lead to it. Two nodes with the same
   * value need ids.
   */
  id?: string | undefined
  /** What the node shows. Leave it out in a trie, where the letters are on the links. */
  value?: string | number | undefined
  /** The letter on the link that leads here from the parent. For tries. */
  letter?: string | undefined
  /** A word ends at this node. For tries. */
  end?: boolean | undefined
  /** A few letters under the value, for example a height, a balance or `red`. */
  note?: string | undefined
  /** For binary trees. An only child on the right stands on the right. */
  left?: TreeNode | null | undefined
  right?: TreeNode | null | undefined
  /** For every other tree, from left to right. */
  children?: readonly TreeNode[] | undefined
}

/**
 * One step, as plain JSON. A search tree could start with
 * `{ "caption": "7 is less than 9, so go left.", "root": { "value": 9, "left": { "value": 7 } }, "path": ["9", "7"] }`.
 * A trie that holds "at" and "a" is
 * `{ "children": [{ "letter": "a", "end": true, "children": [{ "letter": "t", "end": true }] }] }`.
 */
export interface TreeFrame extends Frame {
  /** The whole tree in this step. Null is an empty tree. */
  root: TreeNode | null
  /**
   * The walk down from the root in this step, as ids. The links between them light up, and the last
   * node is `active` unless `marks` says something else. The root of a trie has the id `""`, and its
   * other nodes the letters that lead to them: `["", "c", "ca"]`.
   */
  path?: readonly (string | number)[] | undefined
  /** Ids of the nodes that carry a mark. */
  marks?: Marks<string | number> | undefined
}

export interface TreeWords {
  empty: string
  root: string
  left: string
  right: string
  end: string
}

export interface TreeViewProps extends PictureProps<TreeFrame, Mark> {
  /** One picture for each step. */
  frames: readonly TreeFrame[]
  /** Words for an empty tree and for assistive technology. */
  words?: Partial<TreeWords> | undefined
}

const ENGLISH: TreeWords = {
  empty: 'empty tree',
  root: 'root',
  left: 'left',
  right: 'right',
  end: 'end of a word',
}

interface Leaf extends Twig {
  node: TreeNode
  /** The id it asked for, which another node can have as well. */
  name: string
  /** Which child of a binary node this is, for the text. */
  hand: 'left' | 'right' | null
}

function flatten(root: TreeNode | null | undefined): Leaf[] {
  const leaves: Leaf[] = []
  const visit = (
    node: TreeNode,
    parent: string | null,
    letters: string,
    hand: Leaf['hand'],
    only: boolean,
  ) => {
    const spelled = letters + (node.letter ?? '')
    const name = node.id ?? (node.value === undefined ? spelled : String(node.value))
    // A second node with the same name needs an id of its own, or it would be its own parent.
    const nth = leaves.filter((leaf) => leaf.name === name).length
    const id = nth > 0 ? `${name} (${nth + 1})` : name
    leaves.push({ node, name, id, parent, hand, side: only ? hand : null })
    const { left, right, children = [] } = node
    if (left) visit(left, id, spelled, 'left', !right)
    if (right) visit(right, id, spelled, 'right', !left)
    for (const child of children) visit(child, id, spelled, null, false)
  }
  if (root) visit(root, null, '', null, false)
  return leaves
}

const depthOf = (node: TreeNode | null | undefined): number =>
  node ? 1 + Math.max(0, ...[node.left, node.right, ...(node.children ?? [])].map(depthOf)) : 0

/** A binary tree, search tree, heap or trie, shown one step at a time. */
export function TreeView({ frames, step, markLabels, describe, words, ...rest }: TreeViewProps) {
  const { frame, played } = useFrame(frames, step)
  useProblems('TreeView', frames, ({ root, path = [], marks = {} }) => {
    const ids = flatten(root).map(({ name }) => name)
    const marked = Object.values(marks).flatMap((some) => some ?? [])
    return [
      ...repeated(ids),
      ...unknown(path, new Set(ids), 'in `path`, node'),
      ...unknown(marked, new Set(ids), 'in `marks`, node'),
    ]
  })
  if (!frame) return null

  const say = { ...ENGLISH, ...words }
  const path = (frame.path ?? []).map(String)
  const marks = readMarks(frame.marks)
  const last = path.at(-1)
  const markOf = (id: string) => marks.get(id) ?? (id === last ? 'active' : undefined)
  const leaves = flatten(frame.root)
  // Every frame gets the same amount of room, so the page does not move while it plays.
  const levels = Math.max(...frames.map(({ root }) => depthOf(root)))
  const trees = frames.map(({ root }) => flatten(root))

  const links = leaves.flatMap(({ id, parent, node }): DiagramLink[] => {
    if (parent === null) return []
    const walked = path.indexOf(id) > 0 && path[path.indexOf(id) - 1] === parent
    const look = linkLook(walked ? 'active' : markOf(id) === 'muted' ? 'muted' : undefined)
    return [{ key: id, from: parent, to: id, look, ...(node.letter ? { label: node.letter } : {}) }]
  })

  const tell = (parent: string | null) => {
    const below = leaves.filter((leaf) => leaf.parent === parent)
    if (below.length === 0) return null
    return (
      <ul>
        {below.map(({ id, hand, node }) => (
          <li key={id}>
            {hand ? `${say[hand]}: ` : ''}
            {[node.value ?? (node.letter || say.root), node.note, node.end ? say.end : '']
              .filter((part) => part !== undefined && part !== '')
              .join(', ')}
            {markText(markOf(id), markLabels)}
            {tell(id)}
          </li>
        ))}
      </ul>
    )
  }

  return (
    <Shell
      {...rest}
      caption={played ? undefined : frame.caption}
      legend={legendOf(frames, markLabels)}
    >
      <Diagram
        label={rest.label}
        nodes={leaves.map(({ id, node }) => ({
          id,
          content:
            node.value === undefined ? (
              <span
                className="dz-tree-joint"
                data-mark={markOf(id)}
                data-path={path.includes(id) || undefined}
                data-end={node.end || undefined}
              >
                {markOf(id) === 'wrong' ? <Icon name="close" /> : null}
              </span>
            ) : (
              <span className="dz-picture-box" data-mark={markOf(id)}>
                <span>{node.value}</span>
                {node.note ? <small>{node.note}</small> : null}
              </span>
            ),
        }))}
        links={links}
        empty={say.empty}
        place={(sizes, room) => {
          // Decided for all frames at once, or every node would move when the tree gets wider.
          const widest = Math.max(18, ...leaves.map(({ id }) => sizes.node(id).width))
          const rough = { ...sizes, node: () => ({ width: widest, height: 0 }) }
          const fits = trees.every((tree) => arrangeTree(tree, 0, rough, 0, LOOSE).width <= room)
          return arrangeTree(leaves, levels, sizes, room, fits ? LOOSE : TIGHT)
        }}
        focus={last === undefined ? (frame.marks?.active ?? []).map(String) : [last]}
      />
      {describe ? <p className="dz-hidden">{describe(frame)}</p> : null}
      {describe ? null : <div className="dz-hidden">{tell(null) ?? say.empty}</div>}
    </Shell>
  )
}
