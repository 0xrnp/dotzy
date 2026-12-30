import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Stage } from '../picture/stage'
import { Player } from '../player'
import { type BTreeFrame, type BTreeNode, BTreeView, bTreeFrames } from '.'
import { scanFrames } from './b-tree-view.demo'

const tree: BTreeNode = {
  id: 'top',
  keys: [20, 40],
  children: [
    { id: 'a', keys: [10] },
    { id: 'b', keys: [25, 30] },
    { id: 'c', keys: [50] },
  ],
}
/** What a node says itself, without the nodes below it. */
const read = () =>
  screen.queryAllByRole('listitem').map((item) =>
    [...item.childNodes]
      .filter(({ nodeName }) => nodeName === '#text')
      .map(({ textContent }) => textContent)
      .join(''),
  )

afterEach(() => vi.restoreAllMocks())

describe('BTreeView', () => {
  it('tells the tree, the node that a search is at, and the marks', () => {
    render(
      <BTreeView
        label="Index"
        frames={[
          {
            caption: '25 is between 20 and 40.',
            root: tree,
            capacity: 2,
            path: ['top', 'b'],
            marks: { active: [25], muted: [30] },
            nodeMarks: { muted: ['a'] },
          },
        ]}
        markLabels={{ muted: 'not read' }}
      />,
    )
    expect(screen.getByRole('figure', { name: 'Index' })).toBeTruthy()
    expect(read()).toEqual([
      'root: 20; 40',
      'not read: 10; room for 1 more',
      'active: 25, active; 30, not read',
      '50; room for 1 more',
    ])
    expect(screen.getByText('25 is between 20 and 40.')).toBeTruthy()
  })

  it('follows the player through a split', async () => {
    const frames = bTreeFrames({ order: 3, insert: [1, 2, 3] })
    render(
      <Player frames={frames} label="Growing">
        <BTreeView label="Tree" frames={frames} markLabels={{ wrong: 'too full' }} />
      </Player>,
    )
    expect(screen.getAllByText('empty tree')).toHaveLength(2)
    const next = screen.getByRole('button', { name: 'Step forward' })
    for (let i = 0; i < 3; i++) await userEvent.click(next)
    expect(read()).toEqual(['root, too full: 1; 2; 3, active'])
    await userEvent.click(next)
    expect(read()).toEqual([
      'root: 2, active; room for 1 more',
      '1; room for 1 more',
      '3; room for 1 more',
    ])
  })

  it('brings the node that a step is about into view, or the key that moved up', () => {
    const show = vi.spyOn(Stage.prototype, 'show')
    const frames = bTreeFrames({ order: 3, start: [1, 2], insert: [3], find: 3 })
    const { rerender } = render(<BTreeView label="Tree" frames={frames} />)
    for (const step of [1, 2, 3, 4])
      rerender(<BTreeView label="Tree" frames={frames} step={step} />)
    expect(show.mock.calls.map(([{ focus }]) => focus)).toEqual([
      [],
      ['node n1'],
      ['key 2'],
      ['node n3'],
      ['node n2'],
    ])
  })

  it('moves the same key up in a B-tree, and adds a copy in a B+ tree', () => {
    const partsOf = (linked: boolean) => {
      const frames = bTreeFrames({ order: 3, linked, insert: [1, 2, 3] })
      const view = (step: number) => <BTreeView label="Tree" frames={frames} step={step} />
      const { container, rerender, unmount } = render(view(3))
      const find = (key: string) => container.querySelector(`[data-node="${key}"]`)
      const before = find('key 2')
      rerender(view(4))
      const after = { same: find('key 2') === before, copy: find('copy 2') !== null }
      unmount()
      return after
    }
    expect(partsOf(false)).toEqual({ same: true, copy: false })
    expect(partsOf(true)).toEqual({ same: true, copy: true })
  })

  it('marks one key of a B+ tree or all with that value, and says that leaves are joined', () => {
    const root: BTreeNode = {
      id: 'top',
      keys: [20],
      children: [
        { id: 'a', keys: [10] },
        { id: 'b', keys: [20, 30] },
      ],
    }
    const frame: BTreeFrame = { caption: '', root, linked: true }
    const { container, rerender } = render(
      <BTreeView
        label="Index"
        frames={[{ ...frame, path: ['top', 'a', 'b'], marks: { active: [['b', 20]] } }]}
      />,
    )
    expect(read()).toEqual(['root: 20', '10', 'active: 20, active; 30'])
    expect(screen.getByText('Each leaf leads to the next one.')).toBeTruthy()
    const heads = [...container.querySelectorAll('[data-head]')]
    expect(heads.map((head) => head.getAttribute('data-signal'))).toEqual(['lit'])
    rerender(<BTreeView label="Index" frames={[{ ...frame, marks: { done: [20] } }]} />)
    expect(read()).toEqual(['root: 20, done', '10', '20, done; 30'])
  })

  it('reads along the leaves in the demo', () => {
    const last = bTreeFrames({ order: 3, linked: true, start: [1, 2, 3, 4, 5] }).at(-1)
    const frames = last ? scanFrames(last, 2, 4) : []
    expect(frames.map(({ path }) => path?.length)).toEqual([3, 4, 5])
    expect(frames.at(-1)?.marks?.done).toHaveLength(2)
  })

  it('takes the words of a page instead of its own', () => {
    const frames: BTreeFrame[] = [{ caption: '', root: tree }]
    const { rerender } = render(
      <BTreeView label="Index" frames={frames} describe={({ root }) => `Top: ${root?.keys}`} />,
    )
    expect(screen.getByText('Top: 20,40')).toBeTruthy()
    expect(read()).toEqual([])
    rerender(<BTreeView label="Index" frames={frames} words={{ root: 'Wurzel' }} />)
    expect(read()[0]).toBe('Wurzel: 20; 40')
    rerender(<BTreeView label="Index" frames={[]} />)
    expect(screen.queryByRole('figure')).toBeNull()
  })

  it('draws what it can of a wrong tree, and says what is wrong', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const children: BTreeNode[] = []
    const round: BTreeNode = { id: 'x', keys: [1], children }
    children.push({ id: 'x', keys: [1, Number.NaN] }, round)
    render(
      <BTreeView
        label="Broken"
        frames={[
          {
            caption: '',
            root: round,
            capacity: Number.NaN,
            path: ['y'],
            marks: { active: [7, ['x', 8]] },
            nodeMarks: { done: ['z'] },
          },
          { caption: '', root: { id: 'a', keys: [1, 2], children: [{ id: 'b', keys: [] }] } },
        ]}
      />,
    )
    expect(read()).toEqual(['root: 1', '1; NaN'])
    expect(warn.mock.calls.map(([text]) => text)).toEqual([
      'BTreeView: frame 0: there is more than one node "x".',
      'BTreeView: frame 0: key "1" is in the tree more than once.',
      'BTreeView: frame 0: node "x" is below itself.',
      'BTreeView: frame 0: in `path`, node "y" does not exist.',
      'BTreeView: frame 0: in `nodeMarks`, node "z" does not exist.',
      'BTreeView: frame 0: in `marks`, key "7" does not exist.',
      'BTreeView: frame 0: in `marks`, key "["x","8"]" does not exist.',
      'BTreeView: frame 1: node "a" has 2 keys, so it needs 3 children and not 1.',
    ])
  })

  it('takes a large tree', () => {
    const start = Array.from({ length: 600 }, (_, i) => i)
    render(<BTreeView label="Large" frames={bTreeFrames({ order: 6, start })} />)
    expect(read().length).toBeGreaterThan(120)
  })
})
