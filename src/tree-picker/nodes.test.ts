import { expect, it } from 'vitest'
import type { TreeItem } from '../tree'
import { chosenLeaves, fewestNodes } from '.'

const items: TreeItem[] = [
  {
    id: 'a',
    label: 'A',
    children: [
      { id: 'a1', label: 'A1' },
      {
        id: 'a2',
        label: 'A2',
        children: [
          { id: 'x', label: 'X' },
          { id: 'y', label: 'Y' },
        ],
      },
    ],
  },
  { id: 'b', label: 'B', children: [] },
]

it('says the same with the fewest ids, and finds the way back', () => {
  expect(fewestNodes(items, ['y', 'x', 'a1', 'b'])).toEqual(['a', 'b'])
  expect(fewestNodes(items, ['y', 'x'])).toEqual(['a2'])
  expect(fewestNodes(items, ['y'])).toEqual(['y'])
  expect(fewestNodes(items, [])).toEqual([])
  for (const value of [['a', 'b'], ['a2'], ['a1', 'y'], []])
    expect(fewestNodes(items, chosenLeaves(items, value))).toEqual(value)
  expect(chosenLeaves(items, ['b', 'a'])).toEqual(['a1', 'x', 'y', 'b'])
})

it('keeps ids that it does not know, once', () => {
  expect(fewestNodes(items, ['gone', 'x', 'y', 'gone'])).toEqual(['a2', 'gone'])
  expect(chosenLeaves(items, ['gone', 'a2'])).toEqual(['x', 'y', 'gone'])
})

it('has an end for a tree that contains itself, and takes an id once', () => {
  const loop: { id: string; label: string; children: TreeItem[] } = {
    id: 'loop',
    label: 'Loop',
    children: [{ id: 'leaf', label: 'Leaf' }],
  }
  loop.children.push(loop, { id: 'leaf', label: 'Again' })
  expect(chosenLeaves([loop], ['loop'])).toEqual(['leaf'])
  expect(fewestNodes([loop], ['leaf'])).toEqual(['loop'])
})
