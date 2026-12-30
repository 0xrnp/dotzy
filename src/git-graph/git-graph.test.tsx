import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { Dotzy } from '../look/provider'
import { Stage } from '../picture/stage'
import { type GitCommit, GitGraph, type GitGraphProps } from '.'

const commits: GitCommit[] = [
  {
    id: 'mmmmmmm1',
    parents: ['ccccccc1', 'yyyyyyy1'],
    message: 'Merge search',
    author: 'Ida',
    date: '2026-11-02',
    refs: ['main', 'tag: v2'],
  },
  { id: 'yyyyyyy1', parents: ['aaaaaaa1'], message: 'Add search', refs: ['search'] },
  { id: 'ccccccc1', parents: ['aaaaaaa1'], message: 'Fix prices' },
  { id: 'aaaaaaa1', parents: ['before'], message: 'Begin' },
]
const patch = (id: string, change: Partial<GitCommit>) =>
  commits.map((commit) => (commit.id === id ? { ...commit, ...change } : commit))
const graph = (props: Partial<GitGraphProps> = {}) => (
  <Dotzy locale="en">
    <GitGraph label="History" commits={commits} {...props} />
  </Dotzy>
)
const text = () => screen.getByRole('figure', { name: 'History' }).textContent
const names = () => screen.getAllByRole('button').map((one) => one.textContent?.split(',')[0])

/** What the wires show, by the commit above each. */
function wires() {
  const seen = vi.spyOn(Stage.prototype, 'show')
  return () =>
    (seen.mock.lastCall?.[0].links ?? []).map(({ from, to, look }) => [
      `${to[0]}${from[0]}`,
      look.signal,
    ])
}

afterEach(() => {
  vi.restoreAllMocks()
})

it('says every commit, its branch and what it merges', () => {
  render(graph())
  expect(within(screen.getByRole('figure')).queryByRole('button')).toBeNull()
  expect(text()).toContain(
    'Merge search, main, tag: v2, merges search into main, mmmmmmm, Ida, Nov 2, 2026',
  )
  expect(text()).toContain('Add search, search, yyyyyyy')
  expect(text()).toContain('Fix prices, on main, ccccccc')
})

it('says the id of what was merged when its branch is gone', () => {
  render(graph({ commits: patch('yyyyyyy1', { refs: undefined }) }))
  expect(text()).toContain('merges yyyyyyy into main')
})

it('makes every commit a button that reports its id', async () => {
  const press = vi.fn()
  render(graph({ onCommitPress: press, selected: 'ccccccc1' }))
  expect(names()).toEqual(['Merge search', 'Add search', 'Fix prices', 'Begin'])
  expect(screen.getByRole('button', { current: true }).textContent).toContain('Fix prices')
  await userEvent.click(screen.getByRole('button', { name: /^Add search/ }))
  expect(press.mock.calls).toEqual([['yyyyyyy1']])
})

it('is one stop for Tab, and the arrow keys go from commit to commit', async () => {
  const press = vi.fn()
  render(graph({ onCommitPress: press, selected: 'yyyyyyy1' }))
  const focused = () => document.activeElement?.textContent?.split(',')[0]
  await userEvent.tab()
  expect(focused()).toBe('Add search')
  await userEvent.keyboard('{ArrowDown}')
  expect(focused()).toBe('Fix prices')
  await userEvent.keyboard('{Enter}')
  expect(press.mock.calls).toEqual([['ccccccc1']])
  await userEvent.keyboard('{End}{ArrowDown}')
  expect(focused()).toBe('Begin')
  await userEvent.keyboard('{Home}{ArrowUp}')
  expect(focused()).toBe('Merge search')
  await userEvent.tab()
  expect(document.activeElement).toBe(document.body)
})

it('can still be reached when the commit that had the focus is gone', async () => {
  const { rerender } = render(graph({ onCommitPress: () => {} }))
  await userEvent.tab()
  rerender(graph({ onCommitPress: () => {}, commits: commits.slice(1) }))
  const stops = screen.getAllByRole('button').filter((one) => one.tabIndex === 0)
  expect(stops.map((one) => one.textContent?.split(',')[0])).toEqual(['Add search'])
})

it('lights the line of the chosen commit, and nothing moves in a finished history', () => {
  const seen = wires()
  const { rerender } = render(graph())
  expect(new Set(seen().map(([, signal]) => signal))).toEqual(new Set(['idle']))
  rerender(graph({ selected: 'yyyyyyy1' }))
  expect(seen()).toEqual([
    ['mc', 'idle'],
    ['my', 'idle'],
    ['ya', 'lit'],
    ['ca', 'idle'],
    ['ab', 'lit'],
  ])
})

it('shows work on a commit in words and on its own wire, and says once how it ended', () => {
  const seen = wires()
  const { rerender } = render(graph({ commits: patch('mmmmmmm1', { signal: 'busy' }) }))
  const news = () => screen.getByRole('status').textContent
  expect(text()).toContain('Merge search, running, main')
  expect(seen().filter(([, signal]) => signal === 'busy')).toEqual([['mc', 'busy']])
  expect(news()).toBe('')
  rerender(graph({ commits: patch('mmmmmmm1', { signal: 'failed', note: '2 of 246' }) }))
  expect(text()).toContain('Merge search, failed, 2 of 246, main')
  expect(news()).toBe('Merge search: failed.')
  rerender(
    graph({
      commits: patch('mmmmmmm1', { signal: 'done' }),
      labels: { signals: { done: 'checks passed' } },
    }),
  )
  expect(news()).toBe('Merge search: checks passed.')
})

it('draws up to the limit and says how many are left out', () => {
  const many = Array.from({ length: 1501 }, (_, i) => ({
    id: `c${i}`,
    parents: [`c${i + 1}`],
    message: `Change ${i}`,
  }))
  const { rerender } = render(graph({ commits: many, onCommitPress: () => {} }))
  expect(screen.getAllByRole('button')).toHaveLength(200)
  expect(screen.getByText('1,301 older commits are not shown.')).toBeTruthy()
  rerender(graph({ commits: many.slice(0, 3), limit: 2 }))
  expect(screen.getByText('1 older commit is not shown.')).toBeTruthy()
  rerender(graph())
  expect(screen.queryByText(/not shown/)).toBeNull()
})

it('keeps a long message whole, and leaves out dates that cannot be read', () => {
  const message = 'A very long message '.repeat(20).trim()
  render(graph({ commits: patch('ccccccc1', { message, date: 'soon' }) }))
  expect(text()).toContain(message)
  expect(text()).not.toContain('Invalid')
})

it('says when there is nothing yet', () => {
  render(graph({ commits: [] }))
  expect(screen.getByText('No commits yet')).toBeTruthy()
})

it('warns once about a wrong list and draws the rest', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const wrong = [...commits, ...commits.slice(0, 1)]
  const { rerender } = render(graph({ commits: wrong, onCommitPress: () => {} }))
  rerender(graph({ commits: [...wrong], onCommitPress: () => {} }))
  expect(warn.mock.calls).toEqual([['GitGraph: commit "mmmmmmm1" is listed more than once.']])
  expect(screen.getAllByRole('button')).toHaveLength(4)
})
