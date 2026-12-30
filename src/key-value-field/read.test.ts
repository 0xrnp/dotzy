import { describe, expect, it } from 'vitest'
import { readKeyValues } from '.'
import { readList } from './read'

const pairs = (text: string) => readKeyValues(text).map(({ name, value }) => [name, value])

describe('readKeyValues', () => {
  it('reads settings with quotes, comments and export', () => {
    expect(
      pairs(
        [
          '# comment',
          'PORT=8080',
          'export HOST = boats.example # where it is',
          '',
          'URL=https://boats.example/?a=b#top',
          'COLOUR=#fff',
          'EMPTY=',
          'ONLY_COMMENT= # nothing',
          'WORDS="a # b\\n\\"c\\"" # after',
          "RAW='a\\nb'",
          'HALF="open',
          'BOTH="a" b',
        ].join('\r\n'),
      ),
    ).toEqual([
      ['PORT', '8080'],
      ['HOST', 'boats.example'],
      ['URL', 'https://boats.example/?a=b#top'],
      ['COLOUR', '#fff'],
      ['EMPTY', ''],
      ['ONLY_COMMENT', ''],
      ['WORDS', 'a # b\n"c"'],
      ['RAW', 'a\\nb'],
      ['HALF', '"open'],
      ['BOTH', '"a" b'],
    ])
  })

  it('keeps the lines of a value in quotes, and counts them', () => {
    expect(readList('KEY="one\ntwo\n"\nwhat is this\nA=1')).toEqual({
      rows: [
        { name: 'KEY', value: 'one\ntwo\n' },
        { name: 'A', value: '1' },
      ],
      skipped: [4],
    })
  })

  it('reads headers as they are', () => {
    expect(pairs('Cookie: a=b; c=d\nIf-None-Match: "x"\n:method: GET\nX-None:')).toEqual([
      ['Cookie', 'a=b; c=d'],
      ['If-None-Match', '"x"'],
      [':method', 'GET'],
      ['X-None', ''],
    ])
  })

  it('reads JSON, as an object or a list', () => {
    expect(pairs('{"A": 1, "B": true, "C": null, "D": {"e": 1}}')).toEqual([
      ['A', '1'],
      ['B', 'true'],
      ['C', ''],
      ['D', '{"e":1}'],
    ])
    expect(pairs('[{"name":"A","value":"1"},{"key":"B","value":"2"}]')).toEqual([
      ['A', '1'],
      ['B', '2'],
    ])
  })

  it.each(['', 'REGION', 'https://boats.example:80/x', 'two words', '[1, 2]', '{"a":'])(
    'finds no list in %s',
    (text) => {
      expect(readKeyValues(text)).toEqual([])
    },
  )

  it('reads a very long list at once', () => {
    const text = Array.from({ length: 20_000 }, (_, i) => `NAME_${i}="value ${i}`).join('\n')
    expect(readKeyValues(text)).toHaveLength(20_000)
    expect(readKeyValues(`A=${' '.repeat(100_000)}x`)).toHaveLength(1)
  }, 4000)
})
