import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Dotzy } from '../look/provider'
import { type Filter, FilterBuilder, type FilterBuilderProps, type FilterField } from '.'

const CITIES = Array.from({ length: 12 }, (_, i) => ({ value: `c${i}`, label: `city ${i}` }))
const FIELDS: FilterField[] = [
  { key: 'name', label: 'name', type: 'text' },
  { key: 'age', label: 'age', type: 'number' },
  { key: 'due', label: 'due', type: 'date' },
  {
    key: 'status',
    label: 'status',
    type: 'choice',
    options: [
      { value: 'done', label: 'done' },
      { value: 'failed', label: 'failed' },
    ],
  },
  { key: 'city', label: 'city', type: 'choice', options: CITIES },
  { key: 'paid', label: 'paid', type: 'boolean' },
]
const START: Filter = {
  match: 'all',
  rules: [
    { field: 'status', operator: 'is', value: 'failed' },
    {
      match: 'any',
      rules: [
        { field: 'age', operator: 'more-than', value: 3 },
        { field: 'paid', operator: 'yes' },
      ],
    },
    { field: 'name', operator: 'contains', value: 'tide' },
  ],
}

function show(props: Partial<FilterBuilderProps> = {}) {
  const change = vi.fn<(filter: Filter) => void>()
  render(
    <Dotzy locale="en-GB" motion="off">
      <FilterBuilder label="Show jobs" fields={FIELDS} onValueChange={change} {...props} />
    </Dotzy>,
  )
  return { change, last: () => change.mock.lastCall?.[0] }
}
const box = (name: string) => screen.getByRole('combobox', { name })
const button = (name: string) => screen.getByRole('button', { name })
const press = (name: string) => userEvent.click(button(name))
const choose = async (name: string, option: string) => {
  await userEvent.click(box(name))
  await userEvent.click(await screen.findByRole('option', { name: option }))
}
const signals = () =>
  [...document.querySelectorAll('.dz-filter-branch')].map((wire) =>
    wire.getAttribute('data-signal'),
  )

describe('a rule', () => {
  it('is added with the focus in it, and is not connected until it is finished', async () => {
    const { last } = show()
    expect(screen.getByText(/No rules yet/)).toBeTruthy()
    await press('Add rule')
    expect(document.activeElement).toBe(box('Rule 1: field'))
    expect(last()).toEqual({ match: 'all', rules: [{ field: 'name', operator: 'contains' }] })
    expect(screen.getByText('Not finished, left out.')).toBeTruthy()
    expect(signals()).toEqual(['open'])
    await userEvent.type(screen.getByRole('textbox', { name: 'Rule 1: value' }), 'tide')
    expect(last()?.rules).toEqual([{ field: 'name', operator: 'contains', value: 'tide' }])
    expect(screen.queryByText('Not finished, left out.')).toBeNull()
    expect(signals()).toEqual(['idle'])
    await userEvent.clear(screen.getByRole('textbox', { name: 'Rule 1: value' }))
    expect(last()?.rules).toEqual([{ field: 'name', operator: 'contains' }])
  })

  it('asks what fits the type of its field', async () => {
    const { last } = show({ defaultValue: START })
    await choose('Rule 1: field', 'age')
    expect(last()?.rules[0]).toEqual({ field: 'age', operator: 'is' })
    await choose('Rule 1: condition', 'is at least')
    const input = screen.getByRole('textbox', { name: 'Rule 1: value' })
    await userEvent.type(input, '12')
    await userEvent.tab()
    expect(last()?.rules[0]).toEqual({ field: 'age', operator: 'at-least', value: 12 })
    await choose('Rule 1: condition', 'is empty')
    expect(last()?.rules[0]).toEqual({ field: 'age', operator: 'empty' })
    expect(screen.queryByRole('textbox', { name: 'Rule 1: value' })).toBeNull()
  })

  it('takes a day, and writes it as a text', async () => {
    const { last } = show({
      defaultValue: {
        match: 'all',
        rules: [{ field: 'due', operator: 'before', value: '2026-03-14' }],
      },
    })
    await userEvent.click(screen.getByRole('button', { name: /Rule 1: value 14 Mar 2026/ }))
    await userEvent.click(await screen.findByRole('button', { name: /20 March 2026/ }))
    expect(last()?.rules).toEqual([{ field: 'due', operator: 'before', value: '2026-03-20' }])
  })

  it('lets people type when there is much to choose from', async () => {
    const { last } = show({
      defaultValue: { match: 'all', rules: [{ field: 'city', operator: 'is' }] },
    })
    await userEvent.type(box('Rule 1: value'), 'city 11')
    await userEvent.click(await screen.findByRole('option', { name: 'city 11' }))
    expect(last()?.rules).toEqual([{ field: 'city', operator: 'is', value: 'c11' }])
  })

  it('keeps a field and a choice that are not there any more, and says so', () => {
    show({
      value: {
        match: 'all',
        rules: [
          { field: 'colour', operator: 'is', value: 'red' },
          { field: 'status', operator: 'is', value: 'lost' },
        ],
      },
    })
    expect(box('Rule 1: field').textContent).toContain('colour')
    expect(screen.getByText(/This field is gone/)).toBeTruthy()
    expect(box('Rule 2: value').textContent).toContain('lost')
    expect(signals()).toEqual(['open', 'idle'])
  })
})

