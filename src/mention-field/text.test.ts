import { describe, expect, it } from 'vitest'
import { askedAt, clean, edited, type MentionValue, mentionParts } from './text'

const ines = { trigger: '@', id: 'u1', label: 'Ines' }
/** `ask @Ines and @Ines now` with both mentions. */
const value: MentionValue = {
  text: 'ask @Ines and @Ines now',
  mentions: [
    { ...ines, start: 4, end: 9 },
    { ...ines, start: 14, end: 19 },
  ],
}
const places = ({ mentions }: MentionValue) => mentions.map(({ start, end }) => [start, end])

describe('edited', () => {
  it('moves what stands behind', () => {
    const { value: next } = edited(value, 'so ask @Ines and @Ines now', 3)
    expect(places(next)).toEqual([
      [7, 12],
      [17, 22],
    ])
  })

  it('keeps a mention when something is written right before or behind it', () => {
    expect(places(edited(value, 'ask x@Ines and @Ines now', 5).value)).toHaveLength(2)
    expect(places(edited(value, 'ask @Ines, and @Ines now', 10).value)[0]).toEqual([4, 9])
  })

  it('takes the whole of a mention when a part of it is taken', () => {
    const next = edited(value, 'ask @Ine and @Ines now', 8)
    expect(next.value.text).toBe('ask  and @Ines now')
    expect(places(next.value)).toEqual([[9, 14]])
    expect(next.caret).toBe(4)
  })

  it('takes both when a part of each is taken', () => {
    const next = edited(value, 'ask @Ies now', 6)
    expect(next.value).toEqual({ text: 'ask  now', mentions: [] })
  })

  it('leaves plain text when somebody writes into a mention', () => {
    const { value: next } = edited(value, 'ask @Inxes and @Ines now', 8)
    expect(next.text).toBe('ask @Inxes and @Ines now')
    expect(places(next)).toEqual([[15, 20]])
  })

  it('knows by the caret which of two equal letters is new', () => {
    const doubled = {
      text: 'aa',
      mentions: [{ trigger: '', id: 'x', label: 'a', start: 1, end: 2 }],
    }
    expect(places(edited(doubled, 'aaa', 1).value)).toEqual([[2, 3]])
    expect(places(edited(doubled, 'aaa', 3).value)).toEqual([[1, 2]])
  })

  it('brings a mention back with undo or a paste', () => {
    const without = { text: 'ask  and', mentions: [] }
    expect(places(edited(without, 'ask @Ines and', 9, [ines]).value)).toEqual([[4, 9]])
    const twice = { text: '@Ines ', mentions: [{ ...ines, start: 0, end: 5 }] }
    expect(places(edited(twice, '@Ines @Ines', 11, [ines]).value)).toEqual([
      [0, 5],
      [6, 11],
    ])
  })

  it('replaces what was chosen, also when the new letters are like the old ones', () => {
    const one = { text: '@Ines', mentions: [{ ...ines, start: 0, end: 5 }] }
    const next = edited(one, '@I', 2, [ines], { start: 1, end: 5 })
    expect(next).toEqual({ value: { text: '@I', mentions: [] }, caret: 2 })
    // Another program may have changed the text in between.
    expect(edited(one, 'Hi @Ines', 3, [], { start: 1, end: 5 }).value.mentions[0]?.start).toBe(3)
  })

  it('brings nobody back when two people have the name', () => {
    const { value: next } = edited(clean({ text: '', mentions: [] }), '@Ines and @Kai', 14, [
      ines,
      { ...ines, id: 'u2' },
      { ...ines, id: 'u3', label: 'Kai' },
    ])
    expect(next.mentions.map(({ id }) => id)).toEqual(['u3'])
  })

  it.each([
    ['mail me@Ines.com or @Inessa, @Ines_2 or @Ines.com', []],
    ['(@Ines), @Ines. @Ines', [1, 9, 16]],
    ['@Inesさん', [0]],
  ])('looks at the edges of a word in %j', (text, starts) => {
    const { value: next } = edited({ text: '', mentions: [] }, text, text.length, [ines])
    expect(next.mentions.map(({ start }) => start)).toEqual(starts)
  })

  it('is quick with a long text', () => {
    const text = 'word '.repeat(40_000)
    const mentions = Array.from({ length: 4000 }, (_, i) => ({
      ...ines,
      start: i * 50,
      end: i * 50 + 5,
    }))
    const began = performance.now()
    expect(edited({ text, mentions }, `${text}x`, text.length + 1).value.mentions).toHaveLength(
      4000,
    )
    expect(performance.now() - began).toBeLessThan(500)
  })
})

describe('askedAt', () => {
  const ask = (text: string, caret = text.length) =>
    askedAt({ text, mentions: [] }, caret, ['@', '/'])?.query
  it.each([
    ['@', ''],
    ['hello @in', 'in'],
    ['(@in', 'in'],
    ['hello @Ines Hal', 'Ines Hal'],
    ['一緒に@たなか', 'たなか'],
    ['一緒に、＠はる', 'はる'],
    ['line\n/sh', 'sh'],
  ])('opens for %j', (text, query) => {
    expect(ask(text)).toBe(query)
  })
  it.each(['me@example', 'https://', 'and/or', '@ no', '@one two three four', '@in\nnext', '1/2'])(
    'stays closed for %j',
    (text) => {
      expect(ask(text)).toBeUndefined()
    },
  )
  it('stays closed on a mention and right behind it', () => {
    for (const caret of [6, 9, 10]) expect(askedAt(value, caret, ['@'])).toBeUndefined()
  })
})

describe('clean', () => {
  it('leaves out places that cannot be, and lines them up', () => {
    const bad = [
      { ...ines, start: 14, end: 19 },
      { ...ines, start: Number.NaN, end: 4 },
      { ...ines, start: 4, end: 9 },
      { ...ines, start: 6, end: 12 },
      { ...ines, start: 20, end: 99 },
      { ...ines, start: -4, end: 2 },
    ]
    expect(places(clean({ text: value.text, mentions: bad }))).toEqual(places(value))
  })

  it('gets past what is not a mention', () => {
    const broken = JSON.parse('{"text":"a\\r\\nb","mentions":[null]}')
    expect(clean(broken)).toEqual({ text: 'a\nb', mentions: [] })
  })

  it('counts a line end of Windows once, as a text area does', () => {
    const next = clean({ text: 'a\r\n@Ines', mentions: [{ ...ines, start: 3, end: 8 }] })
    expect(next).toEqual({ text: 'a\n@Ines', mentions: [{ ...ines, start: 2, end: 7 }] })
  })
})

it('cuts a text into its parts', () => {
  expect(mentionParts(value).map((part) => (typeof part === 'string' ? part : part.id))).toEqual([
    'ask ',
    'u1',
    ' and ',
    'u1',
    ' now',
  ])
})
