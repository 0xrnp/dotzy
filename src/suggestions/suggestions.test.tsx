import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Suggestions } from '.'

const chip = (name: string) => screen.getByRole('button', { name })
const items = ['One', { text: 'Two', prompt: 'The second question' }, 'Three']

describe('Suggestions', () => {
  it('asks what the chip stands for', async () => {
    const onPick = vi.fn()
    render(<Suggestions items={items} onPick={onPick} />)
    expect(screen.getByRole('group', { name: 'Ask next' })).toBeTruthy()
    await userEvent.click(chip('One'))
    await userEvent.click(chip('Two'))
    expect(onPick.mock.calls.map(([prompt]) => prompt)).toEqual(['One', 'The second question'])
  })

  it('is one stop for Tab, with arrow keys inside', async () => {
    render(
      <>
        <Suggestions items={items} onPick={() => {}} />
        <button type="button">after</button>
      </>,
    )
    await userEvent.tab()
    expect(document.activeElement).toBe(chip('One'))
    await userEvent.keyboard('{ArrowRight}{ArrowRight}')
    expect(document.activeElement).toBe(chip('Three'))
    await userEvent.keyboard('{ArrowRight}')
    expect(document.activeElement).toBe(chip('One'))
    await userEvent.keyboard('{End}')
    expect(document.activeElement).toBe(chip('Three'))
    await userEvent.keyboard('{Alt>}{ArrowLeft}{/Alt}')
    expect(document.activeElement).toBe(chip('Three'))
    await userEvent.tab()
    expect(document.activeElement).toBe(chip('after'))
    await userEvent.tab({ shift: true })
    expect(document.activeElement).toBe(chip('Three'))
  })

  it('goes the way of the page when it reads from the right', async () => {
    render(
      <div style={{ direction: 'rtl' }}>
        <Suggestions items={items} onPick={() => {}} style={{ direction: 'rtl' }} />
      </div>,
    )
    await userEvent.tab()
    await userEvent.keyboard('{ArrowLeft}')
    expect(document.activeElement).toBe(chip('Two'))
  })

  it('takes one question at a time, from anything that can be awaited', async () => {
    let settle = () => {}
    /** Not a real promise, as some libraries return. */
    class Later {
      // biome-ignore lint/suspicious/noThenProperty: that is what this test is about
      then(done: () => void) {
        settle = done
      }
    }
    const onPick = vi.fn(() => new Later())
    render(<Suggestions items={items} onPick={onPick} />)
    await userEvent.dblClick(chip('One'))
    await userEvent.click(chip('Three'))
    expect(onPick).toHaveBeenCalledTimes(1)
    expect(chip('One').getAttribute('aria-busy')).toBe('true')
    expect(chip('Three').getAttribute('aria-disabled')).toBe('true')
    await act(async () => settle())
    expect(chip('One').getAttribute('aria-busy')).toBeNull()
    await userEvent.click(chip('Three'))
    expect(onPick).toHaveBeenCalledTimes(2)
  })

  it('says that a question was not sent, and can send it again', async () => {
    const onPickError = vi.fn()
    const onPick = vi.fn().mockRejectedValueOnce(new Error('offline')).mockReturnValue(undefined)
    render(<Suggestions items={items} onPick={onPick} onPickError={onPickError} />)
    await userEvent.click(chip('One'))
    expect(screen.getByRole('status').textContent).toBe('Not sent, try again')
    expect(onPickError).toHaveBeenCalledTimes(1)
    await userEvent.click(chip('One'))
    expect(screen.getByRole('status').textContent).toBe('')
  })

  it('keeps the focus in the row when new questions come, but takes it from nobody', async () => {
    const { rerender } = render(<Suggestions items={items} onPick={() => {}} />)
    await userEvent.click(chip('Three'))
    const row = chip('Three').parentElement
    if (row) row.scrollLeft = 80
    rerender(<Suggestions items={['Four', 'Five']} onPick={() => {}} />)
    expect(document.activeElement).toBe(chip('Four'))
    expect(row?.scrollLeft).toBe(0)
    await userEvent.click(document.body)
    rerender(<Suggestions items={['Six']} onPick={() => {}} />)
    expect(document.activeElement).toBe(document.body)
  })

  it('has nothing to show for no questions, an empty one, or the same one twice', () => {
    const { rerender } = render(<Suggestions items={[]} onPick={() => {}} />)
    expect(screen.queryByRole('group')).toBeNull()
    rerender(<Suggestions items={['One', '', 'One']} onPick={() => {}} />)
    expect(screen.getAllByRole('button')).toHaveLength(1)
  })

  it('stays in its place while it is disabled, and asks nothing', async () => {
    const onPick = vi.fn()
    render(<Suggestions items={items} onPick={onPick} disabled />)
    await userEvent.click(chip('One'))
    expect(onPick).not.toHaveBeenCalled()
  })

  it('shows a character that would turn the question around', () => {
    render(<Suggestions items={['Pay\u202E001']} onPick={() => {}} />)
    expect(chip('Pay\\u202E001')).toBeTruthy()
  })

  it('keeps the place of the keyboard when the page takes the questions away', async () => {
    const page = (texts: string[]) => (
      <>
        <Suggestions items={texts} onPick={() => {}} />
        <button type="button">after</button>
      </>
    )
    const { rerender } = render(page(['One', 'Two']))
    await userEvent.click(chip('One'))
    rerender(page([]))
    expect(document.activeElement).not.toBe(document.body)
    expect(screen.queryByRole('button', { name: 'One' })).toBeNull()
    // New ones take the focus over, if it is still there.
    rerender(page(['Three']))
    expect(document.activeElement).toBe(chip('Three'))
    rerender(page([]))
    await userEvent.tab()
    expect(document.activeElement).toBe(chip('after'))
    expect(screen.queryByRole('group')).toBeNull()
  })
})
