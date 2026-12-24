import { render } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ArrayView } from '../array-view'
import arrayDemo from '../array-view/array-view.demo'
import { GraphView } from '../graph-view'
import graphDemo from '../graph-view/graph-view.demo'
import { GridView } from '../grid-view'
import gridDemo from '../grid-view/grid-view.demo'
import { LinkedListView } from '../linked-list-view'
import listDemo from '../linked-list-view/linked-list-view.demo'
import { Sequence } from '../sequence'
import sequenceDemo from '../sequence/sequence.demo'
import { StateMachine } from '../state-machine'
import machineDemo from '../state-machine/state-machine.demo'
import { TreeView } from '../tree-view'
import treeDemo from '../tree-view/tree-view.demo'

const warn = vi.fn()
const error = vi.fn()
beforeEach(() => {
  warn.mockReset()
  error.mockReset()
  vi.spyOn(console, 'warn').mockImplementation(warn)
  vi.spyOn(console, 'error').mockImplementation(error)
})
afterEach(() => vi.restoreAllMocks())
const said = () => warn.mock.calls.map(([text]) => text)

it('finds nothing wrong in the demos', () => {
  const demos = [arrayDemo, treeDemo, graphDemo, gridDemo, listDemo, sequenceDemo, machineDemo]
  for (const { Demo } of demos) render(<Demo />).unmount()
  expect(said()).toEqual([])
  expect(error).not.toHaveBeenCalled()
})

it('names the frame and what is wrong with it', () => {
  const caption = ''
  render(
    <>
      <ArrayView
        label="a"
        frames={[
          { caption, values: [1], pointers: { end: 1 } },
          { caption, values: [1], marks: { active: [1] }, pointers: { i: 4 } },
        ]}
      />
      <TreeView
        label="t"
        frames={[{ caption, root: { value: 5, left: { value: 5 } }, path: [5, 3] }]}
      />
      <GraphView
        label="g"
        nodes={[{ id: 'a' }, { id: 'b' }]}
        links={[{ from: 'a', to: 'c' }]}
        frames={[{ caption, linkMarks: { active: [['a', 'b']] } }]}
      />
      <GridView
        label="m"
        frames={[{ caption, values: [[1, 2], [3]], marks: { done: [[1, 1]] } }]}
      />
      <LinkedListView
        label="l"
        frames={[
          { caption, nodes: [{ value: 1, next: 2 }] },
          { caption, nodes: [{ value: 1, next: null }], linkMarks: { active: [[1, null]] } },
        ]}
      />
      <Sequence
        label="s"
        actors={[{ id: 'a' }]}
        frames={[{ caption, events: [{ kind: 'message', from: 'a', to: 'b', text: '' }] }]}
      />
      <StateMachine
        label="f"
        states={[{ id: 'on' }]}
        transitions={[]}
        frames={[{ caption, state: 'of', event: 'press' }]}
      />
    </>,
  )
  expect(said()).toEqual([
    'ArrayView: frame 1: a mark is at index 1, but there are 1 values.',
    'ArrayView: frame 1: pointer "i" is at index 4, far outside the values.',
    'TreeView: frame 0: there is more than one "5", so give each an id of its own.',
    'TreeView: frame 0: in `path`, node "3" does not exist.',
    'GraphView: frame 0: in `links`, node "c" does not exist.',
    'GraphView: frame 0: in `linkMarks`, there is no link from "a" to "b".',
    'GridView: frame 0: not all rows are equally long.',
    'GridView: frame 0: there is no cell [1, 1].',
    'LinkedListView: frame 0: in a link, node "2" does not exist.',
    'Sequence: frame 0: in `events`, actor "b" does not exist.',
    'StateMachine: frame 0: state "of" does not exist.',
    'StateMachine: frame 0: event "press" does not exist.',
  ])
})
