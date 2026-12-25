import { describe, expect, it } from 'vitest'
import { fits, lifePatterns, nextGeneration, place } from './life'
import { ruleFrames } from './life-rules'

const picture = (cells: Uint8Array, columns: number) =>
  Array.from({ length: cells.length / columns }, (_, row) =>
    Array.from(cells.slice(row * columns, (row + 1) * columns), (on) => (on ? 'O' : '.')).join(''),
  )
const board = (...rows: string[]) => place({ name: 'x', rows }, rows[0]?.length ?? 0, rows.length)
const run = (cells: Uint8Array, columns: number, times: number, wrap = false) => {
  let now = cells
  for (let i = 0; i < times; i++) now = nextGeneration(now, columns, now.length / columns, wrap)
  return picture(now, columns)
}

describe('the rules of life', () => {
  it('turns a blinker, and leaves a block as it is', () => {
    const blinker = board('.....', '.....', '.OOO.', '.....', '.....')
    expect(run(blinker, 5, 1)).toEqual(['.....', '..O..', '..O..', '..O..', '.....'])
    expect(run(blinker, 5, 2)).toEqual(picture(blinker, 5))
    const block = board('....', '.OO.', '.OO.', '....')
    expect(run(block, 4, 1)).toEqual(picture(block, 4))
  })

  it('walks a glider one place down and across in four steps, round the edges with `wrap`', () => {
    const glider = board('.O....', '..O...', 'OOO...', '......', '......', '......')
    expect(run(glider, 6, 4)).toEqual(['......', '..O...', '...O..', '.OOO..', '......', '......'])
    expect(run(glider, 6, 24, true)).toEqual(picture(glider, 6))
    expect(run(glider, 6, 24)).not.toEqual(picture(glider, 6))
  })

  it('places a pattern in the middle, and leaves out what does not fit', () => {
    const line = { name: 'line', rows: ['OOOOO'] }
    expect(picture(place(line, 7, 3), 7)).toEqual(['.......', '.OOOOO.', '.......'])
    expect(picture(place(line, 3, 1), 3)).toEqual(['OOO'])
    expect([fits(line, 5, 1), fits(line, 4, 9), fits(line, 9, 0)]).toEqual([true, false, false])
  })

  it('takes a pattern that is none as empty', () => {
    const bad = [{ name: 'a' }, { name: 'b', rows: 'OOO' }, { name: 'c', rows: [7, null] }]
    for (const pattern of bad) {
      expect(fits(pattern as never, 9, 9)).toBe(false)
      expect(place(pattern as never, 3, 3).some(Boolean)).toBe(false)
    }
  })

  it('has patterns that are alive after many steps', () => {
    for (const pattern of lifePatterns) {
      expect(fits(pattern, 40, 24), pattern.name).toBe(true)
      expect(run(place(pattern, 40, 24), 40, 30, true).join(''), pattern.name).toContain('O')
    }
  })
})

describe('the explanation', () => {
  const frames = ruleFrames(['a', 'b'])
  const at = (i: number) => picture(frames[i]?.cells ?? new Uint8Array(25), 5)

  it('shows what its words say', () => {
    // Alone with one neighbour: both die.
    expect(at(2)).toEqual(Array(5).fill('.....'))
    // Two neighbours: the middle stays, the ends die, two are born.
    expect(at(3)[2]).toBe('.OOO.')
    expect(at(4)).toEqual(['.....', '..O..', '..O..', '..O..', '.....'])
    // Four neighbours: the middle dies, four are born around it.
    expect(at(5)).toEqual(['.....', '.O.O.', '..O..', '.O.O.', '.....'])
    expect(at(6)).toEqual(['.....', '..O..', '.O.O.', '..O..', '.....'])
  })

  it('ends with a glider one place down and across, and keeps the last words', () => {
    expect(frames).toHaveLength(12)
    expect(at(7)).toEqual(['.O...', '..O..', 'OOO..', '.....', '.....'])
    expect(at(11)).toEqual(['.....', '..O..', '...O.', '.OOO.', '.....'])
    expect(frames.map((frame) => frame.caption).slice(0, 3)).toEqual(['a', 'b', 'b'])
  })
})
