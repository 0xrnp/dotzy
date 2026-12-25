import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Thinking } from '.'

const line = (name: RegExp | string) => screen.getByRole('button', { name })
const isOpen = (name: RegExp | string) => line(name).getAttribute('aria-expanded') === 'true'

afterEach(() => vi.useRealTimers())

describe('Thinking', () => {
  it('is open while the model thinks, and one line with its time after that', () => {
    vi.useFakeTimers({ now: 1_000_000 })
    const { rerender } = render(<Thinking text="First, the dates." state="thinking" />)
    expect(isOpen('Thinking')).toBe(true)
    act(() => vi.advanceTimersByTime(3400))
    expect(screen.getByText('3 s')).toBeTruthy()

    rerender(<Thinking text="First, the dates. Then the zone." state="done" />)
    expect(isOpen(/^Thought ?, 3\.4 s$/)).toBe(false)
  })

  it('says that it began and how it ended, and nothing in between', () => {
    vi.useFakeTimers({ now: 1_000_000 })
    const { rerender } = render(<Thinking text="First" state="thinking" />)
    const status = screen.getByRole('status')
    expect(status.textContent).toBe('Thinking')
    act(() => vi.advanceTimersByTime(2000))
    rerender(<Thinking text="First, the dates." state="thinking" />)
    expect(status.textContent).toBe('Thinking')
    rerender(<Thinking text="First, the dates." state="done" />)
    expect(status.textContent).toBe('Thought, 2.0 s')
  })

  it('has no news about a thought that was over before', () => {
    render(<Thinking text="Old" duration={1200} />)
    expect(screen.getByRole('status').textContent).toBe('')
  })

  it('keeps what the reader chose when it ends', async () => {
    const onOpenChange = vi.fn()
    const { rerender } = render(
      <Thinking text="First" state="thinking" onOpenChange={onOpenChange} />,
    )
    await userEvent.click(line('Thinking'))
    expect(onOpenChange).toHaveBeenLastCalledWith(false)
    await userEvent.click(line('Thinking'))
    rerender(<Thinking text="First" state="done" duration={50} />)
    expect(isOpen(/Thought/)).toBe(true)
  })

  it('stays open for someone who is reading in it', () => {
    const { rerender } = render(<Thinking text="First" state="thinking" />)
    const words = screen.getByText('First')
    getSelection()?.selectAllChildren(words)
    rerender(<Thinking text="First, and more" state="done" />)
    expect(isOpen(/Thought/)).toBe(true)
    getSelection()?.removeAllRanges()
  })

  it('stays open for someone who scrolled up, and starts at the top when opened later', async () => {
    const { rerender } = render(<Thinking text="First" state="thinking" />)
    const view = screen.getByRole('region')
    Object.defineProperties(view, {
      scrollHeight: { value: 900 },
      clientHeight: { value: 200 },
    })
    act(() => {
      view.scrollTop = 700
      view.dispatchEvent(new Event('scroll'))
      view.scrollTop = 300
      view.dispatchEvent(new Event('scroll'))
    })
    rerender(<Thinking text="First, and more" state="done" />)
    expect(isOpen(/Thought/)).toBe(true)
    expect(view.scrollTop).toBe(300)
    await userEvent.click(line(/Thought/))
    await userEvent.click(line(/Thought/))
    expect(view.scrollTop).toBe(0)
  })

  it('is a plain line when the thought is kept back', () => {
    render(<Thinking duration={900} />)
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByText('Thought')).toBeTruthy()
  })

  it.each([Number.NaN, Number.POSITIVE_INFINITY])('shows no time for a duration of %s', (time) => {
    render(<Thinking text="Hm" duration={time} startedAt={time} />)
    expect(line('Thought')).toBeTruthy()
  })

  it('can be kept open or closed by the page', async () => {
    render(<Thinking text="Hm" open={false} state="thinking" />)
    await userEvent.click(line('Thinking'))
    expect(isOpen('Thinking')).toBe(false)
  })

  it('shows a character that would turn the words around', () => {
    render(<Thinking text={'Open invoice\u202Efdp.exe'} state="thinking" />)
    expect(screen.getByText('Open invoice\\u202Efdp.exe')).toBeTruthy()
  })

  it('is not busy around the words that say how it goes', () => {
    render(<Thinking text="First" state="thinking" />)
    expect(document.querySelector('[aria-busy]')?.textContent).toContain('First')
    expect(screen.getByRole('status').closest('[aria-busy]')).toBeNull()
  })
})
