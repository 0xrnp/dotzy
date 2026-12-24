import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { type ArrayFrame, ArrayView } from '.'
import { bracketFrames, searchFrames, sortFrames } from './array-view.demo'

const read = () => screen.getAllByRole('listitem').map((item) => item.textContent)
const valuesOf = (frame: ArrayFrame | undefined) =>
  frame?.values.map((item) => (typeof item === 'object' ? item.value : item))

describe('ArrayView', () => {
  const frame: ArrayFrame = {
    caption: 'Look at `mid`.',
    values: [2, 5, 9],
    pointers: { lo: 0, mid: 1, hi: 3, before: -1 },
    marks: { active: [1], muted: [0] },
    ranges: [
      { from: 1, to: 2, label: 'still possible' },
      { from: 2, to: 1, label: 'nothing' },
    ],
  }

  it('says every item, pointer, mark and range', () => {
    render(<ArrayView label="Search" frames={[frame]} />)
    screen.getByRole('figure', { name: 'Search' })
    expect(read()).toEqual([
      '0: 2, lo, ruled out',
      '1: 5, mid, active',
      '2: 9',
      'hi is after the last item',
      'before is before the first item',
      'still possible: 1 to 2',
    ])
  })

  it('shows its own caption when no player does, and the frame it is told to', () => {
    render(
      <ArrayView label="Search" frames={[frame, { caption: 'Next.', values: [1] }]} step={7} />,
    )
    screen.getByText('Next.')
    expect(read()).toEqual(['0: 1'])
  })

  it('reads a stack from the top and a queue from the front', () => {
    const frames = [{ caption: '', values: ['a', 'b'] }]
    const { unmount } = render(<ArrayView label="Calls" kind="stack" frames={frames} />)
    expect(read()).toEqual(['b, top', 'a'])
    unmount()
    render(<ArrayView label="Jobs" kind="queue" frames={frames} />)
    expect(read()).toEqual(['a, front', 'b, back'])
  })

  it('can be empty, and takes a text of its own', () => {
    const frames = [{ caption: '', values: [] }]
    const { rerender } = render(<ArrayView label="Calls" kind="stack" frames={frames} />)
    expect(read()).toEqual(['empty'])
    rerender(<ArrayView label="Calls" frames={frames} describe={() => 'Nichts da'} />)
    expect(read()).toEqual(['Nichts da'])
    rerender(<ArrayView label="Calls" frames={[]} />)
    expect(screen.queryByRole('figure')).toBeNull()
  })

  it('keeps the element of an item that moves', () => {
    const cell = (text: string) =>
      [...document.querySelectorAll('.ww-array-cell')].find((one) => one.textContent === text)
    const frames = [
      { caption: '', values: [3, 1] },
      { caption: '', values: [1, 3] },
    ]
    const { rerender } = render(<ArrayView label="Sort" frames={frames} step={0} />)
    const before = cell('3')
    rerender(<ArrayView label="Sort" frames={frames} step={1} />)
    expect(cell('3')).toBe(before)
  })

  it('explains the marks that the author names', () => {
    render(
      <ArrayView
        label="Search"
        frames={[frame]}
        markLabels={{ active: 'looked at', wrong: 'missing' }}
      />,
    )
    expect(read()).toContain('1: 5, mid, looked at')
    expect(document.querySelector('.ww-picture-legend')?.textContent).toBe('looked at')
  })
})

describe('searchFrames', () => {
  const values = [2, 5, 8, 12, 16, 23, 38, 56, 72, 91]

  it('finds every value, and never rules it out', () => {
    values.forEach((target, index) => {
      const frames = searchFrames(values, target)
      for (const { marks } of frames) expect(marks?.muted).not.toContain(index)
      expect(frames.at(-1)?.marks?.done).toEqual([index])
      const looks = frames.filter(({ marks }) => marks?.active).length
      expect(looks).toBeLessThanOrEqual(4)
      expect(frames.at(-1)?.caption).toContain(`after ${looks} of at most 4 looks`)
    })
  })

  it('ends without a place for a value that is missing', () => {
    for (const target of [1, 24, 100]) {
      const last = searchFrames(values, target).at(-1)
      expect(last?.caption).toContain('not in the array')
      expect(last?.marks?.muted).toHaveLength(values.length)
      expect((last?.pointers?.lo ?? 0) - (last?.pointers?.hi ?? 0)).toBe(1)
    }
  })
})

describe('sortFrames', () => {
  it('sorts, and what it calls sorted is sorted in every step', () => {
    for (const input of [[5, 2, 8, 2, 1, 9], [3, 2, 1], [1, 2, 3], [4]]) {
      const frames = sortFrames(input)
      expect(valuesOf(frames.at(-1))).toEqual(input.toSorted((a, b) => a - b))
      for (const frame of frames) {
        const now = valuesOf(frame) ?? []
        const done = (frame.marks?.done ?? []).map((i) => Number(now[i]))
        expect(done).toEqual(done.toSorted((a, b) => a - b))
        expect(now.toSorted()).toEqual(input.toSorted())
      }
    }
  })
})

describe('bracketFrames', () => {
  it('knows right from wrong', () => {
    const verdict = (text: string) => bracketFrames(text).at(-1)?.caption
    expect(verdict('{[()]}')).toContain('All brackets are right')
    expect(verdict('f(a[0])')).toContain('All brackets are right')
    expect(verdict('(]')).toContain('The order is wrong')
    expect(verdict(')')).toContain('nothing is open')
    expect(verdict('(()')).toContain('`(` was never closed')
  })
})
