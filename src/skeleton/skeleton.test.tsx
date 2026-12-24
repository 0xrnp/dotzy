import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Skeleton } from '.'

describe('Skeleton', () => {
  it('draws its lines and stays out of the accessibility tree', () => {
    const { container } = render(<Skeleton lines={3} />)
    expect(container.firstElementChild?.getAttribute('aria-hidden')).toBe('true')
    expect(container.querySelectorAll('.ww-skeleton-bar')).toHaveLength(3)
  })
})
