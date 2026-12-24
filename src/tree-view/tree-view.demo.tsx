import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Field } from '../field'
import { NumberField } from '../number-field'
import { Player } from '../player'
import { type TreeFrame, type TreeNode, TreeView } from '.'

interface Letter {
  letter: string
  end: boolean
  children: Letter[]
}

/** Builds a trie from words, then looks one up. */
export function trieFrames(words: readonly string[], query: string): TreeFrame[] {
  const root: Letter = { letter: '', end: false, children: [] }
  const frames: TreeFrame[] = [
    {
      caption: 'A trie keeps one letter on each link. Words that start the same share their start.',
      root: structuredClone(root),
      marks: { active: [''] },
    },
  ]
  /** The ids of the nodes that spell a word, from the root down. */
  const pathOf = (word: string) => ['', ...[...word].map((_, i) => word.slice(0, i + 1))]

  for (const word of words) {
    let node = root
    let shared = 0
    for (const letter of word) {
      let next = node.children.find((child) => child.letter === letter)
      if (next) shared++
      else {
        next = { letter, end: false, children: [] }
        node.children.push(next)
        node.children.sort((a, b) => a.letter.localeCompare(b.letter))
      }
      node = next
    }
    node.end = true
    const start = word.slice(0, shared)
    const rest = word.slice(shared)
    frames.push({
      caption: rest
        ? `Add \`${word}\`. ${start ? `\`${start}\` is there already, so only \`${rest}\` is new` : 'None of it is there yet'}. Mark where the word ends.`
        : `Add \`${word}\`. All its letters are there already, so only mark that a word ends here.`,
      root: structuredClone(root),
      path: pathOf(word),
    })
  }

  let node = root
  let found = ''
  frames.push({
    caption: `Now look up \`${query}\`. Start at the root.`,
    root: structuredClone(root),
    path: [''],
  })
  for (const letter of query) {
    const next = node.children.find((child) => child.letter === letter)
    if (!next) {
      frames.push({
        caption: `No link says \`${letter}\` here, so \`${query}\` is not in the trie. No other word was looked at.`,
        root: structuredClone(root),
        path: pathOf(found),
        marks: { wrong: [found] },
      })
      return frames
    }
    node = next
    found += letter
    frames.push({
      caption: `Follow \`${letter}\`. We have \`${found}\`.`,
      root: structuredClone(root),
      path: pathOf(found),
    })
  }
  frames.push({
    caption: node.end
      ? `A word ends here, so \`${query}\` is in the trie. It took ${query.length} steps, however many words there are.`
      : `The letters are used up, but no word ends here. \`${query}\` is only the start of a longer word.`,
    root: structuredClone(root),
    path: pathOf(found),
    marks: node.end ? { active: [found] } : { wrong: [found] },
  })
  return frames
}

interface Avl {
  value: number
  left: Avl | null
  right: Avl | null
}

const height = (node: Avl | null): number =>
  node ? 1 + Math.max(height(node.left), height(node.right)) : 0
const balance = (node: Avl) => height(node.left) - height(node.right)
const signed = (n: number) => (n > 0 ? `+${n}` : String(n))
const draw = (node: Avl | null): TreeNode | null =>
  node && {
    value: node.value,
    note: signed(balance(node)),
    left: draw(node.left),
    right: draw(node.right),
  }

