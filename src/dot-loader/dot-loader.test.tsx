import { render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { DotLoader } from '.'
import { SHAPES } from './shapes'

describe('shapes', () => {
  it.each(Object.entries(SHAPES))('%s has dots that take turns, all inside', (_, drawing) => {
    const { width, height, dots } = drawing
    expect(new Set(dots.map(({ x, y }) => `${x} ${y}`)).size).toBe(dots.length)
    expect(new Set(dots.map(({ at }) => at)).size).toBeGreaterThan(1)
    for (const { x, y, at } of dots) {
      expect(x).toBeGreaterThanOrEqual(0.5)
      expect(x).toBeLessThanOrEqual(width - 0.5)
      expect(y).toBeGreaterThanOrEqual(0.5)
      expect(y).toBeLessThanOrEqual(height - 0.5)
      expect(at).toBeGreaterThanOrEqual(0)
      expect(at).toBeLessThan(1)
    }
  })

  it('lets the snake go from each dot to the one beside it', () => {
    const path = SHAPES.snake.dots.toSorted((a, b) => a.at - b.at)
    path.forEach(({ x, y }, i) => {
      const next = path[(i + 1) % path.length]
      expect(Math.abs(x - (next?.x ?? 9)) + Math.abs(y - (next?.y ?? 9))).toBe(1)
    })
  })
})

describe('DotLoader', () => {
  it('says what it waits for', () => {
    render(<DotLoader shape="orbit" label="Loading the chart" className="mine" />)
    const status = screen.getByRole('status')
    expect(status.textContent).toBe('Loading the chart')
    expect(status.className).toBe('dw-dot-loader mine')
  })

  it('is silent when the words are beside it', () => {
    render(<DotLoader label="" data-testid="loader" />)
    expect(screen.queryByRole('status')).toBeNull()
    expect(screen.getByTestId('loader').getAttribute('aria-hidden')).toBe('true')
  })

  it('moves without scripts, because all of it is in the HTML', () => {
    const html = renderToString(<DotLoader shape="grid" color="good" size={30} />)
    expect(html.match(/<circle/g)).toHaveLength(9)
    expect(html).toContain('color:var(--dw-good)')
    expect(html).not.toContain('canvas')
  })
})
