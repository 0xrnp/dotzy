import { describe, expect, it } from 'vitest'
import { type Filter, type FilterField, type FilterRule, matchesFilter } from './filter'

const FIELDS = [
  { key: 'name', label: 'name', type: 'text' },
  { key: 'age', label: 'age', type: 'number' },
  { key: 'due', label: 'due', type: 'date' },
  { key: 'unit', label: 'unit', type: 'choice', options: [{ value: 'm', label: 'minutes' }] },
  { key: 'paid', label: 'paid', type: 'boolean' },
] as const satisfies readonly FilterField[]

type Rule = FilterRule<(typeof FIELDS)[number]>
const one = (rule: Rule): Filter => ({ match: 'all', rules: [rule] })
const passes = (row: object, rule: Rule) => {
  const [known, loose] = [FIELDS, undefined].map((fields) => matchesFilter(row, one(rule), fields))
  // Without the fields a rule means the same.
  expect(loose).toBe(known)
  return known
}

const WRONG: Rule[] = [
  // @ts-expect-error a number does not contain anything
  { field: 'age', operator: 'contains', value: 3 },
  // @ts-expect-error a number is not a text
  { field: 'age', operator: 'is', value: '3' },
  // @ts-expect-error there is no such field
  { field: 'size', operator: 'is', value: 3 },
  // @ts-expect-error there is no such option
  { field: 'unit', operator: 'is', value: 'h' },
]

it('has types that refuse a wrong rule', () => {
  // The compiler checks it: a line above without an error is one itself.
  expect(WRONG).toHaveLength(4)
})

describe('text', () => {
  it.each<[string, Rule['operator'], string, boolean]>([
    ['Émile Zola', 'contains', 'émile', true],
    ['Émile Zola', 'contains', 'ZOLA ', true],
    ['Émile Zola', 'not-contains', 'verne', true],
    ['Émile Zola', 'is', 'émile zola', true],
    ['Émile Zola', 'is-not', 'Zola', true],
    ['Émile Zola', 'starts-with', 'zola', false],
    ['Émile Zola', 'ends-with', 'zola', true],
    ['E\u0301mile', 'starts-with', 'é', true],
  ])('"%s" %s "%s": %s', (name, operator, value, expected) => {
    expect(passes({ name }, { field: 'name', operator, value } as Rule)).toBe(expected)
  })

  it('finds a number that is written as a text', () => {
    expect(passes({ name: 404 }, { field: 'name', operator: 'contains', value: '40' })).toBe(true)
  })
})

it.each<[unknown, Rule['operator'], number, boolean]>([
  [3, 'more-than', 3, false],
  [3, 'at-least', 3, true],
  [3, 'less-than', 3.5, true],
  [3, 'at-most', 2, false],
  ['3', 'is', 3, true],
  [0, 'is', 0, true],
  [0, 'is-not', 1, true],
  ['three', 'less-than', 9, false],
])('the number %s %s %s: %s', (age, operator, value, expected) => {
  expect(passes({ age }, { field: 'age', operator, value } as Rule)).toBe(expected)
})

describe('dates', () => {
  const day = new Date(2026, 2, 14, 23, 30)
  it.each([
    ['a Date', day],
    ['milliseconds', day.getTime()],
    ['a text with a time', day.toISOString()],
    ['a day', '2026-03-14'],
  ])('takes %s by its day', (_, due) => {
    const ask = (operator: 'on' | 'before' | 'after', value: string) =>
      passes({ due }, { field: 'due', operator, value })
    expect(ask('on', '2026-03-14')).toBe(true)
    expect(ask('before', '2026-03-14')).toBe(false)
    expect(ask('before', '2026-03-15')).toBe(true)
    expect(ask('after', '2026-03-13')).toBe(true)
  })

  it('finds nothing in a text that is no date, and leaves out a day that does not exist', () => {
    expect(passes({ due: 'soon' }, { field: 'due', operator: 'after', value: '2020-01-01' })).toBe(
      false,
    )
    expect(passes({ due: 'soon' }, { field: 'due', operator: 'on', value: '2026-02-31' })).toBe(
      true,
    )
  })
})

