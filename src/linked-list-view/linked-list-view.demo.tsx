import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Player } from '../player'
import { SegmentedControl } from '../toggle'
import { type LinkedListFrame, LinkedListView } from '.'

interface Item {
  value: number
  next: number | null
  prev?: number | null
  aside?: boolean
}

/** Reverses a singly linked list in place: every link is turned around, one after another. */
export function reverseFrames(values: readonly number[]): LinkedListFrame[] {
  const items: Item[] = values.map((value, i) => ({ value, next: values[i + 1] ?? null }))
  const frames: LinkedListFrame[] = []
  let prev: Item | null = null
  let curr: Item | null = items[0] ?? null
  const show = (caption: string, more: Partial<LinkedListFrame> = {}) => {
    frames.push({
      caption,
      nodes: items.map((item) => ({ ...item })),
      pointers: { prev: prev?.value ?? null, curr: curr?.value ?? null },
      ...(curr ? { marks: { active: [curr.value] } } : {}),
      ...more,
    })
  }

  show(
    'Every link should point the other way. `prev` is the part that is done, and it is still empty.',
  )
  while (curr) {
    const next: Item | null = items.find(({ value }) => value === curr?.next) ?? null
    const pointers = {
      prev: prev?.value ?? null,
      curr: curr.value,
      next: next?.value ?? null,
    }
    show(
      next
        ? `Remember ${next.value} as \`next\` first. Without that, the rest would be lost in the next step.`
        : `${curr.value} is the last node, so \`next\` is null.`,
      { pointers },
    )
    curr.next = prev?.value ?? null
    show(`Turn the link of ${curr.value} around. It now points at ${prev?.value ?? 'null'}.`, {
      pointers,
      linkMarks: { active: [[curr.value, curr.next]] },
    })
    prev = curr
    curr = next
    show(
      curr
        ? 'Move `prev` and `curr` one node on.'
        : `\`curr\` is null, so every link is turned. \`prev\` is the new head: ${prev.value}.`,
    )
  }
  return frames
}

/** Puts `value` between two nodes of a doubly linked list. Four links change. */
export function insertFrames(
  values: readonly number[],
  after: number,
  value: number,
): LinkedListFrame[] {
  const items = double(values)
  const at = items.findIndex((item) => item.value === after)
  const [a, b] = [items[at], items[at + 1]]
  if (!a || !b) return []
  const added: Item = { value, next: null, prev: null, aside: true }
  items.splice(at + 1, 0, added)
  const { frames, show } = recorder(items)

  show(`Put ${value} between ${a.value} and ${b.value}. It has no links yet.`, {
    marks: { active: [value] },
  })
  added.prev = a.value
  show(`First its own links, because nobody can see those yet. Its \`prev\` is ${a.value}.`, {
    linkMarks: { active: [[value, a.value]] },
  })
  added.next = b.value
  show(`Its \`next\` is ${b.value}. The list itself is still whole.`, {
    linkMarks: { active: [[value, b.value]] },
  })
  a.next = value
  show(`Now ${a.value} points at ${value}. Whoever walks forward finds the new node.`, {
    linkMarks: { active: [[a.value, value]] },
  })
  b.prev = value
  show(`And ${b.value} points back at ${value}, for whoever walks backward.`, {
    linkMarks: { active: [[b.value, value]] },
  })
  added.aside = false
  show('Four links changed. It would be the same four in a list of any length.', {
    marks: { done: [value] },
  })
  return frames
}

/** Takes a node out of a doubly linked list. Two links change. */
export function removeFrames(values: readonly number[], value: number): LinkedListFrame[] {
  const items = double(values)
  const at = items.findIndex((item) => item.value === value)
  const [a, gone, b] = [items[at - 1], items[at], items[at + 1]]
  if (!a || !gone || !b) return []
  const { frames, show } = recorder(items)

  show(`Take ${value} out. Its own links say who its neighbours are: ${a.value} and ${b.value}.`, {
    marks: { active: [value] },
  })
  gone.aside = true
  a.next = b.value
  show(`Let ${a.value} point past it, at ${b.value}.`, {
    marks: { active: [value] },
    linkMarks: { active: [[a.value, b.value]] },
  })
  b.prev = a.value
  show(`Let ${b.value} point back at ${a.value}. No link of the list leads to ${value} any more.`, {
    marks: { muted: [value] },
    linkMarks: { active: [[b.value, a.value]] },
  })
  items.splice(at, 1)
  show(`${value} is gone. Two links changed, and nothing had to be searched.`)
  return frames
}

const double = (values: readonly number[]): Item[] =>
  values.map((value, i) => ({
    value,
    next: values[i + 1] ?? null,
    prev: values[i - 1] ?? null,
  }))

function recorder(items: readonly Item[]) {
  const frames: LinkedListFrame[] = []
  const show = (caption: string, more: Partial<LinkedListFrame> = {}) => {
    frames.push({ caption, nodes: items.map((item) => ({ ...item })), ...more })
  }
  return { frames, show }
}

const demos = {
  reverse: { label: 'Reversing a linked list', frames: reverseFrames([1, 2, 3, 4]) },
  insert: { label: 'Inserting into a doubly linked list', frames: insertFrames([3, 7, 9], 3, 5) },
  remove: { label: 'Removing from a doubly linked list', frames: removeFrames([3, 5, 7, 9], 5) },
}
const topics = ['reverse', 'insert', 'remove'] as const

function LinkedListViewDemo() {
  const [topic, setTopic] = useState<(typeof topics)[number]>('reverse')
  const { label, frames } = demos[topic]
  return (
    <div style={{ display: 'grid', gap: 24, width: '100%', alignSelf: 'start' }}>
      <SegmentedControl
        label="list"
        options={topics.map((value) => ({ value, label: value }))}
        value={topic}
        onValueChange={setTopic}
      />
      <Player key={topic} frames={frames} label={label}>
        <LinkedListView label={label} frames={frames} />
      </Player>
    </div>
  )
}

export default {
  title: 'LinkedListView',
  order: 115,
  note: 'Nodes with next and previous links. When a link changes, its wire swings from the old node to the new one.',
  code: '<LinkedListView label="List" frames={[{ caption, nodes: [{ value: 1, next: 2 }, { value: 2, next: null }] }]} />',
  Demo: LinkedListViewDemo,
} satisfies Demo
