import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Player } from '../player'
import { SegmentedControl } from '../toggle'
import { type BTreeFrame, type BTreeNode, BTreeView, bTreeFrames } from '.'

/** Reads everything from `low` to `high` along the leaves of a B+ tree. */
export function scanFrames(tree: BTreeFrame, low: number, high: number): BTreeFrame[] {
  const path: string[] = []
  let node: BTreeNode | undefined = tree.root ?? undefined
  while (node) {
    path.push(node.id)
    const at: number = node.keys.filter((key) => Number(key) <= low).length
    node = node.children?.[at]
  }
  const leavesOf = (one: BTreeNode): BTreeNode[] => one.children?.flatMap(leavesOf) ?? [one]
  const leaves = tree.root ? leavesOf(tree.root) : []
  const first = leaves.findIndex(({ id }) => id === path.at(-1))
  const seen: [string, number][] = []
  const frames: BTreeFrame[] = []
  for (const leaf of leaves.slice(first)) {
    const found = leaf.keys.map(Number).filter((key) => key >= low && key <= high)
    if (found.length === 0) break
    const done = [...seen]
    seen.push(...found.map((key): [string, number] => [leaf.id, key]))
    if (frames.length > 0) path.push(leaf.id)
    frames.push({
      ...tree,
      caption:
        frames.length === 0
          ? `Now read everything from ${low} to ${high}. Look up ${low} first, from the root down.`
          : 'The next leaf is one wire away, so nothing has to go through the root again.',
      path: [...path],
      marks: { active: seen.slice(done.length), done },
    })
  }
  return frames
}

const plain = bTreeFrames({
  order: 3,
  start: [20, 40],
  insert: [60, 80, 70, 90, 85],
  find: 80,
})
const grown = bTreeFrames({
  order: 4,
  linked: true,
  start: [10, 20, 30, 40, 50],
  insert: [60, 25, 35],
})
const tree = grown.at(-1)
const plus = tree ? [...grown, ...scanFrames(tree, 20, 50)] : grown

const TREES = { plain, plus }

function BTreeViewDemo() {
  const [kind, setKind] = useState<keyof typeof TREES>('plain')
  const frames = TREES[kind]
  return (
    <div style={{ display: 'grid', gap: 28, width: '100%' }}>
      <div style={{ maxWidth: 320 }}>
        <SegmentedControl
          label="tree"
          options={[
            { value: 'plain', label: 'B-tree' },
            { value: 'plus', label: 'B+ tree' },
          ]}
          value={kind}
          onValueChange={setKind}
        />
      </div>
      <Player key={kind} frames={frames} label="How the tree grows">
        <BTreeView
          label={kind === 'plain' ? 'A B-tree of order 3' : 'A B+ tree of order 4'}
          frames={frames}
          markLabels={{ wrong: 'too full', done: 'read' }}
        />
      </Player>
    </div>
  )
}

export default {
  title: 'BTreeView',
  order: 112.5,
  wide: true,
  note: 'The tree inside a database. Nodes hold several keys, a full one splits, and its middle key moves up.',
  code: `const frames = bTreeFrames({ order: 4, insert: [10, 20, 30, 40], find: 40 })

<Player frames={frames}>
  <BTreeView label="B-tree" frames={frames} />
</Player>`,
  Demo: BTreeViewDemo,
} satisfies Demo