/** Inserts `value` into an AVL tree that was built from `start`, and rotates where it has to. */
export function avlFrames(start: readonly number[], value: number): TreeFrame[] {
  let root: Avl | null = null
  let frames: TreeFrame[] = []
  const show = (caption: string, more: Partial<TreeFrame> = {}) => {
    frames.push({ caption, root: draw(root), ...more })
  }

  /** The higher child goes up, the node goes down on the other side. */
  const rotate = (node: Avl, parent: Avl | undefined, to: 'left' | 'right') => {
    const from = to === 'left' ? 'right' : 'left'
    const child = node[from]
    if (!child) return node
    const between = child[to]
    node[from] = between
    child[to] = node
    if (!parent) root = child
    else if (parent.left === node) parent.left = child
    else parent.right = child
    show(
      `Rotate ${to}: ${child.value} goes up and ${node.value} goes down.${
        between
          ? ` ${between.value} was between them in size, so it moves from ${child.value} to ${node.value}.`
          : ''
      }`,
      { marks: { active: [child.value, node.value], done: between ? [between.value] : [] } },
    )
    return child
  }

  const insert = (added: number) => {
    const path: Avl[] = []
    const ids = () => path.map((node) => node.value)
    let node: Avl | null = root
    while (node) {
      path.push(node)
      if (added === node.value) {
        show(`${added} is in the tree already, so nothing changes.`, { path: ids() })
        return
      }
      const side: 'left' | 'right' = added < node.value ? 'left' : 'right'
      show(
        `${added} is ${side === 'left' ? 'less' : 'more'} than ${node.value}, so go ${side}${node[side] ? '' : ', where there is room'}.`,
        { path: ids() },
      )
      node = node[side]
    }
    const leaf: Avl = { value: added, left: null, right: null }
    const above = path.at(-1)
    if (!above) root = leaf
    else above[added < above.value ? 'left' : 'right'] = leaf
    show(`Put ${added} here. The balance of the nodes above it can change.`, {
      path: [...ids(), added],
    })

    // Upwards from the new leaf, because only the nodes above it can be out of balance.
    for (let i = path.length - 1; i >= 0; i--) {
      const bad = path[i]
      if (!bad || Math.abs(balance(bad)) < 2) continue
      const heavy = balance(bad) > 0 ? 'left' : 'right'
      const light = heavy === 'left' ? 'right' : 'left'
      show(
        `${bad.value} has balance ${signed(balance(bad))}. Its ${heavy} side is two levels higher, which is too much.`,
        { marks: { wrong: [bad.value] } },
      )
      const child = bad[heavy]
      // The inner side of the child is the higher one, and one rotation would only move that over.
      if (child && Math.sign(balance(child)) === (heavy === 'left' ? -1 : 1))
        rotate(child, bad, heavy)
      rotate(bad, path[i - 1], light)
      show(
        'Every balance is between -1 and 1 again. From left to right the order is the same as before.',
      )
      // An insertion needs one repair at most: this part is as high as it was before.
      return
    }
    show('Every balance is still between -1 and 1, so no rotation is needed.')
  }

  for (const one of start) insert(one)
  frames = []
  show(
    `Insert ${value}. Under each value is its balance: the height of its left side minus the height of its right side.`,
  )
  insert(value)
  return frames
}

const words = ['car', 'cat', 'cart', 'dog', 'do']

function TreeViewDemo() {
  const [query, setQuery] = useState('cart')
  const [value, setValue] = useState(10)
  const trie = trieFrames(words, query)
  const avl = avlFrames([50, 30, 70, 20, 40], value)
  return (
    <div
      style={{
        display: 'grid',
        gap: 48,
        width: '100%',
        gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))',
      }}
    >
      <div style={{ display: 'grid', gap: 20, alignContent: 'start' }}>
        <Field
          label="word to look up"
          description="The trie holds car, cat, cart, dog and do."
          value={query}
          maxLength={8}
          onValueChange={(text) => setQuery(text.toLowerCase().replace(/[^a-z]/g, ''))}
        />
        <Player key={query} frames={trie} label="Trie">
          <TreeView label="A trie of five words" frames={trie} />
        </Player>
      </div>
      <div style={{ display: 'grid', gap: 20, alignContent: 'start' }}>
        <NumberField
          label="number to insert"
          description="Try 10, 45 and 60."
          value={value}
          onValueChange={(next) => setValue(next ?? 0)}
        />
        <Player key={value} frames={avl} label="AVL tree">
          <TreeView label="An AVL tree" frames={avl} />
        </Player>
      </div>
    </div>
  )
}

export default {
  title: 'TreeView',
  order: 112,
  wide: true,
  note: 'Search trees, heaps and tries from nested data. A lookup runs along the links, and nodes glide when the tree changes.',
  code: '<TreeView label="Search tree" frames={[{ caption, root: { value: 9, left: { value: 7 } }, path: [9, 7] }]} />',
  Demo: TreeViewDemo,
} satisfies Demo
