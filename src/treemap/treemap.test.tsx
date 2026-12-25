import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Treemap, type TreemapPart, type TreemapProps } from '.'
import { layTiles, mapTiles, readParts, squarify } from './parts'

const parts: TreemapPart[] = [
  { key: 'books', label: 'books', value: 10 },
  {
    key: 'photos',
    label: 'photos',
    parts: [
      { key: 'garden', label: 'garden', value: 20 },
      { key: 'snow', label: 'snow', value: 40 },
    ],
  },
  { key: 'music', label: 'music', value: 30 },
]
const treemap = (props: Partial<TreemapProps> = {}) => (
  <Treemap label="the disk" parts={parts} {...props} />
)
const slider = () => screen.getByRole('slider', { name: 'the disk' })
const said = () => slider().getAttribute('aria-valuetext')

describe('Treemap', () => {
  it('is read with the arrow keys, group by group or all that is shown', async () => {
    render(treemap())
    act(() => slider().focus())
    expect(said()).toBe('photos: 60, 60%, 2 parts')
    fireEvent.change(slider(), { target: { value: '1' } })
    expect(said()).toBe('photos, snow: 40, 40%')
    await userEvent.keyboard('{ArrowDown}')
    expect(said()).toBe('music: 30, 30%')
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}')
    expect(said()).toBe('books: 10, 10%')
    await userEvent.keyboard('{ArrowUp}')
    expect(said()).toBe('music: 30, 30%')
  })

  it('goes in and back with the keyboard', async () => {
    const paths: (readonly string[])[] = []
    render(treemap({ onPathChange: (path) => paths.push(path) }))
    act(() => slider().focus())
    await userEvent.keyboard('{Enter}')
    expect(said()).toBe('snow: 40, 40%')
    expect(screen.getByRole('navigation').textContent).toContain('photos')
    // Nothing is in it.
    await userEvent.keyboard('{Enter}')
    expect(said()).toBe('snow: 40, 40%')
    await userEvent.keyboard('{Escape}')
    expect(said()).toBe('photos: 60, 60%, 2 parts')
    expect(paths).toEqual([['photos'], []])
  })

  it('shows the first part after going in, and the way that was left after coming back', async () => {
    render(treemap())
    const title = () => document.querySelector('.dz-plot-readout-title')?.textContent
    act(() => slider().focus())
    await userEvent.keyboard('{ArrowDown}')
    expect(title()).toBe('music')
    await userEvent.keyboard('{ArrowUp}{Enter}')
    expect(title()).toBe('snow')
    await userEvent.keyboard('{ArrowDown}')
    expect(title()).toBe('garden')
    await userEvent.keyboard('{Escape}')
    expect(title()).toBe('photos')
  })

  it('says with the pointer what can be gone into', () => {
    render(treemap())
    const board = () => document.querySelector('.dz-treemap-board')
    act(() => slider().focus())
    expect(board()?.hasAttribute('data-enter')).toBe(true)
    fireEvent.change(slider(), { target: { value: '3' } })
    expect(said()).toBe('music: 30, 30%')
    expect(board()?.hasAttribute('data-enter')).toBe(false)
  })

  it('keeps the keyboard when the way back is pressed', async () => {
    render(treemap({ defaultPath: ['photos'] }))
    await userEvent.click(screen.getByRole('button', { name: 'all' }))
    expect(screen.queryByRole('button')).toBeNull()
    expect(document.activeElement).toBe(slider())
  })

  it('follows the page, and stops where a path leads nowhere', () => {
    const { rerender } = render(treemap({ path: ['photos'] }))
    expect(said()).toContain('snow')
    rerender(treemap({ path: ['photos', 'gone'] }))
    expect(said()).toContain('snow')
    rerender(treemap({ path: ['nobody'] }))
    expect(said()).toContain('photos')
  })

  it('has a table of what is shown', async () => {
    render(treemap())
    const rows = within(await screen.findByRole('table')).getAllByRole('row')
    expect(rows.map((row) => [...row.children].map((cell) => cell.textContent))).toEqual([
      ['Part', 'Value', 'Share'],
      ['photos', '60', '60%'],
      ['music', '30', '30%'],
      ['books', '10', '10%'],
    ])
  })

  it('takes whatever a page gives', () => {
    const problems = vi.spyOn(console, 'error')
    const circle: { key: string; label: string; value: number; parts: unknown[] } = {
      key: 'me',
      label: 'me',
      value: 3,
      parts: [],
    }
    circle.parts.push(circle)
    const strange = [
      circle,
      { key: 'same', label: 'a', value: Number.NaN },
      { key: 'same', label: 'b', value: 1e308 },
      { key: 'same', label: 'c', value: 5 },
      { key: 'less', label: 'd', value: -5 },
      { value: 4 },
      null,
      {
        key: 'x',
        get label(): string {
          throw new Error('not now')
        },
        value: 2,
      },
    ] as unknown as TreemapPart[]
    const { container } = render(treemap({ parts: strange }))
    expect(container.innerHTML).not.toMatch(/NaN|Infinity/)
    expect(problems).not.toHaveBeenCalled()
    problems.mockRestore()
  })

  it('tells empty from loading', () => {
    const { rerender } = render(treemap({ parts: [{ key: 'a', label: 'a', value: 0 }] }))
    expect(screen.getByText('Nothing to show')).toBeTruthy()
    rerender(treemap({ parts: [], loading: true }))
    expect(screen.queryByText('Nothing to show')).toBeNull()
    expect(screen.getByRole('status').textContent).toBe('Loading')
  })
})

describe('the areas', () => {
  const area = { x: 0, y: 0, width: 600, height: 400 }

  it('are as large as the values, and fill the box', () => {
    const values = [6, 6, 4, 3, 2, 2, 1]
    const boxes = squarify(values, area)
    boxes.forEach(({ width, height }, i) => {
      expect(width * height).toBeCloseTo(((values[i] ?? 0) / 24) * 240_000)
      // The example of the paper has no box longer than three times its width.
      expect(Math.max(width / height, height / width)).toBeLessThan(3.1)
    })
  })

  it('stay in the box for equal, single and huge values', () => {
    for (const values of [[1], [5, 5, 5], [1e300, 1e300, 1], Array.from({ length: 5000 }, () => 1)])
      for (const { x, y, width, height } of squarify(values, area)) {
        expect(x + width).toBeLessThanOrEqual(600.001)
        expect(y + height).toBeLessThanOrEqual(400.001)
        expect(Math.min(x, y, width, height)).toBeGreaterThanOrEqual(0)
      }
  })

  it('leave a dark dot between two tiles', () => {
    const all = { key: '', label: '', value: 100, color: undefined, parts: readParts(parts) }
    const tiles = layTiles(all, 100, 60)
    const map = mapTiles(tiles, 100, 60)
    for (let dot = 0; dot < map.length - 1; dot++) {
      if (dot % 100 === 99) continue
      const [here, next] = [map[dot] ?? -1, map[dot + 1] ?? -1]
      if (here < 0 || next < 0 || here === next) continue
      // Only a group and what is in it may touch.
      expect([tiles[here]?.parent, tiles[next]?.parent]).toContain(tiles[here]?.open ? here : next)
    }
  })
})
