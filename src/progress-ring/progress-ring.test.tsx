import { render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { spotAt } from '../engine/geometry'
import { Gauge, ProgressRing } from '.'
import { halfRing } from './arc'
import { circle } from './ring'

const words = (element: HTMLElement) => element.getAttribute('aria-valuetext')

it('goes around from the top, clockwise', () => {
  const track = circle(100, 10)
  const at = (share: number) => {
    const { x, y } = spotAt(track, track.length * share, { x: 0, y: 0, nx: 0, ny: 0 })
    return [Math.round(x / 10) * 10, Math.round(y / 10) * 10]
  }
  expect([at(0), at(0.25), at(0.5), at(0.75)]).toEqual([
    [50, 10],
    [90, 50],
    [50, 90],
    [10, 50],
  ])
})

it('keeps a half ring of dots inside its box, from the left foot to the right', () => {
  const { width, height, dots, count } = halfRing(200)
  for (const { x, y, r } of dots) {
    expect(x - r).toBeGreaterThanOrEqual(0)
    expect(x + r).toBeLessThanOrEqual(width)
    expect(y - r).toBeGreaterThanOrEqual(0)
    expect(y + r).toBeLessThanOrEqual(height)
  }
  expect(dots[0]?.x).toBeLessThan(dots[count - 1]?.x ?? 0)
  expect(dots.length % count).toBe(0)
})

describe('ProgressRing', () => {
  it('has the same words as Progress', () => {
    const { rerender } = render(<ProgressRing label="upload" value={0.4} locale="en" />)
    const ring = () => screen.getByRole('progressbar', { name: 'upload' })
    expect(words(ring())).toBe('40%')
    rerender(<ProgressRing label="upload" />)
    expect(words(ring())).toBe('In progress')
    expect(ring().hasAttribute('aria-valuenow')).toBe(false)
    rerender(<ProgressRing label="upload" value={1} locale="en" />)
    expect(words(ring())).toBe('Done, 100%')
    rerender(<ProgressRing label="upload" value={0.4} signal="failed" locale="en" />)
    expect(words(ring())).toBe('Failed, 40%')
    rerender(<ProgressRing label="upload" signal="strained" strainedLabel="Weak signal" />)
    expect(words(ring())).toBe('Weak signal')
  })

  it('puts its words inside when there is room, and beside the ring when not', () => {
    const { rerender } = render(<ProgressRing label="x" value={0.4} signal="failed" locale="en" />)
    const ring = screen.getByRole('progressbar')
    expect(ring.dataset.inside).toBe('true')
    expect(ring.querySelector('.dw-ring-number')?.textContent).toBe('40%')
    rerender(<ProgressRing label="x" value={0.4} signal="failed" locale="en" size={40} />)
    expect(ring.dataset.inside).toBeUndefined()
    expect(ring.querySelector('.dw-ring-words')?.textContent).toBe('Failed, 40%')
  })
})

describe('Gauge', () => {
  const gauge = (value: number) => (
    <Gauge label="wind" value={value} max={50} warnAbove={25} failAbove={38} locale="en" />
  )
  const read = () => screen.getByRole('meter', { name: 'wind' })

  it('warns and fails only above its limits', () => {
    const { rerender } = render(gauge(25))
    expect(words(read())).toBe('50%')
    rerender(gauge(26))
    expect(read().dataset.level).toBe('warn')
    expect(words(read())).toBe('High, 52%')
    rerender(gauge(39))
    expect(read().dataset.level).toBe('fail')
    expect(words(read())).toBe('Too high, 78%')
  })

  it('stays on its scale, and draws limits only where there are any', () => {
    const { rerender, container } = render(
      <Gauge label="wind" value={90} min={-10} max={10} format={{}} locale="en" />,
    )
    expect(read().style.getPropertyValue('--dw-gauge-level')).toBe('1')
    expect(container.querySelector('.dw-gauge-ends')?.textContent).toBe('-1010')
    expect(container.querySelector('[data-limit]')).toBeNull()
    rerender(gauge(5))
    expect(container.querySelectorAll('[data-limit="warn"]').length).toBeGreaterThan(5)
    expect(container.querySelectorAll('[data-limit="fail"]').length).toBeGreaterThan(5)
  })

  it('has its lowest number at the left on every page, where the arc begins', () => {
    const { container } = render(<div dir="rtl">{gauge(5)}</div>)
    const ends = container.querySelector('.dw-gauge-ends')
    expect(ends?.getAttribute('dir')).toBe('ltr')
    expect(ends?.firstChild?.textContent).toBe('0%')
  })

  it('shows its reading without scripts', () => {
    expect(renderToString(gauge(25))).toContain('--dw-gauge-level:0.5')
  })
})
