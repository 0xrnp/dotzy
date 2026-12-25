import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { type CodeStep, StepThrough } from '.'

const steps: CodeStep[] = [
  { lines: [1], title: 'Start', text: 'begin', values: { n: 0, name: 'a' } },
  { lines: [2], title: 'Middle', text: 'no values here' },
  { lines: [2, 3, 4, 6], title: 'End', text: 'done', values: { n: 1, name: 'a', m: null } },
]
const code = 'a\nb\nc\nd\ne\nf'

const note = () => {
  const found = document.querySelector<HTMLElement>('.dz-walk-note')
  if (!found) throw new Error('no note')
  return within(found)
}
const changed = () =>
  [...document.querySelectorAll('.dz-walk-note tr[data-changed] th')].map((th) => th.textContent)
const marked = () => [...document.querySelectorAll('mark')].map((line) => line.textContent)

describe('StepThrough', () => {
  it('moves with its buttons, marks the lines and says which values changed', async () => {
    const onStepChange = vi.fn()
    render(<StepThrough code={code} steps={steps} onStepChange={onStepChange} />)
    expect(marked()).toEqual(['a'])
    expect(changed()).toEqual([])
    const next = screen.getByRole('button', { name: 'Next' })
    await userEvent.click(next)
    await userEvent.click(next)
    expect(onStepChange.mock.calls).toEqual([[1], [2]])
    expect(marked()).toEqual(['b', 'c', 'd', 'f'])
    expect(note().getByText('Lines 2 to 4, 6')).toBeDefined()
    // Compared with the last step that had values, not the empty one between.
    expect(changed()).toEqual(['n', 'm'])
    expect(note().getAllByText('changed')).toHaveLength(2)
    expect(next.getAttribute('aria-disabled')).toBe('true')
    expect(document.activeElement).toBe(next)
  })

  it('moves with arrow keys and stays within the steps', async () => {
    render(<StepThrough code={code} steps={steps} />)
    await userEvent.tab()
    expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Code, step by step' }))
    await userEvent.keyboard('{ArrowLeft}')
    expect(note().getByText('Start')).toBeDefined()
    await userEvent.keyboard('{End}{ArrowRight}')
    expect(note().getByText('End')).toBeDefined()
    await userEvent.keyboard('{Home}{ArrowRight}')
    expect(note().getByText('Middle')).toBeDefined()
    fireEvent.keyDown(document.querySelector('pre') as Element, { key: 'ArrowRight' })
    expect(note().getByText('Middle')).toBeDefined()
  })

  it('follows a controlled step', async () => {
    const view = (step: number) => <StepThrough code={code} steps={steps} step={step} />
    const { rerender } = render(view(1))
    await userEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(note().getByText('Middle')).toBeDefined()
    rerender(view(99))
    expect(note().getByText('End')).toBeDefined()
  })

  it('lists every step, with no buttons, in HTML made on a server', () => {
    const html = renderToStaticMarkup(<StepThrough code={code} steps={steps} />)
    expect(html).not.toContain('<button type="button" aria-disabled')
    expect(html).not.toContain('data-live')
    for (const word of ['Start', 'Middle', 'End', 'no values here']) expect(html).toContain(word)
  })

  it('says when there are no steps', () => {
    render(<StepThrough code={code} steps={[]} />)
    expect(screen.getByText('There are no steps yet')).toBeDefined()
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull()
  })
})
