import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Meter, Progress } from '.'

const words = (element: HTMLElement) => element.getAttribute('aria-valuetext')

describe('Progress', () => {
  it('is named and reads its share', () => {
    render(<Progress label="upload" value={0.4} />)
    const bar = screen.getByRole('progressbar', { name: 'upload' })
    expect(words(bar)).toBe('40%')
    expect(bar.getAttribute('aria-valuenow')).toBe('0.4')
  })

  it('has words for unknown length, done, failure and strain', () => {
    const { rerender } = render(<Progress label="x" />)
    const bar = () => screen.getByRole('progressbar')
    expect(words(bar())).toBe('In progress')
    expect(bar().hasAttribute('aria-valuenow')).toBe(false)
    rerender(<Progress label="x" value={1} />)
    expect(words(bar())).toBe('Done, 100%')
    rerender(<Progress label="x" value={0.4} signal="failed" />)
    expect(words(bar())).toBe('Failed, 40%')
    rerender(<Progress label="x" signal="strained" />)
    expect(words(bar())).toBe('Slow')
  })
})

describe('Meter', () => {
  it('warns and fails only above its thresholds', () => {
    const meter = (value: number) => (
      <Meter label="disk" value={value} warnAbove={70} failAbove={90} />
    )
    const { rerender } = render(meter(70))
    const read = () => screen.getByRole('meter', { name: 'disk' })
    expect(read().dataset.level).toBe('ok')
    expect(words(read())).toBe('70%')
    rerender(meter(90))
    expect(read().dataset.level).toBe('warn')
    expect(words(read())).toBe('High, 90%')
    rerender(meter(91))
    expect(read().dataset.level).toBe('fail')
    expect(words(read())).toBe('Too high, 91%')
  })
})
