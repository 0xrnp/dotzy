import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { type LinkedListFrame, LinkedListView } from '.'
import { insertFrames, removeFrames, reverseFrames } from './linked-list-view.demo'

const read = () => screen.getAllByRole('listitem').map((item) => item.textContent)

/** Follows one kind of link from a node, by value. */
function walk(frame: LinkedListFrame | undefined, from: number, way: 'next' | 'prev'): number[] {
  const seen: number[] = []
  let here: number | null = from
  while (here !== null && seen.length < 20) {
    seen.push(here)
    const node = frame?.nodes.find(({ value }) => value === here)
    const to: string | number | null | undefined = node?.[way]
    here = typeof to === 'number' ? to : null
  }
  return seen
}
/** Links that are different in two frames, as `from way`. */
const changes = (a: LinkedListFrame | undefined, b: LinkedListFrame) =>
  b.nodes.flatMap((node) => {
    const before = a?.nodes.find(({ value }) => value === node.value)
    if (!before) return []
    return (['next', 'prev'] as const).filter((way) => before[way] !== node[way])
  })

describe('LinkedListView', () => {
  it('says where links and pointers go', () => {
    const frame: LinkedListFrame = {
      caption: '',
      nodes: [
        { value: 1, next: null, prev: null },
        { value: 'two', id: 'b', next: 1 },
      ],
      pointers: { head: 'b', tail: null },
      marks: { active: ['b'] },
      linkMarks: { active: [['b', 1]] },
    }
    render(<LinkedListView label="List" frames={[frame]} />)
    expect(read()).toEqual([
      '1; next: null; previous: null',
      'two, head, active; next: 1, active',
      'tail: null',
    ])
  })
})

describe('reverseFrames', () => {
  it('reverses, one link at a time, and never loses a node', () => {
    for (const values of [[1, 2, 3, 4], [1, 2], [1]]) {
      const frames = reverseFrames(values)
      const last = frames.at(-1)
      expect(walk(last, values.at(-1) ?? 0, 'next')).toEqual(values.toReversed())
      expect(last?.pointers).toEqual({ prev: values.at(-1), curr: null })
      frames.forEach((frame, i) => {
        if (i > 0) expect(changes(frames[i - 1], frame).length).toBeLessThanOrEqual(1)
        const { prev, curr, next } = frame.pointers ?? {}
        const reached = [prev, curr, next].flatMap((id) =>
          typeof id === 'number' ? walk(frame, id, 'next') : [],
        )
        expect(new Set(reached).size).toBe(values.length)
      })
    }
  })
})

describe('insertFrames and removeFrames', () => {
  const both = (frame: LinkedListFrame | undefined, values: number[]) => {
    expect(walk(frame, values[0] ?? 0, 'next')).toEqual(values)
    expect(walk(frame, values.at(-1) ?? 0, 'prev')).toEqual(values.toReversed())
  }

  it('insert with four changes, and the list works in every step', () => {
    const frames = insertFrames([3, 7, 9], 3, 5)
    both(frames[0], [3, 7, 9])
    both(frames.at(-1), [3, 5, 7, 9])
    const count = frames.map((frame, i) => (i > 0 ? changes(frames[i - 1], frame).length : 0))
    expect(count).toEqual([0, 1, 1, 1, 1, 0])
    for (const frame of frames) expect(walk(frame, 3, 'next').at(-1)).toBe(9)
  })

  it('remove with two changes', () => {
    const frames = removeFrames([3, 5, 7, 9], 5)
    both(frames.at(-1), [3, 7, 9])
    const count = frames.map((frame, i) => (i > 0 ? changes(frames[i - 1], frame).length : 0))
    expect(count).toEqual([0, 1, 1, 0])
  })
})
