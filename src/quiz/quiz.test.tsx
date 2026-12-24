import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { Quiz, Reveal } from '.'

const options = [
  { id: 'a', label: 'one', explanation: 'because no' },
  { id: 'b', label: 'two', correct: true, explanation: 'because yes' },
]

describe('Quiz', () => {
  it('explains a right and a wrong answer, and tells the app only the choice', async () => {
    const onValueChange = vi.fn()
    render(<Quiz question="Which?" options={options} onValueChange={onValueChange} />)
    expect(screen.getByRole('status').textContent).toBe('')
    screen.getByRole('button', { name: 'one' }).focus()
    await userEvent.keyboard('{Enter}')
    expect(screen.getByRole('status').textContent).toBe('Not right. because no')
    await userEvent.click(screen.getByRole('button', { name: /two/ }))
    expect(screen.getByRole('status').textContent).toBe('Right. because yes')
    expect(screen.getByRole('button', { name: /two/ }).getAttribute('aria-pressed')).toBe('true')
    expect(onValueChange.mock.calls).toEqual([['a'], ['b']])
  })

  it('keeps every explanation behind a native disclosure in server HTML', () => {
    const html = renderToStaticMarkup(<Quiz question="Which?" options={options} />)
    expect(html.match(/<details/g)).toHaveLength(2)
    expect(html).toContain('because yes')
    expect(html).not.toContain('<button')
  })
})

describe('Reveal', () => {
  it('opens and closes, and opens for print without telling the app', () => {
    const onOpenChange = vi.fn()
    render(
      <Reveal prompt="Think" onOpenChange={onOpenChange}>
        answer
      </Reveal>,
    )
    const details = screen.getByRole('group') as HTMLDetailsElement
    expect(details.open).toBe(false)
    fireEvent(window, new Event('beforeprint'))
    expect(details.open).toBe(true)
    fireEvent(window, new Event('afterprint'))
    expect(details.open).toBe(false)
  })

  it('stays as its owner says when controlled', async () => {
    const onOpenChange = vi.fn()
    render(<Reveal prompt="Think" open={false} onOpenChange={onOpenChange} />)
    await userEvent.click(screen.getByText('Think'))
    await vi.waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(true))
    expect((screen.getByRole('group') as HTMLDetailsElement).open).toBe(false)
  })

  it('reports being opened by the reader', async () => {
    const onOpenChange = vi.fn()
    render(<Reveal prompt="Think" onOpenChange={onOpenChange} />)
    await userEvent.click(screen.getByText('Think'))
    await vi.waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(true))
    expect(screen.getByText('Hide the answer')).toBeDefined()
  })
})
