import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { type GridFrame, GridView } from '.'
import { attentionFrames, editFrames, floodFrames } from './grid-view.demo'

describe('GridView', () => {
  const frame: GridFrame = {
    caption: '',
    values: [
      [0, 1],
      [1, null],
    ],
    marks: { active: [[1, 0]] },
    arrows: [{ from: [0, 0], to: [1, 0] }],
  }

  it('is a table with headers, and says marks and where a value came from', () => {
    render(
      <GridView
        label="Edits"
        frames={[frame]}
        rowHeaders={['a', 'b']}
        columnHeaders={['x', 'y']}
      />,
    )
    screen.getByRole('table', { name: 'Edits' })
    expect(screen.getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual(['x', 'y'])
    expect(screen.getAllByRole('rowheader').map((cell) => cell.textContent)).toEqual(['a', 'b'])
    const cells = [...document.querySelectorAll('td[data-cell]')].map((cell) => cell.textContent)
    expect(cells).toEqual(['0', '1', '1, active, from a x', 'empty'])
  })

  it('fills cells between the smallest and the largest number, or between two given ends', () => {
    const heat = () =>
      [...document.querySelectorAll<HTMLElement>('.ww-grid-heat')].map((one) => one.style.opacity)
    const frames = [{ caption: '', values: [[2, 4, 6, null, '#']] }]
    const { rerender } = render(<GridView label="Map" frames={frames} heat />)
    expect(heat()).toEqual(['0', '0.5', '1', '0', '0'])
    rerender(<GridView label="Map" frames={frames} heat={[0, 4]} />)
    expect(heat()).toEqual(['0.5', '1', '1', '0', '0'])
  })

  it('names walls', () => {
    render(<GridView label="Maze" frames={[frame]} walls={[[1, 1]]} wallLabel="hedge" />)
    expect(document.querySelector('[data-cell="1,1"]')?.textContent).toBe('hedge')
  })
})

/** The same distance from the definition, without a table. */
function distance(a: string, b: string): number {
  if (!a || !b) return a.length + b.length
  if (a.at(-1) === b.at(-1)) return distance(a.slice(0, -1), b.slice(0, -1))
  return (
    1 +
    Math.min(
      distance(a.slice(0, -1), b.slice(0, -1)),
      distance(a.slice(0, -1), b),
      distance(a, b.slice(0, -1)),
    )
  )
}

describe('editFrames', () => {
  it('has the right number in every cell', () => {
    for (const [a, b] of [
      ['horse', 'ros'],
      ['kitten', 'sittin'],
      ['same', 'same'],
      ['', 'abc'],
      ['ab', ''],
      ['', ''],
    ] as const) {
      const last = editFrames(a, b).at(-1)
      last?.values.forEach((row, i) => {
        row.forEach((value, j) => {
          expect(value).toBe(distance(a.slice(0, i), b.slice(0, j)))
        })
      })
    }
  })

  it('names as many edits as it counts, and they do turn one word into the other', () => {
    for (const [from, to] of [
      ['horse', 'ros'],
      ['cat', 'cut'],
      ['sand', 'sends'],
      ['abc', 'xyz'],
    ] as const) {
      const last = editFrames(from, to).at(-1)
      const total = distance(from, to)
      expect(last?.caption).toContain(`the answer: ${total}`)
      expect(last?.caption.match(/replace|remove|add/g)).toHaveLength(total)
      // Walks along the arrows and applies what each one stands for.
      let text = ''
      for (const { from: a, to: b } of last?.arrows ?? []) {
        const keeps = a[0] < b[0] && a[1] < b[1] && from[b[0] - 1] === to[b[1] - 1]
        if (a[1] < b[1]) text += keeps ? from[b[0] - 1] : to[b[1] - 1]
      }
      expect(text).toBe(to)
    }
  })

  it('explains each cell with the numbers that are in it', () => {
    for (const { caption, marks, values } of editFrames('horse', 'ros').slice(2, -1)) {
      const [row, column] = marks?.active?.[0] ?? [0, 0]
      const value = values[row]?.[column]
      expect(caption).toMatch(new RegExp(`(= ${value}\\.|take the ${value} from)`))
    }
  })
})

describe('attentionFrames', () => {
  it('gives every row a sum of 1, and marks the largest share', () => {
    const vectors = [
      [1, 0],
      [0, 2],
      [1, 1],
    ]
    const frames = attentionFrames(['a', 'b', 'c'], vectors, vectors)
    frames.at(-1)?.values.forEach((row, i) => {
      const numbers = row.map(Number)
      expect(numbers.reduce((sum, n) => sum + n, 0)).toBeCloseTo(1, 1)
      const [cell] = frames[i + 1]?.marks?.active ?? []
      expect(numbers[cell?.[1] ?? 0]).toBe(Math.max(...numbers))
    })
    // The scores are 0, 4 / sqrt 2 and 2 / sqrt 2, so the powers are 1, 16.92 and 4.11.
    expect(frames.at(-1)?.values[1]).toEqual([0.05, 0.77, 0.19])
  })
})

describe('floodFrames', () => {
  it('counts the fewest steps, and shows a path that can be walked', () => {
    const last = floodFrames(['..#', '#..', '...'], [0, 0], [2, 0]).at(-1)
    expect(last?.caption).toContain('4 steps long')
    expect(last?.marks?.active).toEqual([
      [0, 0],
      [0, 1],
      [1, 1],
      [2, 1],
      [2, 0],
    ])
  })

  it('says when there is no way out', () => {
    expect(floodFrames(['.#.'], [0, 0], [0, 2]).at(-1)?.caption).toContain('no way out')
  })
})
