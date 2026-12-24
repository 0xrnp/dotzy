import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { Dotwork } from '../look/provider'
import { type Plan, Pricing } from '.'

const periods = [
  { value: 'month', label: 'Monthly', per: 'a month' },
  { value: 'year', label: 'Yearly', per: 'a year' },
]
const plans: Plan[] = [
  { name: 'Desk', price: { month: 12.5, year: 120 }, includes: ['Search'], recommended: true },
  { name: 'Archive', price: 'Ask us', action: <button type="button">Write</button> },
]
const plan = (name: RegExp) => {
  const item = screen.getByRole('heading', { name }).closest('li')
  if (!item) throw new Error('no plan around the heading')
  return within(item)
}

describe('Pricing', () => {
  it('writes prices in the currency and changes them with the period', async () => {
    const change = vi.fn()
    render(<Pricing currency="EUR" periods={periods} plans={plans} onPeriodChange={change} />)
    expect(plan(/^Desk recommended$/).getByText('€12.50')).toBeTruthy()
    await userEvent.click(screen.getByRole('radio', { name: 'Yearly' }))
    expect(change).toHaveBeenCalledWith('year')
    expect(plan(/^Desk/).getByText('€120')).toBeTruthy()
    expect(plan(/^Archive$/).getByText('Ask us')).toBeTruthy()
    expect(plan(/^Archive$/).getByRole('button', { name: 'Write' })).toBeTruthy()
  })

  it('follows its prop when controlled, and another locale', async () => {
    render(<Pricing currency="EUR" locale="de" periods={periods} period="month" plans={plans} />)
    await userEvent.click(screen.getByRole('radio', { name: 'Yearly' }))
    expect(screen.getByText(/^12,50\s€$/)).toBeTruthy()
  })

  it('writes prices as the rest of the page does', () => {
    render(
      <Dotwork locale="de">
        <Pricing currency="EUR" plans={[{ name: 'One', price: 1234.5 }]} />
      </Dotwork>,
    )
    expect(screen.getByText(/^1\.234,50\s€$/)).toBeTruthy()
  })

  it('has no switch without periods, and every price in HTML made on a server', () => {
    const { container } = render(<Pricing currency="EUR" plans={[{ name: 'One', price: 5 }]} />)
    expect(container.querySelector('[role="radiogroup"]')).toBeNull()
    const html = renderToStaticMarkup(<Pricing currency="EUR" periods={periods} plans={plans} />)
    expect(html).toMatch(/<noscript>.*€120 a year.*<\/noscript>/)
  })
})
