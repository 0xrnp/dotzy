import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { WireText } from '.'
import { findRuns } from './runs'

describe('findRuns', () => {
  it('finds each stretch of ink, also at the edges', () => {
    const picture = ['##..###.', '........', '.######.', '#......#']
    const alpha = picture.flatMap((row) => [...row].map((mark) => (mark === '#' ? 255 : 0)))
    expect(findRuns(alpha, 8, 4, 1)).toEqual([
      { y: 0.5, from: 0, to: 2 },
      { y: 0.5, from: 4, to: 7 },
      { y: 2.5, from: 1, to: 7 },
    ])
  })
})

describe('WireText', () => {
  it('is real text in the element it is given', () => {
    render(<WireText as="h2">hello</WireText>)
    expect(screen.getByRole('heading', { level: 2, name: 'hello' })).toBeTruthy()
  })
})
