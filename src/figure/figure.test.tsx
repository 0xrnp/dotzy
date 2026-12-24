import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createElement } from 'react'
import { describe, expect, it } from 'vitest'
import { Wirework } from '../look/provider'
import { Equation, Figure } from '.'

const style = (element: Element) => element.getAttribute('style') ?? ''

describe('Figure', () => {
  it('is named by its caption and number, and counts from a given number', () => {
    render(
      <>
        <Figure number={4} caption="The log">
          <p>content</p>
        </Figure>
        <Figure caption="The data">x</Figure>
      </>,
    )
    const [given, counted] = screen.getAllByRole('figure')
    expect(given?.textContent).toContain('Figure 4. The log')
    expect(style(given as Element)).toContain('ww-figure 4')
    // The number of this one is drawn by a CSS counter.
    expect(counted?.querySelector('[data-counted]')?.textContent).toBe('Figure')
  })

  it('shows its content large in a dialog', async () => {
    render(
      <Wirework>
        <Figure number={1} zoom caption="The log">
          <img src="x.png" alt="a log" />
        </Figure>
      </Wirework>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Enlarge: Figure 1' }))
    const dialog = await screen.findByRole('dialog', { name: 'Figure 1' })
    expect(within(dialog).getByRole('img', { name: 'a log' })).toBeDefined()
  })
})

describe('Equation', () => {
  it('is read as its text and shows its number', () => {
    render(
      <Equation text="a over b" number={3}>
        {createElement('math', null, createElement('mi', null, 'a'))}
      </Equation>,
    )
    expect(screen.getByRole('img', { name: 'a over b' })).toBeDefined()
    expect(screen.getByText('(3)', { exact: false }).textContent).toBe('Equation (3)')
  })
})
