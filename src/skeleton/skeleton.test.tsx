import { render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { Skeleton } from '.'

describe('Skeleton', () => {
  it('draws its lines and stays out of the accessibility tree', () => {
    const { container } = render(<Skeleton lines={3} />)
    expect(container.firstElementChild?.getAttribute('aria-hidden')).toBe('true')
    expect(container.querySelectorAll('.dw-skeleton-bar')).toHaveLength(3)
  })

  it('starts its wave at the edge of the window, so several share one', () => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(64, 0, 200, 20),
    )
    const { container } = render(<Skeleton style={{ marginTop: 8 }} />)
    const { style } = container.firstElementChild as HTMLElement
    expect(style.getPropertyValue('--dw-skeleton-x')).toBe('-64px')
    expect(style.marginTop).toBe('8px')
    vi.restoreAllMocks()
  })
})
