import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { type TreeFrame, type TreeNode, TreeView } from '.'
import { avlFrames, trieFrames } from './tree-view.demo'

const items = () =>
  screen.getAllByRole('listitem').map((item) =>
    [...item.childNodes]
      .filter((node) => node.nodeName !== 'UL')
      .map((node) => node.textContent)
      .join(''),
  )

describe('TreeView', () => {
  it('is a nested list that says sides, notes and marks', () => {
    const frame: TreeFrame = {
      caption: '7 is less than 9.',
      root: {
        value: 9,
        note: 'red',
        left: { value: 7, right: { value: 8 } },
        right: { value: 12 },
      },
      path: [9, 7],
      marks: { muted: [12] },
    }
    render(<TreeView label="Search tree" frames={[frame]} />)
    expect(items()).toEqual(['9, red', 'left: 7, active', 'right: 8', 'right: 12, ruled out'])
    const seven = screen.getAllByRole('listitem')[1]
    expect(seven?.querySelector('li')?.textContent).toBe('right: 8')
  })

  it('goes by letters in a trie, and says where words end', () => {
    const root: TreeNode = {
      children: [{ letter: 'a', end: true, children: [{ letter: 't', end: true }] }],
    }
    render(<TreeView label="Trie" frames={[{ caption: '', root, path: ['', 'a', 'at'] }]} />)
    expect(items()).toEqual(['root', 'a, end of a word', 't, end of a word, active'])
  })

  it('draws equal values, as in a heap', () => {
    const root = { value: 1, left: { value: 1, left: { value: 1 } }, right: { value: 2 } }
    render(<TreeView label="Heap" frames={[{ caption: '', root, marks: { active: [1] } }]} />)
    expect(items()).toEqual(['1, active', 'left: 1', 'left: 1', 'right: 2'])
    expect(document.querySelectorAll('.dz-picture-box')).toHaveLength(4)
  })

  it('can be empty', () => {
    render(<TreeView label="Tree" frames={[{ caption: 'Nothing yet.', root: null }]} />)
    expect(screen.getAllByText('empty tree').length).toBeGreaterThan(0)
    screen.getByText('Nothing yet.')
  })
})

/** The words that a drawn trie holds. */
function wordsOf(node: TreeNode | null | undefined, letters = ''): string[] {
  if (!node) return []
  const spelled = letters + (node.letter ?? '')
  const below = (node.children ?? []).flatMap((child) => wordsOf(child, spelled))
  return node.end ? [spelled, ...below] : below
}

describe('trieFrames', () => {
  const words = ['car', 'cat', 'cart', 'dog', 'do']

  it('holds exactly the words that were added', () => {
    const frames = trieFrames(words, 'cat')
    words.forEach((_, i) => {
      expect(wordsOf(frames[i + 1]?.root).toSorted()).toEqual(words.slice(0, i + 1).toSorted())
    })
    expect(frames[2]?.caption).toContain('`ca` is there already, so only `t` is new')
    expect(frames[5]?.caption).toContain('only mark that a word ends here')
  })

  it('tells a word from the start of a word, and from no word', () => {
    const last = (query: string) => trieFrames(words, query).at(-1)
    for (const word of words) expect(last(word)?.caption).toContain('is in the trie')
    expect(last('ca')?.caption).toContain('only the start of a longer word')
    expect(last('ca')?.marks?.wrong).toEqual(['ca'])
    expect(last('cow')?.caption).toContain('not in the trie')
    expect(last('cow')?.marks?.wrong).toEqual(['c'])
    expect(last('dogs')?.marks?.wrong).toEqual(['dog'])
  })
})

const inOrder = (node: TreeNode | null | undefined): number[] =>
  node ? [...inOrder(node.left), Number(node.value), ...inOrder(node.right)] : []
const height = (node: TreeNode | null | undefined): number =>
  node ? 1 + Math.max(height(node.left), height(node.right)) : 0
const every = (node: TreeNode | null | undefined, test: (node: TreeNode) => boolean): boolean =>
  !node || (test(node) && every(node.left, test) && every(node.right, test))
const balanced = (node: TreeNode | null | undefined) =>
  every(node, ({ left, right }) => Math.abs(height(left) - height(right)) <= 1)

describe('avlFrames', () => {
  const start = [50, 30, 70, 20, 40]

  it('ends balanced, in order, and with true numbers in every step', () => {
    for (let value = 1; value < 100; value += 3) {
      const frames = avlFrames(start, value)
      expect(balanced(frames.at(-1)?.root)).toBe(true)
      const values = [...new Set([...start, value])].toSorted((a, b) => a - b)
      expect(inOrder(frames.at(-1)?.root)).toEqual(values)
      for (const { root } of frames) {
        expect(inOrder(root)).toEqual(inOrder(root).toSorted((a, b) => a - b))
        expect(
          every(root, ({ note, left, right }) => Number(note) === height(left) - height(right)),
        ).toBe(true)
      }
    }
  })

  it('stays balanced over many insertions', () => {
    const values = Array.from({ length: 30 }, (_, i) => (i * 17) % 31)
    values.forEach((value, i) => {
      expect(balanced(avlFrames(values.slice(0, i), value).at(-1)?.root)).toBe(true)
    })
  })

  it('needs one rotation on the outside and two on the inside', () => {
    const turns = (value: number) =>
      avlFrames(start, value).filter(({ caption }) => caption.startsWith('Rotate')).length
    expect(turns(10)).toBe(1)
    expect(turns(45)).toBe(2)
    expect(turns(60)).toBe(0)
    expect(avlFrames(start, 40).at(-1)?.caption).toContain('already')
  })
})
