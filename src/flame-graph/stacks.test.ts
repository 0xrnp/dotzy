import { expect, it } from 'vitest'
import { readFoldedStacks } from '.'

it('makes a tree of stacks, and adds up those that come again', () => {
  const { frames, skipped } = readFoldedStacks(
    'main;draw;text 40\nmain;draw 2\r\nmain;draw;text 1\n',
  )
  expect(skipped).toEqual([])
  expect(frames).toEqual([
    {
      name: 'main',
      value: 43,
      children: [
        { name: 'draw', value: 43, children: [{ name: 'text', value: 41, children: [] }] },
      ],
    },
  ])
  expect(JSON.stringify(frames)).not.toContain('inside')
})

it('keeps the spaces in names, and takes only the last number as the count', () => {
  const { frames } = readFoldedStacks('GET /cart 2;operator new [] 7\t1.5')
  expect(frames[0]?.name).toBe('GET /cart 2')
  expect(frames[0]?.children?.[0]?.name).toBe('operator new [] 7')
  expect(frames[0]?.value).toBe(1.5)
})

it('says which lines it could not read, and reads the others', () => {
  const lines = ['a;b 3', 'no count', '', '12', 'a;b -4', ';; 5', 'a;b 0x10', 'a;;c 1', 'a;b 0']
  const { frames, skipped } = readFoldedStacks(lines.join('\n'))
  expect(skipped).toEqual([2, 4, 5, 6, 7])
  expect(frames).toHaveLength(1)
  expect(frames[0]?.value).toBe(4)
  expect(frames[0]?.children?.map(({ name }) => name)).toEqual(['b', 'c'])
  expect(readFoldedStacks('')).toEqual({ frames: [], skipped: [] })
})

it('takes names that objects have themselves', () => {
  expect(readFoldedStacks('constructor;__proto__ 2').frames[0]?.children?.[0]?.name).toBe(
    '__proto__',
  )
})

it('reads hundreds of thousands of lines, and one that is very deep', () => {
  const lines = Array.from({ length: 300_000 }, (_, i) => `main;job ${i % 500};step ${i % 7} 1`)
  lines.push(`${Array.from({ length: 20_000 }, () => 'again').join(';')} 5`)
  lines.push(`x${' '.repeat(100_000)}y`)
  const { frames, skipped } = readFoldedStacks(lines.join('\n'))
  expect(frames.map(({ value }) => value)).toEqual([300_000, 5])
  expect(skipped).toEqual([300_002])
})