describe('a value that is missing', () => {
  it.each([[undefined], [null], [''], ['  '], [Number.NaN], [new Date(Number.NaN)], [[]]])(
    '%s is empty, and is not anything',
    (nothing) => {
      const row = { name: nothing, age: nothing, due: nothing }
      expect(passes(row, { field: 'name', operator: 'empty' })).toBe(true)
      expect(passes(row, { field: 'name', operator: 'filled' })).toBe(false)
      expect(passes(row, { field: 'name', operator: 'is-not', value: 'a' })).toBe(true)
      expect(passes(row, { field: 'name', operator: 'not-contains', value: 'a' })).toBe(true)
      expect(passes(row, { field: 'name', operator: 'contains', value: 'a' })).toBe(false)
      expect(passes(row, { field: 'age', operator: 'less-than', value: 5 })).toBe(false)
      expect(passes(row, { field: 'age', operator: 'is', value: 0 })).toBe(false)
      expect(passes(row, { field: 'due', operator: 'before', value: '2030-01-01' })).toBe(false)
    },
  )

  it('counts zero and false as values', () => {
    expect(passes({ age: 0 }, { field: 'age', operator: 'filled' })).toBe(true)
    expect(matchesFilter({ paid: false }, one({ field: 'paid', operator: 'no' }))).toBe(true)
    expect(matchesFilter({}, one({ field: 'paid', operator: 'no' }))).toBe(true)
    expect(matchesFilter({}, one({ field: 'paid', operator: 'yes' }))).toBe(false)
  })

  it('takes a row that is nothing at all', () => {
    expect(matchesFilter(null, one({ field: 'name', operator: 'empty' }))).toBe(true)
  })
})

it('compares a choice exactly when it knows that it is one', () => {
  const filter = one({ field: 'unit', operator: 'is', value: 'm' })
  expect(matchesFilter({ unit: 'M' }, filter, FIELDS)).toBe(false)
  expect(matchesFilter({ unit: 'M' }, filter)).toBe(true)
})

describe('rules together', () => {
  const failed: Rule = { field: 'name', operator: 'is', value: 'failed' }
  const old: Rule = { field: 'age', operator: 'more-than', value: 3 }
  const open: Rule = { field: 'name', operator: 'contains' }

  it('asks for all, or for any', () => {
    const row = { name: 'failed', age: 1 }
    expect(matchesFilter(row, { match: 'all', rules: [failed, old] })).toBe(false)
    expect(matchesFilter(row, { match: 'any', rules: [failed, old] })).toBe(true)
  })

  it('asks a group first', () => {
    const paid: Rule = { field: 'paid', operator: 'yes' }
    const filter: Filter = { match: 'all', rules: [failed, { match: 'any', rules: [old, paid] }] }
    expect(matchesFilter({ name: 'failed', age: 1, paid: true }, filter)).toBe(true)
    expect(matchesFilter({ name: 'failed', age: 1, paid: false }, filter)).toBe(false)
    expect(matchesFilter({ name: 'done', age: 9, paid: true }, filter)).toBe(false)
  })

  it('lets everything through without a rule that counts', () => {
    for (const match of ['all', 'any'] as const) {
      expect(matchesFilter({}, { match, rules: [] })).toBe(true)
      expect(matchesFilter({}, { match, rules: [open] })).toBe(true)
      expect(matchesFilter({}, { match, rules: [{ match: 'any', rules: [open] }] })).toBe(true)
      expect(matchesFilter({}, { match, rules: [{ match: 'any', rules: [] }] })).toBe(true)
    }
    expect(matchesFilter({}, undefined)).toBe(true)
  })

  it('leaves out what is not finished, and does not count it as true', () => {
    expect(matchesFilter({ name: 'done' }, { match: 'any', rules: [failed, open] })).toBe(false)
    for (const value of ['', '  ', undefined])
      expect(matchesFilter({}, { match: 'all', rules: [{ ...open, value } as Rule] })).toBe(true)
    const none: Rule = { field: 'age', operator: 'is', value: Number.NaN }
    expect(matchesFilter({ age: 1 }, { match: 'all', rules: [none] })).toBe(true)
  })

  it('leaves out a field that is gone, if it knows the fields', () => {
    const filter = { match: 'all', rules: [{ field: 'gone', operator: 'is', value: 'x' }] } as const
    expect(matchesFilter({}, filter, FIELDS)).toBe(true)
    expect(matchesFilter({}, filter)).toBe(false)
    const wrong = { match: 'all', rules: [{ field: 'age', operator: 'contains', value: 'x' }] }
    expect(matchesFilter({}, wrong as unknown as Filter, FIELDS)).toBe(true)
  })

  it.each([null, 7, 'x', [], {}, { rules: 3 }, { rules: [null, 4, {}, { field: 'a' }] }])(
    'stands something else instead of a filter: %j',
    (filter) => {
      expect(matchesFilter({ a: 1 }, filter as unknown as Filter)).toBe(true)
    },
  )

  it('is the same after it was written down and read again', () => {
    const filter: Filter = { match: 'any', rules: [open, old, { match: 'all', rules: [failed] }] }
    const again = JSON.parse(JSON.stringify(filter)) as Filter
    for (const row of [{ name: 'failed' }, { age: 9 }, { age: 1 }])
      expect(matchesFilter(row, again)).toBe(matchesFilter(row, filter))
  })
})
