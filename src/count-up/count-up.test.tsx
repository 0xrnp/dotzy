import { act, fireEvent, render } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Dotzy } from '../look/provider'
import { CountUp } from '.'

/** What is left once everything hidden from assistive technology is gone. */
function read(element: Element) {
  const copy = element.cloneNode(true) as Element
  for (const hidden of copy.querySelectorAll('[aria-hidden]')) hidden.remove()
  return copy.textContent
}

/** What stands there when nothing moves. */
const seen = (element: Element) =>
  [...element.querySelectorAll<HTMLElement>('.dz-count-place:not([data-gone]) > *')]
    .map(({ dataset, style }) => {
      if (dataset.sign !== undefined) return dataset.sign
      const digits = dataset.digits?.split('\n').slice(-10) ?? []
      return digits[Number(style.getPropertyValue('--dz-count-digit'))]
    })
    .join('')

const phase = (element: Element) => element.querySelector<HTMLElement>('.dz-count')?.dataset.phase

let tell = (_: boolean) => {}
function watchSight() {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(heard: (entries: { isIntersecting: boolean }[]) => void) {
        tell = (isIntersecting) => act(() => heard([{ isIntersecting }]))
      }
      observe() {}
      disconnect() {}
    },
  )
}
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('CountUp', () => {
  it.each([
    [-1234.5, undefined, 'en-US', '-1,234.5'],
    [1250000, { style: 'currency', currency: 'INR' }, 'en-IN', '₹12,50,000.00'],
    [1200, { notation: 'compact' }, 'en-US', '1.2K'],
    [0.42, { style: 'percent' }, 'de-DE', '42\u00a0%'],
    [42, undefined, 'ar-EG', '٤٢'],
    [-0, undefined, 'en-US', '0'],
    [-0.2, { maximumFractionDigits: 0 }, 'en-US', '0'],
    [-0.2, { maximumFractionDigits: 0, signDisplay: 'always' }, 'en-US', '-0'],
    [1234.5, undefined, 'en_US', '1,234.5'],
    [Number.NaN, undefined, 'en-US', 'NaN'],
    [Number.NEGATIVE_INFINITY, undefined, 'en-US', '-∞'],
  ] as const)('is read as the final number and ends on it: %s', (value, format, locale, text) => {
    const { container } = render(<CountUp value={value} format={format} locale={locale} />)
    expect(read(container)).toBe(text)
    expect(seen(container)).toBe(text)
  })

  it('waits out of view, counts once in view, and is done', () => {
    watchSight()
    const { container } = render(<CountUp value={1204} />)
    tell(false)
    expect(phase(container)).toBe('waiting')
    expect(read(container)).toBe('1,204')
    tell(true)
    expect(phase(container)).toBe('counting')
    const strip = container.querySelector('.dz-count-strip')
    if (strip) fireEvent.animationEnd(strip)
    expect(phase(container)).toBeUndefined()
    expect(container.querySelector('[data-digits]')?.getAttribute('data-digits')).toHaveLength(19)
  })

  it.each(['calm', 'off'] as const)('is simply there with motion %s', (motion) => {
    const { container } = render(
      <Dotzy motion={motion}>
        <CountUp value={1204} />
      </Dotzy>,
    )
    expect(phase(container)).toBeUndefined()
  })

  it('keeps each place when the number gets longer or shorter', () => {
    const { container, rerender } = render(<CountUp value={999} locale="en-US" />)
    const unit = () => [...container.querySelectorAll('.dz-count-place:not([data-gone])')].at(-1)
    const first = unit()
    rerender(<CountUp value={12000} locale="en-US" />)
    expect(unit()).toBe(first)
    expect(seen(container)).toBe('12,000')
    rerender(<CountUp value={7} locale="en-US" />)
    expect(unit()).toBe(first)
    expect(seen(container)).toBe('7')
    expect(container.querySelectorAll('[data-gone]')).toHaveLength(5)
    rerender(<CountUp value={8.25} locale="en-US" />)
    expect(seen(container)).toBe('8.25')
  })

  it('has the final number in the HTML of a server', () => {
    const box = document.createElement('div')
    box.innerHTML = renderToString(<CountUp value={48210} />)
    expect(box.textContent).toBe('48,210')
    expect(seen(box)).toBe('48,210')
  })
})
