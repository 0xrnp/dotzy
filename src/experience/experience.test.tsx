import { render, screen, within } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Experience, type Role } from '.'
import { describeMonths, readMonth, shared } from './months'

const roles: Role[] = [
  { title: 'Engineer', org: 'Bank', start: '2024-03', did: ['Moved it'], outcome: 'Faster' },
  { title: 'Teacher', org: 'School', start: '2023-09', end: '2025-06' },
  { title: 'Junior', org: 'Weather', start: '2020', end: '2024-03', orgHref: '/weather' },
]
const now = new Date(2026, 11, 24)
const role = (title: string) => {
  const item = screen.getByRole('heading', { name: title }).closest('li')
  if (!item) throw new Error(`no role ${title}`)
  return item
}
const bar = (title: string) => {
  const style = role(title).querySelector<HTMLElement>('.dw-role-track > span')?.style
  return [style?.getPropertyValue('--dw-from'), style?.getPropertyValue('--dw-share')].map(Number)
}

describe('months', () => {
  it('reads whole years, months and days', () => {
    expect(readMonth('2024')).toBe(2024 * 12)
    expect(readMonth('2024-03')).toBe(2024 * 12 + 2)
    expect(readMonth('2024-03-18')).toBe(2024 * 12 + 2)
    expect(readMonth('2024-13')).toBeNull()
    expect(readMonth('spring')).toBeNull()
  })

  it('writes a length in words', () => {
    expect(describeMonths(0)).toBe('less than a month')
    expect(describeMonths(1)).toBe('1 month')
    expect(describeMonths(12)).toBe('1 year')
    expect(describeMonths(33)).toBe('2 years 9 months')
  })

  it('does not take a handover for an overlap', () => {
    expect(shared({ from: 0, to: 10 }, { from: 10, to: 20 })).toBe(0)
    expect(shared({ from: 0, to: 10 }, { from: 7, to: 20 })).toBe(3)
  })
})

describe('Experience', () => {
  it('shows dates, how long, what was done and what came of it', () => {
    render(<Experience roles={roles} now={now} />)
    const engineer = within(role('Engineer'))
    expect(engineer.getByText('Mar 2024').getAttribute('datetime')).toBe('2024-03')
    expect(engineer.getByText('now')).toBeTruthy()
    expect(engineer.getByText('2 years 9 months')).toBeTruthy()
    expect(engineer.getByText('Moved it')).toBeTruthy()
    expect(engineer.getByText('What came of it:')).toBeTruthy()
    // Only a year was given, so no month is made up.
    expect(within(role('Junior')).getByText('2020')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Weather' }).getAttribute('href')).toBe('/weather')
  })

  it('says once which roles were at the same time, and for how long', () => {
    render(<Experience roles={roles} now={now} />)
    expect(screen.getAllByText(/^Alongside/).map((line) => line.textContent)).toEqual([
      'Alongside Teacher, School, for 1 year 3 months.',
      'Alongside Junior, Weather, for 6 months.',
    ])
  })

  it('draws every role on one scale', () => {
    render(<Experience roles={roles} now={now} />)
    // From January 2020 to December 2026 is 83 months.
    expect(bar('Junior')).toEqual([0, 50 / 83])
    expect(bar('Engineer')).toEqual([50 / 83, 33 / 83])
  })

  it('leaves out what depends on today in HTML made on a server', () => {
    const html = renderToStaticMarkup(<Experience roles={roles} />)
    expect(html).toContain('1 year 9 months')
    expect(html.match(/dw-role-length/g)).toHaveLength(2)
  })

  it('keeps a role whose date cannot be read, without a bar', () => {
    render(<Experience roles={[{ title: 'Early', org: 'Home', start: 'spring' }]} now={now} />)
    expect(within(role('Early')).getByText('spring')).toBeTruthy()
    expect(role('Early').querySelector('.dw-role-track')).toBeNull()
  })
})
