import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Tour, type TourProps, type TourStep } from '.'
import { cramped } from './light'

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
function Kept({ steps, first }: { steps: TourStep[]; first: string | undefined }) {
  const [step, setStep] = useState(first)
  return <Page steps={steps} open step={step} onStepChange={first ? setStep : undefined} />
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

  it('begins at the start again when the page opens it', async () => {
    const { rerender } = render(<Page open />)
    await press('Next')
    expect(heading()).toBe('Your inbox')
    rerender(<Page open={false} />)
    rerender(<Page open />)
    expect(heading()).toBe('Hello')
  })

  it.each([undefined, 'a'])('comes past two steps with one id, with step %s', async (first) => {
    const twice = ['a', 'b', 'b', 'c'].map((id, i) => ({ id, title: `Stop ${i + 1}` }))
    render(<Kept steps={twice} first={first} />)
    const seen = [heading()]
    for (let i = 0; i < 3; i++) {
      await press('Next')
      seen.push(heading())
    }
    await press('Back')
    expect([...seen, heading()]).toEqual(['Stop 1', 'Stop 2', 'Stop 3', 'Stop 4', 'Stop 3'])
  })

  it('takes the focus back when the page goes on from an element in use', async () => {
    const { rerender } = render(<Page open step="write" />)
    await vi.waitFor(() => expect(document.activeElement?.textContent).toContain('Done'))
    screen.getByText('write').focus()
    rerender(<Page open step="inbox" />)
    expect(document.activeElement?.textContent).toContain('Next')
    // Something of the page may bring the focus back there, such as a menu that closes.
    const write = screen.getByText('write')
    const pressed = vi.fn()
    write.addEventListener('click', pressed)
    write.focus()
    await userEvent.keyboard('{Enter}')
    expect(pressed).not.toHaveBeenCalled()
    expect(document.activeElement?.textContent).toContain('Next')
  })

  it('waits for ever if asked to', () => {
    vi.useFakeTimers()
    render(<Page parts={false} open defaultStep="inbox" wait={Infinity} />)
    act(() => vi.advanceTimersByTime(100_000))
    expect(heading()).toBe('Your inbox')
  })

  it('leaves out a step whose target cannot be looked for', () => {
    vi.useFakeTimers()
    const target = () => {
      throw new Error('no such thing')
    }
    render(<Page steps={[{ id: 'a', title: 'A', target }, ...steps]} open wait={100} />)
    expect(screen.getByRole('dialog').textContent).toContain('Waiting')
    act(() => vi.advanceTimersByTime(101))
    expect(heading()).toBe('Hello')
  })

  it('has nothing to show without steps', () => {
    render(<Page steps={[]} defaultOpen />)
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('cramped', () => {
  const words = { width: 340, height: 200 }
  const view = { width: 1280, height: 800 }
  it('is what has no room for the words on any side', () => {
    expect(cramped([0, 200, 1280, 700], words, view)).toBe(true)
    expect(cramped([0, 0, 1280, 500], words, view)).toBe(false)
    expect(cramped([0, 300, 1280, 800], words, view)).toBe(false)
    expect(cramped([0, 0, 300, 800], words, view)).toBe(false)
    expect(cramped([980, 0, 1280, 800], words, view)).toBe(false)
  })
})
