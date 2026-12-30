import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Dotzy } from '../look/provider'
import { FlameGraph, type FlameGraphProps } from '.'

const stacks = 'main;draw;text 30\nmain;draw;draw 30\nmain;read file 20\nmain 20'
const graph = (props: Partial<FlameGraphProps> = {}) => (
  <Dotzy locale="en">
    <FlameGraph label="the build" frames={stacks} {...props} />
  </Dotzy>
)
const slider = () => screen.getByRole('slider', { name: 'the build' })
const said = () => slider().getAttribute('aria-valuetext')
const way = () => screen.getByRole('navigation', { name: 'Way back' })
const keys = (text: string) => userEvent.keyboard(text)

describe('FlameGraph', () => {
  it('goes through the calls with the arrow keys, and tells whole and own time apart', async () => {
    render(graph())
    act(() => slider().focus())
    expect(said()).toBe('main, whole 100, 100%, own 20, 20%')
    await keys('{ArrowUp}{ArrowLeft}')
    expect(said()).toContain('main')
    await keys('{ArrowDown}')
    expect(said()).toBe('draw, whole 60, 60%, own 0, 0%')
    await keys('{ArrowRight}')
    expect(said()).toBe('read file, whole 20, 20%, own 20, 20%')
    await keys('{ArrowDown}{ArrowRight}')
    expect(said()).toContain('read file')
    await keys('{ArrowLeft}{ArrowDown}{ArrowRight}')
    expect(said()).toBe('draw, whole 30, 30%, own 30, 30%')
    await keys('{ArrowUp}{ArrowUp}')
    expect(said()).toContain('main')
  })

  it('is one stop for Tab beside the search', async () => {
    render(graph({ searchable: false }))
    await userEvent.tab()
    expect(document.activeElement).toBe(slider())
    await userEvent.tab()
    expect(document.activeElement).toBe(document.body)
  })

  it('gives a frame the whole width, and Escape leads back to where one was', async () => {
    const paths: (readonly string[])[] = []
    render(graph({ onPathChange: (path) => paths.push(path) }))
    act(() => slider().focus())
    await keys('{ArrowDown}{ArrowDown}{Enter}')
    expect(paths).toEqual([['main', 'draw', 'text']])
    expect(way().textContent).toContain('text')
    // It has the width already.
    await keys('{Enter}')
    expect(paths).toHaveLength(1)
    await keys('{Escape}')
    expect(paths.at(-1)).toEqual([])
    expect(said()).toContain('text')
  })

  it('lets Escape through at the whole, and keeps it while there is a way back', async () => {
    const heard = vi.fn()
    render(graph({ defaultPath: ['main', 'draw'], onKeyDown: ({ key }) => heard(key) }))
    act(() => slider().focus())
    await keys('{Escape}')
    expect(heard).not.toHaveBeenCalled()
    await keys('{Escape}')
    expect(heard.mock.calls).toEqual([['Escape']])
  })

  it('has the way back in words, and keeps the keyboard when it is pressed', async () => {
    render(graph({ defaultPath: ['main', 'draw', 'text'] }))
    await userEvent.click(within(way()).getByRole('button', { name: 'draw' }))
    expect(way().querySelector('[aria-current]')?.textContent).toBe('draw')
    expect(document.activeElement).toBe(slider())
    await userEvent.click(within(way()).getByRole('button', { name: 'all' }))
    expect(within(way()).queryByRole('button')).toBeNull()
  })

  it('follows the page, and stops where a path leads nowhere', () => {
    const { rerender } = render(graph({ path: ['main', 'draw'] }))
    expect(way().querySelector('[aria-current]')?.textContent).toBe('draw')
    rerender(graph({ path: ['main', 'gone'] }))
    expect(way().querySelector('[aria-current]')?.textContent).toBe('main')
  })

  it('finds frames, and counts one inside another once', async () => {
    render(graph())
    await userEvent.type(screen.getByRole('searchbox', { name: 'Find frames' }), 'draw')
    expect(screen.getByText('2 found, 60% of the whole together')).toBeTruthy()
    fireEvent.change(slider(), { target: { value: '1' } })
    expect(said()).toBe('draw, whole 60, 60%, own 0, 0%, found')
    await userEvent.type(screen.getByRole('searchbox'), 'x')
    expect(screen.getByText('No frame has this in its name')).toBeTruthy()
  })

  it('says how many frames are too small to draw, and goes to the one that called them', async () => {
    const small = Array.from({ length: 900 }, (_, i) => `main;job;step ${i} 0.001`).join('\n')
    render(graph({ frames: `main;job;long 500\nmain;other 300\n${small}` }))
    act(() => slider().focus())
    await keys('{ArrowDown}{ArrowDown}{ArrowRight}')
    expect(said()).toBe('900 small frames, whole 0.9, 0.1%')
    await keys('{Enter}')
    expect(way().querySelector('[aria-current]')?.textContent).toBe('job')
  })

  it('says how many lines could not be read', () => {
    render(graph({ frames: `${stacks}\nbroken\nmore broken` }))
    expect(screen.getByText('Lines that could not be read: 2')).toBeTruthy()
  })

  it('says when there is nothing, and when it loads', () => {
    const { rerender } = render(graph({ frames: '' }))
    expect(screen.getByText('Nothing was recorded')).toBeTruthy()
    expect(screen.queryByRole('slider')).toBeNull()
    rerender(graph({ frames: [], loading: true }))
    expect(screen.getByText('Loading')).toBeTruthy()
  })

  it('draws few elements for very many frames', () => {
    const lines = Array.from(
      { length: 40_000 },
      (_, i) => `main;a ${i % 200};b ${i} ${1 + (i % 9)}`,
    )
    const { container } = render(graph({ frames: lines.join('\n') }))
    expect(container.querySelectorAll('*').length).toBeLessThan(1000)
    expect(slider()).toBeTruthy()
  })
})

it('says that nothing could be read, instead of that nothing was recorded', () => {
  render(graph({ frames: '{"nodes": []}\nnot a stack' }))
  expect(screen.getByText('Lines that could not be read: 2')).toBeTruthy()
  expect(screen.queryByText(/nothing was recorded/i)).toBeNull()
})