describe('removing', () => {
  it('moves the focus to what is next, then to what is before, then to the button', async () => {
    const { last } = show({ defaultValue: START })
    await press('Remove rule 1')
    expect(screen.getByText('Rule 1 removed, 2 left')).toBeTruthy()
    // The group came first now, and its choice between all and any is where it begins.
    expect(document.activeElement).toBe(
      within(screen.getByRole('group', { name: 'Group 1' })).getByRole('radio', { checked: true }),
    )
    await press('Remove rule 2')
    expect(document.activeElement?.closest('fieldset')?.getAttribute('aria-label')).toBe('Group 1')
    await press('Remove group 1, rule 1')
    expect(document.activeElement).toBe(box('Group 1, rule 1: field'))
    await press('Remove group 1, rule 1')
    expect(document.activeElement).toBe(button('Add rule to group 1'))
    expect(screen.getByText(/No rules in this group/)).toBeTruthy()
    await press('Remove group 1')
    expect(document.activeElement).toBe(button('Add rule'))
    expect(last()).toEqual({ match: 'all', rules: [] })
  })

  it('leaves the other rules as they are', async () => {
    const { last } = show({ defaultValue: START })
    await press('Remove group 2, rule 1')
    expect(last()?.rules).toEqual([
      START.rules[0],
      { match: 'any', rules: [{ field: 'paid', operator: 'yes' }] },
      START.rules[2],
    ])
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Rule 3: value' }).value).toBe(
      'tide',
    )
  })
})

describe('groups', () => {
  it('begin with one rule and the other way to match, and hold no groups', async () => {
    const { last } = show({ defaultValue: { match: 'all', rules: [] } })
    await press('Add group')
    expect(document.activeElement).toBe(box('Group 1, rule 1: field'))
    expect(last()?.rules).toEqual([
      { match: 'any', rules: [{ field: 'name', operator: 'contains' }] },
    ])
    expect(screen.getAllByRole('button', { name: /Add group/ })).toHaveLength(1)
    await press('Add rule to group 1')
    expect(document.activeElement).toBe(box('Group 1, rule 2: field'))
  })

  it('have their own choice between all and any', async () => {
    const { last } = show({ defaultValue: START })
    const own = screen.getByRole('radiogroup', { name: 'Group 2: what has to be true' })
    await userEvent.click(within(own).getByRole('radio', { name: 'All rules' }))
    expect(last()?.rules[1]).toMatchObject({ match: 'all' })
    expect(last()?.match).toBe('all')
    const outer = screen.getByRole('radiogroup', { name: 'What has to be true' })
    await userEvent.click(within(outer).getByRole('radio', { name: 'Any rule' }))
    expect(last()?.match).toBe('any')
  })
})

it('shows what the page keeps, also when it says no', async () => {
  const { change } = show({ value: START })
  await press('Remove rule 1')
  expect(change).toHaveBeenCalledTimes(1)
  expect(box('Rule 1: value').textContent).toContain('failed')
})

function Written() {
  const [text, setText] = useState(JSON.stringify(START))
  return (
    <FilterBuilder
      label="Show jobs"
      fields={FIELDS}
      value={JSON.parse(text)}
      onValueChange={(next) => setText(JSON.stringify(next))}
    />
  )
}
it('keeps the focus in a field while the page writes the filter down and reads it again', async () => {
  render(<Written />)
  const input = screen.getByRole<HTMLInputElement>('textbox', { name: 'Rule 3: value' })
  await userEvent.type(input, ' table')
  expect(input.value).toBe('tide table')
  expect(document.activeElement).toBe(input)
})

it('goes back to its start with its form, and does not send the form', async () => {
  const send = vi.fn((event: React.FormEvent) => event.preventDefault())
  render(
    <form onSubmit={send}>
      <FilterBuilder label="Show jobs" fields={FIELDS} defaultValue={START} />
      <button type="reset">reset</button>
    </form>,
  )
  await press('Remove rule 1')
  await press('Add rule')
  expect(send).not.toHaveBeenCalled()
  await press('reset')
  expect(box('Rule 1: value').textContent).toContain('failed')
})

it('has nothing to add without fields', () => {
  show({ fields: [] })
  for (const name of ['Add rule', 'Add group'])
    expect(button(name).hasAttribute('data-disabled')).toBe(true)
})

it('says it in the words of the page', async () => {
  show({
    defaultValue: START,
    labels: { rule: (n) => `Regel ${n}`, operators: { is: 'ist' }, remove: (n) => `${n} löschen` },
  })
  expect(box('Regel 1: condition').textContent).toContain('ist')
  await act(async () => button('Regel 1 löschen').focus())
})
