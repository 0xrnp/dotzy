import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Tour, type TourProps, type TourStep } from '.'

const steps: TourStep[] = [
  { id: 'hello', title: 'Hello', children: 'Two things to see.' },
  { id: 'inbox', target: 'inbox', title: 'Your inbox', children: 'New letters are here.' },
  { id: 'write', target: 'write', title: 'Write one', interactive: true },
]

function Page({ parts = true, ...props }: Partial<TourProps> & { parts?: boolean }) {
  return (
    <>
      {parts ? (
        <>
          <div id="inbox">inbox</div>
          <button type="button" id="write">
            write
          </button>
        </>
      ) : null}
      <Tour steps={steps} trigger={<button type="button">show me</button>} {...props} />
    </>
  )
}
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }))
const heading = () => screen.queryByRole('dialog')?.querySelector('h2')?.textContent

afterEach(() => {
  vi.useRealTimers()
})

describe('Tour', () => {
  it('goes from step to step and back, and says when it is done', async () => {
    const [onDone, onOpenChange, onStepChange] = [vi.fn(), vi.fn(), vi.fn()]
    render(<Page {...{ onDone, onOpenChange, onStepChange }} />)
    await press('show me')
    expect(screen.getByRole('dialog', { name: 'Hello' }).textContent).toContain('1 of 3')
    expect(screen.getByRole('button', { name: 'Back' }).getAttribute('aria-disabled')).toBe('true')
    await press('Next')
    expect(heading()).toBe('Your inbox')
    await press('Next')
    await press('Back')
    expect(heading()).toBe('Your inbox')
    await press('Next')
    expect(screen.queryByRole('button', { name: 'Skip' })).toBeNull()
    await press('Done')
    expect(heading()).toBeUndefined()
    expect(onDone).toHaveBeenCalledTimes(1)
    expect(onStepChange.mock.calls.flat()).toEqual(['inbox', 'write', 'inbox', 'write'])
    expect(onOpenChange.mock.calls.flat()).toEqual([true, false])
  })

  it('begins at the start again, and gives the focus back', async () => {
    const onSkip = vi.fn()
    render(<Page onSkip={onSkip} />)
    await press('show me')
    await press('Next')
    await userEvent.keyboard('{Escape}')
    expect(onSkip.mock.calls).toEqual([['inbox']])
    expect(heading()).toBeUndefined()
    await vi.waitFor(() => expect(document.activeElement?.textContent).toBe('show me'))
    await press('show me')
    expect(heading()).toBe('Hello')
  })

  it('keeps Tab with the words, and lets it into an element that can be used', async () => {
    render(<Page defaultOpen defaultStep="inbox" />)
    const around = async () => {
      const seen: (string | null | undefined)[] = []
      for (let i = 0; i < 4; i++) {
        await userEvent.tab()
        seen.push(
          document.activeElement?.querySelector('span')?.textContent ??
            document.activeElement?.textContent,
        )
      }
      return seen
    }
    await vi.waitFor(() => expect(document.activeElement?.textContent).toContain('Next'))
    expect(await around()).toEqual(['Skip', 'Back', 'Next', 'Skip'])
    expect(screen.getByRole('dialog').getAttribute('aria-modal')).toBe('true')
    await press('Next')
    expect(await around()).toEqual(['write', 'Back', 'Done', 'write'])
    expect(screen.getByRole('dialog').getAttribute('aria-modal')).toBeNull()
  })

  it('waits for an element, then goes on without it', () => {
    vi.useFakeTimers()
    const onStepChange = vi.fn()
    const some = [...steps.slice(0, 2), { id: 'end', title: 'The end' }]
    render(
      <Page parts={false} steps={some} defaultOpen defaultStep="inbox" {...{ onStepChange }} />,
    )
    expect(screen.getByRole('dialog').textContent).toContain('Waiting for this part')
    act(() => vi.advanceTimersByTime(3900))
    expect(heading()).toBe('Your inbox')
    act(() => vi.advanceTimersByTime(200))
    expect(heading()).toBe('The end')
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    act(() => vi.advanceTimersByTime(4100))
    expect(onStepChange.mock.calls.flat()).toEqual(['end', 'inbox', 'hello'])
  })

  it('shows an element that comes late', async () => {
    const { rerender } = render(<Page parts={false} defaultOpen defaultStep="inbox" />)
    expect(screen.getByRole('dialog').textContent).toContain('Waiting')
    rerender(<Page defaultOpen defaultStep="inbox" />)
    await vi.waitFor(() =>
      expect(screen.getByRole('dialog').textContent).toContain('New letters are here.'),
    )
  })

  it('ends when nothing of the rest is there', async () => {
    vi.useFakeTimers()
    const onDone = vi.fn()
    render(<Page parts={false} defaultOpen defaultStep="inbox" wait={10} onDone={onDone} />)
    act(() => vi.advanceTimersByTime(11))
    act(() => vi.advanceTimersByTime(11))
    expect(onDone).toHaveBeenCalledTimes(1)
    await act(() => vi.advanceTimersByTimeAsync(500))
    expect(heading()).toBeUndefined()
  })

  it('leaves the step and the opening to a page that keeps them', async () => {
    const [onStepChange, onOpenChange] = [vi.fn(), vi.fn()]
    const props = { open: true, step: 'inbox', onStepChange, onOpenChange }
    const { rerender } = render(<Page {...props} />)
    await press('Next')
    expect(onStepChange).toHaveBeenCalledWith('write')
    expect(heading()).toBe('Your inbox')
    rerender(<Page {...props} step="nowhere" />)
    expect(heading()).toBe('Hello')
    await press('Skip')
    expect(onOpenChange).toHaveBeenCalledWith(false)
    expect(heading()).toBe('Hello')
  })

  it('has nothing to show without steps', () => {
    render(<Page steps={[]} defaultOpen />)
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
