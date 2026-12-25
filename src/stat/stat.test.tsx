import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { RollingNumber, Stat } from '.'

/** What is left once everything hidden from assistive technology is gone. */
function read(element: Element) {
  const copy = element.cloneNode(true) as Element
  for (const hidden of copy.querySelectorAll('[aria-hidden]')) hidden.remove()
  return copy.textContent
}

/** What the digits are showing. */
function seen(element: Element) {
  return [...(element.querySelector('[aria-hidden]')?.children ?? [])]
    .map((part) => {
      const strip = part.querySelector<HTMLElement>('.dz-roll-strip')
      if (!strip) return part.textContent
      return strip.children[Number(strip.style.getPropertyValue('--dz-digit'))]?.textContent
    })
    .join('')
}

describe('RollingNumber', () => {
  it.each([
    [-1234.5, undefined, 'en-US', '-1,234.5'],
    [1250000, { style: 'currency', currency: 'INR' }, 'en-IN', '₹12,50,000.00'],
    [1200, { notation: 'compact' }, 'en-US', '1.2K'],
    [42, undefined, 'ar-EG', '٤٢'],
  ] as const)('is read once and shows %s', (value, format, locale, expected) => {
    const { container } = render(<RollingNumber value={value} format={format} locale={locale} />)
    expect(read(container)).toBe(expected)
    expect(seen(container)).toBe(expected)
  })

  it('keeps each place when the length changes', () => {
    const { container, rerender } = render(<RollingNumber value={999} locale="en-US" />)
    const units = [...container.querySelectorAll('.dz-roll-place')].at(-1)
    rerender(<RollingNumber value={1000} locale="en-US" />)
    expect([...container.querySelectorAll('.dz-roll-place')].at(-1)).toBe(units)
    expect(seen(container)).toBe('1,000')
  })
})

describe('Stat', () => {
  it('pairs the label with the number and change in words', () => {
    render(<Stat label="orders" value={42} change="up 3 today" />)
    expect(screen.getByRole('term').textContent).toBe('orders')
    expect(screen.getAllByRole('definition').map(read)).toEqual(['42', 'up 3 today'])
  })

  it('counts when it is asked to, and is read the same', () => {
    const { container } = render(<Stat count label="orders" value={42} />)
    expect(container.querySelector('.dz-count.dz-stat-value')).not.toBeNull()
    expect(screen.getAllByRole('definition').map(read)).toEqual(['42'])
  })
})
